import { DEFAULT_THEME, mergeMantineTheme } from '@mantine/core';
import { describe, expect, it } from 'vitest';
import { cssVariablesResolver, theme, themeBreakpoints } from './theme';

describe('theme breakpoints', () => {
  it('includes xxs, md at 1024px, and xxl at 1920px', () => {
    const fullTheme = mergeMantineTheme(DEFAULT_THEME, theme);

    expect(themeBreakpoints).toEqual({
      xxs: '23em',
      xs: '36em',
      sm: '48em',
      md: '64em',
      lg: '75em',
      xl: '88em',
      xxl: '120em',
    });
    expect(fullTheme.breakpoints).toEqual(themeBreakpoints);
  });
});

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
      '--bga-stage-radius': '0.875rem',
    });
    expect(resolved.light['--bga-stage-shadow']).toBe(fullTheme.shadows.md);

    expect(resolved.dark).toMatchObject({
      '--mantine-color-body': '#0a0a0c',
      '--bga-page-bg': '#0a0a0c',
      '--bga-panel-bg': '#141416',
      '--bga-chrome-bg': '#0c0c0e',
      '--bga-stage-bg': '#121214',
      '--bga-input-bg': '#1c1c20',
      '--bga-overlay-bg': '#0a0a0c',
      '--bga-stage-radius': '0.875rem',
    });
    expect(resolved.dark['--bga-stage-shadow']).toBe(fullTheme.shadows.md);
  });
});
