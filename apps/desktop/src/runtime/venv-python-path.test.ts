import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveVenvPythonHome, venvSitePackages, withVenvPythonPath } from './venv-python-path';

describe('venvSitePackages', () => {
  it('resolves lib/python*/site-packages under a venv', () => {
    const root = mkdtempSync(join(tmpdir(), 'bga-venv-'));
    try {
      const site = join(root, 'lib', 'python3.14', 'site-packages');
      mkdirSync(site, { recursive: true });
      expect(venvSitePackages(root)).toBe(site);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('returns null when the tree is missing', () => {
    const root = mkdtempSync(join(tmpdir(), 'bga-venv-empty-'));
    try {
      writeFileSync(join(root, 'marker'), 'x');
      expect(venvSitePackages(root)).toBeNull();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('resolveVenvPythonHome', () => {
  it('follows bin/python to the base interpreter prefix', () => {
    const root = mkdtempSync(join(tmpdir(), 'bga-venv-home-'));
    try {
      const base = join(root, 'cpython', 'bin');
      mkdirSync(base, { recursive: true });
      const realPython = join(base, 'python3.14');
      writeFileSync(realPython, '#!/bin/sh\n', { mode: 0o755 });
      mkdirSync(join(root, 'venv', 'bin'), { recursive: true });
      symlinkSync(realPython, join(root, 'venv', 'bin', 'python'));
      expect(resolveVenvPythonHome(join(root, 'venv'))).toBe(realpathSync(join(root, 'cpython')));
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('withVenvPythonPath', () => {
  it('prepends site-packages, sets VIRTUAL_ENV, and PYTHONHOME', () => {
    const root = mkdtempSync(join(tmpdir(), 'bga-venv-env-'));
    try {
      const site = join(root, 'lib', 'python3.14', 'site-packages');
      mkdirSync(site, { recursive: true });
      const base = join(root, 'cpython', 'bin');
      mkdirSync(base, { recursive: true });
      const realPython = join(base, 'python3.14');
      writeFileSync(realPython, '#!/bin/sh\n', { mode: 0o755 });
      mkdirSync(join(root, 'bin'), { recursive: true });
      symlinkSync(realPython, join(root, 'bin', 'python'));

      const next = withVenvPythonPath({ PATH: '/usr/bin', PYTHONPATH: '/extra' }, root);
      expect(next.VIRTUAL_ENV).toBe(root);
      expect(next.PYTHONPATH).toBe(`${site}:/extra`);
      expect(next.PYTHONHOME).toBe(realpathSync(join(root, 'cpython')));
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
