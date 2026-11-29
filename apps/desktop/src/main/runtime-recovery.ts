export interface RuntimeRecoveryOptions {
  uninstallMode: boolean;
  backendsReady: boolean;
  ensureRuntimeBusy: boolean;
  ollamaReady: boolean;
}

export function shouldRecoverRuntimeOnActivate(options: RuntimeRecoveryOptions): boolean {
  if (options.uninstallMode) {
    return false;
  }
  if (!options.backendsReady) {
    return false;
  }
  if (options.ensureRuntimeBusy) {
    return false;
  }
  return !options.ollamaReady;
}
