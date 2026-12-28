/**
 * Which structure each line, shape, cap, letter and fill of a drawing is of, for a drawing some structures of which are not shown for
 * now (docs/PRESENTING.md, *Steps*). A layout says where each part laid out by itself ends (`Layout.parts`); a part of several
 * structures - near enough to one another to be laid out together - is laid out once more with each structure in a colour of its own,
 * which every line and shape of it then has, whatever it is drawn over; and a mark that takes no colour is the nearest structure's.
 */
import { layoutMolecule, type Atom, type Bond, type Layout, type LayoutOptions, type TextItem, type Vec2 } from "./layout2d";
import { magnifiedOptions, partBond } from "./layoutStructures";

/** The structure something drawn is of, by its name; or the two of a bond that joins none: a hydrogen bond from one to another. */
export type Owner = number | readonly [number, number];

/** The owner of each of a layout's lines, shapes and filled circles, in their order, and of what lies behind it; and of each of its texts. */
export type InkOwners = { lines: Owner[]; polys: Owner[]; fills: Owner[]; under: Owner[]; texts: Map<TextItem, Owner> };

const KINDS = ["lines", "polys", "fills", "under", "texts"] as const;
type Kind = (typeof KINDS)[number];

/** `named`: each atom's structure, by the atom's id. */
export function inkOwners(layout: Layout, atoms: Atom[], bonds: Bond[], opts: LayoutOptions, named: (id: number) => number): InkOwners {
  const out: Record<Kind, Owner[]> = { lines: [], polys: [], fills: [], under: [], texts: [] };
  const all = { atoms: atoms.map((_, i) => i), bonds: bonds.map((_, k) => k) };
  // (a drawing laid out whole tells no parts: one, of all of it)
  const parts = layout.parts?.map((p) => p.its ?? { atoms: [p.atom], bonds: [] }) ?? [all];
  const local = new Int32Array(atoms.length);
  const from: Record<Kind, number> = { lines: 0, polys: 0, fills: 0, under: 0, texts: 0 };
  parts.forEach((part, p) => {
    const ends = layout.parts?.[p];
    const own = Object.fromEntries(KINDS.map((k) => [k, (layout[k] ?? []).slice(from[k], ends?.[k])])) as { [K in Kind]: NonNullable<Layout[K]> };
    for (const k of KINDS) from[k] += own[k].length;
    const names = new Set(part.atoms.map((i) => named(atoms[i].id)));
    if (names.size === 1) {
      const [only] = names;
      for (const k of KINDS) for (let i = 0; i < own[k].length; i++) out[k].push(only);
      return;
    }
    part.atoms.forEach((i, k) => (local[i] = k));
    const colour = (id: number) => `of ${named(id)}`;
    const between = (b: Bond) => (named(atoms[b.a1].id) === named(atoms[b.a2].id) ? colour(atoms[b.a1].id) : `${colour(atoms[b.a1].id)} ${colour(atoms[b.a2].id)}`);
    const its = part.atoms.map((i) => ({ ...atoms[i], color: colour(atoms[i].id), ...(atoms[i].highlight ? { highlight: colour(atoms[i].id) } : {}) }));
    const theirs = part.bonds.map((k) => partBond({ ...bonds[k], color: between(bonds[k]), ...(bonds[k].highlight ? { highlight: between(bonds[k]) } : {}) }, local));
    const ringFills = opts.ringFills && Object.fromEntries(Object.keys(opts.ringFills).map((key) => [key, colour(Number(key.split("-")[0]))]));
    const again = layoutMolecule(its, theirs, { ...magnifiedOptions(opts, atoms[part.atoms[0]].magnified ?? 1), ...(ringFills ? { ringFills } : {}) }, layout.zoom);
    const nearest = nearestOf(part.atoms.map((i) => atoms[i]), theirs, named);
    for (const k of KINDS) {
      const seen = again[k] ?? [];
      // (each in the same place of its list as it is drawn: a list otherwise long says nothing of it)
      own[k].forEach((x, i) => out[k].push((seen.length === own[k].length ? ownerOf(seen[i].color) : null) ?? nearest(middleOf(x))));
    }
  });
  return { ...out, texts: new Map(out.texts.map((o, i) => [layout.texts[i], o])) };
}

/** Whose a colour given above is; none of any other, or of none. */
function ownerOf(color: string | undefined): Owner | null {
  const [a, b] = [...(color ?? "").matchAll(/of (-?\d+)/g)].map((m) => Number(m[1]));
  return a === undefined ? null : b === undefined || b === a ? a : [a, b];
}

/** About where something drawn is: a line's middle, a shape's points' mean, a circle's or a text's place. */
function middleOf(x: object): Vec2 {
  if ("x1" in x) {
    const l = x as { x1: number; y1: number; x2: number; y2: number };
    return { x: (l.x1 + l.x2) / 2, y: (l.y1 + l.y2) / 2 };
  }
  if ("points" in x) {
    const { points } = x as { points: readonly Vec2[] };
    const n = Math.max(1, points.length);
    return { x: points.reduce((s, p) => s + p.x, 0) / n, y: points.reduce((s, p) => s + p.y, 0) / n };
  }
  return "c" in x ? (x as { c: Vec2 }).c : (x as Vec2);
}

/** The structure whose bond, or atom, a place is nearest to. */
function nearestOf(atoms: readonly Atom[], bonds: readonly Bond[], named: (id: number) => number): (p: Vec2) => number {
  const of = atoms.map((a) => named(a.id));
  return (p) => {
    let best = Infinity;
    let name = of[0];
    const take = (d: number, i: number) => {
      if (d < best) [best, name] = [d, of[i]];
    };
    atoms.forEach((a, i) => take(Math.hypot(p.x - a.x, p.y - a.y), i));
    for (const b of bonds) {
      if (of[b.a1] !== of[b.a2]) continue;
      const [a, c] = [atoms[b.a1], atoms[b.a2]];
      const [dx, dy] = [c.x - a.x, c.y - a.y];
      const t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
      take(Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy), b.a1);
    }
    return name;
  };
}
