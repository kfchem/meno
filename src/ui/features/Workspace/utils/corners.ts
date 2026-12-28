/** A picture's corners on the page, as it is turned: lower left, lower right, upper right, upper left, before it is. */
export function cornersOf(p: { x: number; y: number; w: number; h: number; turn?: number }): { x: number; y: number }[] {
  const c = Math.cos(p.turn ?? 0);
  const s = Math.sin(p.turn ?? 0);
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([i, j]) => {
    const dx = (i * p.w) / 2;
    const dy = (j * p.h) / 2;
    return { x: p.x + dx * c - dy * s, y: p.y + dx * s + dy * c };
  });
}
