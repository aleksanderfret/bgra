import { describe, expect, it } from 'vitest';
import {
  argvHasUninstallFlag,
  desktopLocale,
  gatePassed,
  initialAppPath,
  isAllowedWhenGated,
  liveProbeOk,
  nextSplashStageHold,
  packagingUvRelativePath,
  parseHealthProbe,
  probeShellReady,
  resolveUiLocale,
  SPLASH_STAGE_MIN_HOLD_MS,
  shellReady,
  splashActivityFromProbe,
  splashCatchUpPercentFromProbe,
} from './gate';

const readyProbe = {
  ollama: true,
  reranker: true,
  retrievalLoading: false,
  layoutIngest: false,
  libraryCatchUp: false,
  libraryCatchUpCurrent: null as number | null,
  libraryCatchUpTotal: null as number | null,
  warmStage: null as 'starting_assistant' | 'teaching_answers' | 'finding_rules' | null,
  missingModels: [] as string[],
  llm: 'chat',
  embedding: 'embed',
};

describe('parseHealthProbe', () => {
  it('reads the camelCase health contract', () => {
    const probe = parseHealthProbe({
      components: {
        ollama: true,
        reranker: false,
        retrievalLoading: true,
      },
      models: { llm: 'a', embedding: 'b' },
      missingModels: ['a'],
      warmStage: 'teaching_answers',
    });
    expect(probe).toEqual({
      ollama: true,
      reranker: false,
      retrievalLoading: true,
      layoutIngest: false,
      libraryCatchUp: false,
      libraryCatchUpCurrent: null,
      libraryCatchUpTotal: null,
      warmStage: 'teaching_answers',
      missingModels: ['a'],
      llm: 'a',
      embedding: 'b',
    });
  });

  it('returns null for a malformed payload', () => {
    expect(parseHealthProbe({})).toBeNull();
    expect(parseHealthProbe(null)).toBeNull();
  });
});

describe('liveProbeOk / gatePassed / shellReady', () => {
  it('requires ollama, models, reranker, and settled loading', () => {
    expect(liveProbeOk(readyProbe)).toBe(true);
    expect(liveProbeOk({ ...readyProbe, ollama: false })).toBe(false);
    expect(liveProbeOk({ ...readyProbe, missingModels: ['x'] })).toBe(false);
    expect(liveProbeOk({ ...readyProbe, reranker: false })).toBe(false);
    expect(liveProbeOk({ ...readyProbe, retrievalLoading: true })).toBe(false);
  });

  it('needs the flag and a live probe', () => {
    expect(gatePassed({ setupCompleteFlag: true, probe: readyProbe })).toBe(true);
    expect(gatePassed({ setupCompleteFlag: false, probe: readyProbe })).toBe(false);
    expect(gatePassed({ setupCompleteFlag: true, probe: { ...readyProbe, reranker: false } })).toBe(
      false,
    );
  });

  it('treats Ask-ready during library catch-up as not shell-ready', () => {
    const catchingUp = {
      ...readyProbe,
      libraryCatchUp: true,
      libraryCatchUpCurrent: 1,
      libraryCatchUpTotal: 4,
    };
    expect(liveProbeOk(catchingUp)).toBe(true);
    expect(probeShellReady(catchingUp)).toBe(false);
    expect(gatePassed({ setupCompleteFlag: true, probe: catchingUp })).toBe(true);
    expect(shellReady({ setupCompleteFlag: true, probe: catchingUp })).toBe(false);
    expect(shellReady({ setupCompleteFlag: true, probe: readyProbe })).toBe(true);
    expect(shellReady({ setupCompleteFlag: false, probe: readyProbe })).toBe(false);
  });
});

describe('nextSplashStageHold', () => {
  it('keeps the first stage for the minimum hold before switching', () => {
    const first = nextSplashStageHold({
      state: { displayed: null, displayedAtMs: 0 },
      incoming: 'starting_assistant',
      nowMs: 1_000,
    });
    expect(first.show).toBe('starting_assistant');

    const held = nextSplashStageHold({
      state: first.state,
      incoming: 'teaching_answers',
      nowMs: 1_000 + SPLASH_STAGE_MIN_HOLD_MS - 1,
    });
    expect(held.show).toBe('starting_assistant');

    const skippedFlash = nextSplashStageHold({
      state: held.state,
      incoming: 'finding_rules',
      nowMs: 1_000 + SPLASH_STAGE_MIN_HOLD_MS - 1,
    });
    expect(skippedFlash.show).toBe('starting_assistant');

    const advanced = nextSplashStageHold({
      state: skippedFlash.state,
      incoming: 'finding_rules',
      nowMs: 1_000 + SPLASH_STAGE_MIN_HOLD_MS,
    });
    expect(advanced.show).toBe('finding_rules');
  });
});

describe('splashActivityFromProbe', () => {
  it('prefers warmStage over a generic search wait', () => {
    expect(
      splashActivityFromProbe({
        ...readyProbe,
        retrievalLoading: true,
        warmStage: 'finding_rules',
      }),
    ).toBe('finding_rules');
    expect(splashActivityFromProbe({ ...readyProbe, retrievalLoading: true })).toBe(
      'starting_assistant',
    );
    expect(splashActivityFromProbe(readyProbe)).toBeNull();
  });

  it('maps layout and library catch-up after warm stages clear', () => {
    expect(
      splashActivityFromProbe({
        ...readyProbe,
        layoutIngest: true,
        libraryCatchUp: true,
      }),
    ).toBe('reading_layout');
    expect(
      splashActivityFromProbe({
        ...readyProbe,
        libraryCatchUp: true,
        libraryCatchUpCurrent: 1,
        libraryCatchUpTotal: 4,
      }),
    ).toBe('preparing_library');
  });
});

describe('splashCatchUpPercentFromProbe', () => {
  it('returns a percent only when catch-up has a game total', () => {
    expect(
      splashCatchUpPercentFromProbe({
        ...readyProbe,
        libraryCatchUp: true,
        libraryCatchUpCurrent: 1,
        libraryCatchUpTotal: 4,
      }),
    ).toBe(25);
    expect(
      splashCatchUpPercentFromProbe({
        ...readyProbe,
        libraryCatchUp: true,
        libraryCatchUpCurrent: 0,
        libraryCatchUpTotal: 0,
      }),
    ).toBeNull();
    expect(splashCatchUpPercentFromProbe(readyProbe)).toBeNull();
  });
});

describe('desktopLocale / resolveUiLocale / initialAppPath', () => {
  it('maps Polish locales and defaults to English', () => {
    expect(desktopLocale('pl')).toBe('pl');
    expect(desktopLocale('pl-PL')).toBe('pl');
    expect(desktopLocale('en-US')).toBe('en');
    expect(desktopLocale('de')).toBe('en');
  });

  it('prefers a saved UI locale over the OS language', () => {
    expect(resolveUiLocale({ appLocale: 'pl-PL', savedLocale: 'en' })).toBe('en');
    expect(resolveUiLocale({ appLocale: 'en-US', savedLocale: 'pl' })).toBe('pl');
    expect(resolveUiLocale({ appLocale: 'pl-PL', savedLocale: null })).toBe('pl');
    expect(resolveUiLocale({ appLocale: 'de', savedLocale: 'de' })).toBe('en');
  });

  it('sends gated launches to init or add-game', () => {
    expect(initialAppPath({ locale: 'en', gatePassed: false })).toBe('/en/init');
    expect(initialAppPath({ locale: 'pl', gatePassed: true })).toBe('/pl/add-game');
  });

  it('sends uninstall mode to the uninstall route even when gated', () => {
    expect(initialAppPath({ locale: 'en', gatePassed: false, uninstallMode: true })).toBe(
      '/en/uninstall',
    );
  });
});

describe('argvHasUninstallFlag / isAllowedWhenGated', () => {
  it('detects the uninstall CLI flag', () => {
    expect(argvHasUninstallFlag(['electron', '.'])).toBe(false);
    expect(argvHasUninstallFlag(['electron', '.', '--bga-uninstall'])).toBe(true);
  });

  it('allows init, settings, and uninstall under the gate with path boundaries', () => {
    expect(isAllowedWhenGated('http://127.0.0.1:3000/en/init', 'en')).toBe(true);
    expect(isAllowedWhenGated('http://127.0.0.1:3000/en/settings', 'en')).toBe(true);
    expect(isAllowedWhenGated('http://127.0.0.1:3000/en/uninstall', 'en')).toBe(true);
    expect(isAllowedWhenGated('http://127.0.0.1:3000/en/uninstall?x=1', 'en')).toBe(true);
    expect(isAllowedWhenGated('http://127.0.0.1:3000/en', 'en')).toBe(false);
    expect(isAllowedWhenGated('http://127.0.0.1:3000/pl/uninstall', 'en')).toBe(false);
    expect(isAllowedWhenGated('http://127.0.0.1:3000/en/uninstall-evil', 'en')).toBe(false);
    expect(isAllowedWhenGated('http://127.0.0.1:3000/en/init-extra', 'en')).toBe(false);
  });
});

describe('packagingUvRelativePath', () => {
  it('matches electron-builder resources/bin layout', () => {
    expect(packagingUvRelativePath('darwin')).toBe('bin/BGAUv.app/Contents/MacOS/uv');
    expect(packagingUvRelativePath('win32')).toBe('bin/uv.exe');
  });
});
