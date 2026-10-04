import { resetEngineReadinessStoreForTests } from '@bga/hooks/use-engine-readiness';
import en from '@bga-web-i18n/locales/en/common.json';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, userEvent, waitFor } from '../test-utils';
import { EngineReadinessBanner } from './EngineReadinessBanner';

afterEach(() => {
  cleanup();
  resetEngineReadinessStoreForTests();
  vi.unstubAllGlobals();
});

describe('EngineReadinessBanner', () => {
  it('stays quiet while search is still loading on cold start', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ components: { retrieval_loading: true } }),
      }),
    );

    render(<EngineReadinessBanner />, 'en');

    await waitFor(() => {
      expect(vi.mocked(fetch)).toHaveBeenCalled();
    });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('warns when rulebooks are read again after the assistant was ready', async () => {
    let ready = true;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async () => {
        if (ready) {
          return {
            ok: true,
            json: async () => ({ components: { retrieval_loading: false, reranker: true } }),
          };
        }
        return {
          ok: true,
          json: async () => ({
            components: { retrieval_loading: true, layout_ingest: true, reranker: false },
          }),
        };
      }),
    );

    render(<EngineReadinessBanner />, 'en');

    await waitFor(() => {
      expect(vi.mocked(fetch)).toHaveBeenCalled();
    });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    ready = false;
    await waitFor(
      () => {
        expect(screen.getByRole('status')).toHaveTextContent(
          en.engineReadiness.readingLayout.title,
        );
      },
      { timeout: 3_000 },
    );
    expect(screen.getByRole('status')).toHaveTextContent(en.engineReadiness.readingLayout.body);
    expect(screen.queryByText(en.engineReadiness.starting.title)).not.toBeInTheDocument();
  });

  it('stays quiet when the engine is not reachable yet on cold start', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('ETIMEDOUT')));

    render(<EngineReadinessBanner />, 'en');

    await waitFor(() => {
      expect(vi.mocked(fetch)).toHaveBeenCalled();
    });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('hides once health reports that search is ready', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ components: { retrieval_loading: false, reranker: true } }),
      }),
    );

    render(<EngineReadinessBanner />, 'en');

    await waitFor(() => {
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
    });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('stays quiet during library catch-up while phase is already ready', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          components: {
            retrieval_loading: false,
            reranker: true,
            library_catch_up: true,
          },
          libraryCatchUpCurrent: 0,
          libraryCatchUpTotal: 3,
        }),
      }),
    );

    render(<EngineReadinessBanner />, 'en');

    await waitFor(() => {
      expect(vi.mocked(fetch)).toHaveBeenCalled();
    });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('explains when search never started and offers try again', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ components: { retrieval_loading: false, reranker: false } }),
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<EngineReadinessBanner />, 'en');

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(en.engineReadiness.searchUnavailable.title);
    expect(alert).toHaveTextContent(en.engineReadiness.searchUnavailable.body);
    expect(screen.queryByText(/pnpm|uv/i)).not.toBeInTheDocument();

    await userEvent.click(
      screen.getByRole('button', { name: en.engineReadiness.searchUnavailable.retry }),
    );

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some((call) => {
          if (!String(call[0]).includes('/api/engine/retrieval/reload')) {
            return false;
          }
          const init = call[1];
          return (
            typeof init === 'object' && init !== null && 'method' in init && init.method === 'POST'
          );
        }),
      ).toBe(true);
    });
  });
});
