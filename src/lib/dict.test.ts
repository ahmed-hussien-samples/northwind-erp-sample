import { describe, expect, it } from 'vitest';
import { DICT } from './dict';
import { money, short, date } from './format';

describe('i18n', () => {
  it('Arabic has every English key (except the shared language label)', () => {
    const missing = Object.keys(DICT.en).filter(k => !(k in DICT.ar));
    expect(missing).toEqual([]);
  });
  it('no empty strings', () => {
    for (const l of ['en', 'ar'] as const) for (const [k, v] of Object.entries(DICT[l])) expect(v.length, `${l}.${k}`).toBeGreaterThan(0);
  });
});
describe('format', () => {
  it('formats money in English', () => expect(money(1234.5, 'en')).toBe('$1,234.50'));
  it('shortens thousands', () => expect(short(22800)).toBe('23k'));
  it('formats dates', () => expect(date('2026-11-29', 'en')).toContain('2026'));
});
