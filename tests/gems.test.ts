import { describe, expect, it } from 'vitest';
import { gemWord } from '../src/ui/format';

describe('gem plurals', () => {
  it('uses Russian one, few, and many forms', () => {
    expect(gemWord(1, 'ru')).toBe('one');
    expect(gemWord(3, 'ru')).toBe('few');
    expect(gemWord(5, 'ru')).toBe('many');
    expect(gemWord(21, 'ru')).toBe('one');
    expect(gemWord(11, 'ru')).toBe('many');
  });

  it('uses English singular only for one gem', () => {
    expect(gemWord(1, 'en')).toBe('one');
    expect(gemWord(3, 'en')).toBe('many');
  });
});
