import { describe, expect, it } from "vitest";
import { VoicePool } from "../pool";
import { canPlay, createRateLimitState, noteEnd, noteStart } from "../rateLimit";

describe("voice pool", () => {
  it("hands out free slots and refuses when full", () => {
    const pool = new VoicePool<{ tag: string }>(2);
    const a = pool.acquire(0);
    const b = pool.acquire(1);
    expect(a && b).toBeTruthy();
    expect(pool.activeCount).toBe(2);
    expect(pool.acquire(2)).toBe(null);
    pool.release(a!);
    expect(pool.activeCount).toBe(1);
    expect(pool.acquire(3)).toBeTruthy();
  });

  it("steals the oldest busy slot", () => {
    const pool = new VoicePool<string>(2);
    const first = pool.acquire(10)!;
    first.payload = "old";
    const second = pool.acquire(20)!;
    second.payload = "new";
    const stolen = pool.stealOldest();
    expect(stolen?.payload).toBe("old");
  });
});

describe("owner cooldown defaults", () => {
  it("allows at most one sword clash every 120 ms", () => {
    const state = createRateLimitState();
    const rule = { minIntervalMs: 120, maxVoices: 4 };
    noteStart(0, state);
    expect(canPlay(119, state, rule)).toBe(false);
    expect(canPlay(120, state, rule)).toBe(true);
  });

  it("allows at most one gold tick every 250 ms", () => {
    const state = createRateLimitState();
    const rule = { minIntervalMs: 250, maxVoices: 1 };
    noteStart(0, state);
    noteEnd(state);
    expect(canPlay(249, state, rule)).toBe(false);
    expect(canPlay(250, state, rule)).toBe(true);
  });
});
