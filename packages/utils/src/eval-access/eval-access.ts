import { getDesktopApi } from '../desktop-bridge/desktop-bridge';

/**
 * Stage 6 Evaluation UI is development-only.
 * Desktop: preload exposes `evalAllowed` from main (`!app.isPackaged`).
 * Browser: only when Next runs as development (bundler-inlined NODE_ENV).
 */
export const isEvalUiAllowed = (): boolean => {
  const desktop = getDesktopApi();
  if (desktop !== null) {
    return desktop.evalAllowed === true;
  }
  return process.env.NODE_ENV === 'development';
};

/**
 * Whether the Next→engine proxy may forward `/eval/*`.
 * Development always; unpackaged desktop sets `BGA_EVAL_ENABLED=1` on Next
 * (production NODE_ENV). Never set that flag on a public web host.
 */
export const mayProxyEval = (): boolean => {
  return process.env.NODE_ENV === 'development' || process.env.BGA_EVAL_ENABLED === '1';
};
