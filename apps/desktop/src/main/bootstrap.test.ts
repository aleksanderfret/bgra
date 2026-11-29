import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('single-instance bootstrap', () => {
  it('loads a tiny entry before main so a second launch exits without evaluating main', () => {
    const root = join(__dirname, '../..');
    const packageJson = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
      main: string;
    };
    expect(packageJson.main).toBe('dist/main/bootstrap.js');

    const bootstrap = readFileSync(join(root, 'src/main/bootstrap.ts'), 'utf8');
    expect(bootstrap).toContain('requestSingleInstanceLock');
    expect(bootstrap.indexOf('requestSingleInstanceLock')).toBeLessThan(
      bootstrap.indexOf("require('./main')"),
    );
    expect(bootstrap).toContain('whenReady');
    expect(bootstrap).toContain('app.exit(0)');
  });
});
