import { describe, expect, it } from 'vitest';
import { contrastRatio, DARK_FILL, fitText, LIGHT_FILL, OUTLINE } from '../src/ui/fit-text';

describe('fitText', () => {
  it('steps the integer size down until the label fits', () => {
    const fit = fitText((size) => size * 8, 'Settings', 80, 40, 8, 16);
    expect(fit.size).toBeGreaterThanOrEqual(8);
    expect(fit.size).toBeLessThanOrEqual(16);
    expect(fit.fits).toBe(true);
    expect(Number.isInteger(fit.size)).toBe(true);
  });

  it('never drops below 8 and reports when the box must grow', () => {
    const fit = fitText((size) => size * 12, 'Копьеметатели', 40, 20, 4, 16);
    expect(fit.size).toBe(8);
    expect(fit.fits).toBe(false);
  });

  it('keeps light and dark fills above 4.5:1 against the outline', () => {
    expect(contrastRatio(LIGHT_FILL, OUTLINE)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(DARK_FILL, '#f7f1df')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(LIGHT_FILL, '#2f6f86')).toBeGreaterThanOrEqual(4.5);
  });
});
