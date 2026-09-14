import { DEFAULT_THEME, mergeMantineTheme } from '@mantine/core';
import { describe, expect, it } from 'vitest';
import { cssVariablesResolver, theme } from './theme';

describe('cssVariablesResolver', () => {
  it('exposes page, panel, chrome, and input surface colors for light and dark', () => {
    const fullTheme = mergeMantineTheme(DEFAULT_THEME, theme);
    const resolved = cssVariablesResolver(fullTheme);

    expect(resolved.light).toEqual({
      '--mantine-color-body': fullTheme.other.pageBg.light,
      '--bga-page-bg': fullTheme.other.pageBg.light,
      '--bga-panel-bg': fullTheme.other.panelBg.light,
      '--bga-chrome-bg': fullTheme.other.chromeBg.light,
      '--bga-input-bg': fullTheme.other.inputBg.light,
    });
    expect(resolved.dark).toEqual({
      '--mantine-color-body': fullTheme.other.pageBg.dark,
      '--bga-page-bg': fullTheme.other.pageBg.dark,
      '--bga-panel-bg': fullTheme.other.panelBg.dark,
      '--bga-chrome-bg': fullTheme.other.chromeBg.dark,
      '--bga-input-bg': fullTheme.other.inputBg.dark,
    });
  });
});
