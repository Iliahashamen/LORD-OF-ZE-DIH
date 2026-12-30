import { HUMAN_UNIT_IDS, ORC_UNIT_IDS } from './units';
import type { Faction, FactionId, PlayableFactionId } from './types';

export const FACTIONS: Record<FactionId, Faction> = {
  humans: {
    id: 'humans',
    playable: true,
    name: { en: 'Humans', ru: 'Люди' },
    blurb: {
      en: 'Blue banners of RIZHON. Steel, sermons, and horses that cost more than the riders.',
      ru: 'Синие знамёна РИЖОНА. Сталь, проповеди и кони дороже седоков.',
    },
    colors: { primary: '#2f5f9a', secondary: '#c9d7ea' },
    defaultHeroId: 'kingPupsik',
    unitIds: HUMAN_UNIT_IDS,
  },
  orcs: {
    id: 'orcs',
    playable: true,
    name: { en: 'Orcs', ru: 'Орки' },
    blurb: {
      en: 'Red war paint, green hides. They hold RIZHON until someone meaner knocks.',
      ru: 'Красная краска и зелёные шкуры. Держат РИЖОН, пока не придёт кто злее.',
    },
    colors: { primary: '#8f2d2a', secondary: '#3f7a3a' },
    defaultHeroId: 'zaziBazazi',
    unitIds: ORC_UNIT_IDS,
  },
  aliens: {
    id: 'aliens',
    playable: false,
    name: { en: 'Aliens', ru: 'Пришельцы' },
    blurb: {
      en: 'Coming soon. The saucer is still looking for parking over RIZHON.',
      ru: 'Скоро. Тарелка ещё ищет, куда сесть над РИЖОНОМ.',
    },
    colors: { primary: '#6a3a8a', secondary: '#c9a0e8' },
    defaultHeroId: null,
    unitIds: [],
  },
  cyborgs: {
    id: 'cyborgs',
    playable: false,
    name: { en: 'Cyborgs', ru: 'Киборги' },
    blurb: {
      en: 'Coming soon. Half iron, half grudge, zero patience for a demo town.',
      ru: 'Скоро. Полжелеза, ползлобы и ноль терпения к этому городу.',
    },
    colors: { primary: '#5a6570', secondary: '#d0d6dc' },
    defaultHeroId: null,
    unitIds: [],
  },
};

export const PLAYABLE_FACTIONS: readonly PlayableFactionId[] = ['humans', 'orcs'];
export const LOCKED_FACTIONS: readonly FactionId[] = ['aliens', 'cyborgs'];

export function factionById(id: FactionId): Faction {
  return FACTIONS[id];
}

export function otherPlayableFaction(faction: PlayableFactionId): PlayableFactionId {
  return faction === 'humans' ? 'orcs' : 'humans';
}

/** The army sitting in RIZHON is always the faction the player did not pick. */
export function defenderFaction(player: PlayableFactionId): PlayableFactionId {
  return otherPlayableFaction(player);
}

export function isPlayableFaction(id: string): id is PlayableFactionId {
  return id === 'humans' || id === 'orcs';
}
