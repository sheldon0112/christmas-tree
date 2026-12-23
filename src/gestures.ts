export type SceneState = 'CHAOS' | 'FORMED' | 'HEART';

type Point = { x: number; y: number };

export function isHeart([a, b]: Point[][]) {
  if (!a || !b) return false;
  const distance = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y);
  const palm = (distance(a[0], a[9]) + distance(b[0], b[9])) / 2;
  return (
    distance(a[8], b[8]) < palm * 0.72 &&
    distance(a[4], b[4]) < palm * 0.72 &&
    distance(a[9], b[9]) > palm &&
    a[4].y - a[8].y > palm * 0.45 &&
    b[4].y - b[8].y > palm * 0.45
  );
}
