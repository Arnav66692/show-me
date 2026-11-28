export interface Point {
  x: number;
  y: number;
}

export const FOLLOW_OFFSET: Point = { x: 35, y: 25 };
export const LAND_OFFSET: Point = { x: 8, y: 12 };
export const REST_ANGLE = -35;
export const SPRING = { stiffness: (2 * Math.PI / 0.2) ** 2, damping: 2 * 0.6 * (2 * Math.PI / 0.2) };

export function flightSeconds(distance: number): number {
  return Math.min(Math.max(distance / 800, 0.6), 1.4);
}

export function arcControl(start: Point, end: Point): Point {
  const distance = Math.hypot(end.x - start.x, end.y - start.y);
  const lift = Math.min(distance * 0.2, 80);
  return { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 - lift };
}

export function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

export function bezier(start: Point, ctrl: Point, end: Point, t: number): Point {
  const u = 1 - t;
  return {
    x: u * u * start.x + 2 * u * t * ctrl.x + t * t * end.x,
    y: u * u * start.y + 2 * u * t * ctrl.y + t * t * end.y,
  };
}

export function headingDegrees(start: Point, ctrl: Point, end: Point, t: number): number {
  const u = 1 - t;
  const dx = 2 * u * (ctrl.x - start.x) + 2 * t * (end.x - ctrl.x);
  const dy = 2 * u * (ctrl.y - start.y) + 2 * t * (end.y - ctrl.y);
  return (Math.atan2(dy, dx) * 180) / Math.PI + 90;
}

export function flightScale(progress: number): number {
  return 1 + Math.sin(progress * Math.PI) * 0.3;
}

export interface SpringState {
  pos: Point;
  vel: Point;
}

export function springStep(state: SpringState, target: Point, dt: number): SpringState {
  const step = Math.min(dt, 1 / 30);
  const ax = SPRING.stiffness * (target.x - state.pos.x) - SPRING.damping * state.vel.x;
  const ay = SPRING.stiffness * (target.y - state.pos.y) - SPRING.damping * state.vel.y;
  const vel = { x: state.vel.x + ax * step, y: state.vel.y + ay * step };
  return { pos: { x: state.pos.x + vel.x * step, y: state.pos.y + vel.y * step }, vel };
}

export const MAX_TYPE_MS = 2500;

export function letterDelayMs(rand: () => number = Math.random, length = 0): number {
  const clicky = 30 + Math.floor(rand() * 31);
  return length > 0 ? Math.min(clicky, MAX_TYPE_MS / length) : clicky;
}
