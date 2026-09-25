import { describe, expect, it } from 'vitest';
import {
  browserWindowAdditionalArguments,
  frostedWindowOptions,
  supportsFrostedWindow,
} from './window-appearance';

describe('supportsFrostedWindow', () => {
  it('is true on macOS and Windows only', () => {
    expect(supportsFrostedWindow('darwin')).toBe(true);
    expect(supportsFrostedWindow('win32')).toBe(true);
    expect(supportsFrostedWindow('linux')).toBe(false);
  });
});

describe('frostedWindowOptions', () => {
  it('uses vibrancy on macOS', () => {
    expect(frostedWindowOptions('darwin')).toEqual({
      transparent: true,
      backgroundColor: '#00000000',
      vibrancy: 'under-window',
      visualEffectState: 'active',
    });
  });

  it('uses acrylic without transparent on Windows', () => {
    expect(frostedWindowOptions('win32')).toEqual({
      backgroundColor: '#00000000',
      backgroundMaterial: 'acrylic',
    });
  });

  it('is empty on Linux', () => {
    expect(frostedWindowOptions('linux')).toEqual({});
  });
});

describe('browserWindowAdditionalArguments', () => {
  it('passes frosted and eval flags independently', () => {
    expect(browserWindowAdditionalArguments({ evalAllowed: false, frosted: false })).toEqual([]);
    expect(browserWindowAdditionalArguments({ evalAllowed: true, frosted: false })).toEqual([
      '--bga-eval-allowed',
    ]);
    expect(browserWindowAdditionalArguments({ evalAllowed: false, frosted: true })).toEqual([
      '--bga-frosted-window',
    ]);
    expect(browserWindowAdditionalArguments({ evalAllowed: true, frosted: true })).toEqual([
      '--bga-eval-allowed',
      '--bga-frosted-window',
    ]);
  });
});
