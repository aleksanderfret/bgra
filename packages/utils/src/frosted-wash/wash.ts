/**
 * Shared frosted Electron washes. Splash HTML and DesktopWindowInset CSS must
 * use the same mixes — loaders and chrome share one look.
 *
 * Terminal stays dark AND shows the desktop because opacity lives inside the
 * system material. A heavy CSS black (e.g. 75%) paints over vibrancy and kills
 * that. Keep one moderate tint; stage stays transparent so layers do not stack.
 */
export const FROSTED_PAGE_WASH = {
  light: 'color-mix(in srgb, #ffffff 42%, transparent)',
  dark: 'color-mix(in srgb, #000000 50%, transparent)',
} as const;

/** Frosted stage is clear — body wash is the only tint (Terminal-style). */
export const FROSTED_STAGE_WASH = {
  light: 'transparent',
  dark: 'transparent',
} as const;

export const FROSTED_PANEL_WASH = {
  light: 'color-mix(in srgb, #ffffff 70%, transparent)',
  dark: 'color-mix(in srgb, #000000 40%, transparent)',
} as const;

export const FROSTED_INPUT_WASH = {
  light: 'color-mix(in srgb, #ffffff 60%, transparent)',
  dark: 'color-mix(in srgb, #000000 35%, transparent)',
} as const;
