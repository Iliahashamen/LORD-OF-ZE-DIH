import { BUILDING_COST } from '../data/balance';
import type { BuildingKind } from '../data/ids';
import { t } from '../i18n';
import type { Match } from '../sim/match';
import { buildingIcon } from './assets';

export interface PlotLike {
  id: number;
  team: 0 | 1;
  x: number;
  z: number;
  expansion?: boolean;
  role?: 'field' | 'fortress';
}

export function fortressPlots(match: Match): PlotLike[] {
  const hall = match.buildings.find((b) => b.alive && b.team === 0 && b.kind === 'townhall');
  if (!hall) return [];
  return (match.map.plots as PlotLike[]).filter((plot) => {
    if (plot.team !== 0) return false;
    if (match.buildings.some((b) => b.alive && b.plotId === plot.id)) return false;
    if (plot.role) return plot.role === 'fortress';
    return Math.hypot(plot.x - hall.x, plot.z - hall.z) <= 14;
  });
}

export function isFortressPlot(match: Match, plotId: number): boolean {
  return fortressPlots(match).some((plot) => plot.id === plotId)
    || (() => {
      const plot = (match.map.plots as PlotLike[]).find((p) => p.id === plotId);
      const hall = match.buildings.find((b) => b.alive && b.team === 0 && b.kind === 'townhall');
      if (!plot || !hall || plot.team !== 0) return false;
      if (plot.role) return plot.role === 'fortress';
      return Math.hypot(plot.x - hall.x, plot.z - hall.z) <= 14;
    })();
}

export function fortressKinds(): BuildingKind[] {
  const kinds: BuildingKind[] = ['tower', 'wall', 'gate'];
  if ('catapult' in BUILDING_COST) kinds.push('catapult' as BuildingKind);
  return kinds;
}

export function plotButtonsHtml(match: Match, selected: Iterable<number>): string {
  const chosen = new Set(selected);
  const hallSelected = [...chosen].some((id) => match.building(id)?.kind === 'townhall');
  return fortressPlots(match).map((plot) => {
    const on = chosen.has(-plot.id) || hallSelected;
    return `<button class="plot-btn ${on ? 'hot' : ''}" data-plot="${plot.id}" data-x="${plot.x}" data-z="${plot.z}" data-tip="${t('hud.fortressPlot')}|${t('hud.fortressPlot.desc')}|"><img src="${buildingIcon('tower', match.players[0].faction)}" alt="" /></button>`;
  }).join('');
}

export function placePlotButtons(root: HTMLElement): void {
  const screen = (window as unknown as { __lozdScreen?: (x: number, z: number) => { x: number; y: number } }).__lozdScreen;
  if (!screen) return;
  root.querySelectorAll<HTMLElement>('.plot-btn').forEach((btn) => {
    const pt = screen(Number(btn.dataset.x), Number(btn.dataset.z));
    btn.style.left = `${pt.x}px`;
    btn.style.top = `${pt.y}px`;
    const off = pt.x < -40 || pt.y < -40 || pt.x > window.innerWidth + 40 || pt.y > window.innerHeight + 40;
    btn.classList.toggle('hidden', off);
  });
}
