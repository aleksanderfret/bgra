export type DesktopLaunchAction =
  | { type: 'startBackend'; skipRetrievalWarm: boolean }
  | { type: 'loadAppPage' }
  | { type: 'ensureRuntime' };

export interface DesktopLaunchOptions {
  returningPlayer: boolean;
}

export const desktopLaunchActions = (
  options: DesktopLaunchOptions,
): readonly DesktopLaunchAction[] => {
  if (options.returningPlayer) {
    return [
      { type: 'startBackend', skipRetrievalWarm: false },
      { type: 'ensureRuntime' },
      { type: 'loadAppPage' },
    ];
  }

  return [{ type: 'startBackend', skipRetrievalWarm: true }, { type: 'loadAppPage' }];
};
