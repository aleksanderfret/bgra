import type { BrowserWindowConstructorOptions } from 'electron';

export type DesktopPlatform = NodeJS.Platform;

/** Matches the in-app colour scheme preference (Mantine). */
export type PreferredColorScheme = 'light' | 'dark' | 'auto';

/**
 * Map app preference → Electron `nativeTheme.themeSource`.
 * Forces macOS vibrancy / Windows chrome to follow the *app* theme, so dark UI
 * is not washed by a light system glass (and the reverse).
 */
export function nativeThemeSourceForPreference(
  preference: PreferredColorScheme,
): 'system' | 'light' | 'dark' {
  if (preference === 'auto') {
    return 'system';
  }
  return preference;
}

export function isPreferredColorScheme(value: unknown): value is PreferredColorScheme {
  return value === 'light' || value === 'dark' || value === 'auto';
}

/** Frosted glass behind the UI — macOS vibrancy or Windows system material. */
export function supportsFrostedWindow(platform: DesktopPlatform): boolean {
  return platform === 'darwin' || platform === 'win32';
}

/**
 * BrowserWindow options so the desktop can show through a blurred layer.
 * Linux stays opaque (no reliable system blur API in Electron).
 */
export function frostedWindowOptions(
  platform: DesktopPlatform,
): Pick<
  BrowserWindowConstructorOptions,
  'transparent' | 'backgroundColor' | 'vibrancy' | 'visualEffectState' | 'backgroundMaterial'
> {
  if (platform === 'darwin') {
    return {
      transparent: true,
      backgroundColor: '#00000000',
      /* Blurs the desktop behind the window — same family as Terminal’s glass. */
      vibrancy: 'under-window',
      visualEffectState: 'active',
    };
  }

  if (platform === 'win32') {
    // Do not set `transparent: true` — it disables backgroundMaterial on Windows.
    return {
      backgroundColor: '#00000000',
      backgroundMaterial: 'acrylic',
    };
  }

  return {};
}

export function browserWindowAdditionalArguments(options: {
  evalAllowed: boolean;
  frosted: boolean;
}): string[] {
  const args: string[] = [];
  if (options.evalAllowed) {
    args.push('--bga-eval-allowed');
  }
  if (options.frosted) {
    args.push('--bga-frosted-window');
  }
  return args;
}
