import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('pullProfileModels locale wiring', () => {
  it('passes the UI locale into rag_engine.pull_models', () => {
    const mainSource = readFileSync(join(__dirname, 'main.ts'), 'utf8');
    expect(mainSource).toContain("'--locale', uiLocale");
    expect(mainSource).toContain("'rag_engine.pull_models'");
  });
});
