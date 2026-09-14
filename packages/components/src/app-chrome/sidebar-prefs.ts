export const SIDEBAR_COLLAPSED_KEY = 'bga.sidebarCollapsed';

export const loadSidebarCollapsed = (): boolean => {
  if (typeof window === 'undefined') {
    return false;
  }
  return window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1';
};

export const saveSidebarCollapsed = (collapsed: boolean): void => {
  if (typeof window === 'undefined') {
    return;
  }
  window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, collapsed ? '1' : '0');
};
