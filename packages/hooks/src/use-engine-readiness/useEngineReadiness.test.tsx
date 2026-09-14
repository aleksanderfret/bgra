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

    await waitFor(() => {
      expect(result.current.phase).toBe('ready');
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
});
