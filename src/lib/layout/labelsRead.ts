/**
 * Where a drawing's labels land, drawn as the page draws it - in the app's default style, by the drawing code itself
 * (lib/chem/layout2d): each label read the way it is put to read, its symbol, its H and the H's count, each glyph as the font
 * shapes it. A glyph lands on a bond where it comes within `LANDS_WITHIN` of the bond's line or wedge - a bond of the label's own
 * atom apart, which is trimmed to it - and on another label where it comes as near to one of that label's glyphs. Everything at
 * bond length 1.
 */
import { buildAllPrimitives, buildTextLabels, implicitHydrogens, labelHulls, labelSetOf, placeLabel, runFont, SUP_RISE, type Atom, type Bond, type LayoutOptions, type TextItem } from "../chem/layout2d";
import { doubleBondSides } from "../chem/doubleSides";
import { labelFont, letterPlaces } from "../chem/labelFonts";
import { DEFAULT_STYLE_CHOICE, layoutOptionsFor, styleOf } from "../chem/style";
import { NOMINAL_BOND_LENGTH } from "../chem/acs";
import type { AbbreviationStructure } from "../chem/molecule";
import type { LabelSide } from "./names";
import type { Point } from "./geometry";
import * as ownMath from "../ownMath";

const OPTIONS = layoutOptionsFor(styleOf(DEFAULT_STYLE_CHOICE), NOMINAL_BOND_LENGTH, { units: "world", minLinePx: 0 });
const ZOOM = 40;

/**
 * How near a glyph may come to a bond's line, past the line's own half width, or to another label's glyph, in bond lengths,
 * before it lies on it: a hair's breadth - nearer, the two read as touching.
 */
export const LANDS_WITHIN = 0.02;

/** An atom of the drawing read: where it is, what it is, how many H it carries, the way its label is put to read, and what stands behind it where that says how it is written. */
export type ReadAtom = { x: number; y: number; el: string; hs: number; charge?: number; side?: LabelSide; reads?: LabelSide; behind?: AbbreviationStructure };
/** A bond of the drawing read, by its atoms' places, with its wedge where it has one (narrow at `narrow`). */
export type ReadBond = { a: number; b: number; order: number; stereo?: "up" | "down"; narrow?: number };

/**
 * How near another bond may come to a label's glyph, past the line's own half width, before it runs through the label
 * (`labelsCrossed`), in bond lengths: the clearance the style keeps a label's own bonds off it (lib/chem/layout2d, about a
 * sixth of the font). Nearer, the bond reads as joined to the label or drawn through it - an OH's H against a wedge beside it.
 */
export const LABEL_CLEARANCE = (OPTIONS.labelMarginPx ?? OPTIONS.fontPx * 0.16) / NOMINAL_BOND_LENGTH;

/**
 * Each place where a label lands, by atom (`id`, each atom's name; unset, its place): `a/b-c`, a glyph of atom a's label on the
 * bond b-c; `a~b`, a glyph of atom a's label on one of atom b's. A glyph lands on a bond within `within` of its line (past its
 * half width) or wedge: `LANDS_WITHIN`, touching; `LABEL_CLEARANCE`, through the room the page keeps round a label. Of the labels
 * of the atoms `of` only, where given - every atom still drawn as it is - and only where they land on a bond.
 */
export function labelsLanding(
  atoms: readonly ReadAtom[],
  bonds: readonly ReadBond[],
  id: (i: number) => string = String,
  within = LANDS_WITHIN,
  of?: ReadonlySet<number>,
  onLabels = LANDS_WITHIN,
): Set<string> {
  const { drawnAtoms, drawnBonds } = drawnOf(atoms, bonds);
  return labelsLandingIn(drawnAtoms, drawnBonds, OPTIONS, id, within, of, onLabels);
}

/** A drawing's labels, and all it is drawn with. */
type DrawnAs = { readonly labels: TextItem[]; readonly drawn: ReturnType<typeof buildAllPrimitives> };

/** A drawing as `as` draws it: its labels and the rest each made once, when first asked for, and kept with the drawing, of which more than one thing is asked in turn. */
function drawnIn(atoms: readonly Atom[], bonds: readonly Bond[], as: LayoutOptions): DrawnAs {
  let of = drawnBefore.get(atoms);
  if (!of || of.bonds !== bonds) drawnBefore.set(atoms, (of = { bonds, as: new Map() }));
  let had = of.as.get(as);
  if (!had) {
    const tagged = bonds.map((b, k) => ({ ...b, color: tag(k) }));
    let labels: TextItem[] | undefined;
    let drawn: DrawnAs["drawn"] | undefined;
    had = {
      get labels() {
        return (labels ??= buildTextLabels([...atoms], as, tagged));
      },
      get drawn() {
        return (drawn ??= buildAllPrimitives([...atoms], tagged, as, ZOOM, this.labels));
      },
    };
    of.as.set(as, had);
  }
  return had;
}
const drawnBefore = new WeakMap<readonly Atom[], { bonds: readonly Bond[]; as: Map<LayoutOptions, DrawnAs> }>();

/** The same of a drawing as the page has it - `atoms` and `bonds` as it gives them to be drawn, at its own scale -, drawn as `as` says: the rest as `labelsLanding`. */
export function labelsLandingIn(
  atoms: readonly Atom[],
  bonds: readonly Bond[],
  as: LayoutOptions,
  id: (i: number) => string = String,
  within = LANDS_WITHIN,
  of?: ReadonlySet<number>,
  onLabels = LANDS_WITHIN,
): Set<string> {
  const { labels, drawn } = drawnIn(atoms, bonds, as);
  return landed(labels, drawn, new Map(bonds.map((b, k) => [tag(k), [b.a1, b.a2] as const])), id, within, of, onLabels, as);
}

/**
 * How far apart two labels' letters on one height must stand, in the labels' own font size, not to read as one word. Two letters of one
 * word stand 0.13 of it apart (the middle one of the labels a complex has, in Meno's five styles; 0.03 to 0.19), and a letter is 0.5 of it
 * wide: a letter's gap, and half a letter more.
 */
export const WORDS_APART = 0.4;
/** How much of a letter's height two labels' lines may share and still not be on one height: past it, the H2 of an NH2 and the Pd beside it read as H2Pd. */
export const LINES_SHARE = 1 / 3;

/** A line of a label as it is drawn, in bond lengths: from where to where across, its baseline, and whether its atom's symbol is on it. */
type Line = { x0: number; x1: number; base: number; symbol: boolean };

/** The lines of a label: its symbol's, and the one its H stand on over or under that. */
function linesOf(t: TextItem, as: LayoutOptions, set: ReturnType<typeof labelSetOf>): Line[] {
  const L = NOMINAL_BOND_LENGTH;
  const runs = t.runs ?? [{ text: t.text }];
  const anchor = Math.min(t.anchorRun ?? 0, runs.length - 1);
  const out: Line[] = [];
  for (const [k, run] of placeLabel(t, as.fontPx, set).entries()) {
    const raised = runs[k].sub ? -set.subscriptDrop : runs[k].sup || run.mark ? (set.superscriptRise ?? SUP_RISE) : 0;
    const base = (run.y - raised * as.fontPx) / L;
    const face = runFont(run, set);
    const letters = [...run.text];
    const ends = run.mark ? [] : [face.hull(letters[0] ?? " "), face.hull(letters[letters.length - 1] ?? " ")];
    const last = run.mark ? 0 : letterPlaces(face, run.text)[letters.length - 1];
    const x0 = (run.x + (ends[0]?.length ? Math.min(...ends[0].map((p) => p.x)) * run.size : 0)) / L;
    const x1 = (run.x + (run.mark ? run.size : (last + (ends[1]?.length ? Math.max(...ends[1].map((p) => p.x)) : 0)) * run.size)) / L;
    const line = out.find((l) => Math.abs(l.base - base) < 1e-6);
    if (!line) out.push({ x0, x1, base, symbol: k === anchor });
    else Object.assign(line, { x0: Math.min(line.x0, x0), x1: Math.max(line.x1, x1), symbol: line.symbol || k === anchor });
  }
  return out;
}

/**
 * Each two labels that read as one word, by atom, as `labelsLandingIn` names them (`a~b`): a line of the one on the height of a line of the
 * other (`LINES_SHARE`) and nearer it than `WORDS_APART`. Two symbols with a bond between them do not: the bond parts them.
 */
export function labelsReadingOn(atoms: readonly Atom[], bonds: readonly Bond[], as: LayoutOptions, id: (i: number) => string = String): Set<string> {
  const out = new Set<string>();
  const set = labelSetOf(as);
  const font = as.fontPx / NOMINAL_BOND_LENGTH;
  const labels = drawnIn(atoms, bonds, as).labels.flatMap((t) => (t.atom == null || t.beside ? [] : [{ atom: t.atom, lines: linesOf(t, as, set) }]));
  const bound = new Set(bonds.flatMap((b) => [`${b.a1} ${b.a2}`, `${b.a2} ${b.a1}`]));
  const near = font * WORDS_APART;
  const high = font * labelFont(set.fontFamily).capHeight * (1 - LINES_SHARE);
  labels.forEach((p, i) => {
    for (const q of labels.slice(i + 1)) {
      const joined = bound.has(`${p.atom} ${q.atom}`);
      const on = p.lines.some((l) => q.lines.some((k) => !(joined && l.symbol && k.symbol) && Math.abs(l.base - k.base) < high && Math.max(k.x0 - l.x1, l.x0 - k.x1) < near));
      if (on) out.add([id(p.atom), id(q.atom)].sort().join("~"));
    }
  });
  return out;
}

/**
 * How much nearer than a label's farthest glyph a bond must come to its atom, in bond lengths, to be read for landing on it
 * (`labelsLandingNear`): past any line's offset and half width, any wedge's width and the clearance, with room to spare.
 */
const NEAR_LABEL = 1;

/**
 * How much further out the bonds round those read are drawn, in bond lengths (`labelsLandingNear`): every bond at their atoms
 * and at their neighbours, every bond across them and every small ring they lie in, so that each is drawn as in the whole.
 */
const DRAWN_AROUND = 3;

/**
 * Whether `labelsLandingNear` reads the whole drawing as well on every call and counts where the two differ: for a check run
 * only (scripts/layout/drawings `--check-near`), off in use.
 */
export const nearChecked = { on: false, calls: 0, differ: 0, first: [] as string[] };

/**
 * Where the ink of a structure begins and ends across the page, in bond lengths: its atoms, and every glyph of its labels as the font
 * shapes it, a charge's circle with them.
 */
export function inkAcross(atoms: readonly ReadAtom[], bonds: readonly ReadBond[]): { left: number; right: number } {
  const { drawnAtoms, drawnBonds } = drawnOf(atoms, bonds);
  const set = labelSetOf(OPTIONS);
  let [left, right] = [Infinity, -Infinity];
  for (const { x } of atoms) [left, right] = [Math.min(left, x), Math.max(right, x)];
  for (const t of buildTextLabels(drawnAtoms, OPTIONS, drawnBonds))
    for (const h of labelHulls(t, OPTIONS.fontPx, set)) for (const p of h) [left, right] = [Math.min(left, (t.x + p.x) / NOMINAL_BOND_LENGTH), Math.max(right, (t.x + p.x) / NOMINAL_BOND_LENGTH)];
  return { left, right };
}

/**
 * The same (`labelsLanding`) for the labels of the atoms `of` only, on bonds, read from the part of the drawing round them: the
 * labels, each atom's bonds and the sides of the double bonds worked out from the whole drawing, as the page does, and only the
 * bonds near those labels (`NEAR_LABEL`) drawn - with the bonds round them (`DRAWN_AROUND`) - and read. The same as the whole
 * drawing read (`nearChecked`); quicker on a large drawing.
 */
export function labelsLandingNear(atoms: readonly ReadAtom[], bonds: readonly ReadBond[], of: ReadonlySet<number>, id: (i: number) => string = String, within = LANDS_WITHIN): Set<string> {
  const out = nearOf(atoms, bonds, of, id, within);
  if (nearChecked.on) {
    nearChecked.calls++;
    const whole = [...labelsLanding(atoms, bonds, id, within, of)].sort();
    const near = [...out].sort();
    if (whole.join(" ") !== near.join(" ")) {
      nearChecked.differ++;
      if (nearChecked.first.length < 20) nearChecked.first.push(`whole ${whole.join(" ")} | near ${near.join(" ")}`);
    }
  }
  return out;
}

function nearOf(atoms: readonly ReadAtom[], bonds: readonly ReadBond[], of: ReadonlySet<number>, id: (i: number) => string, within: number): Set<string> {
  const { drawnAtoms, drawnBonds } = drawnOf(atoms, bonds);
  const labels = buildTextLabels(drawnAtoms, OPTIONS, drawnBonds);
  const set = labelSetOf(OPTIONS);
  const L = NOMINAL_BOND_LENGTH;
  // (each label read: its atom, and how far its farthest glyph lies from it)
  const read = labels.flatMap((t) => {
    if (t.atom == null || !of.has(t.atom)) return [];
    const at = atoms[t.atom];
    let far = 0;
    for (const h of labelHulls(t, OPTIONS.fontPx, set)) for (const p of h) far = Math.max(far, ownMath.hypot((t.x + p.x) / L - at.x, (t.y + p.y) / L - at.y));
    return [{ at, far }];
  });
  if (!read.length) return new Set();
  const nearest = (k: number) => Math.min(...read.map((r) => toSegment(r.at, atoms[bonds[k].a], atoms[bonds[k].b]) - r.far));
  const by = bonds.map((_, k) => nearest(k));
  const readBonds = bonds.flatMap((_, k) => (by[k] <= NEAR_LABEL ? [k] : []));
  if (!readBonds.length) return new Set();
  const drawnHere = bonds.flatMap((_, k) => (by[k] <= NEAR_LABEL + DRAWN_AROUND ? [k] : []));
  // (the atoms drawn, each in its place among them; and the side of each double bond as the whole drawing puts it)
  const kept = [...new Set([...of, ...drawnHere.flatMap((k) => [bonds[k].a, bonds[k].b])])].sort((p, q) => p - q);
  const place = new Map(kept.map((a, i) => [a, i]));
  const sides = doubleBondSides(drawnAtoms, drawnBonds, OPTIONS);
  const partAtoms = kept.map((a) => drawnAtoms[a]);
  const partBonds: Bond[] = drawnHere.map((k) => {
    const b = drawnBonds[k];
    const side = sides.get(k);
    return {
      ...b,
      a1: place.get(b.a1)!,
      a2: place.get(b.a2)!,
      ...(b.narrow != null ? { narrow: place.get(b.narrow)! } : {}),
      ...(b.order === 2 ? { doubleMode: side === 1 ? "left" : side === -1 ? "right" : "center" } : {}),
    } as Bond;
  });
  const partLabels = labels.flatMap((t) => (t.atom != null && place.has(t.atom) ? [{ ...t, atom: place.get(t.atom)! }] : []));
  const drawn = buildAllPrimitives(partAtoms, partBonds, OPTIONS, ZOOM, partLabels);
  return landed(
    partLabels,
    drawn,
    new Map(readBonds.map((k) => [tag(k), [place.get(bonds[k].a)!, place.get(bonds[k].b)!] as const])),
    (i) => id(kept[i]),
    within,
    new Set([...of].flatMap((a) => (place.has(a) ? [place.get(a)!] : []))),
  );
}

/** Each bond's tag as drawn: its colour, by which its lines and wedges are told apart. */
const tag = (k: number) => `#bond-${k}`;

/** A drawing's atoms and bonds as the page code takes them (`labelsLanding`): at its scale, each bond tagged by its place. */
function drawnOf(atoms: readonly ReadAtom[], bonds: readonly ReadBond[]): { drawnAtoms: Atom[]; drawnBonds: Bond[] } {
  const L = NOMINAL_BOND_LENGTH;
  const sums = atoms.map(() => 0);
  for (const b of bonds) {
    sums[b.a] += b.order;
    sums[b.b] += b.order;
  }
  const drawnAtoms: Atom[] = atoms.map((a, i) => {
    const usual = implicitHydrogens(a.el, sums[i], a.charge ?? 0);
    return {
      id: i,
      x: a.x * L,
      y: a.y * L,
      el: a.el,
      ...(a.charge ? { charge: a.charge } : {}),
      // (the H it carries, where its element's usual valence would give it other)
      ...(a.el !== "C" && usual !== a.hs ? { valence: sums[i] + a.hs } : {}),
      ...(a.side ? { labelSide: a.side } : {}),
      ...(a.reads ? { reads: a.reads } : {}),
      ...(a.behind ? { abbrev: a.behind } : {}),
    } as Atom;
  });
  const drawnBonds: Bond[] = bonds.map((b, k) => ({
    a1: b.a,
    a2: b.b,
    order: Math.min(3, Math.max(1, Math.round(b.order))) as 1 | 2 | 3,
    color: tag(k),
    ...(b.stereo ? { stereo: b.stereo, narrow: b.narrow ?? b.a } : {}),
  }));
  return { drawnAtoms, drawnBonds };
}

type Box = { x0: number; x1: number; y0: number; y1: number };

function boxOf(ps: readonly Point[]): Box {
  const box = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
  for (const { x, y } of ps) {
    box.x0 = Math.min(box.x0, x);
    box.x1 = Math.max(box.x1, x);
    box.y0 = Math.min(box.y0, y);
    box.y1 = Math.max(box.y1, y);
  }
  return box;
}

const apart = (p: Box, q: Box, by: number) => p.x0 - q.x1 > by || q.x0 - p.x1 > by || p.y0 - q.y1 > by || q.y0 - p.y1 > by;

/** Which of `boxes`, by their places, in order, lie within `by` of `box`. */
function boxesNear(box: Box, boxes: readonly Box[], by: (k: number) => number): number[] {
  const near: number[] = [];
  for (let k = 0; k < boxes.length; k++) if (!apart(box, boxes[k], by(k))) near.push(k);
  return near;
}

/**
 * Where the labels drawn land (`labelsLanding`): on the bonds `ends` gives, by their tags (each its two atoms), and on each other
 * - of the labels of the atoms `of` only, on bonds only, where given.
 */
function landed(
  labels: readonly TextItem[],
  drawn: ReturnType<typeof buildAllPrimitives>,
  ends: ReadonlyMap<string, readonly [number, number]>,
  id: (i: number) => string,
  within: number,
  of?: ReadonlySet<number>,
  onLabels = LANDS_WITHIN,
  as = OPTIONS,
): Set<string> {
  const out = new Set<string>();
  const L = NOMINAL_BOND_LENGTH;
  const set = labelSetOf(as);
  // (each label's glyphs where they lie, by its atom)
  const glyphs = new Map<number, Point[][]>();
  for (const t of labels) {
    if (t.atom == null) continue;
    const hulls = labelHulls(t, as.fontPx, set).map((h) => h.map((p) => ({ x: (t.x + p.x) / L, y: (t.y + p.y) / L })));
    glyphs.set(t.atom, [...(glyphs.get(t.atom) ?? []), ...hulls]);
  }
  if (!glyphs.size) return out;
  // (each bond's shapes as drawn: its lines with their half width - set in pixels at `ZOOM` - and its wedge's shapes)
  const shapes: { ends: readonly [number, number]; points: Point[]; reach: number }[] = [
    ...drawn.lines.flatMap((l) => {
      const e = ends.get(l.color ?? "");
      return e == null ? [] : [{ ends: e, points: [{ x: l.x1 / L, y: l.y1 / L }, { x: l.x2 / L, y: l.y2 / L }], reach: l.widthPx / ZOOM / 2 / L }];
    }),
    ...drawn.polys.flatMap((p) => {
      const e = ends.get(p.color ?? "");
      return e == null ? [] : [{ ends: e, points: p.points.map((q) => ({ x: q.x / L, y: q.y / L })), reach: 0 }];
    }),
  ];
  const boxes = new Map([...glyphs].map(([a, hs]) => [a, hs.map(boxOf)]));
  // (each shape's box and each whole label's, worked out once: most lie far apart, and are passed over by them)
  const shapeBoxes = shapes.map((s) => boxOf(s.points));
  const whole = new Map([...glyphs].map(([a, hs]) => [a, boxOf(hs.flat())]));
  for (const [a, hulls] of glyphs) {
    if (of && !of.has(a)) continue;
    const own = boxes.get(a)!;
    const all = whole.get(a)!;
    for (const k of boxesNear(all, shapeBoxes, (k) => shapes[k].reach + within)) {
      const [s, sb] = [shapes[k], shapeBoxes[k]];
      const [p, q] = s.ends;
      const by = s.reach + within;
      if (p === a || q === a) continue;
      const key = `${id(a)}/${[id(p), id(q)].sort().join("-")}`;
      if (out.has(key)) continue;
      if (hulls.some((h, i) => !apart(own[i], sb, by) && shapesApart(h, s.points) < by)) out.add(key);
    }
    for (const [b, others] of glyphs) {
      if (of) break;
      if (b <= a || apart(all, whole.get(b)!, onLabels)) continue;
      const theirs = boxes.get(b)!;
      if (hulls.some((h, i) => others.some((o, j) => !apart(own[i], theirs[j], onLabels) && shapesApart(h, o) < onLabels))) out.add([id(a), id(b)].sort().join("~"));
    }
  }
  return out;
}

/**
 * The same (`labelsLanding`) of a drawing laid out: `atoms` and `bonds` as given, each atom at `at`, each H drawn on a centre
 * (`stereo.hydrogens`) an atom of its own, named `H` and its centre's name, each wedge on its bond (`to` -1: its centre's drawn H),
 * and each label on an upright bond read as `reads` puts it; of the labels of the atoms `of` only, on bonds, where given, read from
 * the part of the drawing round them (`labelsLandingNear`).
 */
export function landingOf(
  atoms: readonly { el: string; hs?: number; charge?: number; labelSide?: LabelSide; behind?: AbbreviationStructure }[],
  bonds: readonly { a: number; b: number; order: number }[],
  at: (a: number) => Point,
  stereo: { wedges: readonly { from: number; to: number; stereo: "up" | "down" }[]; hydrogens: readonly { on: number; at: Point }[] },
  reads?: readonly (LabelSide | undefined)[],
  within = LANDS_WITHIN,
  of?: ReadonlySet<number>,
  onLabels = LANDS_WITHIN,
): Set<string> {
  const n = atoms.length;
  const read: ReadAtom[] = atoms.map((a, i) => ({
    ...at(i),
    el: a.el,
    hs: a.hs ?? 0,
    ...(a.charge ? { charge: a.charge } : {}),
    ...(a.labelSide ? { side: a.labelSide } : {}),
    ...(reads?.[i] ? { reads: reads[i] } : {}),
    ...(a.behind ? { behind: a.behind } : {}),
  }));
  const drawnBonds: ReadBond[] = bonds.map((b) => ({ a: b.a, b: b.b, order: b.order }));
  const drawnH = new Map<number, number>();
  for (const h of stereo.hydrogens) {
    drawnH.set(h.on, read.length);
    read[h.on] = { ...read[h.on], hs: Math.max(0, read[h.on].hs - 1) };
    read.push({ ...h.at, el: "H", hs: 0 });
    drawnBonds.push({ a: h.on, b: read.length - 1, order: 1 });
  }
  for (const w of stereo.wedges) {
    const to = w.to === -1 ? drawnH.get(w.from) : w.to;
    const k = drawnBonds.findIndex((b) => (b.a === w.from && b.b === to) || (b.b === w.from && b.a === to));
    if (k >= 0) drawnBonds[k] = { ...drawnBonds[k], stereo: w.stereo, narrow: w.from };
  }
  const name = (i: number) => (i < n ? String(i) : `H${stereo.hydrogens[i - n].on}`);
  return of ? labelsLandingNear(read, drawnBonds, of, name, within) : labelsLanding(read, drawnBonds, name, within, undefined, onLabels);
}

/**
 * Each place where a bond runs through a label in a drawing laid out (`landingOf`, the same atoms, bonds, places, stereo and
 * readings): `a/b-c`, a bond b-c not of atom a's own coming within the page's clearance round a label (`LABEL_CLEARANCE`) of one
 * of a's glyphs - its symbol, its H, the H's count.
 */
export function labelsCrossed(
  atoms: Parameters<typeof landingOf>[0],
  bonds: Parameters<typeof landingOf>[1],
  at: Parameters<typeof landingOf>[2],
  stereo: Parameters<typeof landingOf>[3],
  reads?: Parameters<typeof landingOf>[4],
): string[] {
  return [...landingOf(atoms, bonds, at, stereo, reads, LABEL_CLEARANCE)].filter((k) => k.includes("/")).sort();
}

/** How far apart two shapes are - a point, a line, a convex outline - or 0 where they meet or one holds the other. */
function shapesApart(p: readonly Point[], q: readonly Point[]): number {
  if (holds(p, q[0]) || holds(q, p[0])) return 0;
  let least = Infinity;
  const edges = (s: readonly Point[]) => (s.length < 2 ? [[s[0], s[0]]] : s.length === 2 ? [[s[0], s[1]]] : s.map((v, i) => [v, s[(i + 1) % s.length]]));
  for (const [a, b] of edges(p)) {
    for (const [c, d] of edges(q)) {
      if (crosses(a, b, c, d)) return 0;
      least = Math.min(least, toSegment(a, c, d), toSegment(b, c, d), toSegment(c, a, b), toSegment(d, a, b));
    }
  }
  return least;
}

/** Whether a convex outline of three corners or more holds a point. */
function holds(s: readonly Point[], p: Point): boolean {
  if (s.length < 3) return false;
  let sign = 0;
  for (let i = 0; i < s.length; i++) {
    const a = s[i];
    const b = s[(i + 1) % s.length];
    const c = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
    if (Math.abs(c) < 1e-12) continue;
    if (sign && Math.sign(c) !== sign) return false;
    sign = Math.sign(c);
  }
  return true;
}

function crosses(a: Point, b: Point, c: Point, d: Point): boolean {
  const o = (p: Point, q: Point, r: Point) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
}

function toSegment(p: Point, a: Point, b: Point): number {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / (vx * vx + vy * vy || 1)));
  return ownMath.hypot(p.x - a.x - t * vx, p.y - a.y - t * vy);
}
