'use client';

import { MantineProvider } from '@mantine/core';
import { Notifications } from '@mantine/notifications';
import type { FC, ReactNode } from 'react';
import { NativeThemeSync } from '@/app/NativeThemeSync';
import { cssVariablesResolver, DEFAULT_COLOR_SCHEME, theme } from '@/app/theme';

export interface MantineAppProviderProps {
  children: ReactNode;
}

/**
 * Owns theme + cssVariablesResolver on the client.
 * Server layouts cannot pass functions into Client Components.
 */
export const MantineAppProvider: FC<MantineAppProviderProps> = ({ children }) => (
  <MantineProvider
    theme={theme}
    cssVariablesResolver={cssVariablesResolver}
    defaultColorScheme={DEFAULT_COLOR_SCHEME}
  >
    <NativeThemeSync />
    <Notifications />
    {children}
  </MantineProvider>
);
