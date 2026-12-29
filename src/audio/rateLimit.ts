export interface RateLimitRule {
  minIntervalMs: number;
  maxVoices: number;
}

export interface RateLimitState {
  lastPlayMs: number;
  activeVoices: number;
}

export function createRateLimitState(): RateLimitState {
  return { lastPlayMs: Number.NEGATIVE_INFINITY, activeVoices: 0 };
}

/**
 * Returns true if a new voice may start.
 * Does not mutate state; call noteStart / noteEnd around playback.
 */
export function canPlay(
  nowMs: number,
  state: RateLimitState,
  rule: RateLimitRule,
): boolean {
  if (state.activeVoices >= rule.maxVoices) return false;
  if (nowMs - state.lastPlayMs < rule.minIntervalMs) return false;
  return true;
}

export function noteStart(nowMs: number, state: RateLimitState): void {
  state.lastPlayMs = nowMs;
  state.activeVoices += 1;
}

export function noteEnd(state: RateLimitState): void {
  state.activeVoices = Math.max(0, state.activeVoices - 1);
}

export function canPlayGlobal(activeVoices: number, maxVoices: number): boolean {
  return activeVoices < maxVoices;
}
