import { describe, expect, it } from "vitest";
import {
  canPlay,
  canPlayGlobal,
  createRateLimitState,
  noteEnd,
  noteStart,
} from "../rateLimit";

describe("rate limiting", () => {
  it("blocks plays inside the minimum interval", () => {
    const state = createRateLimitState();
    const rule = { minIntervalMs: 100, maxVoices: 4 };
    expect(canPlay(0, state, rule)).toBe(true);
    noteStart(0, state);
    expect(canPlay(50, state, rule)).toBe(false);
    expect(canPlay(100, state, rule)).toBe(true);
  });

  it("blocks plays when max voices for the sound are active", () => {
    const state = createRateLimitState();
    const rule = { minIntervalMs: 0, maxVoices: 2 };
    noteStart(0, state);
    noteStart(1, state);
    expect(canPlay(2, state, rule)).toBe(false);
    noteEnd(state);
    expect(canPlay(3, state, rule)).toBe(true);
  });

  it("never lets active voices go negative", () => {
    const state = createRateLimitState();
    noteEnd(state);
    expect(state.activeVoices).toBe(0);
  });

  it("enforces a global voice cap", () => {
    expect(canPlayGlobal(27, 28)).toBe(true);
    expect(canPlayGlobal(28, 28)).toBe(false);
  });
});
