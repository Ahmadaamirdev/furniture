/** Floor displacement in metres. Relative drags avoid jumping when a finger
 * lands near the horizon, where a ray/floor intersection becomes unstable. */
export function floorDrag(dx: number, dy: number, metresPerPixel: number, heading: number) {
  const right = dx * metresPerPixel;
  const back = dy * metresPerPixel;
  return {
    x: right * Math.cos(heading) + back * Math.sin(heading),
    z: back * Math.cos(heading) - right * Math.sin(heading),
  };
}

export function pinchScale(scale: number, previous: number, current: number) {
  return previous < 4 || current < 4 ? scale : Math.max(0.2, Math.min(4, scale * current / previous));
}

/** Signed floor rotation from two successive screen-space finger vectors. */
export function twistYaw(ax: number, ay: number, bx: number, by: number) {
  if (Math.hypot(ax, ay) < 4 || Math.hypot(bx, by) < 4) return 0;
  return -Math.atan2(ax * by - ay * bx, ax * bx + ay * by);
}
