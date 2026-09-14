import { describe, expect, it } from 'vitest';
import { activeViewFromPathname, isAppView, pathForView } from './app-views';

describe('app-views', () => {
  it('builds a locale-scoped path for a primary view', () => {
    expect(pathForView('en', 'learn')).toBe('/en/learn');
    expect(pathForView('pl', 'check-rule')).toBe('/pl/check-rule');
  });

  it('recognises primary view ids', () => {
    expect(isAppView('learn')).toBe(true);
    expect(isAppView('eval')).toBe(false);
  });

  it('highlights the matching primary view from the pathname', () => {
    expect(activeViewFromPathname('/en/check-rule')).toBe('check-rule');
    expect(activeViewFromPathname('/pl/add-game')).toBe('add-game');
    expect(activeViewFromPathname('/en')).toBe('check-rule');
  });

  it('does not highlight a primary view on eval', () => {
    expect(activeViewFromPathname('/en/eval')).toBeNull();
  });
});
