import { describe, expect, it } from "vitest";
import { attenuate2D, vary } from "../positional";

describe("positional attenuation", () => {
  it("is full gain at the listener", () => {
    const r = attenuate2D(10, 4, { x: 10, z: 4 });
    expect(r.gain).toBe(1);
    expect(r.pan).toBe(0);
  });

  it("falls off with distance and pans toward the source", () => {
    const near = attenuate2D(8, 0, { x: 0, z: 0 });
    const far = attenuate2D(40, 0, { x: 0, z: 0 });
    expect(near.gain > far.gain).toBeTruthy();
    expect(near.pan > 0).toBeTruthy();
    const left = attenuate2D(-20, 0, { x: 0, z: 0 });
    expect(left.pan < 0).toBeTruthy();
  });

  it("is silent past max distance", () => {
    const r = attenuate2D(200, 0, { x: 0, z: 0 }, { refDistance: 28, maxDistance: 90, panWidth: 36 });
    expect(r.gain).toBe(0);
  });

  it("vary stays within the spread", () => {
    const v = vary(1, 0.1, () => 1);
    expect(Math.abs(v - 1.1) < 1e-9).toBeTruthy();
  });
});
