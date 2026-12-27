import { describe, expect, it } from 'vitest';
import { isValidEmbedding } from '../src/lib/clip';
import { sanitizeSearchTerm } from '../src/lib/db';

describe('sanitizeSearchTerm', () => {
  it('strips PostgREST .or() logic tree and ILIKE wildcard characters', () => {
    expect(sanitizeSearchTerm('bottle,status.eq.expired(test)')).toBe('bottle status.eq.expired test');
    expect(sanitizeSearchTerm('100%_off*\\"key\'')).toBe('100 off key');
  });

  it('trims, collapses whitespace, and caps length at 80 chars', () => {
    expect(sanitizeSearchTerm('   blue    bottle   ')).toBe('blue bottle');
    expect(sanitizeSearchTerm('a'.repeat(120)).length).toBe(80);
  });

  it('returns empty string when input contains only metacharacters', () => {
    expect(sanitizeSearchTerm(',()*%_"\\\'')).toBe('');
  });
});

describe('isValidEmbedding', () => {
  it('accepts a finite non-zero 512-dim vector', () => {
    const vec = new Array(512).fill(0);
    vec[0] = 1;
    expect(isValidEmbedding(vec)).toBe(true);
  });

  it('rejects null, empty, wrong-length, NaN, Infinity, and all-zero vectors', () => {
    expect(isValidEmbedding(null)).toBe(false);
    expect(isValidEmbedding([])).toBe(false);
    expect(isValidEmbedding(new Array(511).fill(1))).toBe(false);
    expect(isValidEmbedding(new Array(512).fill(0))).toBe(false);

    const withNaN = new Array(512).fill(0.1);
    withNaN[10] = Number.NaN;
    expect(isValidEmbedding(withNaN)).toBe(false);

    const withInf = new Array(512).fill(0.1);
    withInf[20] = Number.POSITIVE_INFINITY;
    expect(isValidEmbedding(withInf)).toBe(false);
  });
});
