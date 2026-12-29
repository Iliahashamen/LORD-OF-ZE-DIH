import type { Match } from '../sim/match';

export interface StatSample {
  t: number;
  gold: number;
  gems: number;
  army: number;
  kills: number;
}

const samples: StatSample[] = [];
let lastAt = -999;

export function resetTimeline(): void {
  samples.length = 0;
  lastAt = -999;
}

export function sampleTimeline(match: Match, force = false): void {
  if (!force && match.time - lastAt < 2 && samples.length) return;
  lastAt = match.time;
  samples.push({
    t: match.time,
    gold: match.stats.goldGathered[0],
    gems: match.stats.gemsGathered[0],
    army: match.unitUsed(0),
    kills: match.stats.kills[0],
  });
  if (samples.length > 240) samples.shift();
}

export function timelineSamples(): StatSample[] {
  return samples.slice();
}
