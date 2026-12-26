import { arrowMeasures, arrowPath, arrowPieces, type ArrowForm, type ArrowKind, type ArrowLook } from "./reactionArrow";
import { bondFraction, resolveStyle, type DrawingStyle } from "./style";
import { greatest, least } from "./lists";

/**
 * A reaction as it is drawn: its structures, its arrow, and the "+" signs
 * between the structures on either side of it - how a "+" is drawn, and
 * which structure a drawing makes a reactant, a product or a reagent.
 */

type P = { x: number; y: number };

/** A reaction arrow as the editor holds one: its middle, which way it points, and how long it is. */
export type SchemeArrow = { x: number; y: number; angle: number; length: number };

/** A "+": where its middle is. */
export type SchemePlus = { x: number; y: number };

/** A "+"'s measures, in the drawing's units: across it, and its bars' thickness. */
export type PlusMeasures = { size: number; thickness: number };

/**
 * How wide a "+" is, as a fraction of the labels' font size: about the
 * width of the sign set in a label's typeface.
 */
const PLUS_SIZE = 0.6;

/**
 * The measures `style` gives a "+", with a bond `bondLength` long in the
 * drawing's units: about as wide as the sign set in its labels' typeface,
 * its bars as thick as a bond's line.
 */
export function plusMeasures(style: DrawingStyle, bondLength: number): PlusMeasures {
  return {
    size: PLUS_SIZE * bondFraction(style.fontSize, style) * bondLength,
    thickness: bondFraction(style.lineThickness, style) * bondLength,
  };
}

/** The outline of a "+" centred `at`, anticlockwise from the lower right of its right arm. */
export function plusOutline(at: P, m: PlusMeasures): P[] {
  const h = Math.max(0, m.size / 2);
  const t = Math.min(Math.max(0, m.thickness / 2), h);
  if (!(h > 0)) return [];
  const corners: [number, number][] = [
    [h, -t], [h, t], [t, t], [t, h], [-t, h], [-t, t],
    [-h, t], [-h, -t], [-t, -t], [-t, -h], [t, -h], [t, -t],
  ];
  return corners.map(([x, y]) => ({ x: at.x + x, y: at.y + y }));
}

/**
 * Whether an arrow means a reaction - what is drawn before its tail the
 * reactants and what is past its point the products - or, as `{ why }`,
 * what it means instead. A plain, dashed or bent arrow does, and an
 * equilibrium, read as drawn, its tail side the reactants. A crossed-out
 * arrow says the reaction does not happen; a retrosynthetic one has its
 * target at the tail and its precursors at the point, the sides the other
 * way round; a line with no head does not say which way the reaction goes
 * (a connector, not a reaction); a two-headed one, not an equilibrium, joins
 * resonance forms of one species; a dipole arrow shows a direction by one
 * molecule; and one with several heads by branches is as many reactions, one
 * to each head from what stands at its tail (lib/chem/arrowBranches
 * `reactionsOf`), where a map is of one. One rule for everything that reads
 * a drawn reaction: an atom map, an RXN file, a set's roles. `use` is what it is read
 * for, said in the words of the reason ("map it", "export it").
 */
export function reactionMeant(arrow: { kind?: ArrowKind | null; heads?: 0 | 1 | 2; branches?: readonly unknown[] }, use: "map" | "export" = "map"): true | { why: string } {
  if (arrow.kind === "noReaction") return { why: "a crossed-out arrow: no reaction" };
  if (arrow.kind === "retrosynthetic") return { why: `a retrosynthetic arrow: draw the reaction forward to ${use} it` };
  if (arrow.kind === "dipole") return { why: "a dipole arrow: no reaction" };
  if (arrow.kind === "equilibrium") return true;
  if (arrow.heads === 0) return { why: "a line with no head: draw its head to say which way the reaction goes" };
  if (arrow.heads === 2) return { why: "a two-headed arrow joins resonance forms, not a reaction" };
  if (arrow.branches?.length) return { why: `each head of a branched arrow is a reaction of its own: draw an arrow to each product to ${use} it` };
  return true;
}

/**
 * Whether an arrow stands between structures, as a scheme's arrows do -
 * whatever it says of them. A dipole arrow does not: it is drawn by one
 * molecule, and what reads a drawn reaction or scheme passes it over as if
 * it were not there.
 */
export function betweenStructures(arrow: { kind?: ArrowKind | null }): boolean {
  return arrow.kind !== "dipole";
}

/** An arrow's tail and point. */
export function arrowEnds(a: SchemeArrow): { from: P; to: P } {
  const dx = (Math.cos(a.angle) * a.length) / 2;
  const dy = (Math.sin(a.angle) * a.length) / 2;
  return { from: { x: a.x - dx, y: a.y - dy }, to: { x: a.x + dx, y: a.y + dy } };
}

/** The points an arrow's line runs through: its tail, the corners it turns at, its point. */
export function arrowPoints(a: SchemeArrow & Pick<ArrowForm, "corners">): P[] {
  const { from, to } = arrowEnds(a);
  return arrowPath(from, to, a.corners);
}

/**
 * The straight line an arrow's words are over and under: the arrow itself,
 * where it runs straight; where it turns, the longest stretch of it - its
 * middle, which way it runs, how long it is.
 */
export function wordsLine<A extends SchemeArrow & Pick<ArrowForm, "corners">>(a: A): A {
  if (!a.corners?.length) return a;
  const pts = arrowPoints(a);
  let best = 0;
  let longest = -1;
  for (let i = 1; i < pts.length; i++) {
    const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    if (l > longest) [best, longest] = [i, l];
  }
  const p = pts[best - 1];
  const q = pts[best];
  return { ...a, x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, angle: Math.atan2(q.y - p.y, q.x - p.x), length: longest };
}

type RoleAtom = { id: number; x: number; y: number; sgroups?: readonly { id: number }[] };
type RoleBond = { a: number; b: number; endpoints?: readonly number[] };

/**
 * Whether a "+" stands between the middles `p` and `q`: on the line from
 * the one to the other, between them, and within a bond (`bondLength`) of it.
 */
function plusOnLine(p: P, q: P, pluses: readonly SchemePlus[], bondLength: number): boolean {
  return pluses.some((s) => onLineBetween(s, p, q, bondLength));
}

/** Whether the "+" `s` stands on the line from `p` to `q`, between them, and within a bond (`bondLength`) of it. */
function onLineBetween(s: SchemePlus, p: P, q: P, bondLength: number): boolean {
  const d = { x: q.x - p.x, y: q.y - p.y };
  const len2 = d.x * d.x + d.y * d.y;
  if (!(len2 > 0)) return false;
  const t = ((s.x - p.x) * d.x + (s.y - p.y) * d.y) / len2;
  const off = Math.abs((s.x - p.x) * d.y - (s.y - p.y) * d.x) / Math.sqrt(len2);
  return t > 0 && t < 1 && off < bondLength;
}

/** A drawn reaction's molecules by role, each the ids of its atoms. */
export type ReactionRoles = { reactants: number[][]; products: number[][]; reagents: number[][] };

/**
 * The molecules a drawing of one reaction holds, by role:
 *
 * - a structure is what is joined by its bonds - a haptic bond's to the
 *   atoms it reaches, an Sgroup's atoms to one another;
 * - what lies before the arrow's tail, along the arrow, is a reactant;
 *   past its point, a product; alongside it - above or below - a reagent;
 * - two structures in one role are one molecule, a salt drawn as its ions,
 *   where they lie less than a bond (`bondLength`) apart and no "+" stands
 *   between them; otherwise they are two.
 *
 * Each in the order they are drawn along the arrow, a reagent to its left
 * (above, for an arrow pointing right) before one to its right.
 */
export function reactionRoles(
  model: { atoms: readonly RoleAtom[]; bonds: readonly RoleBond[] },
  arrow: SchemeArrow,
  pluses: readonly SchemePlus[],
  bondLength: number,
): ReactionRoles {
  const parent = new Map<number, number>(model.atoms.map((a) => [a.id, a.id]));
  const find = (id: number): number => {
    let r = id;
    while (parent.get(r) !== r) r = parent.get(r)!;
    parent.set(id, r);
    return r;
  };
  const join = (a: number, b: number) => {
    if (!parent.has(a) || !parent.has(b)) return;
    parent.set(find(a), find(b));
  };
  for (const b of model.bonds) {
    join(b.a, b.b);
    for (const e of b.endpoints ?? []) join(b.a, e);
  }
  const inGroup = new Map<number, number>();
  for (const a of model.atoms) {
    for (const g of a.sgroups ?? []) {
      const first = inGroup.get(g.id);
      if (first == null) inGroup.set(g.id, a.id);
      else join(first, a.id);
    }
  }
  const atomsOf = new Map<number, RoleAtom[]>();
  for (const a of model.atoms) {
    const r = find(a.id);
    atomsOf.set(r, [...(atomsOf.get(r) ?? []), a]);
  }

  const { from } = arrowEnds(arrow);
  const u = { x: Math.cos(arrow.angle), y: Math.sin(arrow.angle) };
  type Piece = { ids: number[]; min: P; max: P; c: P; along: number; across: number; role: keyof ReactionRoles };
  const pieces: Piece[] = [...atomsOf.values()].map((atoms) => {
    const xs = atoms.map((a) => a.x);
    const ys = atoms.map((a) => a.y);
    const min = { x: least(xs), y: least(ys) };
    const max = { x: greatest(xs), y: greatest(ys) };
    const c = { x: (min.x + max.x) / 2, y: (min.y + max.y) / 2 };
    const along = (c.x - from.x) * u.x + (c.y - from.y) * u.y;
    // (to the arrow's left is positive)
    const across = (c.y - from.y) * u.x - (c.x - from.x) * u.y;
    const role = along < 0 ? "reactants" : along > arrow.length ? "products" : "reagents";
    return { ids: atoms.map((a) => a.id), min, max, c, along, across, role };
  });

  const plusBetween = (p: Piece, q: Piece) => plusOnLine(p.c, q.c, pluses, bondLength);
  const gap = (p: Piece, q: Piece) =>
    Math.hypot(
      Math.max(0, p.min.x - q.max.x, q.min.x - p.max.x),
      Math.max(0, p.min.y - q.max.y, q.min.y - p.max.y),
    );
  const molecule = pieces.map((_, i) => i);
  const top = (i: number): number => (molecule[i] === i ? i : (molecule[i] = top(molecule[i])));
  for (let i = 0; i < pieces.length; i++) {
    for (let j = i + 1; j < pieces.length; j++) {
      const p = pieces[i];
      const q = pieces[j];
      if (p.role === q.role && gap(p, q) < bondLength && !plusBetween(p, q)) molecule[top(i)] = top(j);
    }
  }
  const molecules = new Map<number, Piece[]>();
  pieces.forEach((p, i) => molecules.set(top(i), [...(molecules.get(top(i)) ?? []), p]));

  type Placed = { ids: number[]; along: number; across: number };
  const byRole: Record<keyof ReactionRoles, Placed[]> = { reactants: [], products: [], reagents: [] };
  for (const ps of molecules.values()) {
    const mean = (f: (p: Piece) => number) => ps.reduce((s, p) => s + f(p), 0) / ps.length;
    byRole[ps[0].role].push({ ids: ps.flatMap((p) => p.ids), along: mean((p) => p.along), across: mean((p) => p.across) });
  }
  const alongIt = (a: Placed, b: Placed) => a.along - b.along;
  // (to the arrow's left first: above one pointing right)
  const side = (m: Placed) => (m.across >= 0 ? 0 : 1);
  return {
    reactants: byRole.reactants.sort(alongIt).map((m) => m.ids),
    products: byRole.products.sort(alongIt).map((m) => m.ids),
    reagents: byRole.reagents.sort((a, b) => side(a) - side(b) || alongIt(a, b)).map((m) => m.ids),
  };
}

/**
 * `items` in reading order, by where each is (`at`; up is up): in rows top
 * to bottom - a row is those whose heights lie within `rowGap` of its
 * highest - and each row left to right.
 */
export function inReadingOrder<T>(items: readonly T[], at: (t: T) => P, rowGap: number): T[] {
  const rows: T[][] = [];
  let top = Infinity;
  for (const t of [...items].sort((p, q) => at(q).y - at(p).y)) {
    if (!rows.length || top - at(t).y > rowGap) {
      rows.push([]);
      top = at(t).y;
    }
    rows[rows.length - 1].push(t);
  }
  return rows.flatMap((row) => row.sort((p, q) => at(p).x - at(q).x));
}

/**
 * How near an arrow's tail or point the first compound of that side must
 * stand, in bonds: as near as the atom map and an RXN file take it.
 */
const STEP_NEAR_BONDS = 5;

/** How near both molecules a "+" between them stands, in bonds: about a bond from each, as one is set. */
const PLUS_NEAR_BONDS = 2;

/**
 * The compounds of one step of a scheme, as *Number compounds* reads them
 * (docs/EDITOR-2D.md, *Numbering a scheme's compounds*): on each side, the
 * molecule nearest that end of the arrow - its tail for the reactants, its
 * point for the products - within five bonds of it, and those joined to it,
 * one after another, by a "+" between them - on the line between their
 * middles, and within two bonds of each; each a molecule as
 * `reactionRoles` makes one, a salt drawn as its ions one. Reagents over or
 * under the arrow are of neither side, nor is a structure with only space
 * between it and the side: another row's, or another step's. Each side in
 * reading order (`inReadingOrder`, a row half a bond high); by atom id,
 * each molecule's atoms.
 */
export function stepSides(
  model: { atoms: readonly RoleAtom[]; bonds: readonly RoleBond[] },
  arrow: SchemeArrow,
  pluses: readonly SchemePlus[],
  bondLength: number,
): { reactants: number[][]; products: number[][] } {
  const roles = reactionRoles(model, arrow, pluses, bondLength);
  const byId = new Map(model.atoms.map((a) => [a.id, a]));
  type Placed = { ids: number[]; min: P; max: P; c: P };
  const placed = (ids: number[]): Placed => {
    const atoms = ids.map((id) => byId.get(id)!);
    const min = { x: least(atoms.map((a) => a.x)), y: least(atoms.map((a) => a.y)) };
    const max = { x: greatest(atoms.map((a) => a.x)), y: greatest(atoms.map((a) => a.y)) };
    return { ids, min, max, c: { x: (min.x + max.x) / 2, y: (min.y + max.y) / 2 } };
  };
  const { from, to } = arrowEnds(arrow);
  const gap = (m: Placed, at: P) => Math.hypot(Math.max(0, m.min.x - at.x, at.x - m.max.x), Math.max(0, m.min.y - at.y, at.y - m.max.y));
  const plusJoins = (m: Placed, n: Placed) =>
    pluses.some((s) => onLineBetween(s, m.c, n.c, bondLength) && gap(m, s) < PLUS_NEAR_BONDS * bondLength && gap(n, s) < PLUS_NEAR_BONDS * bondLength);
  const side = (molecules: number[][], end: P): number[][] => {
    const all = molecules.map(placed);
    const first = all.filter((m) => gap(m, end) < STEP_NEAR_BONDS * bondLength).sort((p, q) => gap(p, end) - gap(q, end))[0];
    if (!first) return [];
    const taken = [first];
    for (let grown = true; grown; ) {
      grown = false;
      for (const m of all)
        if (!taken.includes(m) && taken.some((t) => plusJoins(t, m))) {
          taken.push(m);
          grown = true;
        }
    }
    return inReadingOrder(taken, (m) => m.c, bondLength / 2).map((m) => m.ids);
  };
  return { reactants: side(roles.reactants, from), products: side(roles.products, to) };
}

/** A step of a scheme as numbering takes it: where its arrow's middle is, and its compounds on either side, each by its key, in reading order. */
export type NumberedStep<K> = { at: P; reactants: readonly K[]; products: readonly K[] };

/**
 * A scheme's compounds in the order *Number compounds* numbers them: its
 * steps in reading order by their arrows' middles (`inReadingOrder`, a row
 * `rowGap` high) - rows top to bottom, each left to right - each step's
 * reactants before its products; a compound, by its key, once, where it
 * is first met. The same key for a compound drawn twice gives it one
 * number.
 */
export function compoundsInReadingOrder<K>(steps: readonly NumberedStep<K>[], rowGap: number): K[] {
  const seen = new Set<K>();
  const out: K[] = [];
  for (const step of inReadingOrder(steps, (s) => s.at, rowGap))
    for (const key of [...step.reactants, ...step.products])
      if (!seen.has(key)) {
        seen.add(key);
        out.push(key);
      }
  return out;
}

/**
 * A compound's number as typed, or as it stands under a compound - a scheme
 * numbered from 5, or what it was numbered from read back off its numbers:
 * a whole number, 1 or more, in digits alone (spaces round them aside);
 * null for anything else - 0, 2.5, 5a, -3.
 */
export function compoundNumberTyped(text: string): number | null {
  const t = text.trim();
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return n >= 1 && Number.isSafeInteger(n) ? n : null;
}

/**
 * Whether the compounds on an arrow's sides are numbered as compounds of
 * a scheme: not where it joins resonance forms of one species (two heads,
 * not an equilibrium), nor where it is a line with no head, which says no
 * way to read, nor where it is a dipole's, by one molecule.
 */
export function stepNumbered(arrow: { kind?: ArrowKind | null; heads?: 0 | 1 | 2 }): boolean {
  if (!betweenStructures(arrow)) return false;
  if (arrow.kind === "equilibrium" || arrow.kind === "retrosynthetic" || arrow.kind === "noReaction") return true;
  return arrow.heads !== 0 && arrow.heads !== 2;
}

/** A scheme's arrow as a picture is given it: where it lies, its form, what it sets for itself, its colour. */
type DrawnArrow = SchemeArrow & ArrowForm & { look?: ArrowLook; color?: string };

/**
 * What a picture of a scheme fills - each arrow's pieces as `style` and its
 * form draw them, over what it sets for itself, in its colour where it has
 * one; each "+" - with a bond `bondLength` long.
 */
export function schemePieces(
  scheme: { arrows?: readonly DrawnArrow[]; pluses?: readonly SchemePlus[] },
  style: DrawingStyle,
  bondLength: number,
): { points: P[]; color?: string }[] {
  const plus = plusMeasures(style, bondLength);
  return [
    ...(scheme.arrows ?? []).flatMap((a) => {
      const { from, to } = arrowEnds(a);
      return arrowPieces(from, to, a, arrowMeasures(resolveStyle(style, a.look), bondLength)).map((points) => ({ points, ...(a.color ? { color: a.color } : {}) }));
    }),
    ...(scheme.pluses ?? []).map((p) => ({ points: plusOutline(p, plus) })),
  ].filter((o) => o.points.length > 2);
}

/** The outlines of a scheme's arrows and pluses (`schemePieces`), their colours aside. */
export function schemeOutlines(scheme: { arrows?: readonly DrawnArrow[]; pluses?: readonly SchemePlus[] }, style: DrawingStyle, bondLength: number): P[][] {
  return schemePieces(scheme, style, bondLength).map((o) => o.points);
}

/** A new reaction arrow's length, in bonds: what a file's arrow is given too. */
export const ARROW_LENGTH_BONDS = 8 / 3;

/** The steps an arrow's direction is drawn in: 15 degrees, as a bond's. */
export const ARROW_STEP = Math.PI / 12;

/** A direction (radians) taken to the nearest whole `step`. */
export function steppedAngle(angle: number, step: number): number {
  return Math.round(angle / step) * step;
}

/**
 * Where an arrow drawn from `from` ends for a pointer at `pointer`: its
 * direction in steps of 15 degrees - level and upright among them - its
 * length as pointed; as pointed, with `free`.
 */
export function drawnArrowPoint(from: P, pointer: P, free = false): P {
  if (free) return { x: pointer.x, y: pointer.y };
  const len = Math.hypot(pointer.x - from.x, pointer.y - from.y);
  const angle = steppedAngle(Math.atan2(pointer.y - from.y, pointer.x - from.x), ARROW_STEP);
  return { x: from.x + len * Math.cos(angle), y: from.y + len * Math.sin(angle) };
}

/**
 * The arrow with one end - its point (`head`) or its tail - taken to
 * `pointer`, the other end staying at `fixed`: its direction a multiple of
 * `step` radians where one is given, its length no less than `minLength`.
 */
export function reshapedArrow(
  end: "head" | "tail",
  fixed: P,
  pointer: P,
  { step, minLength }: { step?: number; minLength: number },
): SchemeArrow {
  let angle = Math.atan2(pointer.y - fixed.y, pointer.x - fixed.x);
  if (step) angle = steppedAngle(angle, step);
  const length = Math.max(minLength, Math.hypot(pointer.x - fixed.x, pointer.y - fixed.y));
  const moving = { x: fixed.x + Math.cos(angle) * length, y: fixed.y + Math.sin(angle) * length };
  const [from, to] = end === "head" ? [fixed, moving] : [moving, fixed];
  return {
    x: (from.x + to.x) / 2,
    y: (from.y + to.y) / 2,
    angle: Math.atan2(to.y - from.y, to.x - from.x),
    length,
  };
}
