/**
 * Thin game-event hook. The sound agent can subscribe from src/audio
 * without this module owning playback.
 */
export type GameCue =
  | 'click'
  | 'place'
  | 'building_complete'
  | 'unit_trained'
  | 'gold'
  | 'gem'
  | 'sword'
  | 'arrow'
  | 'levelup'
  | 'under_attack'
  | 'victory'
  | 'defeat';

export interface GameCueDetail {
  x?: number;
  z?: number;
  team?: number;
  kind?: string;
  amount?: number;
}

type Listener = (cue: GameCue, detail?: GameCueDetail) => void;

const listeners = new Set<Listener>();

export function onGameCue(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function emitGameCue(cue: GameCue, detail?: GameCueDetail): void {
  for (const fn of listeners) fn(cue, detail);
}
