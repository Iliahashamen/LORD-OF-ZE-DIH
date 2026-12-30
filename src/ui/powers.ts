import { getLang, t, type MsgKey } from '../i18n';
import type { Match } from '../sim/match';
import { gemWord } from './format';

export interface PowerDef {
  id: string;
  gems: number;
  requires: string[];
  x: number;
  y: number;
}

export const POWERS: PowerDef[] = [
  { id: 'sight', gems: 2, requires: [], x: 50, y: 18 },
  { id: 'horn', gems: 3, requires: ['sight'], x: 28, y: 46 },
  { id: 'ward', gems: 3, requires: ['sight'], x: 72, y: 46 },
  { id: 'wrath', gems: 5, requires: ['horn', 'ward'], x: 50, y: 76 },
];

export interface PowerState {
  unlocked: string[];
  stub: boolean;
}

export function readPowerState(match: Match): PowerState {
  const core = match as Match & { powers?: { unlocked?: string[] } };
  const fromMatch = core.powers?.unlocked;
  const fromPlayer = (match.players[0] as Match['players'][0] & { powers?: string[] }).powers;
  if (Array.isArray(fromMatch) || Array.isArray(fromPlayer)) {
    return { unlocked: [...(fromMatch ?? fromPlayer ?? [])], stub: false };
  }
  return { unlocked: stubUnlocked.slice(), stub: true };
}

const stubUnlocked: string[] = [];

export function powerReady(match: Match): boolean {
  const state = readPowerState(match);
  return POWERS.some((power) => canUnlock(power, state, match.players[0].gems));
}

export function canUnlock(power: PowerDef, state: PowerState, gems: number): boolean {
  if (state.unlocked.includes(power.id)) return false;
  if (power.requires.some((id) => !state.unlocked.includes(id))) return false;
  return gems >= power.gems;
}

export function unlockPower(match: Match, id: string): boolean {
  const power = POWERS.find((entry) => entry.id === id);
  if (!power) return false;
  const state = readPowerState(match);
  if (!canUnlock(power, state, match.players[0].gems)) return false;
  const core = match as Match & { unlockPower?: (team: 0, id: string) => boolean };
  if (typeof core.unlockPower === 'function') return core.unlockPower(0, id);
  match.players[0].gems -= power.gems;
  if (!stubUnlocked.includes(id)) stubUnlocked.push(id);
  return true;
}

export function resetPowerStub(): void {
  stubUnlocked.length = 0;
}

export function powersHtml(match: Match): string {
  const state = readPowerState(match);
  const gems = match.players[0].gems;
  const links = POWERS.flatMap((power) => power.requires.map((req) => {
    const from = POWERS.find((entry) => entry.id === req)!;
    return `<line x1="${from.x}" y1="${from.y}" x2="${power.x}" y2="${power.y}" />`;
  })).join('');
  const nodes = POWERS.map((power) => {
    const owned = state.unlocked.includes(power.id);
    const open = canUnlock(power, state, gems);
    const name = t(`power.${power.id}` as MsgKey);
    const desc = t(`power.${power.id}.desc` as MsgKey);
    const cost = t(`cost.gem.${gemWord(power.gems, getLang())}` as MsgKey, { gems: power.gems });
    return `<button class="power-node ${owned ? 'owned' : ''} ${open ? 'open' : ''}" style="left:${power.x}%;top:${power.y}%" data-power="${power.id}" data-tip="${name}|${desc}|${cost}" ${owned || !open ? 'disabled' : ''}>
      <i class="rune">${runeFor(power.id)}</i>
      <b>${name}</b>
      <small>${owned ? t('power.owned') : cost}</small>
    </button>`;
  }).join('');
  return `<div class="screen dim powers-screen">
    <div class="power-book">
      <div class="power-orb" aria-hidden="true"></div>
      <div class="panel-head">${t('power.title')}</div>
      <p class="help power-lead">${t('power.lead')}</p>
      <div class="power-tree">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">${links}</svg>
        ${nodes}
      </div>
      <div class="actions"><button data-act="close-powers">${t('menu.back')}</button></div>
    </div>
  </div>`;
}

function runeFor(id: string): string {
  if (id === 'sight') return 'ᚱ';
  if (id === 'horn') return 'ᚺ';
  if (id === 'ward') return 'ᛉ';
  return 'ᛟ';
}
