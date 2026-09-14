import { afterEach, describe, expect, it, vi } from 'vitest';
import { isEvalUiAllowed, mayProxyEval } from './eval-access';

describe('isEvalUiAllowed', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('allows browser development without desktop bridge', () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubGlobal('window', {});
    expect(isEvalUiAllowed()).toBe(true);
  });

  it('denies browser production without desktop bridge', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubGlobal('window', {});
    expect(isEvalUiAllowed()).toBe(false);
  });

  it('uses desktop evalAllowed and ignores NODE_ENV', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubGlobal('window', {
      bgaDesktop: {
        evalAllowed: true,
        platform: 'darwin',
      },
    });
    expect(isEvalUiAllowed()).toBe(true);
  });

  it('denies when desktop evalAllowed is false', () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubGlobal('window', {
      bgaDesktop: {
        evalAllowed: false,
        platform: 'darwin',
      },
    });
    expect(isEvalUiAllowed()).toBe(false);
  });
});

describe('mayProxyEval', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('allows development without the flag', () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('BGA_EVAL_ENABLED', '');
    expect(mayProxyEval()).toBe(true);
  });

  it('allows production when BGA_EVAL_ENABLED is set (desktop Next)', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('BGA_EVAL_ENABLED', '1');
    expect(mayProxyEval()).toBe(true);
  });

  it('denies production without the flag', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('BGA_EVAL_ENABLED', '');
    expect(mayProxyEval()).toBe(false);
  });
});
