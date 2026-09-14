import { existsSync, readdirSync, realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';

const VENV_PYTHON_NAMES = ['python', 'python3', 'python.exe'] as const;

/** site-packages inside a uv/venv tree — used when the process image is a linked Mach-O outside `bin/`. */
export const venvSitePackages = (venvDir: string): string | null => {
  const lib = join(venvDir, 'lib');
  if (!existsSync(lib)) {
    return null;
  }
  const pythonDir = readdirSync(lib).find((name) => name.startsWith('python'));
  if (pythonDir === undefined) {
    return null;
  }
  const site = join(lib, pythonDir, 'site-packages');
  return existsSync(site) ? site : null;
};

/**
 * Prefix of the base interpreter that owns the stdlib (`encodings`, etc.).
 * Needed when the process image is a hardlink/copy of python outside the
 * original install tree (macOS BGAEngine.app helper) — without PYTHONHOME
 * that binary looks for `/install/lib/pythonX.Y` and exits immediately.
 */
export const resolveVenvPythonHome = (venvDir: string): string | null => {
  for (const name of VENV_PYTHON_NAMES) {
    const candidate = join(venvDir, 'bin', name);
    if (!existsSync(candidate)) {
      continue;
    }
    try {
      return dirname(dirname(realpathSync(candidate)));
    } catch {
      // try the next name
    }
  }
  return null;
};

export const withVenvPythonPath = (env: NodeJS.ProcessEnv, venvDir: string): NodeJS.ProcessEnv => {
  const site = venvSitePackages(venvDir);
  const pythonHome = resolveVenvPythonHome(venvDir);
  if (site === null && pythonHome === null) {
    return env;
  }
  const next: NodeJS.ProcessEnv = {
    ...env,
    VIRTUAL_ENV: venvDir,
  };
  if (site !== null) {
    const existing = env.PYTHONPATH;
    next.PYTHONPATH = existing && existing.length > 0 ? `${site}${envPathSep()}${existing}` : site;
  }
  if (pythonHome !== null) {
    next.PYTHONHOME = pythonHome;
  }
  return next;
};

const envPathSep = (): string => (process.platform === 'win32' ? ';' : ':');
