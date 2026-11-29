import { resetEngineReadinessStoreForTests } from '@bga/hooks/use-engine-readiness';
import type { DesktopSetupState } from '@bga/utils/desktop-bridge';
import en from '@bga-web-i18n/locales/en/common.json';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, userEvent, waitFor } from '../test-utils';
import { isReturningSetupPlayer, SetupPanel, shouldAutoResumeSetup } from './SetupPanel';

const replace = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace }),
  usePathname: () => '/en/init',
}));

afterEach(() => {
  cleanup();
  resetEngineReadinessStoreForTests();
  vi.unstubAllGlobals();
  replace.mockClear();
  Reflect.deleteProperty(window, 'bgaDesktop');
});

const firstOpenState: DesktopSetupState = {
  machine: null,
  recommendation: null,
  ollamaPath: null,
  ollamaDownloadUrl: 'https://ollama.com/download',
  uvPath: null,
  setupComplete: false,
  askReady: false,
  gatePassed: false,
  runtimeBusy: false,
  missingModels: [],
  healthModels: { llm: '', embedding: '' },
};

const desktopStub = (overrides: Partial<typeof window.bgaDesktop> = {}) => {
  window.bgaDesktop = {
    platform: 'darwin',
    evalAllowed: false,
    frostedWindow: false,
    getSetupState: async () => firstOpenState,
    saveDiagnostics: async () => ({ path: '/tmp/d.json' }),
    markSetupComplete: async () => ({
      ...firstOpenState,
      setupComplete: true,
      askReady: true,
      gatePassed: true,
    }),
    ensureRuntime: async () => ({ ok: true as const }),
    onRuntimeProgress: () => () => undefined,
    openExternalHttps: async () => undefined,
    pullModels: async () => ({ ok: true as const }),
    getUninstallPreview: async () => ({
      platform: 'darwin' as const,
      defaults: {
        removeData: false,
        removeApplication: false,
        removeLlmModels: false,
        removeOllama: false,
      },
    }),
    runUninstall: async () => ({ steps: [], allSelectedOk: true }),
    setPreferredColorScheme: async () => ({ ok: true as const }),
    ...overrides,
  };
};

const stubHealth = (body: Record<string, unknown>): void => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      ok: true,
      json: async () => body,
    }),
  );
};

describe('isReturningSetupPlayer / shouldAutoResumeSetup', () => {
  it('is false for a brand-new install screen', () => {
    expect(isReturningSetupPlayer(firstOpenState)).toBe(false);
    expect(shouldAutoResumeSetup(firstOpenState)).toBe(false);
  });

  it('is true when setup already finished or tools are present', () => {
    expect(isReturningSetupPlayer({ ...firstOpenState, setupComplete: true })).toBe(true);
    expect(isReturningSetupPlayer({ ...firstOpenState, ollamaPath: '/usr/bin/ollama' })).toBe(true);
    expect(isReturningSetupPlayer({ ...firstOpenState, runtimeBusy: true })).toBe(true);
    expect(shouldAutoResumeSetup({ ...firstOpenState, askReady: true, setupComplete: true })).toBe(
      true,
    );
  });
});

describe('SetupPanel', () => {
  it('keeps the Install form visible and overlays the loader while runtime is busy', async () => {
    desktopStub({
      getSetupState: async () => ({
        ...firstOpenState,
        ollamaPath: '/usr/bin/ollama',
        runtimeBusy: true,
      }),
    });
    stubHealth({
      components: { retrieval_loading: true, reranker: false },
      warmStage: 'finding_rules',
    });
    render(<SetupPanel />, 'en');
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(en.activity.finding_rules);
    });
    expect(screen.getByRole('status')).toHaveTextContent(en.activity.starting_assistant);
    expect(screen.getByRole('heading', { name: en.setup.title })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: en.setup.runtime.primaryAction }),
    ).toBeInTheDocument();
  });

  it('hides the overlay and keeps the form when Install fails', async () => {
    let progressHandler: ((event: { stage: string; code?: string }) => void) | null = null;
    desktopStub({
      getSetupState: async () => firstOpenState,
      ensureRuntime: async () => {
        progressHandler?.({ stage: 'error', code: 'pull_failed' });
        throw new Error('Model pull failed');
      },
      onRuntimeProgress: (handler) => {
        progressHandler = handler as (event: { stage: string; code?: string }) => void;
        return () => undefined;
      },
    });
    stubHealth({
      components: { retrieval_loading: false, reranker: false },
    });
    render(<SetupPanel />, 'en');
    await screen.findByRole('heading', { name: en.setup.title });
    await userEvent.click(screen.getByRole('button', { name: en.setup.runtime.primaryAction }));
    expect(await screen.findByText(en.setup.runtime.error.pull_failed)).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: en.setup.title })).toBeInTheDocument();
  });

  it('leaves for the app once Ask-ready and catch-up finished', async () => {
    const markSetupComplete = vi.fn(async () => ({
      ...firstOpenState,
      setupComplete: true,
      askReady: true,
      gatePassed: true,
    }));
    desktopStub({
      getSetupState: async () => ({
        ...firstOpenState,
        setupComplete: true,
        askReady: true,
        gatePassed: true,
      }),
      markSetupComplete,
    });
    stubHealth({
      components: {
        retrieval_loading: false,
        reranker: true,
        library_catch_up: false,
      },
    });
    render(<SetupPanel />, 'en');
    await waitFor(() => {
      expect(markSetupComplete).toHaveBeenCalled();
    });
    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith('/en/add-game');
    });
  });

  it('does not leave while library catch-up is still running', async () => {
    const markSetupComplete = vi.fn(async () => ({
      ...firstOpenState,
      setupComplete: true,
      askReady: true,
      gatePassed: true,
    }));
    desktopStub({
      getSetupState: async () => ({
        ...firstOpenState,
        setupComplete: true,
        askReady: true,
        gatePassed: true,
      }),
      markSetupComplete,
    });
    stubHealth({
      components: {
        retrieval_loading: false,
        reranker: true,
        library_catch_up: true,
      },
      libraryCatchUpCurrent: 1,
      libraryCatchUpTotal: 4,
    });
    render(<SetupPanel />, 'en');
    await waitFor(() => {
      expect(screen.getByRole('progressbar')).toHaveTextContent(en.activity.preparing_library);
    });
    expect(screen.getByRole('heading', { name: en.setup.title })).toBeInTheDocument();
    expect(markSetupComplete).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
  });
});
