export function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function clampPct(value: number, max: number): number {
  if (max <= 0) return 0;
  return Math.max(0, Math.min(100, (value / max) * 100));
}

export function gemWord(count: number, lang: 'en' | 'ru'): 'one' | 'few' | 'many' {
  if (lang !== 'ru') return count === 1 ? 'one' : 'many';
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return 'one';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'few';
  return 'many';
}

export function starCount(win: boolean, time: number, lost: number, kills: number): number {
  if (!win) return 0;
  let stars = 1;
  if (lost <= 4) stars += 1;
  if (time <= 32 * 60 && kills >= 4) stars += 1;
  return stars;
}
