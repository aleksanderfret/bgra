import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetEngineReadinessStoreForTests, useEngineReadiness } from './useEngineReadiness';

afterEach(() => {
  cleanup();
  resetEngineReadinessStoreForTests();
  vi.restoreAllMocks();
});

describe('useEngineReadiness', () => {
  it('starts in starting and becomes ready when health says so', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ components: { reranker: true } }), { status: 200 }),
    );

    const { result } = renderHook(() => useEngineReadiness());

    expect(result.current.phase).toBe('starting');
    expect(result.current.hasPolled).toBe(false);

    await waitFor(() => {
      expect(result.current.phase).toBe('ready');
      expect(result.current.hasPolled).toBe(true);
    });

    await act(async () => {
      await Promise.resolve();
    });
  });

  it('keeps the last phase when a consumer remounts', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ components: { reranker: true } }), { status: 200 }),
    );

    const first = renderHook(() => useEngineReadiness());
    await waitFor(() => {
      expect(first.result.current.phase).toBe('ready');
      expect(first.result.current.everReady).toBe(true);
    });
    first.unmount();

    const second = renderHook(() => useEngineReadiness());
    expect(second.result.current.phase).toBe('ready');
    expect(second.result.current.everReady).toBe(true);
    second.unmount();
  });

  it('keeps everReady false while phase is ready during library catch-up', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          components: {
            retrieval_loading: false,
            reranker: true,
            library_catch_up: true,
          },
          libraryCatchUpCurrent: 1,
          libraryCatchUpTotal: 4,
        }),
        { status: 200 },
      ),
    );

    const { result } = renderHook(() => useEngineReadiness());

    await waitFor(() => {
      expect(result.current.phase).toBe('ready');
      expect(result.current.libraryCatchUp).toBe(true);
      expect(result.current.libraryCatchUpCurrent).toBe(1);
      expect(result.current.libraryCatchUpTotal).toBe(4);
      expect(result.current.everReady).toBe(false);
    });
  });

  it('sets everReady only after ready and catch-up both clear', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            components: {
              retrieval_loading: false,
              reranker: true,
              library_catch_up: true,
            },
            libraryCatchUpCurrent: 0,
            libraryCatchUpTotal: 2,
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValue(
        new Response(
          JSON.stringify({
            components: {
              retrieval_loading: false,
              reranker: true,
              library_catch_up: false,
            },
            libraryCatchUpCurrent: null,
            libraryCatchUpTotal: null,
          }),
          { status: 200 },
        ),
      );
    vi.spyOn(globalThis, 'fetch').mockImplementation(fetchMock);

    const { result } = renderHook(() => useEngineReadiness());

    await waitFor(() => {
      expect(result.current.libraryCatchUp).toBe(true);
      expect(result.current.everReady).toBe(false);
    });

    await waitFor(() => {
      expect(result.current.libraryCatchUp).toBe(false);
      expect(result.current.phase).toBe('ready');
      expect(result.current.everReady).toBe(true);
    });
  });
});
