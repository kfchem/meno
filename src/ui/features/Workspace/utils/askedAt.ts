/** How wide a card asked over the canvas is, by half, in pixels (AskCard): its middle kept this far from the canvas's sides. */
const HALF_WIDE = 210;

/**
 * Where a card asked about something at `point` (in the window's pixels)
 * stands on the canvas (`canvas`, its box in the window): its middle at the
 * point, a little below it, kept within the canvas; none - the top of the
 * canvas - where there is no point, or no canvas.
 */
export function askedAt(point: { x: number; y: number } | null, canvas: { left: number; top: number; width: number; height: number } | undefined): { left: number; top: number } | undefined {
  if (!point || !canvas) return undefined;
  const left = Math.min(Math.max(point.x - canvas.left, Math.min(HALF_WIDE, canvas.width / 2)), Math.max(canvas.width - HALF_WIDE, canvas.width / 2));
  const top = Math.min(Math.max(point.y - canvas.top + 16, 12), Math.max(12, canvas.height - 160));
  return { left, top };
}
