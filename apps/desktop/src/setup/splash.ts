import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const SPLASH_ACTIVITY_CODES = [
  'checking_computer',
  'starting_assistant',
  'teaching_answers',
  'finding_rules',
  'preparing_search',
  'reading_layout',
  'preparing_library',
] as const;

export type SplashActivityCode = (typeof SPLASH_ACTIVITY_CODES)[number];

export interface StartupCopy {
  title: string;
  body: string;
}

export type StartupCopyVariant = 'firstRun' | 'returning';

export interface SplashHtmlOptions {
  copy: StartupCopy;
  dark: boolean;
  locale: 'en' | 'pl';
  /** macOS hiddenInset — leave room for traffic lights. */
  insetTitleBar?: boolean;
  /** Electron frosted window — page wash must stay translucent. */
  frosted?: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object';
}

export function startupCopyFromCatalogue(
  catalogue: unknown,
  variant: StartupCopyVariant,
): StartupCopy | null {
  if (!isRecord(catalogue)) {
    return null;
  }
  const startup = catalogue.startup;
  if (!isRecord(startup)) {
    return null;
  }
  const titleKey = variant === 'firstRun' ? 'initializingTitle' : 'bootingTitle';
  const bodyKey = variant === 'firstRun' ? 'loadingBodyFirstRun' : 'loadingBodyReturning';
  const title = startup[titleKey];
  const body = startup[bodyKey];
  if (typeof title !== 'string' || typeof body !== 'string') {
    return null;
  }
  if (title.length === 0 || body.length === 0) {
    return null;
  }
  return { title, body };
}

export function activityLineFromCatalogue(catalogue: unknown, code: string): string | null {
  if (!isRecord(catalogue)) {
    return null;
  }
  const activity = catalogue.activity;
  if (!isRecord(activity)) {
    return null;
  }
  const line = activity[code];
  if (typeof line !== 'string' || line.length === 0) {
    return null;
  }
  return line;
}

export function activityDetailFromCatalogue(catalogue: unknown, code: string): string | null {
  return activityLineFromCatalogue(catalogue, `${code}Detail`);
}

export function readStartupCopy(
  localesDir: string,
  locale: 'en' | 'pl',
  variant: StartupCopyVariant,
): StartupCopy {
  const raw = readFileSync(join(localesDir, locale, 'common.json'), 'utf8');
  const copy = startupCopyFromCatalogue(JSON.parse(raw) as unknown, variant);
  if (copy === null) {
    throw new Error(`Missing startup copy (${variant}) in ${locale} catalogue`);
  }
  return copy;
}

export function readActivityLine(localesDir: string, locale: 'en' | 'pl', code: string): string {
  const raw = readFileSync(join(localesDir, locale, 'common.json'), 'utf8');
  const line = activityLineFromCatalogue(JSON.parse(raw) as unknown, code);
  if (line === null) {
    throw new Error(`Missing activity.${code} in ${locale} catalogue`);
  }
  return line;
}

export function readActivityDetail(
  localesDir: string,
  locale: 'en' | 'pl',
  code: string,
): string | null {
  const raw = readFileSync(join(localesDir, locale, 'common.json'), 'utf8');
  return activityDetailFromCatalogue(JSON.parse(raw) as unknown, code);
}

export function findingRulesTipFromCatalogue(catalogue: unknown, tipIndex: number): string | null {
  if (!isRecord(catalogue)) {
    return null;
  }
  const activity = catalogue.activity;
  if (!isRecord(activity)) {
    return null;
  }
  const tips = activity.findingRulesTips;
  if (!isRecord(tips)) {
    return null;
  }
  const key = `tip${tipIndex + 1}`;
  const line = tips[key];
  if (typeof line !== 'string' || line.length === 0) {
    return null;
  }
  return line;
}

export function readFindingRulesTip(
  localesDir: string,
  locale: 'en' | 'pl',
  tipIndex: number,
): string {
  const raw = readFileSync(join(localesDir, locale, 'common.json'), 'utf8');
  const line = findingRulesTipFromCatalogue(JSON.parse(raw) as unknown, tipIndex);
  if (line === null) {
    throw new Error(`Missing activity.findingRulesTips.tip${tipIndex + 1} in ${locale} catalogue`);
  }
  return line;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

const RING_RADIUS = 36;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function splashSetActivityScript(
  title: string,
  body: string,
  percent: number | null = null,
): string {
  return `(() => {
    const titleEl = document.getElementById('activity-title');
    const bodyEl = document.getElementById('activity-body');
    const percentEl = document.getElementById('mark-percent');
    const outer = document.getElementById('mark-outer');
    const inner = document.getElementById('mark-inner');
    const main = document.querySelector('main');
    if (titleEl) titleEl.textContent = ${JSON.stringify(title)};
    if (bodyEl) bodyEl.textContent = ${JSON.stringify(body)};
    const percent = ${JSON.stringify(percent)};
    const circumference = ${JSON.stringify(RING_CIRCUMFERENCE)};
    if (percentEl) {
      if (typeof percent === 'number' && Number.isFinite(percent)) {
        percentEl.textContent = Math.round(percent) + '%';
        percentEl.hidden = false;
      } else {
        percentEl.textContent = '';
        percentEl.hidden = true;
      }
    }
    if (outer) {
      if (typeof percent === 'number' && Number.isFinite(percent)) {
        outer.classList.remove('outer');
        outer.classList.add('outer-determinate');
        outer.style.strokeDasharray = String(circumference);
        outer.style.strokeDashoffset = String(circumference * (1 - Math.min(100, Math.max(0, percent)) / 100));
        if (inner) inner.hidden = true;
        if (main) {
          main.setAttribute('role', 'progressbar');
          main.setAttribute('aria-valuemin', '0');
          main.setAttribute('aria-valuemax', '100');
          main.setAttribute('aria-valuenow', String(Math.round(percent)));
          main.removeAttribute('aria-busy');
        }
      } else {
        outer.classList.remove('outer-determinate');
        outer.classList.add('outer');
        outer.style.strokeDasharray = '';
        outer.style.strokeDashoffset = '';
        if (inner) inner.hidden = false;
        if (main) {
          main.setAttribute('role', 'status');
          main.setAttribute('aria-busy', 'true');
          main.removeAttribute('aria-valuemin');
          main.removeAttribute('aria-valuemax');
          main.removeAttribute('aria-valuenow');
        }
      }
    }
    document.title = ${JSON.stringify(title)};
  })();`;
}

export interface SplashPageTarget {
  isDestroyed(): boolean;
  executeJavaScript(script: string): Promise<unknown>;
}

export interface ApplySplashActivityOptions {
  target: SplashPageTarget | null;
  localesDir: string;
  locale: 'en' | 'pl';
  code: SplashActivityCode;
  firstRun: boolean;
  /** Real catch-up / download percent only — shown in the ring centre. */
  percent?: number | null;
  /** 0-based tip index while finding_rules is on screen (time-rotated). */
  findingRulesTipIndex?: number | null;
}

export function applySplashActivity(options: ApplySplashActivityOptions): void {
  const {
    target,
    localesDir,
    locale,
    code,
    firstRun,
    percent = null,
    findingRulesTipIndex: tipIndex = null,
  } = options;
  if (target === null || target.isDestroyed()) {
    return;
  }
  const startup = readStartupCopy(localesDir, locale, firstRun ? 'firstRun' : 'returning');
  let title: string;
  let body: string;
  if (code === 'checking_computer') {
    title = startup.title;
    body = startup.body;
  } else {
    // Fixed shell title; live stage is the helper line.
    title = readActivityLine(localesDir, locale, 'starting_assistant');
    if (code === 'starting_assistant') {
      body = readActivityLine(localesDir, locale, 'starting_assistantDetail');
    } else if (code === 'finding_rules') {
      const index =
        typeof tipIndex === 'number' && Number.isFinite(tipIndex) && tipIndex >= 0
          ? Math.floor(tipIndex)
          : 0;
      body = readFindingRulesTip(localesDir, locale, index);
    } else {
      body = readActivityLine(localesDir, locale, code);
    }
  }
  const ringPercent =
    typeof percent === 'number' && Number.isFinite(percent) ? Math.round(percent) : null;
  void target.executeJavaScript(splashSetActivityScript(title, body, ringPercent)).catch(() => {
    /* splash may already have navigated away */
  });
}

export function buildSplashHtml(options: SplashHtmlOptions): string {
  const title = escapeHtml(options.copy.title);
  const body = escapeHtml(options.copy.body);
  const darkClass = options.dark ? ' class="dark"' : '';
  const insetPad =
    options.insetTitleBar === true
      ? ' padding-top: 2.75rem;' /* matches MAC_TITLE_INSET_PX (44px) */
      : '';
  const insetDrag =
    options.insetTitleBar === true
      ? `
    .title-drag {
      position: fixed;
      top: 0; left: 0; right: 0;
      height: 2.75rem;
      -webkit-app-region: drag;
    }
    main { -webkit-app-region: no-drag; }`
      : '';
  const dragStrip =
    options.insetTitleBar === true ? '<div class="title-drag" aria-hidden="true"></div>' : '';
  /* Same mixes as @bga/utils/frosted-wash (desktop cannot import that package). */
  const lightBg =
    options.frosted === true ? 'color-mix(in srgb, #ffffff 42%, transparent)' : '#f8f9fa';
  const darkBg =
    options.frosted === true ? 'color-mix(in srgb, #000000 50%, transparent)' : '#0a0a0c';
  /* Brand navy — matches theme primary (navy.6 / navy.5). */
  const accent = options.dark ? '#2f6fff' : '#1a56e8';
  return `<!DOCTYPE html>
<html lang="${options.locale}">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <title>${title}</title>
  <style>
    :root { color-scheme: light dark; }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      height: 100%;
      overflow: hidden;
      background: transparent;
    }
    body {
      display: flex;
      align-items: center;
      justify-content: center;${insetPad}
      font-family: system-ui, -apple-system, sans-serif;
      background: ${lightBg};
      color: #1a1b1e;
      -webkit-app-region: drag;
    }
    body.dark { background: ${darkBg}; color: #f8f9fa; }${insetDrag}
    main {
      max-width: 28rem;
      padding: 2rem;
      text-align: center;
      -webkit-app-region: no-drag;
    }
    .copy { margin-top: 1rem; }
    h1 {
      font-size: 1.125rem;
      font-weight: 600;
      line-height: 1.35;
      margin: 0 0 0.35rem;
    }
    p {
      margin: 0;
      font-size: 0.9375rem;
      font-weight: 400;
      line-height: 1.35;
      opacity: 0.72;
    }
    .mark {
      position: relative;
      width: 5.5rem;
      height: 5.5rem;
      margin: 0 auto;
    }
    .mark svg { display: block; width: 100%; height: 100%; }
    .mark-percent {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      margin: 0;
      font-size: 0.875rem;
      font-weight: 600;
      line-height: 1;
      color: ${accent};
    }
    .ring { fill: none; stroke-width: 5; stroke-linecap: round; }
    .track { stroke: ${accent}; opacity: 0.22; }
    .inner {
      stroke: ${accent};
      opacity: 0.45;
      stroke-dasharray: 28 135;
      transform-origin: 44px 44px;
      animation: orbit 1.8s linear infinite;
    }
    .outer {
      stroke: ${accent};
      stroke-dasharray: 36 90;
      transform-origin: 44px 44px;
      animation: orbit 0.85s linear infinite;
    }
    .outer-determinate {
      stroke: ${accent};
      transform-origin: 44px 44px;
      transform: rotate(-90deg);
      transition: stroke-dashoffset 240ms ease;
    }
    @keyframes orbit { to { transform: rotate(360deg); } }
  </style>
</head>
<body${darkClass}>
  ${dragStrip}
  <main role="status" aria-busy="true" aria-live="polite">
    <div class="mark">
      <svg viewBox="0 0 88 88" aria-hidden="true">
        <circle class="ring track" cx="44" cy="44" r="36"></circle>
        <circle id="mark-inner" class="ring inner" cx="44" cy="44" r="26"></circle>
        <circle id="mark-outer" class="ring outer" cx="44" cy="44" r="36"></circle>
      </svg>
      <div id="mark-percent" class="mark-percent" hidden></div>
    </div>
    <div class="copy">
      <h1 id="activity-title">${title}</h1>
      <p id="activity-body">${body}</p>
    </div>
  </main>
</body>
</html>`;
}

export function splashDataUrl(html: string): string {
  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
}
