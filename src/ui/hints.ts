import { t, type MsgKey } from '../i18n';

const KEY = 'lozd-hints-v1';
const STEPS: MsgKey[] = ['hint.1', 'hint.2', 'hint.3', 'hint.4'];

export function hintsDone(): boolean {
  try {
    return localStorage.getItem(KEY) === 'done';
  } catch {
    return false;
  }
}

export function markHintsDone(): void {
  try {
    localStorage.setItem(KEY, 'done');
  } catch {
    /* ignore */
  }
}

export function hintHtml(step: number): string {
  const key = STEPS[Math.max(0, Math.min(STEPS.length - 1, step))];
  return `<div class="hint panel">
    <div class="panel-head">${t('hint.title')}</div>
    <div class="step">${t('hint.step', { n: step + 1, total: STEPS.length })}</div>
    <p>${t(key)}</p>
    <div class="actions">
      <button data-act="hint-next">${step + 1 >= STEPS.length ? t('hint.done') : t('hint.next')}</button>
      <button class="ghost" data-act="hint-skip">${t('hint.skip')}</button>
    </div>
  </div>`;
}

export function hintCount(): number {
  return STEPS.length;
}
