import { getLang, type Lang } from '../i18n';
import type { LangText } from '../data/types';

export const PREP_COPY = {
  title: { en: 'Army prep', ru: 'Сбор войска' },
  rizhon: { en: 'RIZHON', ru: 'РИЖОН' },
  district: { en: 'District', ru: 'Район' },
  roster: { en: 'Roster', ru: 'Отряды' },
  army: { en: 'Marching army', ru: 'В поход' },
  hero: { en: 'Hero', ru: 'Герой' },
  items: { en: 'Relics', ru: 'Реликвии' },
  enemy: { en: 'Enemy preview', ru: 'Враг' },
  food: { en: 'Food', ru: 'Еда' },
  gold: { en: 'Gold', ru: 'Золото' },
  gems: { en: 'Gems', ru: 'Фиолетовые камни' },
  cap: { en: 'Army cap', ru: 'Лимит' },
  fight: { en: 'Fight', ru: 'В бой' },
  back: { en: 'Back', ru: 'Назад' },
  empty: { en: 'Pick squads from the roster.', ru: 'Выберите отряды из списка.' },
  locked: { en: 'Locked', ru: 'Закрыто' },
  buy: { en: 'Buy', ru: 'Купить' },
  slot: { en: 'Empty slot', ru: 'Пустой слот' },
  count: { en: 'Count', ru: 'Бойцы' },
  hp: { en: 'HP', ru: 'ОЗ' },
  needFood: { en: 'Not enough food.', ru: 'Мало еды.' },
  needSquad: { en: 'Bring at least one squad.', ru: 'Нужен хотя бы один отряд.' },
  capFull: { en: 'Army cap is full.', ru: 'Лимит отрядов заполнен.' },
  humans: { en: 'Humans', ru: 'Люди' },
  orcs: { en: 'Orcs', ru: 'Орки' },
} as const;

export function prepText(key: keyof typeof PREP_COPY, lang: Lang = getLang()): string {
  return PREP_COPY[key][lang];
}

export function loc(text: LangText, lang: Lang = getLang()): string {
  return text[lang];
}
