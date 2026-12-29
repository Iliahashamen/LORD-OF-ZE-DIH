import { en, type MsgKey } from './en';
import { ru } from './ru';

export type Lang = 'en' | 'ru';
export type { MsgKey };

const tables: Record<Lang, Record<MsgKey, string>> = { en, ru };
let lang: Lang = 'en';
const listeners = new Set<() => void>();

export function getLang(): Lang {
  return lang;
}

export function setLang(next: Lang): void {
  lang = next;
  document.documentElement.lang = next;
  for (const fn of listeners) fn();
}

export function onLang(fn: () => void): void {
  listeners.add(fn);
}

export function t(key: MsgKey, vars?: Record<string, string | number>): string {
  const table = tables[lang] ?? en;
  let text = table[key] ?? en[key] ?? key;
  if (vars) {
    for (const [name, value] of Object.entries(vars)) text = text.replaceAll(`{${name}}`, String(value));
  }
  return text;
}

export function allKeys(): MsgKey[] {
  return Object.keys(en) as MsgKey[];
}
