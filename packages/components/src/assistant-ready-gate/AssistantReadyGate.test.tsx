import { resetEngineReadinessStoreForTests } from '@bga/hooks/use-engine-readiness';
import en from '@bga-web-i18n/locales/en/common.json';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '../test-utils';
import { AssistantReadyGate } from './AssistantReadyGate';

vi.mock('next/navigation', () => ({
  usePathname: () => '/en',
}));

afterEach(() => {
  cleanup();
  resetEngineReadinessStoreForTests();
  vi.unstubAllGlobals();
});

describe('AssistantReadyGate', () => {
  it('does not flash a boot loader before the first health poll', () => {
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(new Promise(() => undefined)));

    render(
      <AssistantReadyGate>
        <p>assistant-open</p>
      </AssistantReadyGate>,
      'en',
    );

    expect(screen.getByText('assistant-open')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('holds the assistant until search is ready', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ components: { retrieval_loading: true, reranker: false } }),
      }),
    );

    render(
      <AssistantReadyGate>
        <p>assistant-open</p>
      </AssistantReadyGate>,
      'en',
    );

    expect(await screen.findByRole('status')).toHaveTextContent(en.activity.starting_assistant);
    expect(screen.queryByText('assistant-open')).not.toBeInTheDocument();
  });

  it('lets recovery UI through when search never started', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ components: { retrieval_loading: false, reranker: false } }),
      }),
    );

    render(
      <AssistantReadyGate>
        <p>assistant-open</p>
      </AssistantReadyGate>,
      'en',
    );

    expect(await screen.findByText('assistant-open')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('reveals children once search is ready', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ components: { retrieval_loading: false, reranker: true } }),
      }),
    );

    render(
      <AssistantReadyGate>
        <p>assistant-open</p>
      </AssistantReadyGate>,
      'en',
    );

    expect(await screen.findByText('assistant-open')).toBeInTheDocument();
  });

  it('keeps the full-page loader while library catch-up runs after Ask-ready', async () => {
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
          libraryCatchUpCurrent: 1,
          libraryCatchUpTotal: 4,
        }),
      }),
    );

    render(
      <AssistantReadyGate>
        <p>assistant-open</p>
      </AssistantReadyGate>,
      'en',
    );

    const status = await screen.findByRole('progressbar');
    expect(status).toHaveTextContent(en.activity.starting_assistant);
    expect(status).toHaveTextContent(en.activity.preparing_library);
    expect(status).toHaveTextContent(en.activity.detail.replace('{{percent}}', '25'));
    expect(screen.queryByText('assistant-open')).not.toBeInTheDocument();
  });

  it('reveals children after catch-up finishes', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          components: {
            retrieval_loading: false,
            reranker: true,
            library_catch_up: true,
          },
          libraryCatchUpCurrent: 0,
          libraryCatchUpTotal: 1,
        }),
      })
      .mockResolvedValue({
        ok: true,
        json: async () => ({
          components: {
            retrieval_loading: false,
            reranker: true,
            library_catch_up: false,
          },
        }),
      });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <AssistantReadyGate>
        <p>assistant-open</p>
      </AssistantReadyGate>,
      'en',
    );

    expect(await screen.findByRole('progressbar')).toBeInTheDocument();
    expect(await screen.findByText('assistant-open')).toBeInTheDocument();
  });
});
