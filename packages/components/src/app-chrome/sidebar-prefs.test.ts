import { beforeEach, describe, expect, it } from 'vitest';
import { loadSidebarCollapsed, SIDEBAR_COLLAPSED_KEY, saveSidebarCollapsed } from './sidebar-prefs';

describe('sidebar-prefs', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('defaults to expanded when nothing is stored', () => {
    expect(loadSidebarCollapsed()).toBe(false);
  });

  it('round-trips collapse preference', () => {
    saveSidebarCollapsed(true);
    expect(window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY)).toBe('1');
    expect(loadSidebarCollapsed()).toBe(true);

    saveSidebarCollapsed(false);
    expect(window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY)).toBe('0');
    expect(loadSidebarCollapsed()).toBe(false);
  });
});
