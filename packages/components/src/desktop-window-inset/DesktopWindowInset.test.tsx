import type { BgaDesktopApi } from '@bga/utils/desktop-bridge';
import { afterEach, describe, expect, it } from 'vitest';
import { render, screen } from '../test-utils';
import { DesktopWindowInset } from './DesktopWindowInset';
import styles from './DesktopWindowInset.module.css';

const stubDesktopApi = (
  platform: BgaDesktopApi['platform'],
  frostedWindow = false,
): BgaDesktopApi => ({
  platform,
  evalAllowed: false,
  frostedWindow,
  getSetupState: () => new Promise(() => undefined),
  saveDiagnostics: async () => ({ path: '/tmp/d.json' }),
  markSetupComplete: async () => {
    throw new Error('unused');
  },
  ensureRuntime: async () => ({ ok: true as const }),
  onRuntimeProgress: () => () => undefined,
  openExternalHttps: async () => undefined,
  pullModels: async () => ({ ok: true as const }),
  getUninstallPreview: async () => ({
    platform,
    defaults: {
      removeData: false,
      removeApplication: false,
      removeLlmModels: false,
      removeOllama: false,
    },
  }),
  runUninstall: async () => ({ steps: [], allSelectedOk: true }),
  setPreferredColorScheme: async () => ({ ok: true as const }),
});

describe('DesktopWindowInset', () => {
  afterEach(() => {
    Reflect.deleteProperty(window, 'bgaDesktop');
    document.documentElement.removeAttribute('data-bga-frosted');
    document.documentElement.style.removeProperty('--bga-titlebar-inset');
  });

  it('renders children without an inset outside Electron', () => {
    render(
      <DesktopWindowInset>
        <p>content</p>
      </DesktopWindowInset>,
      'en',
    );
    expect(screen.getByText('content')).toBeInTheDocument();
    expect(document.querySelector(`.${styles.dragRegion}`)).toBeNull();
    expect(document.documentElement.hasAttribute('data-bga-frosted')).toBe(false);
  });

  it('adds a macOS drag strip in the Electron shell so a focused window can move', () => {
    window.bgaDesktop = stubDesktopApi('darwin');
    render(
      <DesktopWindowInset>
        <p>content</p>
      </DesktopWindowInset>,
      'en',
    );
    expect(screen.getByText('content')).toBeInTheDocument();
    const drag = document.querySelector(`.${styles.dragRegion}`);
    expect(drag).not.toBeNull();
    expect(document.querySelector(`.${styles.content}`)).not.toBeNull();
    expect(document.querySelector(`.${styles.shell}`)).not.toBeNull();
    expect(document.documentElement.style.getPropertyValue('--bga-titlebar-inset')).toBe('44px');
  });

  it('marks the document when the Electron window is frosted', () => {
    window.bgaDesktop = stubDesktopApi('darwin', true);
    render(
      <DesktopWindowInset>
        <p>content</p>
      </DesktopWindowInset>,
      'en',
    );
    expect(document.documentElement.hasAttribute('data-bga-frosted')).toBe(true);
  });

  it('skips the drag strip on Windows Electron', () => {
    window.bgaDesktop = stubDesktopApi('win32');
    render(
      <DesktopWindowInset>
        <p>content</p>
      </DesktopWindowInset>,
      'en',
    );
    expect(document.querySelector(`.${styles.dragRegion}`)).toBeNull();
    expect(document.documentElement.style.getPropertyValue('--bga-titlebar-inset')).toBe('');
  });
});
