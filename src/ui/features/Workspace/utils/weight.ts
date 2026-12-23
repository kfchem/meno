import { bondKind, bondShare, mostShare, showsLabel, type LayoutOptions } from "../../../../lib/chem/layout2d";
import { BOND_WIDTH_PT, lineShare, widthSaid } from "../../../../lib/chem/weight";
import { layoutAtomOf, layoutBond, layoutBonds } from "../layoutOptions";
import type { Bond, Model } from "../store/types";

/** How wide the bonds a menu is on are drawn, in points - the unit Settings gives the style's line in. */
export type BondWidthNow = {
  /** Their width, all of them; null, where not all alike. */
  now: number | null;
  /** The width the style gives a line. */
  regular: number;
  /** Whether none of them has a width of its own. */
  own: boolean;
  /** The widest any of them can be drawn (lib/chem/layout2d `mostShare`). */
  most: number;
};

/** What a menu's *Weight* and *Label weight* say of the atoms and bonds it is on (docs/EDITOR-2D.md, *Weight*): of its bonds, of its labels - whether they are bold; null, where not all alike - or of both. */
export type WeightNow = { bonds?: BondWidthNow; labels?: { bold: boolean | null } };

/** How wide the style's line is, in points. */
export const linePtOf = (opts: LayoutOptions): number => opts.lineWidthPx / (opts.pointPx ?? 1);

/** How wide the bond `b` is drawn, in points. */
export const bondWidthPt = (b: Bond, opts: LayoutOptions): number => widthSaid(bondShare(opts, layoutBond(b, 0, 1)), linePtOf(opts));

/**
 * How heavy the atoms and bonds of `parts` are drawn, by what of them is drawn: the labels - a carbon that is a corner has none - and
 * the bonds but the bold ones, whose width says which side is nearer. Null where nothing of them can be heavier or lighter.
 */
export function weightOf(model: Pick<Model, "atoms" | "bonds">, parts: { atoms: ReadonlySet<number>; bonds: ReadonlySet<number> }, opts: LayoutOptions): WeightNow | null {
  const index = new Map(model.atoms.map((a, i) => [a.id, i]));
  const lines = layoutBonds(model.bonds.filter((b) => parts.bonds.has(b.id)), index).filter((l) => bondKind(l) !== "bold");
  const bonded = parts.atoms.size ? new Set(model.bonds.flatMap((b) => [b.a, b.b])) : new Set<number>();
  // (an atom alone has its label whatever it is: CH4)
  const labels = model.atoms.filter((a) => parts.atoms.has(a.id) && (!bonded.has(a.id) || showsLabel(layoutAtomOf(a), opts)));
  if (!lines.length && !labels.length) return null;
  const pt = linePtOf(opts);
  const widest = (shares: readonly number[]) => shares.reduce((most, s) => Math.max(most, s), 0);
  const given = new Set(lines.map((l) => widthSaid(lineShare(opts, l.weight), pt)));
  const bold = new Set(labels.map((a) => a.weight === "bold"));
  return {
    ...(lines.length
      ? {
          bonds: {
            // (given one width, the widest any of them is drawn: a hashed bond among them stops short of it)
            now: given.size > 1 ? null : widthSaid(widest(lines.map((l) => bondShare(opts, l))), pt),
            regular: widthSaid(1, pt),
            own: lines.every((l) => l.weight == null),
            most: Math.min(BOND_WIDTH_PT.most, Math.floor(widest(lines.map((l) => mostShare(opts, l))) * pt * 1000 + 1e-6) / 1000),
          },
        }
      : {}),
    ...(labels.length ? { labels: { bold: bold.size > 1 ? null : bold.has(true) } } : {}),
  };
}
