import { describe, expect, it } from "vitest";
import {
  applyMuted,
  applyVolume,
  busGain,
  clamp01,
  normalizeSettings,
} from "../volume";
import { DEFAULT_SETTINGS } from "../types";

describe("volume", () => {
  it("clamps out-of-range and non-finite values", () => {
    expect(clamp01(-0.2)).toBe(0);
    expect(clamp01(1.7)).toBe(1);
    expect(clamp01(0.4)).toBe(0.4);
    expect(clamp01(Number.NaN)).toBe(0);
  });

  it("normalizes partial settings onto defaults", () => {
    const s = normalizeSettings({ sfx: 2, music: -1, muted: true });
    expect(s.sfx).toBe(1);
    expect(s.music).toBe(0);
    expect(s.master).toBe(DEFAULT_SETTINGS.master);
    expect(s.muted).toBe(true);
  });

  it("computes bus gain from master, bus, and mute", () => {
    const s = normalizeSettings({ master: 0.5, sfx: 0.4, music: 0.8, ui: 1, muted: false });
    expect(busGain(s, "master")).toBe(0.5);
    expect(busGain(s, "sfx")).toBe(0.2);
    expect(busGain(s, "music")).toBe(0.4);
    expect(busGain(s, "ui")).toBe(0.5);
    expect(busGain(applyMuted(s, true), "sfx")).toBe(0);
  });

  it("setVolume writes a clamped bus value", () => {
    const next = applyVolume(DEFAULT_SETTINGS, "sfx", 0.7);
    expect(next.sfx).toBe(0.7);
    expect(applyVolume(next, "master", 4).master).toBe(1);
  });
});
