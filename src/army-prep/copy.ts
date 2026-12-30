import { getLang, type Lang } from '../i18n';
import type { LangText } from '../data/types';

export const PREP_COPY = {
  title: { en: 'Army prep', ru: 'Сбор войска' },
  rizhon: { en: 'RIZHON', ru: 'РИЖОН' },
  roster: { en: 'Roster', ru: 'Дружины' },
  army: { en: 'Marching army', ru: 'В поход' },
  hero: { en: 'Hero', ru: 'Герой' },
  items: { en: 'Relics', ru: 'Реликвии' },
  enemy: { en: 'Enemy preview', ru: 'Враг' },
  food: { en: 'Food', ru: 'Еда' },
  gold: { en: 'Gold', ru: 'Золото' },
  gems: { en: 'Gems', ru: 'Самоцветы' },
  cap: { en: 'Army cap', ru: 'Потолок' },
  fight: { en: 'Fight', ru: 'В бой' },
  back: { en: 'Back', ru: 'Назад' },
  empty: { en: 'Pick squads from the roster.', ru: 'Выберите дружины из списка.' },
  locked: { en: 'Locked', ru: 'Закрыто' },
  buy: { en: 'Buy', ru: 'Купить' },
  slot: { en: 'Empty slot', ru: 'Пустой слот' },
  count: { en: 'Count', ru: 'Число' },
  hp: { en: 'HP', ru: 'ОЗ' },
  needFood: { en: 'Not enough food.', ru: 'Мало еды.' },
  needSquad: { en: 'Bring at least one squad.', ru: 'Нужна хотя бы одна дружина.' },
  capFull: { en: 'Army cap is full.', ru: 'Потолок войска занят.' },
  humans: { en: 'Humans', ru: 'Люди' },
  orcs: { en: 'Orcs', ru: 'Орки' },
} as const;

export function prepText(key: keyof typeof PREP_COPY, lang: Lang = getLang()): string {
  return PREP_COPY[key][lang];
}

export function loc(text: LangText, lang: Lang = getLang()): string {
  return text[lang];
}
