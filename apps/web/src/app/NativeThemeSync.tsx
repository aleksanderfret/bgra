'use client';

import { isColorScheme } from '@bga/utils/color-schemes';
import { getDesktopApi } from '@bga/utils/desktop-bridge';
import { useMantineColorScheme } from '@mantine/core';
import { type FC, useEffect } from 'react';

/**
 * Keeps Electron’s native glass (vibrancy / acrylic) on the same light/dark
 * footing as the in-app theme. Without this, dark UI on a light system wash
 * looks muddy grey.
 */
export const NativeThemeSync: FC = () => {
  const { colorScheme } = useMantineColorScheme();

  useEffect(() => {
    const api = getDesktopApi();
    if (api === null) {
      return;
    }
    const preference = isColorScheme(colorScheme) ? colorScheme : 'auto';
    void api.setPreferredColorScheme(preference).catch(() => {
      /* browser / older shell — ignore */
    });
  }, [colorScheme]);

  return null;
};
