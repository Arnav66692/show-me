import { describe, expect, it } from 'vitest';
import { arcControl, bezier, flightScale, flightSeconds, headingDegrees, letterDelayMs, smoothstep, springStep } from '../src/core/motion';

describe('Clicky-style flight', () => {
  it('clamps flight time between 0.6 and 1.4 seconds by distance', () => {
    expect(flightSeconds(100)).toBe(0.6);
    expect(flightSeconds(800)).toBe(1);
    expect(flightSeconds(5000)).toBe(1.4);
  });
  it('arcs upward by a fifth of the distance, at most 80 px', () => {
    expect(arcControl({ x: 0, y: 100 }, { x: 200, y: 100 })).toEqual({ x: 100, y: 60 });
    expect(arcControl({ x: 0, y: 500 }, { x: 1000, y: 500 }).y).toBe(420);
  });
  it('starts and ends exactly on the endpoints with smoothstep easing', () => {
    const s = { x: 0, y: 0 }, e = { x: 300, y: 120 }, c = arcControl(s, e);
    expect(bezier(s, c, e, smoothstep(0))).toEqual(s);
    expect(bezier(s, c, e, smoothstep(1))).toEqual(e);
    expect(smoothstep(0.5)).toBe(0.5);
  });
  it('faces right when moving right on a flat path', () => {
    const s = { x: 0, y: 0 }, e = { x: 100, y: 0 };
    expect(headingDegrees(s, { x: 50, y: 0 }, e, 0.5)).toBeCloseTo(90);
  });
  it('grows to 1.3x at mid flight and lands at 1x', () => {
    expect(flightScale(0.5)).toBeCloseTo(1.3);
    expect(flightScale(1)).toBeCloseTo(1);
  });
  it('settles the follow spring on the target', () => {
    let st = { pos: { x: 0, y: 0 }, vel: { x: 0, y: 0 } };
    for (let i = 0; i < 120; i++) st = springStep(st, { x: 100, y: 50 }, 1 / 60);
    expect(st.pos.x).toBeCloseTo(100, 0);
    expect(st.pos.y).toBeCloseTo(50, 0);
  });
  it('types letters 30 to 60 ms apart', () => {
    expect(letterDelayMs(() => 0)).toBe(30);
    expect(letterDelayMs(() => 0.999)).toBe(60);
  });
  it('caps a long answer at about 2.5 seconds of typing', () => {
    expect(letterDelayMs(() => 0.999, 250)).toBe(10);
    expect(letterDelayMs(() => 0, 20)).toBe(30);
  });
});
