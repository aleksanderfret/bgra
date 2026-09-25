import { DEFAULT_THEME, mergeMantineTheme } from '@mantine/core';
import { describe, expect, it } from 'vitest';
import { cssVariablesResolver, theme } from './theme';

describe('cssVariablesResolver', () => {
  it('exposes soft-minimal surface tokens for light and dark', () => {
    const fullTheme = mergeMantineTheme(DEFAULT_THEME, theme);
    const resolved = cssVariablesResolver(fullTheme);

    expect(fullTheme.colors.navy?.[6]).toBe('#1a56e8');
    expect(fullTheme.colors.navy?.[5]).toBe('#2f6fff');
    expect(fullTheme.primaryShade).toEqual({ light: 6, dark: 5 });
    expect(fullTheme.defaultRadius).toBe('lg');

    expect(resolved.light).toMatchObject({
      '--mantine-color-body': '#f6f7f9',
      '--bga-page-bg': '#f6f7f9',
      '--bga-panel-bg': '#ffffff',
      '--bga-chrome-bg': '#ffffff',
      '--bga-stage-bg': '#fbfbfc',
      '--bga-input-bg': '#eef0f3',
      '--bga-overlay-bg': '#f6f7f9',
      '--bga-stage-radius': '1.75rem',
    });
    expect(resolved.light['--bga-stage-shadow']).toBe(fullTheme.shadows.md);

    expect(resolved.dark).toMatchObject({
      '--mantine-color-body': '#111113',
      '--bga-page-bg': '#111113',
      '--bga-panel-bg': '#1c1c1f',
      '--bga-chrome-bg': '#161618',
      '--bga-stage-bg': '#1c1c1f',
      '--bga-input-bg': '#262629',
      '--bga-overlay-bg': '#111113',
      '--bga-stage-radius': '1.75rem',
    });
    expect(resolved.dark['--bga-stage-shadow']).toBe(fullTheme.shadows.md);
  });
});
