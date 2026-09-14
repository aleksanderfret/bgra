import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { venvSitePackages, withVenvPythonPath } from './venv-python-path';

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

describe('withVenvPythonPath', () => {
  it('prepends site-packages and sets VIRTUAL_ENV', () => {
    const root = mkdtempSync(join(tmpdir(), 'bga-venv-env-'));
    try {
      const site = join(root, 'lib', 'python3.14', 'site-packages');
      mkdirSync(site, { recursive: true });
      const next = withVenvPythonPath({ PATH: '/usr/bin', PYTHONPATH: '/extra' }, root);
      expect(next.VIRTUAL_ENV).toBe(root);
      expect(next.PYTHONPATH).toBe(`${site}:/extra`);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
