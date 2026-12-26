/**
 * A picture of a drawing read by Meno's own figure reader (docs/PDF.md,
 * *A picture traced*): traced (./trace), its shapes laid where the picture
 * lies - on a PDF's page, in points, or in its own pixels - and read as a
 * PDF's figure is read, its letters traced too, or given where a PDF writes
 * them over the picture; ink read as nothing beside the structure said. Pure:
 * the app reads pictures so in a worker, and the round trip in Node.
 */
import type { Box, FigureDrawn, FigureLetter, Point } from "./drawn";
import type { GlyphShape } from "./glyphs";
import type { Pixels } from "./inkFit";
import { ENDS_AT_BOND, labelText, readFigure, wordsOf, type FigureRead } from "./read";
import { LEFT_NEAR, onPage, tracePicture, unreadInk } from "./trace";
import { NORMAL_VALENCES, valenceOrder } from "../chem/perception/hydrogens";
import { halogens, metal } from "../chem/perception/elements";
import { overBonded, valenceTaken } from "../chem/perception/overBonded";
import { AROMATIC_BOND } from "../chem/perception/kekule";
import { ringSystemsOf, sharesThreeAtoms, smallestRings } from "../chem/perception/rings";
import { classesIn } from "../chem/wholeMatch";

/** Where the picture's pixels lie: a pixel is `scale` of the place's units, its top left at `x`, `y` there. */
export type PictureAt = { scale: number; x: number; y: number };

/** Why a picture gave no structure: what to say - and, where it is drawn too small to read, its lines in `at`'s units: where it lies. */
export type PictureUnread = { none: string; lines?: [Point, Point][] };

/**
 * A picture whose bond is shorter than this many of its pixels is drawn too small to read: read, it is more often wrong than said. Its
 * bond as read (`bondAsRead`).
 */
export const LEAST_BOND = 20;
/**
 * A picture whose bond as read is shorter than this many of its pixels, though not too small, is traced again from its pixels drawn
 * twice as finely (`finer`), as a reader draws a picture larger than it is stored, and read from that: on the round trip, read so, such
 * pictures were read right more often, and wrong with no mark never more often, than as stored.
 */
export const FINER_UNDER = 36;
export const TOO_SMALL_SAID = "The picture is drawn too small to read.";

/**
 * How long a read's bonds are drawn: the median of its bonds from atom to atom. A bond to a label is as long as any other, however
 * short its line stops of the label - the length most lines share is not: a structure of many labels has most of its lines short.
 */
export function bondAsRead(read: Pick<FigureRead, "atoms" | "bonds">): number {
  const ls = read.bonds.map((b) => Math.hypot(read.atoms[b.a].x - read.atoms[b.b].x, read.atoms[b.a].y - read.atoms[b.b].y)).sort((p, q) => p - q);
  return ls[Math.floor(ls.length / 2)] ?? 0;
}

/** A picture drawn `k` times as finely from its own pixels: each new pixel between the four nearest old ones, by how near it lies to each. */
export function finer(p: Pixels, k: number): Pixels {
  const [width, height] = [Math.round(p.width * k), Math.round(p.height * k)];
  const data = new Uint8ClampedArray(width * height * 4);
  const at = (x: number, y: number, c: number) => p.data[4 * (Math.min(p.height - 1, Math.max(0, y)) * p.width + Math.min(p.width - 1, Math.max(0, x))) + c];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      // (the new pixel's middle, among the old pixels' middles)
      const [sx, sy] = [(x + 0.5) / k - 0.5, (y + 0.5) / k - 0.5];
      const [x0, y0] = [Math.floor(sx), Math.floor(sy)];
      const [fx, fy] = [sx - x0, sy - y0];
      for (let c = 0; c < 4; c++) data[4 * (y * width + x) + c] = (1 - fy) * ((1 - fx) * at(x0, y0, c) + fx * at(x0 + 1, y0, c)) + fy * ((1 - fx) * at(x0, y0 + 1, c) + fx * at(x0 + 1, y0 + 1, c));
    }
  return { width, height, data };
}

/**
 * A picture read as a figure, its atoms where it has them in `at`'s units; or why none. `letters`: a PDF's letters over it, in those
 * units - read as written, their ink left out of the tracing; `known`: the system's letters, which its own are matched against;
 * `reads`: whether a label is one the reader reads; `measured`, told how the picture draws it in its pixels (its line, its bond, how
 * much of it is shaded) where it was traced.
 */
export function readTracedPicture(
  pixels: Pixels,
  at: PictureAt,
  known: readonly GlyphShape[],
  reads: (label: string) => boolean,
  letters: readonly FigureLetter[] = [],
  measured?: (m: { line: number; bond: number; shaded: number }) => void,
): FigureRead | PictureUnread {
  const read = readOnce(pixels, at, known, reads, letters, measured);
  if ("none" in read) return read;
  // (drawn too small to read: its bond as read, in its pixels - the same drawn bond measured the same, however many of its lines stop
  // short of labels - and where it lies, its bonds)
  const bond = bondAsRead(read) / at.scale;
  if (bond < LEAST_BOND) return { none: TOO_SMALL_SAID, lines: read.bonds.map((b): [Point, Point] => [{ x: read.atoms[b.a].x, y: read.atoms[b.a].y }, { x: read.atoms[b.b].x, y: read.atoms[b.b].y }]) };
  if (bond >= FINER_UNDER) return read;
  // (drawn small: read again from its pixels drawn twice as finely - each of those half a pixel of it - its measures told in its own)
  const told = measured && ((m: { line: number; bond: number; shaded: number }) => measured({ line: m.line / 2, bond: m.bond / 2, shaded: m.shaded }));
  return readOnce(finer(pixels, 2), { scale: at.scale / 2, x: at.x, y: at.y }, known, reads, letters, told);
}

/** A picture read as a figure, as it is drawn (`readTracedPicture`), however small. */
function readOnce(
  pixels: Pixels,
  at: PictureAt,
  known: readonly GlyphShape[],
  reads: (label: string) => boolean,
  letters: readonly FigureLetter[],
  measured?: (m: { line: number; bond: number; shaded: number }) => void,
): FigureRead | PictureUnread {
  // (where the given letters lie, in the picture's pixels)
  const drop = letters.map((l) => [(l.box[0] - at.x) / at.scale, (l.box[1] - at.y) / at.scale, (l.box[2] - at.x) / at.scale, (l.box[3] - at.y) / at.scale] as Box);
  const t = tracePicture(pixels, drop, known);
  if ("none" in t) return t;
  measured?.({ line: t.line, bond: t.bond, shaded: t.shaded });
  const shapes = onPage(t.shapes, at.scale, at.x, at.y);
  const read = readFigure({ paths: [], letters: [...letters], pictures: [] }, reads, known, shapes, true);
  if (!read.atoms.length || !read.bonds.length) return { none: "No structure was found in the picture." };
  // (a line ending on another bond - a bridge's methyl on a cage's back edge: that bond whole, the end a carbon there, said)
  for (const i of endsOnBonds(read)) read.atoms[i].unsure = [...(read.atoms[i].unsure ?? []), ENDS_AT_BOND];
  // (ink beside the structure read as nothing: the atom nearest it said)
  for (const [i, said] of unreadInk(read, shapes, known)) read.atoms[i].unsure = [...(read.atoms[i].unsure ?? []), said];
  // (a small piece of carbons alone, no label in it: said - a number or a letter traced may read so - never left out)
  for (const { atoms, apart } of tinyPieces(read)) for (const i of atoms) read.atoms[i].unsure = [...(read.atoms[i].unsure ?? []), apart ? APART_SAID : TINY_SAID];
  // (a carbon between two single bonds in line: a skeleton draws carbons in line only on a triple bond or cumulated double bonds - one
  //  bond traced broken in two reads so)
  for (const i of inLineCarbons(read)) read.atoms[i].unsure = [...(read.atoms[i].unsure ?? []), IN_LINE_SAID];
  // (one bond alone drawn bold: a wedge, a hash or a double bond's two lines traced as one thick line)
  for (const i of loneBold(read)) read.atoms[i].unsure = [...(read.atoms[i].unsure ?? []), BOLD_SAID];
  // (bonds stopping short of one point where nothing was read: a label lost - its ink faint, or never traced - said, never taken for carbons)
  for (const i of lostLabelEnds(read)) read.atoms[i].unsure = [...(read.atoms[i].unsure ?? []), LOST_LABEL_SAID];
  // (a small piece beside a larger one, labels and all; an alkali metal on a carbon; two atoms at one place: each said, never read silently)
  for (const i of besidePieces(read)) if (!read.atoms[i].unsure?.includes(APART_SAID)) read.atoms[i].unsure = [...(read.atoms[i].unsure ?? []), APART_SAID];
  for (const i of alkaliOnCarbon(read)) read.atoms[i].unsure = [...(read.atoms[i].unsure ?? []), ALKALI_SAID];
  for (const i of atOnePlace(read)) read.atoms[i].unsure = [...(read.atoms[i].unsure ?? []), ONE_PLACE_SAID];
  // (a corner of a cage with no wedge, where others have theirs: the drawing leaves its arrangement to how the cage lies, which is not read)
  for (const i of bareInCage(read)) read.atoms[i].unsure = [...(read.atoms[i].unsure ?? []), CAGE_SAID];
  // (an atom written as its element alone, no charge read, whose bonds the element cannot hold uncharged - too few: an O with one bond,
  //  a Cl with none; too many: an N with four - a charge's sign, a bond or an H not read: said wherever it stands, never filled with H in
  //  silence; and a lone ion's word standing apart where the structure by it is not whole without it - said once, with the atom it
  //  answers)
  const open = valenceUnread(read);
  const apart = wordsApart(read, reads, open);
  for (const [i, kind] of open) {
    const ion = apart.get(i);
    read.atoms[i].unsure = [...(read.atoms[i].unsure ?? []), kind === "few" ? (ion ? openIonSaid(ion) : OPEN_SAID) : OVER_SAID];
    apart.delete(i);
  }
  for (const [i, ion] of apart) read.atoms[i].unsure = [...(read.atoms[i].unsure ?? []), ionApartSaid(ion)];
  return read;
}

/** A word that reads as one lone ion - a metal or a halide, alone, with or without its count and sign (Na, K+, 2 Na+, Cl-, Ca2+) - its symbol; else null. */
function loneIon(text: string): string | null {
  const m = /^(?:\d+\s*)?([A-Z][a-z]?)(?:\d*[+\u2212-])?$/.exec(text.replace(/\s+/g, " ").trim());
  return m && (metal.has(m[1]) || halogens.has(m[1])) ? m[1] : null;
}

/** A read atom's charge: as read on it, drawn by it, or written at its label's end - there, its signs counted (a digit before them is the H's). */
function chargeOf(a: FigureRead["atoms"][number]): number {
  if (a.charge) return a.charge;
  if (a.marked) return a.marked;
  const m = /([+\u2212-]+)$/.exec(a.label ?? "");
  return m ? (m[1].startsWith("+") ? 1 : -1) * m[1].length : 0;
}

/**
 * The lone ions of a picture by the structures they answer, each by the atom nearest it, where the structure that atom is part of is not
 * whole without an ion: charged as read, or holding an atom `open` (too few bonds). A lone ion is a word of the letters no atom took
 * (`loneIon`), or an atom read of its own - a piece of one atom, no bond, its label a lone ion's, carrying a charge (a sodium with its plus
 * drawn in a ring by it). A molecule's formula - a reagent's, NaOH, K2CO3 - is no lone ion; a lone ion by a structure read whole and neutral
 * is a reagent's, not the structure's. A word nearer than `LEFT_NEAR` is said by `unreadInk` already. An ion read as an atom answers only an
 * open atom: a charged structure with its counter-ion read is whole. By atom, the ion's symbol as written: for an open atom, that atom; else
 * the atom nearest.
 */
export function wordsApart(read: Pick<FigureRead, "atoms" | "bonds" | "bond" | "left">, reads: (label: string) => boolean, open: ReadonlyMap<number, "few" | "many"> = new Map()): Map<number, string> {
  const out = new Map<number, string>();
  if (!read.atoms.length) return out;
  const pieces = piecesOf(read);
  const pieceOf = new Map(pieces.flatMap((p, k) => p.map((i) => [i, k] as const)));
  // (the lone ions: the words left, and the atoms read of their own)
  const ions: { text: string; at: { x: number; y: number }; atom?: number }[] = [];
  for (const w of read.left?.letters.length ? wordsOf(read.left.letters) : []) {
    const text = labelText(w, reads);
    if (loneIon(text)) ions.push({ text, at: { x: (w.box[0] + w.box[2]) / 2, y: (w.box[1] + w.box[3]) / 2 } });
  }
  for (const piece of pieces) {
    const a = read.atoms[piece[0]];
    const symbol = piece.length === 1 && chargeOf(a) ? loneIon(a.label ?? a.el ?? "") : null;
    if (symbol) ions.push({ text: symbol, at: a, atom: piece[0] });
  }
  for (const ion of ions) {
    let [best, at] = [Infinity, -1];
    read.atoms.forEach((a, i) => {
      const d = Math.hypot(a.x - ion.at.x, a.y - ion.at.y);
      if (i !== ion.atom && d < best) [best, at] = [d, i];
    });
    if (at < 0 || (ion.atom == null && best <= LEFT_NEAR * read.bond)) continue;
    const piece = pieces[pieceOf.get(at)!];
    const opened = piece.find((i) => open.get(i) === "few");
    const charge = piece.reduce((sum, i) => sum + chargeOf(read.atoms[i]), 0);
    if (opened === undefined && (ion.atom != null || !charge)) continue;
    const to = opened ?? at;
    if (!out.has(to)) out.set(to, ion.text);
  }
  return out;
}

export const OPEN_SAID = "As read, it has fewer bonds than its element takes and no charge: a charge's sign, a bond or an H was not read.";
export const OVER_SAID = "As read, it has more bonds than its element takes without a charge, and no charge: its charge's sign is not shown or was not read.";
/** An open atom with a lone ion standing apart: one sentence for both. */
export const openIonSaid = (ion: string) => `As read, it has fewer bonds than its element takes and no charge, and "${ion}" stands apart: its charge's sign was not read, "${ion}" its counter-ion.`;
/** A charged structure with a lone ion standing apart, read as no atom. */
export const ionApartSaid = (ion: string) => `"${ion}" stands apart, read as no atom: it may be this ion's counter-ion.`;

/**
 * The atoms of a read written as their element alone - the label that one symbol, or read as that element - of the elements whose
 * uncharged valences Meno knows (lib/chem `NORMAL_VALENCES`), carbon aside, with no charge read, none drawn by it and no radical's dots,
 * whose bonds the element cannot hold uncharged: "few", fewer than its least valence (an O with one, a Cl with none); "many", too many
 * bonds by the core's one rule (perception/overBonded: an N or a B with four, an O with three, a nitro's N drawn with two double bonds),
 * or - an S, a P, whose higher valences are as drawn - bonds that are none of its valences (an S with three, a P with four). So never
 * on an atom bonded to a metal donors coordinate, nor on an adduct drawn with a plain line (Me3N-BMe3), nor on a halogen's higher valence
 * (an iodane's I, a perchlorate's Cl): the rule's own exceptions. For "few" a bond counts as its order, a bond of a ring drawn with a
 * circle as one and a half, a dative bond as the core counts it (none of its donor's valence, two of an O's it is lent to); an atom with a bond of such a ring is not judged "many" (its order is the ring's to work
 * out). A chemist writes a hetero atom's H's, so a ring's or an ether's O, a carbonyl's O, an amine's, an imine's or a nitrile's N are
 * never "few".
 */
export function valenceUnread(read: Pick<FigureRead, "atoms" | "bonds">): Map<number, "few" | "many"> {
  const sum = read.atoms.map(() => 0);
  const ringed = new Set<number>();
  const elOf = (i: number) => read.atoms[i].label ?? read.atoms[i].el ?? "";
  for (const b of read.bonds) {
    // (a dative bond as the core counts it: none of its donor's valence, two of an O's or an S's it is lent to - Me3N->O's O is whole)
    if (b.dative) {
      sum[b.a] += valenceOrder(b, elOf(b.a));
      sum[b.b] += valenceOrder(b, elOf(b.b), elOf(b.a));
      continue;
    }
    const n = b.aromatic ? 1.5 : b.order;
    sum[b.a] += n;
    sum[b.b] += n;
    if (b.aromatic) ringed.add(b.a).add(b.b);
  }
  const out = new Map<number, "few" | "many">();
  const takesOf = (i: number) => (elOf(i) === "C" ? undefined : NORMAL_VALENCES[elOf(i)]);
  const uncharged = (i: number) => !read.atoms[i].charge && !read.atoms[i].marked && !read.atoms[i].dots;
  // (too many bonds by the one rule, and each atom's valence as it counts it: a ring's bonds by their Kekule orders, a dative bond as the
  //  core counts it, none for an atom on a metal donors coordinate)
  const atoms = read.atoms.map((a, i) => ({ el: elOf(i), charge: (a.charge ?? 0) + (a.marked ?? 0), ...(a.dots ? { radical: a.dots === 1 ? ("doublet" as const) : ("singlet" as const) } : {}) }));
  const bonds = read.bonds.map((b) => ({ a: b.a, b: b.b, order: b.aromatic ? AROMATIC_BOND : b.order, ...(b.dative ? { dative: true } : {}) }));
  const over = overBonded(atoms, bonds);
  const taken = valenceTaken(atoms, bonds);
  read.atoms.forEach((_, i) => {
    const takes = takesOf(i);
    if (!takes || !uncharged(i)) return;
    if (sum[i] < takes[0]) out.set(i, "few");
    else if (!ringed.has(i) && (over.has(i) || (takes.length > 1 && taken[i] != null && taken[i]! > takes[0] && !takes.includes(taken[i]!)))) out.set(i, "many");
  });
  return out;
}

/** The atoms `valenceUnread` finds with too few bonds. */
export const openLabels = (read: Pick<FigureRead, "atoms" | "bonds">): number[] => [...valenceUnread(read)].flatMap(([i, k]) => (k === "few" ? [i] : []));

/**
 * How far short of where their lines cross two bonds' free ends may stop to be a label's (`lostLabelEnds`), in a bond: a label's half
 * width and its gap. No atom read may lie within half of it of that point.
 */
export const LOST_LABEL_REACH = 0.75;
export const LOST_LABEL_SAID = "A label here was not read: its bonds stop short of it.";

/**
 * The atoms of a read at which a label was lost: free ends - an unlabelled carbon of one bond - of two bonds or more which, carried on
 * past those ends, cross no more than `LOST_LABEL_REACH` of a bond beyond each, where no atom was read. Bonds stop so short of a label,
 * and of nothing else: two methyls' ends point apart, a chain's end points at no other.
 */
export function lostLabelEnds(read: Pick<FigureRead, "atoms" | "bonds" | "bond">): number[] {
  const { atoms, bonds, bond } = read;
  const at = atoms.map((): FigureRead["bonds"] => []);
  for (const b of bonds) for (const e of [b.a, b.b]) at[e].push(b);
  const ends = atoms.flatMap((a, i) => {
    if (a.label || (a.el && a.el !== "C") || at[i].length !== 1) return [];
    const o = atoms[at[i][0].a === i ? at[i][0].b : at[i][0].a];
    const l = Math.hypot(a.x - o.x, a.y - o.y);
    return l ? [{ i, p: { x: a.x, y: a.y }, u: { x: (a.x - o.x) / l, y: (a.y - o.y) / l } }] : [];
  });
  const lost = new Set<number>();
  for (let s = 0; s < ends.length; s++)
    for (let t = s + 1; t < ends.length; t++) {
      const [e, f] = [ends[s], ends[t]];
      // (where the two lines carried on cross: how far along each, from its end)
      const cross = e.u.x * f.u.y - e.u.y * f.u.x;
      const [dx, dy] = [f.p.x - e.p.x, f.p.y - e.p.y];
      if (Math.abs(cross) < 1e-6) continue;
      const se = (dx * f.u.y - dy * f.u.x) / cross;
      const sf = (dx * e.u.y - dy * e.u.x) / cross;
      if (se <= 0 || sf <= 0 || se > LOST_LABEL_REACH * bond || sf > LOST_LABEL_REACH * bond) continue;
      const meet = { x: e.p.x + e.u.x * se, y: e.p.y + e.u.y * se };
      if (atoms.some((a) => Math.hypot(a.x - meet.x, a.y - meet.y) < (LOST_LABEL_REACH / 2) * bond)) continue;
      lost.add(e.i).add(f.i);
    }
  return [...lost];
}

export const BOLD_SAID = "One bond alone is read as drawn bold: it may be a wedge, a hash or two lines run together.";

/** The atoms of a read's bold bond where it is the only one, and no wedge or hash runs on from it as at a ring's front edge: at its first atom. */
export function loneBold(read: Pick<FigureRead, "bonds">): number[] {
  const bold = read.bonds.filter((b) => b.bold);
  if (bold.length !== 1) return [];
  const [b] = bold;
  return read.bonds.some((o) => o !== b && o.stereo && [o.a, o.b].some((e) => e === b.a || e === b.b)) ? [] : [b.a];
}

/** How near straight two single bonds at a carbon may be before it is said (`inLineCarbons`): within ten degrees of a line. */
export const IN_LINE_BONDS = (10 * Math.PI) / 180;
export const IN_LINE_SAID = "Its two bonds lie in line: one bond may have been read as two.";

/**
 * Two single bonds at a carbon this near a line are said too where they are, together, no longer than one bond is drawn (`IN_ONE`, in the
 * read's bonds): a wedge whose wide end was traced out of its corner bends more than a line does.
 */
const BENT_BONDS = (30 * Math.PI) / 180;
const IN_ONE = 1.3;

/**
 * The carbons of a read - no label - with exactly two bonds, both single, lying in line within `IN_LINE_BONDS`: a skeletal drawing sets
 * carbons in line only on a triple bond or cumulated double bonds (ethyne, a nitrile, an allene, a cumulene), so such a carbon is a bond
 * traced as two. Or lying in line within `BENT_BONDS` and together as long as one bond (`IN_ONE`).
 */
export function inLineCarbons(read: Pick<FigureRead, "atoms" | "bonds">): number[] {
  const at = read.atoms.map((): FigureRead["bonds"] => []);
  for (const b of read.bonds) for (const e of [b.a, b.b]) at[e].push(b);
  const one = IN_ONE * bondAsRead(read);
  return read.atoms.flatMap((a, i) => {
    if (a.label || (a.el && a.el !== "C") || at[i].length !== 2 || at[i].some((b) => b.order !== 1)) return [];
    const [p, q] = at[i].map((b) => read.atoms[b.a === i ? b.b : b.a]);
    const turn = Math.abs(Math.atan2((p.x - a.x) * (q.y - a.y) - (p.y - a.y) * (q.x - a.x), (p.x - a.x) * (q.x - a.x) + (p.y - a.y) * (q.y - a.y)));
    const within = Math.hypot(p.x - a.x, p.y - a.y) + Math.hypot(q.x - a.x, q.y - a.y) <= one ? BENT_BONDS : IN_LINE_BONDS;
    return Math.PI - turn <= within ? [i] : [];
  });
}

/** How near a line two halves of one bond lie, and how long they are together, in the read's bonds (`endsOnBonds`). */
const HALVES_IN_LINE = (4 * Math.PI) / 180;
const HALVES_LONG = [0.88, 1.12] as const;

/**
 * Where a line ends on another bond of a read, traced as a joint of three: a carbon - no label - with exactly three single bonds, none a
 * wedge or a hash, two of them in line (`HALVES_IN_LINE`) and together as long as one bond (`HALVES_LONG`). A carbon's own two bonds in line
 * are each a bond long. The two are made one, past it, and it keeps its third bond: gives those carbons.
 */
export function endsOnBonds(read: Pick<FigureRead, "atoms" | "bonds">): number[] {
  const one = bondAsRead(read);
  return read.atoms.flatMap((a, i) => {
    const mine = read.bonds.filter((b) => b.a === i || b.b === i);
    if (a.label || (a.el && a.el !== "C") || mine.length !== 3 || mine.some((b) => b.order !== 1 || b.stereo || b.bold)) return [];
    const far = mine.map((b) => (b.a === i ? b.b : b.a));
    for (const [j, k] of [[0, 1], [0, 2], [1, 2]]) {
      const [p, q] = [read.atoms[far[j]], read.atoms[far[k]]];
      const turn = Math.abs(Math.atan2((p.x - a.x) * (q.y - a.y) - (p.y - a.y) * (q.x - a.x), (p.x - a.x) * (q.x - a.x) + (p.y - a.y) * (q.y - a.y)));
      const long = Math.hypot(p.x - a.x, p.y - a.y) + Math.hypot(q.x - a.x, q.y - a.y);
      if (Math.PI - turn > HALVES_IN_LINE || long < HALVES_LONG[0] * one || long > HALVES_LONG[1] * one || read.bonds.some((b) => (b.a === far[j] && b.b === far[k]) || (b.a === far[k] && b.b === far[j]))) continue;
      read.bonds[read.bonds.indexOf(mine[j])] = { ...mine[j], a: far[j], b: far[k] };
      read.bonds.splice(read.bonds.indexOf(mine[k]), 1);
      return [i];
    }
    return [];
  });
}

/**
 * A piece of a picture read - atoms joined by bonds - of this many atoms or fewer is said where all of it is carbons with no label: a
 * compound's number or a letter traced may read as such bonds (a 1 or a 7 as a line, a % as a few); and where it holds such a carbon and
 * lies beside a larger piece - within `besideReach` of an atom of it, as `besidePieces` has it: a group whose bond to the structure was not read (an
 * OH with a stray carbon, a tert-butyl with its CH-OH). A whole small molecule drawn apart - an amino acid a few bonds off another
 * structure - is beside none, and is not said for it. Never left out: a cyclohexane or a hexane drawn alone is such a piece, and comes
 * through said. Inferred from made pictures (docs/PDF.md, *A picture traced*).
 */
export const TINY_PIECE = 6;
export const TINY_SAID = "A small piece of carbons alone: it may be a number or letters read as bonds.";
export const APART_SAID = "A small piece apart from the structure: it may be part of it, its bond not read.";

/** The pieces of a read that are `TINY_PIECE`'s: each its atoms, and whether it is said for lying beside a larger piece. */
export function tinyPieces(read: Pick<FigureRead, "atoms" | "bonds" | "bond">): { atoms: number[]; apart: boolean }[] {
  const bare = (i: number) => !read.atoms[i].label && (!read.atoms[i].el || read.atoms[i].el === "C");
  const all = piecesOf(read);
  return all.flatMap((p): { atoms: number[]; apart: boolean }[] => {
    if (p.length > TINY_PIECE || !p.some(bare)) return [];
    if (p.every(bare)) return [{ atoms: p, apart: false }];
    return besideLarger(read, p, all.filter((q) => q.length > TINY_PIECE)) ? [{ atoms: p, apart: true }] : [];
  });
}

/**
 * How far past the longest bond read in a picture a piece's atom may stand from an atom of a larger piece and still be said to lie
 * beside it, in the picture's bond (`besideReach`): an atom read at a label stands at the label's middle, which may lie half a label's
 * width - about half a bond - off where a bond drawn to it is aimed.
 */
const BESIDE_SLACK = 0.5;

/**
 * How near an atom of a larger piece a piece's atom stands when it lies beside it: a group cut off by one bond not traced stands one
 * drawn bond from the atom it belonged to, and a drawn bond may be longer than most - stretched in a crowded drawing, or to a label - so
 * the reach is the longest bond read in the picture, measured between its atoms (a label's gap and all), and `BESIDE_SLACK` more; never
 * under a bond and a half. Measured atom to atom, as a bond joins atoms: a piece farther than that from every atom of the larger piece
 * is no group of it cut off by one bond.
 */
export function besideReach(read: Pick<FigureRead, "atoms" | "bonds" | "bond">): number {
  // (bonds longer than `BESIDE_LONGEST` of the picture's bond are no bonds as drawn - a rule, a bracket or an arrow read as one - and do
  //  not widen it)
  const lengths = read.bonds.map((b) => Math.hypot(read.atoms[b.a].x - read.atoms[b.b].x, read.atoms[b.a].y - read.atoms[b.b].y));
  const longest = Math.max(0, ...lengths.filter((l) => l <= BESIDE_LONGEST * read.bond));
  return Math.max(longest + BESIDE_SLACK * read.bond, (1 + BESIDE_SLACK) * read.bond);
}

/**
 * The longest a bond read may be, in the picture's bond, to set `besideReach`: a stretched bond in a crowded drawing or a bond to a label
 * runs to about a bond and a half; twice the picture's bond is none a chemist draws as one bond.
 */
const BESIDE_LONGEST = 2;

/** Whether a piece of a read lies beside one of `larger`: an atom of it within `besideReach` of an atom of that piece. */
function besideLarger(read: Pick<FigureRead, "atoms" | "bonds" | "bond">, p: readonly number[], larger: readonly number[][]): boolean {
  const reach = besideReach(read);
  return larger.some((q) => p.some((i) => q.some((j) => Math.hypot(read.atoms[i].x - read.atoms[j].x, read.atoms[i].y - read.atoms[j].y) <= reach)));
}

/** The pieces of a read - atoms joined by bonds - each its atoms. */
function piecesOf(read: Pick<FigureRead, "atoms" | "bonds">): number[][] {
  const up = read.atoms.map((_, i) => i);
  const root = (i: number): number => (up[i] === i ? i : (up[i] = root(up[i])));
  for (const b of read.bonds) up[root(b.a)] = root(b.b);
  const pieces = new Map<number, number[]>();
  read.atoms.forEach((_, i) => (pieces.get(root(i)) ?? pieces.set(root(i), []).get(root(i))!).push(i));
  return [...pieces.values()];
}

/**
 * A piece standing beside a structure (`besidePieces`): of two atoms to this many, none of them charged, within `besideReach` of an atom of
 * a larger piece. A joint traced open cuts a group off so - a side chain's two or three carbons, a C-N, a C-O - and drawings rarely set a free
 * ethane or methylamine beside a molecule; a counter-ion is charged or one atom, and is not said.
 */
export const BESIDE_PIECE = 4;

/** The atoms of a read's pieces standing beside a larger piece (`BESIDE_PIECE`), said as `APART_SAID` says. */
export function besidePieces(read: Pick<FigureRead, "atoms" | "bonds" | "bond">): number[] {
  const all = piecesOf(read);
  const charged = (i: number) => !!read.atoms[i].charge || !!read.atoms[i].marked || /[+\u2212-]$/.test(read.atoms[i].label ?? "");
  return all.flatMap((p) => {
    if (p.length < 2 || p.length > BESIDE_PIECE || p.some(charged)) return [];
    return besideLarger(read, p, all.filter((q) => q.length > p.length)) ? p : [];
  });
}

/** The alkali metals, said where a picture's read bonds one to a carbon (`alkaliOnCarbon`). */
const ALKALI = new Set(["Li", "Na", "K", "Rb", "Cs"]);
export const ALKALI_SAID = "An alkali metal bonded to a carbon: such a metal is mostly drawn as an ion, and a charge's sign may have been read as a bond.";

/** The atoms of a read that are an alkali metal, uncharged, bonded to a carbon - one with no label, or labelled as a carbon is. */
export function alkaliOnCarbon(read: Pick<FigureRead, "atoms" | "bonds">): number[] {
  const metal = (i: number) => ALKALI.has(read.atoms[i].el ?? read.atoms[i].label ?? "") && !read.atoms[i].charge;
  const carbon = (i: number) => {
    const a = read.atoms[i];
    return a.el ? a.el === "C" : !a.label || /^(C|CH|CH2|H2C|CH3|H3C|Me)$/.test(a.label);
  };
  return read.atoms.flatMap((_, i) => (metal(i) && read.bonds.some((b) => (b.a === i && carbon(b.b)) || (b.b === i && carbon(b.a))) ? [i] : []));
}

/** How near two atoms not bonded to each other may be read, in a bond, before both are said (`atOnePlace`): a joint traced open reads so. */
export const ONE_PLACE = 0.35;
export const ONE_PLACE_SAID = "Two atoms read at one place: they may be one atom, its bonds traced apart.";

/** The atoms of a read lying within `ONE_PLACE` of a bond of another they are not bonded to. */
export function atOnePlace(read: Pick<FigureRead, "atoms" | "bonds" | "bond">): number[] {
  const bonded = new Set(read.bonds.flatMap((b) => [`${b.a},${b.b}`, `${b.b},${b.a}`]));
  const out = new Set<number>();
  read.atoms.forEach((a, i) =>
    read.atoms.forEach((b, j) => {
      if (j <= i || bonded.has(`${i},${j}`)) return;
      if (Math.hypot(a.x - b.x, a.y - b.y) < ONE_PLACE * read.bond) out.add(i).add(j);
    }),
  );
  return [...out].sort((p, q) => p - q);
}

export const CAGE_SAID = "No wedge or hash is drawn at this corner of a cage: how its bonds point was not read.";
/** How many atoms of a cage have a wedge or a hash of their own, at the least, for one without to be said (`bareInCage`). */
const CAGE_STATED = 2;

/**
 * The carbons of a read that a cage's drawing gives no wedge or hash, though it gives `CAGE_STATED` others of the cage theirs: each with
 * no label and three single bonds, all in the cage's rings, two of those rings bridged at it (sharing three atoms or more), and three
 * neighbours that differ. Drawn in perspective such a corner is told by how the cage lies, which a picture's reading does not take.
 */
export function bareInCage(read: Pick<FigureRead, "atoms" | "bonds">): number[] {
  const { atoms, bonds } = read;
  const states = (i: number) => bonds.some((b) => b.stereo && b.a === i);
  const rings = smallestRings(atoms.length, bonds.map((b) => [b.a, b.b] as const));
  let classes: number[] | null = null;
  return ringSystemsOf(atoms.length, rings).flatMap((system) => {
    if (system.atoms.filter(states).length < CAGE_STATED) return [];
    const own = new Set(system.atoms);
    return system.atoms.filter((i) => {
      const at = bonds.filter((b) => b.a === i || b.b === i);
      const near = at.map((b) => (b.a === i ? b.b : b.a));
      if (atoms[i].label || (atoms[i].el && atoms[i].el !== "C") || at.length !== 3 || at.some((b) => b.order !== 1) || states(i) || !near.every((n) => own.has(n))) return false;
      const mine = system.rings.map((k) => rings[k]).filter((r) => r.includes(i));
      if (!mine.some((r, j) => mine.some((q, k) => k > j && sharesThreeAtoms(r, q)))) return false;
      classes ??= classesIn({
        kinds: atoms.map((a, k) => `${a.label ?? a.el ?? "C"} ${bonds.reduce((t, b) => (b.a === k || b.b === k ? t + b.order : t), 0)}`),
        bonds: bonds.map((b) => ({ a1: b.a, a2: b.b })),
      });
      return new Set(near.map((n) => classes![n])).size === 3;
    });
  });
}

/**
 * How finely a figure that is a picture is drawn to be traced where the PDF does not say how its picture is stored - as Meno's own
 * picture reader was measured (docs/PDF.md, *A picture traced*) - and at the most.
 */
export const PICTURE_DPI = 300;
export const PICTURE_DPI_MOST = 600;

/**
 * How finely a box of a page holding pictures is drawn to be traced, in dots an inch: as finely as the picture covering most of it is
 * stored - never finer, which would only enlarge its pixels, as `readTracedPicture` does itself where it is drawn small - and at most `most`; where the
 * PDF does not say, `otherwise`. A picture's resolution, however it is turned: the square root of its pixels over its area, in inches.
 */
export function pictureDpi(drawn: Pick<FigureDrawn, "pictures" | "pixels">, box: Box, otherwise: number, most: number): number {
  let [best, dpi] = [0, otherwise];
  drawn.pictures.forEach((p, i) => {
    const px = drawn.pixels?.[i];
    const cover = Math.max(0, Math.min(p[2], box[2]) - Math.max(p[0], box[0])) * Math.max(0, Math.min(p[3], box[3]) - Math.max(p[1], box[1]));
    const inches = ((p[2] - p[0]) / 72) * ((p[3] - p[1]) / 72);
    if (!px || cover <= best || inches <= 0) return;
    [best, dpi] = [cover, Math.sqrt((px[0] * px[1]) / inches)];
  });
  return Math.min(dpi, most);
}
