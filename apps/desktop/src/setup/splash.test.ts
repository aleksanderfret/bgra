import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  activityLineFromCatalogue,
  applySplashActivity,
  buildSplashHtml,
  readActivityLine,
  readStartupCopy,
  splashSetActivityScript,
  startupCopyFromCatalogue,
} from './splash';

const localesDir = join(dirname(fileURLToPath(import.meta.url)), '../../../web/src/i18n/locales');

describe('startupCopyFromCatalogue', () => {
  it('reads first-run and returning titles and bodies from the catalogue', () => {
    const catalogue = {
      startup: {
        initializingTitle: 'Initializing the app…',
        bootingTitle: 'Starting the app…',
        loadingBodyFirstRun: 'First open.',
        loadingBodyReturning: 'Checking that everything is in place.',
      },
    };
    expect(startupCopyFromCatalogue(catalogue, 'firstRun')).toEqual({
      title: 'Initializing the app…',
      body: 'First open.',
    });
    expect(startupCopyFromCatalogue(catalogue, 'returning')).toEqual({
      title: 'Starting the app…',
      body: 'Checking that everything is in place.',
    });
  });

  it('rejects a blank title', () => {
    expect(
      startupCopyFromCatalogue(
        {
          startup: {
            initializingTitle: '',
            bootingTitle: 'Starting the app…',
            loadingBodyFirstRun: 'Please wait.',
            loadingBodyReturning: 'Starting…',
          },
        },
        'firstRun',
      ),
    ).toBeNull();
  });
});

describe('readStartupCopy', () => {
  it('matches the web English and Polish catalogues', () => {
    const enWeb = JSON.parse(readFileSync(join(localesDir, 'en', 'common.json'), 'utf8')) as {
      startup: {
        initializingTitle: string;
        bootingTitle: string;
        loadingBodyFirstRun: string;
        loadingBodyReturning: string;
      };
    };
    const plWeb = JSON.parse(readFileSync(join(localesDir, 'pl', 'common.json'), 'utf8')) as {
      startup: {
        initializingTitle: string;
        bootingTitle: string;
        loadingBodyFirstRun: string;
        loadingBodyReturning: string;
      };
    };
    expect(readStartupCopy(localesDir, 'en', 'firstRun')).toEqual({
      title: enWeb.startup.initializingTitle,
      body: enWeb.startup.loadingBodyFirstRun,
    });
    expect(readStartupCopy(localesDir, 'en', 'returning')).toEqual({
      title: enWeb.startup.bootingTitle,
      body: enWeb.startup.loadingBodyReturning,
    });
    expect(readStartupCopy(localesDir, 'pl', 'returning').body).toBe(
      plWeb.startup.loadingBodyReturning,
    );
    expect(enWeb.startup.loadingBodyReturning.toLowerCase()).not.toContain('first');
    expect(plWeb.startup.loadingBodyReturning.toLowerCase()).not.toContain('pierwsz');
  });
});

describe('activityLineFromCatalogue', () => {
  it('reads an activity line from the catalogue', () => {
    expect(
      activityLineFromCatalogue(
        { activity: { starting_assistant: 'Starting the assistant…' } },
        'starting_assistant',
      ),
    ).toBe('Starting the assistant…');
  });
});

describe('readActivityLine', () => {
  it('matches the web English and Polish catalogues', () => {
    const enWeb = JSON.parse(readFileSync(join(localesDir, 'en', 'common.json'), 'utf8')) as {
      activity: { starting_assistant: string };
    };
    const plWeb = JSON.parse(readFileSync(join(localesDir, 'pl', 'common.json'), 'utf8')) as {
      activity: { starting_assistant: string };
    };
    expect(readActivityLine(localesDir, 'en', 'starting_assistant')).toBe(
      enWeb.activity.starting_assistant,
    );
    expect(readActivityLine(localesDir, 'pl', 'starting_assistant')).toBe(
      plWeb.activity.starting_assistant,
    );
  });
});

describe('buildSplashHtml', () => {
  it('escapes copy and marks the page as busy', () => {
    const html = buildSplashHtml({
      copy: { title: 'Wait <now>', body: 'A & B' },
      dark: true,
      locale: 'en',
    });
    expect(html).toContain('Wait &lt;now&gt;');
    expect(html).toContain('A &amp; B');
    expect(html).not.toContain('Wait <now>');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('id="activity-title"');
    expect(html).toContain('id="activity-body"');
    expect(html).toContain('id="mark-percent"');
    expect(html).toContain('class="dark"');
    expect(html).toContain('lang="en"');
    expect(html).toContain('@keyframes orbit');
  });

  it('adds top padding when the macOS title bar is inset', () => {
    const html = buildSplashHtml({
      copy: { title: 'Ready', body: 'Wait' },
      dark: false,
      locale: 'pl',
      insetTitleBar: true,
    });
    expect(html).toContain('padding-top: 2.75rem');
    expect(html).toContain('-webkit-app-region: drag');
    expect(html).toContain('class="title-drag"');
  });

  it('uses a translucent wash when the Electron window is frosted', () => {
    const html = buildSplashHtml({
      copy: { title: 'Ready', body: 'Wait' },
      dark: true,
      locale: 'en',
      frosted: true,
    });
    expect(html).toContain('color-mix(in srgb, #000000 50%, transparent)');
    expect(html).toContain('overflow: hidden');
    expect(html).toContain('stroke: #2f6fff');
  });

  it('uses brand navy on the light splash spinner', () => {
    const html = buildSplashHtml({
      copy: { title: 'Ready', body: 'Wait' },
      dark: false,
      locale: 'en',
    });
    expect(html).toContain('stroke: #1a56e8');
    expect(html).not.toContain('stroke: currentColor');
  });
  it('keeps the splash drag region on the body so the window can move', () => {
    const html = buildSplashHtml({
      copy: { title: 'Ready', body: 'Wait' },
      dark: true,
      locale: 'en',
      frosted: true,
    });
    expect(html).toContain('-webkit-app-region: drag');
    expect(html).toContain('-webkit-app-region: no-drag');
  });
});

describe('splashSetActivityScript', () => {
  it('escapes quotes so executeJavaScript cannot break out', () => {
    const script = splashSetActivityScript('Say "go"', "It's ready");
    expect(script).toContain('"Say \\"go\\""');
    expect(script).toContain('"It\'s ready"');
  });
});

describe('applySplashActivity', () => {
  it('writes catalogue lines onto the splash page', async () => {
    const scripts: string[] = [];
    applySplashActivity({
      target: {
        isDestroyed: () => false,
        executeJavaScript: async (script) => {
          scripts.push(script);
        },
      },
      localesDir,
      locale: 'en',
      code: 'starting_assistant',
      firstRun: false,
    });
    await Promise.resolve();
    const title = readActivityLine(localesDir, 'en', 'starting_assistant');
    const body = readActivityLine(localesDir, 'en', 'starting_assistantDetail');
    expect(scripts[0]).toContain(JSON.stringify(title));
    expect(scripts[0]).toContain(JSON.stringify(body));
  });

  it('keeps the fixed shell title and rotates finding-rules helper tips', async () => {
    const scripts: string[] = [];
    const target = {
      isDestroyed: () => false,
      executeJavaScript: async (script: string) => {
        scripts.push(script);
      },
    };
    applySplashActivity({
      target,
      localesDir,
      locale: 'en',
      code: 'finding_rules',
      firstRun: false,
      findingRulesTipIndex: 0,
    });
    applySplashActivity({
      target,
      localesDir,
      locale: 'en',
      code: 'finding_rules',
      firstRun: false,
      findingRulesTipIndex: 2,
    });
    await Promise.resolve();
    expect(scripts[0]).toContain(
      JSON.stringify(readActivityLine(localesDir, 'en', 'starting_assistant')),
    );
    const enWeb = JSON.parse(readFileSync(join(localesDir, 'en', 'common.json'), 'utf8')) as {
      activity: { findingRulesTips: { tip1: string; tip3: string } };
    };
    expect(scripts[0]).toContain(JSON.stringify(enWeb.activity.findingRulesTips.tip1));
    expect(scripts[1]).toContain(JSON.stringify(enWeb.activity.findingRulesTips.tip3));
  });

  it('puts a real percent into the ring centre script', async () => {
    const scripts: string[] = [];
    applySplashActivity({
      target: {
        isDestroyed: () => false,
        executeJavaScript: async (script) => {
          scripts.push(script);
        },
      },
      localesDir,
      locale: 'en',
      code: 'preparing_library',
      firstRun: false,
      percent: 50,
    });
    await Promise.resolve();
    expect(scripts[0]).toContain('50');
    expect(scripts[0]).toContain('mark-percent');
    expect(scripts[0]).toContain(
      JSON.stringify(readActivityLine(localesDir, 'en', 'starting_assistant')),
    );
    expect(scripts[0]).toContain(
      JSON.stringify(readActivityLine(localesDir, 'en', 'preparing_library')),
    );
  });

  it('does nothing when the page is gone', () => {
    let called = false;
    applySplashActivity({
      target: {
        isDestroyed: () => true,
        executeJavaScript: async () => {
          called = true;
        },
      },
      localesDir,
      locale: 'en',
      code: 'starting_assistant',
      firstRun: true,
    });
    expect(called).toBe(false);
  });
});
