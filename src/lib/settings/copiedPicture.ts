/**
 * What Settings says of the last copy's picture, under its resolution
 * (Files, *Copied pictures*): that a structure was too large to be drawn at
 * the one chosen, and the one its picture has. Kept while Meno runs.
 */
import { create } from "zustand";

/** The last copy's picture made at a lower resolution than `asked` (dpi): the one it has. Null where it has the one asked for. */
export type Lowered = { asked: number; made: number } | null;

export const useCopiedPicture = create<{ lowered: Lowered }>(() => ({ lowered: null }));

/** Notes the resolution a copy's picture was `made` at, `asked` for: whole dpi, a part of one lost to rounding no difference. */
export function pictureCopiedAt(asked: number, made: number): void {
  const whole = Math.floor(made + 1e-6);
  useCopiedPicture.setState({ lowered: whole < asked ? { asked, made: whole } : null });
}

/** What Settings says of it beside the resolution `chosen` now; nothing where that is no more than the picture has. */
export function loweredSaid(lowered: Lowered, chosen: number): string | null {
  if (!lowered || chosen <= lowered.made) return null;
  return `The last copy was too large for ${lowered.asked} dpi: its picture is at ${lowered.made} dpi.`;
}
