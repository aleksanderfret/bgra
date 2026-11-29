import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { isPreferredColorScheme, type PreferredColorScheme } from './window-appearance';

export const COLOR_SCHEME_PREFERENCE_FILENAME = 'color-scheme-preference';

export function colorSchemePreferencePath(userDataDir: string): string {
  return join(userDataDir, COLOR_SCHEME_PREFERENCE_FILENAME);
}

/** Last scheme the UI asked Electron to use — survives across launches for splash. */
export function readPreferredColorScheme(userDataDir: string): PreferredColorScheme {
  const path = colorSchemePreferencePath(userDataDir);
  if (!existsSync(path)) {
    return 'auto';
  }
  try {
    const raw = readFileSync(path, 'utf8').trim();
    return isPreferredColorScheme(raw) ? raw : 'auto';
  } catch {
    return 'auto';
  }
}

export function writePreferredColorScheme(userDataDir: string, scheme: PreferredColorScheme): void {
  const path = colorSchemePreferencePath(userDataDir);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${scheme}\n`, 'utf8');
}

/** Splash / vibrancy dark bit — honour saved preference, not only the OS. */
export function splashUsesDarkColors(options: {
  preference: PreferredColorScheme;
  systemDark: boolean;
}): boolean {
  if (options.preference === 'dark') {
    return true;
  }
  if (options.preference === 'light') {
    return false;
  }
  return options.systemDark;
}
