import type { SplashActivityCode } from './splash';

export type HealthProbe = {
  ollama: boolean;
  reranker: boolean;
  retrievalLoading: boolean;
  layoutIngest: boolean;
  libraryCatchUp: boolean;
  libraryCatchUpCurrent: number | null;
  libraryCatchUpTotal: number | null;
  warmStage: 'starting_assistant' | 'teaching_answers' | 'finding_rules' | null;
  missingModels: string[];
  llm: string;
  embedding: string;
};

export function parseHealthProbe(payload: unknown): HealthProbe | null {
  if (payload === null || typeof payload !== 'object') {
    return null;
  }
  const root = payload as Record<string, unknown>;
  const components = root.components;
  const models = root.models;
  const missingRaw = root.missingModels;
  if (components === null || typeof components !== 'object') {
    return null;
  }
  if (models === null || typeof models !== 'object') {
    return null;
  }
  if (!Array.isArray(missingRaw)) {
    return null;
  }
  const comps = components as Record<string, unknown>;
  const mods = models as Record<string, unknown>;
  if (typeof comps.ollama !== 'boolean' || typeof comps.reranker !== 'boolean') {
    return null;
  }
  let retrievalLoading: boolean | null = null;
  if (typeof comps.retrievalLoading === 'boolean') {
    retrievalLoading = comps.retrievalLoading;
  } else if (typeof comps.retrieval_loading === 'boolean') {
    retrievalLoading = comps.retrieval_loading;
  }
  if (retrievalLoading === null) {
    return null;
  }
  let layoutIngest = false;
  if (typeof comps.layoutIngest === 'boolean') {
    layoutIngest = comps.layoutIngest;
  } else if (typeof comps.layout_ingest === 'boolean') {
    layoutIngest = comps.layout_ingest;
  }
  if (typeof mods.llm !== 'string' || typeof mods.embedding !== 'string') {
    return null;
  }
  const missingModels = missingRaw.filter((item): item is string => typeof item === 'string');
  if (missingModels.length !== missingRaw.length) {
    return null;
  }
  let warmStage: HealthProbe['warmStage'] = null;
  const warmRaw = root.warmStage ?? root.warm_stage;
  if (
    warmRaw === 'starting_assistant' ||
    warmRaw === 'teaching_answers' ||
    warmRaw === 'finding_rules'
  ) {
    warmStage = warmRaw;
  } else if (warmRaw !== null && warmRaw !== undefined) {
    return null;
  }
  let libraryCatchUp = false;
  if (typeof comps.libraryCatchUp === 'boolean') {
    libraryCatchUp = comps.libraryCatchUp;
  } else if (typeof comps.library_catch_up === 'boolean') {
    libraryCatchUp = comps.library_catch_up;
  }
  const catchUpCurrentRaw = root.libraryCatchUpCurrent ?? root.library_catch_up_current;
  const catchUpTotalRaw = root.libraryCatchUpTotal ?? root.library_catch_up_total;
  const libraryCatchUpCurrent =
    typeof catchUpCurrentRaw === 'number' &&
    Number.isFinite(catchUpCurrentRaw) &&
    catchUpCurrentRaw >= 0
      ? catchUpCurrentRaw
      : null;
  const libraryCatchUpTotal =
    typeof catchUpTotalRaw === 'number' && Number.isFinite(catchUpTotalRaw) && catchUpTotalRaw >= 0
      ? catchUpTotalRaw
      : null;
  return {
    ollama: comps.ollama,
    reranker: comps.reranker,
    retrievalLoading,
    layoutIngest,
    libraryCatchUp,
    libraryCatchUpCurrent,
    libraryCatchUpTotal,
    warmStage,
    missingModels,
    llm: mods.llm,
    embedding: mods.embedding,
  };
}

export function liveProbeOk(probe: HealthProbe): boolean {
  return (
    probe.ollama && probe.missingModels.length === 0 && probe.reranker && !probe.retrievalLoading
  );
}

/** Ask-ready and library catch-up finished — safe to leave the splash for the app. */
export function probeShellReady(probe: HealthProbe): boolean {
  return liveProbeOk(probe) && !probe.libraryCatchUp;
}

export function gatePassed(options: { setupCompleteFlag: boolean; probe: HealthProbe }): boolean {
  return options.setupCompleteFlag && liveProbeOk(options.probe);
}

/** Returning-player splash exit: setup done, Ask-ready, and catch-up finished. */
export function shellReady(options: { setupCompleteFlag: boolean; probe: HealthProbe }): boolean {
  return options.setupCompleteFlag && probeShellReady(options.probe);
}

/** Same name as `@bga/utils/locale-prefs` — desktop cannot import that package. */
export const UI_LOCALE_COOKIE_NAME = 'bga.locale';

export function desktopLocale(appLocale: string): 'en' | 'pl' {
  const lower = appLocale.toLowerCase();
  if (lower === 'pl' || lower.startsWith('pl-') || lower.startsWith('pl_')) {
    return 'pl';
  }
  return 'en';
}

/** Prefer the player's last UI choice; fall back to the OS language. */
export function resolveUiLocale(options: {
  appLocale: string;
  savedLocale: string | null | undefined;
}): 'en' | 'pl' {
  if (options.savedLocale === 'en' || options.savedLocale === 'pl') {
    return options.savedLocale;
  }
  return desktopLocale(options.appLocale);
}

export function argvHasUninstallFlag(argv: readonly string[]): boolean {
  return argv.includes('--bga-uninstall');
}

export function initialAppPath(options: {
  locale: 'en' | 'pl';
  gatePassed: boolean;
  uninstallMode?: boolean;
}): string {
  if (options.uninstallMode) {
    return `/${options.locale}/uninstall`;
  }
  return options.gatePassed ? `/${options.locale}/add-game` : `/${options.locale}/init`;
}

/** Paths the gated window may open before Ask is ready. */
export function isAllowedWhenGated(url: string, locale: 'en' | 'pl'): boolean {
  if (!/^http:\/\/127\.0\.0\.1:\d+/.test(url)) {
    return false;
  }
  const withoutOrigin = url.replace(/^http:\/\/127\.0\.0\.1:\d+/, '');
  const pathOnly = withoutOrigin.split('?')[0] ?? withoutOrigin;
  return isGatedAllowedPath(pathOnly, locale);
}

export function isGatedAllowedPath(path: string, locale: 'en' | 'pl'): boolean {
  const init = `/${locale}/init`;
  const settings = `/${locale}/settings`;
  const uninstall = `/${locale}/uninstall`;
  return (
    path === init ||
    path.startsWith(`${init}/`) ||
    path === settings ||
    path.startsWith(`${settings}/`) ||
    path === uninstall ||
    path.startsWith(`${uninstall}/`)
  );
}

export function splashActivityFromProbe(probe: HealthProbe): SplashActivityCode | null {
  if (probe.warmStage !== null) {
    return probe.warmStage;
  }
  if (probe.layoutIngest) {
    return 'reading_layout';
  }
  if (probe.libraryCatchUp) {
    return 'preparing_library';
  }
  if (probe.retrievalLoading) {
    return 'starting_assistant';
  }
  return null;
}

/** Keep each splash helper line readable; skip stages that finish in a blink. */
export const SPLASH_STAGE_MIN_HOLD_MS = 1_200;

/** After shell is ready, keep the last status up so it is not a one-frame flash. */
export const SPLASH_READY_HOLD_MS = 1_400;

export type SplashStageHoldState = {
  displayed: SplashActivityCode | null;
  displayedAtMs: number;
};

export function nextSplashStageHold(options: {
  state: SplashStageHoldState;
  incoming: SplashActivityCode;
  nowMs: number;
  minHoldMs?: number;
}): { state: SplashStageHoldState; show: SplashActivityCode } {
  const minHoldMs = options.minHoldMs ?? SPLASH_STAGE_MIN_HOLD_MS;
  const { state, incoming, nowMs } = options;
  if (state.displayed === null) {
    return {
      state: { displayed: incoming, displayedAtMs: nowMs },
      show: incoming,
    };
  }
  if (incoming === state.displayed) {
    return { state, show: state.displayed };
  }
  if (nowMs - state.displayedAtMs < minHoldMs) {
    return { state, show: state.displayed };
  }
  return {
    state: { displayed: incoming, displayedAtMs: nowMs },
    show: incoming,
  };
}

/** Same cadence as `@bga/utils` findingRulesTipIndex — desktop cannot import that package. */
export const FINDING_RULES_TIP_COUNT = 10;
export const FINDING_RULES_TIP_ROTATE_MS = 10_000;

export function findingRulesTipIndex(
  elapsedMs: number,
  tipCount: number = FINDING_RULES_TIP_COUNT,
  rotateMs: number = FINDING_RULES_TIP_ROTATE_MS,
): number {
  if (tipCount < 1) {
    return 0;
  }
  return Math.floor(Math.max(0, elapsedMs) / rotateMs) % tipCount;
}

/** Percent only while catch-up has a real game total (same rule as the React gate). */
export function splashCatchUpPercentFromProbe(probe: HealthProbe): number | null {
  if (!probe.libraryCatchUp) {
    return null;
  }
  const { libraryCatchUpCurrent: current, libraryCatchUpTotal: total } = probe;
  if (
    typeof total !== 'number' ||
    !Number.isFinite(total) ||
    total < 1 ||
    typeof current !== 'number' ||
    !Number.isFinite(current) ||
    current < 0
  ) {
    return null;
  }
  return Math.min(100, Math.max(0, Math.round((100 * current) / total)));
}

export function packagingUvRelativePath(platform: NodeJS.Platform): string {
  if (platform === 'win32') {
    return 'bin/uv.exe';
  }
  // LSUIElement app wrapper so macOS does not show a blinking "exec" Dock icon.
  return 'bin/BGAUv.app/Contents/MacOS/uv';
}
