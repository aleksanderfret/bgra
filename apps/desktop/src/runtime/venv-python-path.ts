import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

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

export const withVenvPythonPath = (env: NodeJS.ProcessEnv, venvDir: string): NodeJS.ProcessEnv => {
  const site = venvSitePackages(venvDir);
  if (site === null) {
    return env;
  }
  const existing = env.PYTHONPATH;
  return {
    ...env,
    PYTHONPATH: existing && existing.length > 0 ? `${site}${envPathSep()}${existing}` : site,
    VIRTUAL_ENV: venvDir,
  };
};

const envPathSep = (): string => (process.platform === 'win32' ? ';' : ':');
