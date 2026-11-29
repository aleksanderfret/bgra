import type { AskRequest, AssistantEvent, RetrievedSource } from '@bga/api-contract';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useAskStream } from './useAskStream';

const source: RetrievedSource = {
  id: 'azul:rulebook:p04:c02',
  gameId: 'azul',
  documentTitle: 'Azul — instrukcja',
  documentKind: 'rulebook',
  page: 4,
  score: 0.9,
  excerpt: 'Przygotowanie gry...',
  imageUrl: '/static/assets/azul/p04.png',
};

/** A stream the test drives frame by frame, so state can be read mid-answer. */
const engineStream = () => {
  const encoder = new TextEncoder();
  let controller: ReadableStreamDefaultController<Uint8Array>;

  const body = new ReadableStream<Uint8Array>({
    start(streamController) {
      controller = streamController;
    },
  });

  vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(body, { status: 200 }));

  return {
    async send(...events: AssistantEvent[]): Promise<void> {
      for (const event of events) {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      }
      await act(async () => {
        await Promise.resolve();
      });
    },
    close(): void {
      controller.close();
    },
  };
};

const question: AskRequest = {
  gameId: 'azul',
  question: 'Ile kafelków dobieram?',
  mode: 'arbitrate',
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('useAskStream', () => {
  it('keeps every token even though painting is batched', async () => {
    const { result } = renderHook(() => useAskStream());
    const stream = engineStream();

    act(() => {
      void result.current.ask(question);
    });

    const words = Array.from({ length: 200 }, (_, index) => `t${index} `);
    await stream.send(...words.map((text): AssistantEvent => ({ type: 'token', text })));
    await stream.send({ type: 'done', answerId: 'ans-1', groundedness: 'grounded' });
    stream.close();

    await waitFor(() => {
      expect(result.current.state.isStreaming).toBe(false);
    });
    // The batch timer must never swallow the tail of an answer.
    expect(result.current.state.text).toBe(words.join(''));
  });

  it('shows the sources before the answer is finished', async () => {
    const { result } = renderHook(() => useAskStream());
    const stream = engineStream();

    act(() => {
      void result.current.ask(question);
    });

    await stream.send({ type: 'sources', sources: [source] });

    // Waiting out the token batch here would break the promise that evidence
    // is on screen before the first word.
    expect(result.current.state.sources).toEqual([source]);
    expect(result.current.state.isStreaming).toBe(true);

    stream.close();
  });

  it('does not repaint an answer the user cancelled', async () => {
    const { result } = renderHook(() => useAskStream());
    const stream = engineStream();

    act(() => {
      void result.current.ask(question);
    });
    await stream.send({ type: 'token', text: 'Dobierasz' });

    act(() => {
      result.current.cancel();
    });

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 100));
    });

    expect(result.current.state.text).toBe('');
    expect(result.current.state.isStreaming).toBe(false);
  });

  it('posts multipart FormData when audio is provided', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response('data: {"type":"done","answerId":"a1","groundedness":"grounded"}\n\n', {
        status: 200,
        headers: { 'content-type': 'text/event-stream' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const { result } = renderHook(() => useAskStream());
    const wav = new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/wav' });

    await act(async () => {
      await result.current.ask(
        {
          gameId: 'azul',
          question: '.',
          mode: 'arbitrate',
          speak: false,
          locale: 'en',
        },
        { audio: wav },
      );
    });

    expect(fetchMock).toHaveBeenCalled();
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(init.body).toBeInstanceOf(FormData);
    const form = init.body as FormData;
    expect(form.get('gameId')).toBe('azul');
    expect(form.get('speak')).toBe('false');
    expect(form.get('locale')).toBe('en');
    expect(form.get('audio')).toBeInstanceOf(Blob);
  });
});
