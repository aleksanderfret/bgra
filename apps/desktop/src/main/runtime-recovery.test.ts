import { describe, expect, it } from 'vitest';
import { shouldRecoverRuntimeOnActivate } from './runtime-recovery';

describe('shouldRecoverRuntimeOnActivate', () => {
  it('recovers runtime when the app is active but Ollama is down', () => {
    expect(
      shouldRecoverRuntimeOnActivate({
        uninstallMode: false,
        backendsReady: true,
        ensureRuntimeBusy: false,
        ollamaReady: false,
      }),
    ).toBe(true);
  });

  it('skips recovery while uninstall is open', () => {
    expect(
      shouldRecoverRuntimeOnActivate({
        uninstallMode: true,
        backendsReady: true,
        ensureRuntimeBusy: false,
        ollamaReady: false,
      }),
    ).toBe(false);
  });

  it('skips recovery before the app finishes booting', () => {
    expect(
      shouldRecoverRuntimeOnActivate({
        uninstallMode: false,
        backendsReady: false,
        ensureRuntimeBusy: false,
        ollamaReady: false,
      }),
    ).toBe(false);
  });

  it('skips recovery while a runtime repair is already in progress', () => {
    expect(
      shouldRecoverRuntimeOnActivate({
        uninstallMode: false,
        backendsReady: true,
        ensureRuntimeBusy: true,
        ollamaReady: false,
      }),
    ).toBe(false);
  });

  it('skips recovery when Ollama is already reachable', () => {
    expect(
      shouldRecoverRuntimeOnActivate({
        uninstallMode: false,
        backendsReady: true,
        ensureRuntimeBusy: false,
        ollamaReady: true,
      }),
    ).toBe(false);
  });
});
