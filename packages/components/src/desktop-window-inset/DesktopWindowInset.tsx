'use client';

import { getDesktopApi } from '@bga/utils/desktop-bridge';
import { Box } from '@mantine/core';
import { type FC, type ReactNode, useLayoutEffect, useSyncExternalStore } from 'react';
import styles from './DesktopWindowInset.module.css';

export interface DesktopWindowInsetProps {
  children: ReactNode;
}

const subscribe = (): (() => void) => () => undefined;
const getMacDesktopSnapshot = (): boolean => getDesktopApi()?.platform === 'darwin';
const getServerSnapshot = (): boolean => false;

/**
 * Room under macOS traffic lights (hiddenInset). Applied via CSS variable so
 * fixed AppShell navbar and the floating stage share the same inset — outer
 * padding would leave a different wash under the lights than in the sidebar.
 */
export const MAC_TITLE_INSET_PX = 36;

const FROSTED_ATTR = 'data-bga-frosted';
const TITLEBAR_INSET_VAR = '--bga-titlebar-inset';

/**
 * Drag strip + titlebar inset token for Electron on macOS.
 * Marks frosted windows so chrome washes stay translucent.
 * No-op in the browser and on Windows/Linux.
 */
export const DesktopWindowInset: FC<DesktopWindowInsetProps> = ({ children }) => {
  const macInset = useSyncExternalStore(subscribe, getMacDesktopSnapshot, getServerSnapshot);

  // Before paint — wait overlays must see frosted tokens on the first frame.
  useLayoutEffect(() => {
    const frosted = getDesktopApi()?.frostedWindow === true;
    if (!frosted) {
      return;
    }
    document.documentElement.setAttribute(FROSTED_ATTR, '');
    return () => {
      document.documentElement.removeAttribute(FROSTED_ATTR);
    };
  }, []);

  useLayoutEffect(() => {
    if (!macInset) {
      return;
    }
    document.documentElement.style.setProperty(TITLEBAR_INSET_VAR, `${MAC_TITLE_INSET_PX}px`);
    return () => {
      document.documentElement.style.removeProperty(TITLEBAR_INSET_VAR);
    };
  }, [macInset]);

  if (!macInset) {
    return children;
  }

  return (
    <Box className={styles.shell} data-bga-mac-inset="">
      <div className={styles.dragRegion} style={{ height: MAC_TITLE_INSET_PX }} aria-hidden />
      <div className={styles.content}>{children}</div>
    </Box>
  );
};
