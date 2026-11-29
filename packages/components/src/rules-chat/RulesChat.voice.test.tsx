import en from '@bga-web-i18n/locales/en/common.json';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, userEvent, waitFor } from '../test-utils';
import { RulesChat } from './RulesChat';

vi.mock('@bga/hooks/use-hold-to-talk', () => ({
  useHoldToTalk: (options: {
    onRecordingComplete: (wav: Blob) => void;
    onHoldStart?: () => void;
  }) => ({
    isHolding: false,
    isSupported: true,
    errorCode: null,
    onPressStart: () => options.onHoldStart?.(),
    onPressEnd: () => {
      options.onRecordingComplete(new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/wav' }));
    },
  }),
}));

const libraryGames = [
  {
    gameId: 'azul',
    title: 'Azul',
    chunkCount: 1,
    documentKinds: ['rulebook'] as const,
    indexedAt: '2026-01-01T00:00:00Z',
    baseGameId: null,
    documents: [],
  },
];

const voiceAskSse = (): Response =>
  new Response(
    [
      'data: {"type":"transcript","text":"How do factories score?"}\n\n',
      'data: {"type":"sources","sources":[]}\n\n',
      'data: {"type":"token","text":"Factories score like this."}\n\n',
      'data: {"type":"done","answerId":"1","groundedness":"grounded"}\n\n',
    ].join(''),
    { status: 200, headers: { 'content-type': 'text/event-stream' } },
  );

beforeEach(() => {
  HTMLElement.prototype.setPointerCapture = vi.fn();
  HTMLElement.prototype.releasePointerCapture = vi.fn();
  HTMLElement.prototype.hasPointerCapture = vi.fn(() => false);
});

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('RulesChat voice ask', () => {
  it('sends multipart Ask and renames the pending question to the transcript', async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(async (input: RequestInfo, _init?: RequestInit) => {
        const url = String(input);
        if (url.includes('/health')) {
          return {
            ok: true,
            json: async () => ({ components: { retrieval_loading: false, reranker: true } }),
          };
        }
        if (url.includes('/games')) {
          return {
            ok: true,
            json: async () => libraryGames,
          };
        }
        if (url.includes('/ask')) {
          return voiceAskSse();
        }
        throw new Error(`Unexpected fetch: ${url}`);
      });
    vi.stubGlobal('fetch', fetchMock);

    render(<RulesChat />, 'en');

    const gameCombobox = await screen.findByRole('combobox');
    await userEvent.click(gameCombobox);
    await userEvent.click(await screen.findByRole('option', { name: 'Azul' }));

    const mic = screen.getByRole('button', { name: en.rulesChat.voice.holdToTalk });
    fireEvent.pointerDown(mic, { pointerId: 1 });
    fireEvent.pointerUp(mic, { pointerId: 1 });

    expect(await screen.findByText('Factories score like this.')).toBeInTheDocument();
    expect(await screen.findByText('How do factories score?')).toBeInTheDocument();

    await waitFor(() => {
      const askCall = fetchMock.mock.calls.find((call) => String(call[0]).includes('/ask'));
      expect(askCall).toBeDefined();
      const init = askCall?.[1];
      expect(init?.body).toBeInstanceOf(FormData);
      const form = init?.body as FormData;
      expect(form.get('speak')).toBe('false');
      expect(form.get('locale')).toBe('en');
      expect(form.get('audio')).toBeInstanceOf(Blob);
    });
  });
});
