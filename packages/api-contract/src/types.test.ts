import { describe, expect, it } from 'vitest';
import {
  GAME_TITLE_MAX_LENGTH,
  gameTitlesEqual,
  isGameId,
  isValidGameTitle,
  normalizeGameTitle,
  slugifyGameId,
} from './types';

describe('isGameId', () => {
  it('accepts the slugs the ingestion pipeline mints', () => {
    expect(isGameId('azul')).toBe(true);
    expect(isGameId('brass-birmingham')).toBe(true);
    expect(isGameId('7-wonders')).toBe(true);
  });

  it('rejects anything that could escape a directory or a filter', () => {
    expect(isGameId('..')).toBe(false);
    expect(isGameId('../../etc/passwd')).toBe(false);
    expect(isGameId('azul/rulebook')).toBe(false);
    expect(isGameId('')).toBe(false);
  });

  it('rejects shapes that would make two ids mean one game', () => {
    expect(isGameId('Azul')).toBe(false);
    expect(isGameId('-azul')).toBe(false);
    expect(isGameId('azul ')).toBe(false);
  });
});

describe('normalizeGameTitle / isValidGameTitle', () => {
  it('trims and strips control characters', () => {
    expect(normalizeGameTitle('  Azul\u0000  ')).toBe('Azul');
    expect(isValidGameTitle('  Azul  ')).toBe(true);
    expect(isValidGameTitle('')).toBe(false);
    expect(isValidGameTitle('   ')).toBe(false);
  });

  it('rejects titles longer than the max', () => {
    expect(isValidGameTitle('a'.repeat(GAME_TITLE_MAX_LENGTH))).toBe(true);
    expect(isValidGameTitle('a'.repeat(GAME_TITLE_MAX_LENGTH + 1))).toBe(false);
  });
});

describe('gameTitlesEqual', () => {
  it('compares case-insensitively after normalize', () => {
    expect(gameTitlesEqual('Azul', 'azul')).toBe(true);
    expect(gameTitlesEqual('  Azul ', 'AZUL')).toBe(true);
    expect(gameTitlesEqual('Azul', 'Brass')).toBe(false);
  });
});

describe('slugifyGameId', () => {
  it('lowercases, keeps alphanumerics, and turns spaces into hyphens', () => {
    expect(slugifyGameId('Azul')).toBe('azul');
    expect(slugifyGameId('Brass Birmingham')).toBe('brass-birmingham');
    expect(slugifyGameId('  7 Wonders  ')).toBe('7-wonders');
  });

  it('transliterates Polish letters', () => {
    expect(slugifyGameId('żółwik')).toBe('zolwik');
    expect(slugifyGameId('Łódź')).toBe('lodz');
    expect(slugifyGameId('Catan: Miasta i Rycerze')).toBe('catan-miasta-i-rycerze');
  });

  it('returns null when nothing safe remains', () => {
    expect(slugifyGameId('!!!')).toBe(null);
    expect(slugifyGameId('')).toBe(null);
  });

  it('strips path separators so the result cannot escape a directory', () => {
    expect(slugifyGameId('../x')).toBe('x');
    expect(slugifyGameId('azul/rulebook')).toBe('azul-rulebook');
  });

  it('truncates to 64 characters without a trailing hyphen', () => {
    const long = `Azul ${'word '.repeat(20)}`;
    const slug = slugifyGameId(long);
    expect(slug).not.toBeNull();
    if (slug === null) {
      return;
    }
    expect(slug.length).toBeLessThanOrEqual(64);
    expect(slug.endsWith('-')).toBe(false);
    expect(isGameId(slug)).toBe(true);
  });
});
