import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  colorSchemePreferencePath,
  readPreferredColorScheme,
  splashUsesDarkColors,
  writePreferredColorScheme,
} from './color-scheme-preference';

describe('color scheme preference file', () => {
  const roots: string[] = [];

  afterEach(() => {
    for (const root of roots.splice(0)) {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('defaults to auto when nothing is stored', () => {
    const root = mkdtempSync(join(tmpdir(), 'bga-scheme-'));
    roots.push(root);
    expect(readPreferredColorScheme(root)).toBe('auto');
  });

  it('round-trips a saved preference for the next splash', () => {
    const root = mkdtempSync(join(tmpdir(), 'bga-scheme-'));
    roots.push(root);
    writePreferredColorScheme(root, 'dark');
    expect(readFileSync(colorSchemePreferencePath(root), 'utf8').trim()).toBe('dark');
    expect(readPreferredColorScheme(root)).toBe('dark');
  });

  it('ignores corrupt files', () => {
    const root = mkdtempSync(join(tmpdir(), 'bga-scheme-'));
    roots.push(root);
    writeFileSync(colorSchemePreferencePath(root), 'nope\n', 'utf8');
    expect(readPreferredColorScheme(root)).toBe('auto');
  });
});

describe('splashUsesDarkColors', () => {
  it('follows an explicit preference over the OS', () => {
    expect(splashUsesDarkColors({ preference: 'dark', systemDark: false })).toBe(true);
    expect(splashUsesDarkColors({ preference: 'light', systemDark: true })).toBe(false);
  });

  it('defers to the OS when preference is auto', () => {
    expect(splashUsesDarkColors({ preference: 'auto', systemDark: true })).toBe(true);
    expect(splashUsesDarkColors({ preference: 'auto', systemDark: false })).toBe(false);
  });
});
