import { describe, expect, it } from 'vitest';
import { FROSTED_PAGE_WASH, FROSTED_STAGE_WASH } from './wash';

describe('frosted wash tokens', () => {
  it('uses one moderate tint and a clear stage so vibrancy stays visible', () => {
    expect(FROSTED_PAGE_WASH.dark).toBe('color-mix(in srgb, #000000 50%, transparent)');
    expect(FROSTED_PAGE_WASH.light).toBe('color-mix(in srgb, #ffffff 42%, transparent)');
    expect(FROSTED_STAGE_WASH.dark).toBe('transparent');
    expect(FROSTED_STAGE_WASH.light).toBe('transparent');
  });
});
