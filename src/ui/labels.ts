import type { BuildingKind, FactionId, UnitKind } from '../data/ids';
import { t, type MsgKey } from '../i18n';

export function buildingName(kind: BuildingKind, faction: FactionId): string {
  if (kind === 'heavy') return t(faction === 'humans' ? 'building.heavy.humans' : 'building.heavy.orcs');
  if (kind === 'house') return t(faction === 'humans' ? 'building.house.humans' : 'building.house.orcs');
  if ((kind as string) === 'catapult') return t('building.catapult');
  return t(`building.${kind}` as MsgKey);
}

export function buildingDesc(kind: BuildingKind, faction: FactionId): string {
  if (kind === 'heavy') return t(faction === 'humans' ? 'building.heavy.humans.desc' : 'building.heavy.orcs.desc');
  if (kind === 'house') return t('building.house.desc');
  if ((kind as string) === 'catapult') return t('building.catapult.desc');
  return t(`building.${kind}.desc` as MsgKey);
}

export function unitName(kind: UnitKind, faction: FactionId): string {
  if (kind === 'builder') return t('unit.builder');
  if (kind === 'infantry') return t(faction === 'humans' ? 'unit.infantry.humans' : 'unit.infantry.orcs');
  if (kind === 'archer') return t(faction === 'humans' ? 'unit.archer.humans' : 'unit.archer.orcs');
  if (kind === 'heavy') return t(faction === 'humans' ? 'unit.heavy.humans' : 'unit.heavy.orcs');
  return t(faction === 'humans' ? 'unit.hero.humans' : 'unit.hero.orcs');
}

export function unitDesc(kind: UnitKind, faction: FactionId): string {
  if (kind === 'builder') return t('unit.builder.desc');
  if (kind === 'infantry') return t('unit.infantry.desc');
  if (kind === 'archer') return t('unit.archer.desc');
  if (kind === 'heavy') return t(faction === 'humans' ? 'unit.heavy.humans.desc' : 'unit.heavy.orcs.desc');
  return t(faction === 'humans' ? 'hero.humans.desc' : 'hero.orcs.desc');
}
