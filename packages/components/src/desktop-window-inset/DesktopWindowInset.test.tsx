import type { BgaDesktopApi } from '@bga/utils/desktop-bridge';
import { afterEach, describe, expect, it } from 'vitest';
import { render, screen } from '../test-utils';
import { DesktopWindowInset } from './DesktopWindowInset';
import styles from './DesktopWindowInset.module.css';

const stubDesktopApi = (platform: BgaDesktopApi['platform']): BgaDesktopApi => ({
  platform,
  evalAllowed: false,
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
});

describe('DesktopWindowInset', () => {
  afterEach(() => {
    Reflect.deleteProperty(window, 'bgaDesktop');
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
    expect(document.querySelector(`.${styles.dragRegion}`)).not.toBeNull();
    expect(document.querySelector(`.${styles.content}`)).not.toBeNull();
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
  });
});
