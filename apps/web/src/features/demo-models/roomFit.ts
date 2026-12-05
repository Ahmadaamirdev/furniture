export interface FloorPoint { x: number; y: number; z: number }

export function floorArea(left: FloorPoint, right: FloorPoint, front: FloorPoint) {
  const dx = right.x - left.x;
  const dz = right.z - left.z;
  const width = Math.hypot(dx, dz);
  if (width < 0.15 || Math.max(Math.abs(right.y - left.y), Math.abs(front.y - left.y)) > 0.06) return null;
  const ux = dx / width;
  const uz = dz / width;
  const depth = (front.z - left.z) * ux - (front.x - left.x) * uz;
  if (depth < 0.15) return null;
  return { left, width, depth, ux, uz, yaw: -Math.atan2(uz, ux) };
}

export type FloorArea = NonNullable<ReturnType<typeof floorArea>>;

export function fitClearance(area: FloorArea, point: FloorPoint, yaw: number, width: number, depth: number) {
  const dx = point.x - area.left.x;
  const dz = point.z - area.left.z;
  const x = dx * area.ux + dz * area.uz;
  const z = dz * area.ux - dx * area.uz;
  const c = Math.abs(Math.cos(yaw - area.yaw));
  const s = Math.abs(Math.sin(yaw - area.yaw));
  const halfX = (c * width + s * depth) / 2;
  const halfZ = (s * width + c * depth) / 2;
  return { left: x - halfX, right: area.width - x - halfX, back: z - halfZ, front: area.depth - z - halfZ };
}
