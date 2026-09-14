export type AppView = 'learn' | 'check-rule' | 'add-game' | 'settings';

export const APP_VIEWS: readonly AppView[] = ['learn', 'check-rule', 'add-game', 'settings'];

export const isAppView = (value: string): value is AppView =>
  APP_VIEWS.some((view) => view === value);

export const pathForView = (locale: string, view: AppView): string => `/${locale}/${view}`;

/** Primary nav highlight; `/eval` and unknown sections return null. */
export const activeViewFromPathname = (pathname: string): AppView | null => {
  const segments = pathname.split('/').filter(Boolean);
  const section = segments[1];
  if (section === undefined) {
    return 'check-rule';
  }
  if (isAppView(section)) {
    return section;
  }
  return null;
};
