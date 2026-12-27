import { labelBox, labelSetOf, markCircle, markExtent, placeLabel, runFont, type LabelBox, type Layout, type LayoutOptions, type TextItem } from "../../../../lib/chem/layout2d";
import { pointAt, pushShape, type PushEndAt, type PushMeasures, type PushScene, type PushShape } from "../../../../lib/chem/pushArrow";
import { boundAt } from "../../../../lib/chem/perception/faceOn";
import { electronsBonded, lonePairsAt, unpairedOf } from "../../../../lib/chem/perception/lonePairs";
import { abbreviationStructure, bondedAbbreviationStructure, customAbbreviations, labelUnits, readUnits, reversedLabel } from "../../../../lib/chem/abbreviations";
import type { AtomChem } from "../../../../lib/chem/molecule";
import { undrawnHydrogens } from "../../../../lib/layout/drawingOf";
import { bondsFromRight } from "../../../../lib/layout/names";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import { labelsAsAtoms } from "../chem/atomsHeld";
import type { Bond } from "../store/types";
import { electronArrows, type Relation } from "../../../../lib/chem/relation";
import type { Ref } from "../../../../lib/chem/reference";

/**
 * Electron-pushing arrows as the drawing has them (lib/chem/pushArrow), each
 * a relation of the page (lib/chem/relation): each end found among the atoms
 * where they are drawn - on the canvas, as they glide; in a picture, as they
 * are - and drawn clear of their labels, so that the canvas and every
 * picture draw the same arrows.
 */

type P = { x: number; y: number };
const unit = (a: P): P => {
  const l = Math.hypot(a.x, a.y);
  return l > 1e-12 ? { x: a.x / l, y: a.y / l } : { x: 1, y: 0 };
};
/** An atom as an arrow is laid at it: where it is drawn, and what its lone pairs are counted from (`lonePairsOn`). */
type AtomAt = { id: number; x: number; y: number } & Pick<AtomChem, "el" | "charge" | "radical" | "valence" | "abbrev">;
/** A bond as the arrows are laid by it: its atoms, and what its atoms' lone pairs are counted from. */
type BondAt = Pick<Bond, "id" | "a" | "b" | "order" | "dative" | "coordination" | "hydrogen" | "endpoints" | "stereo">;

/** Whether a bond is drawn as a wedge or a hash: wide ink, which an arrow crosses only where it must (lib/chem/pushArrow `PushScene`). */
const wedged = (b: Pick<Bond, "stereo">): boolean => b.stereo === "up" || b.stereo === "down";

/** Whether an atom is a label for more than an element: OEt, NMe2, a Pr held as propyl. */
const labelled = (a: Pick<AtomAt, "el" | "abbrev">): boolean => !!a.abbrev || !isElementSymbol(a.el);

/** Whether a label, read from its bond outward, begins with the letter of atom `el`: OEt with its O, PPh3 with its P - no THF with its O. */
const begins = (label: string, el: string): boolean => {
  const first = (readUnits(label) ?? labelUnits(label))[0] ?? "";
  return first.startsWith(el) && !/^[a-z]/.test(first.slice(el.length));
};

/**
 * Label `a` as it reads from its bonds outward - as it stands, or, where they come in from its right (`right`), turned round: EtO there is
 * OEt - where the atom its group is bonded by, as the dictionary draws the group out, is the one whose letter stands at the bond. None for
 * a label of no known group, one bonded by no one atom of its own (a reagent), or one that writes no such letter (THF).
 */
function readFromBond(a: Pick<AtomAt, "el" | "abbrev">, bonded: boolean, right: boolean): string | undefined {
  return [a.el, ...(right ? [reversedLabel(a.el)] : [])].find((label) => {
    const group = a.abbrev ?? (bonded ? bondedAbbreviationStructure(label) : null) ?? abbreviationStructure(label);
    const at = group?.attach.length ? group.atoms[group.attach[0]] : undefined;
    return !!at && begins(label, at.el);
  });
}

/**
 * The atom a label standing alone gives a pair from, in the group it stands for: a reagent's, bonded to nothing on the page - NEt3's N,
 * THF's O, the ring N of DMAP and of pyridine. An N or a P first, but for an N that shares its pair with what it is on (an amide's, a
 * sulfonamide's, an arylamine's), then an O or an S on single bonds, not an ester's or an acid's OH, then the O of a C=O or an S=O where
 * there is one alone (DMF, DMSO), then an arylamine's N, a phenol's O; of several alike the one the group writes first (DABCO). None for a salt or a group
 * with a charge in it, for one whose C=O are several (NCS), nor for one with no such atom.
 */
export function givesFrom({ atoms, bonds }: {
  atoms: readonly { el: string; charge?: number; radical?: unknown }[];
  bonds: readonly { a1: number; a2: number; order?: number }[];
}): "N" | "P" | "O" | "S" | undefined {
  if (atoms.some((a) => a.charge || a.radical)) return undefined;
  const on = atoms.map((_, i) => bonds.flatMap((b) => (b.a1 === i ? [{ to: b.a2, order: b.order ?? 1 }] : b.a2 === i ? [{ to: b.a1, order: b.order ?? 1 }] : [])));
  const taken = (i: number) => on[i].reduce((n, b) => n + b.order, 0);
  const single = (i: number) => on[i].every((b) => b.order === 1);
  /** What atom `i` shares its pair with, beside it: a C=O's or an S=O's O, a C=C or C=N. */
  const across = (i: number) => on[i].flatMap((b) => on[b.to].filter((c) => c.to !== i && c.order > 1).map((c) => atoms[c.to].el));
  const first = (els: string, is: (i: number) => boolean) => atoms.find((a, i) => els.includes(a.el) && is(i))?.el as "N" | "P" | "O" | "S" | undefined;
  const ends = atoms.filter((a, i) => a.el === "O" && on[i].length === 1 && !single(i));
  return (
    first("NP", (i) => taken(i) <= 3 && (atoms[i].el === "P" || !single(i) || !across(i).length)) ??
    first("OS", (i) => taken(i) <= 2 && single(i) && !across(i).length) ??
    // (else what gives it least: a lone C=O's or S=O's O, an aniline's N, a phenol's O)
    (ends.length === 1 ? "O" : ends.length ? undefined : (first("N", (i) => taken(i) <= 3) ?? first("OS", (i) => taken(i) <= 2 && single(i))))
  );
}

/** A label standing alone, bonded to nothing, that names a group (`givesFrom`): the element it gives a pair from. None for one with a charge or an unpaired electron given to it. */
function givenAlone(a: Pick<AtomAt, "el" | "charge" | "radical" | "abbrev">): ReturnType<typeof givesFrom> {
  const group = a.charge || a.radical ? null : (a.abbrev ?? abbreviationStructure(a.el));
  return group ? givesFrom(group) : undefined;
}

/**
 * Where on a label standing alone the pair of its `el` is, across from the atom it is set at: on the letter of that element, where its
 * formula writes it - the N of Et3N, of NEt3 -; the middle of a name that writes none (THF, DMAP, pyridine).
 */
function letterAt(t: TextItem, label: string, el: string, box: LabelBox, fontSize: number, set: ReturnType<typeof labelSetOf>): number {
  const units = readUnits(label) ?? labelUnits(label);
  const k = units.findIndex((u) => u === el || (u.startsWith(el) && /^H?\d*$/.test(u.slice(el.length))));
  let before = k < 0 ? -1 : units.slice(0, k).join("").length;
  for (const run of k < 0 ? [] : placeLabel(t, fontSize, set)) {
    if (run.mark) continue;
    const letters = [...run.text];
    if (before >= letters.length) {
      before -= letters.length;
      continue;
    }
    const font = runFont(run, set);
    return run.x - t.x + run.size * (letters.slice(0, before).reduce((w, c) => w + font.advance(c), 0) + font.advance(letters[before]) / 2);
  }
  return (box.right - box.left) / 2;
}

/** Whether two atoms are the same to the count of lone pairs (`pairsOf`): the same atom, element, charge, unpaired electrons, valence a file sets and label. */
const countedAlike = (p: AtomAt, q: AtomAt): boolean =>
  p === q || (p.id === q.id && p.el === q.el && (p.charge ?? 0) === (q.charge ?? 0) && p.radical === q.radical && p.valence === q.valence && p.abbrev === q.abbrev);
const sameSpot = (p: P, q: P): boolean => p.x === q.x && p.y === q.y;

/** The count of each drawing's bonds (`pairsOf`), with the atoms it was counted of, the user's own abbreviations then, and whether it goes by which side a label's bonds are. */
const pairsKept = new WeakMap<readonly BondAt[], { atoms: readonly AtomAt[]; own: ReturnType<typeof customAbbreviations>; sided: boolean; pairs: ReadonlyMap<number, number> }>();

/**
 * Each atom's lone pairs, by id (lib/chem/perception/lonePairs `lonePairsAt`): its bonds and hydrogens by the one count
 * (`electronsBonded`; its hydrogens as the page counts them, lib/layout/drawingOf `undrawnHydrogens`), a label's of the atom that
 * carries its bonds, its group drawn out as the dictionary has it (chem/atomsHeld `labelsAsAtoms`, `readFromBond`), and one's with no bonds,
 * a reagent's, of the atom it gives a pair from (`givesFrom`). The drawing's one
 * count, made once for its bonds and kept while its atoms are the same to it - moved, gliding, drawn at each frame of a zoom - so that an
 * arrow laid out at each redraw asks it, and never walks the drawing for itself.
 */
function pairsOf(atoms: readonly AtomAt[], bonds: readonly BondAt[]): ReadonlyMap<number, number> {
  const kept = pairsKept.get(bonds);
  const own = customAbbreviations();
  if (kept && kept.own === own && kept.atoms.length === atoms.length && kept.atoms.every((a, i) => countedAlike(a, atoms[i]) && (!kept.sided || sameSpot(a, atoms[i])))) {
    kept.atoms = atoms;
    return kept.pairs;
  }
  // (which way each label's bonds leave it, and the label as it reads from them - the same words the same way read once)
  const ways = new Map<number, P[]>(atoms.flatMap((a) => (labelled(a) ? [[a.id, []] as const] : [])));
  const at = new Map(ways.size ? atoms.map((a) => [a.id, a]) : []);
  for (const b of ways.size ? bonds : []) {
    const [p, q] = [at.get(b.a), at.get(b.b)];
    if (!p || !q) continue;
    ways.get(b.a)?.push({ x: q.x - p.x, y: q.y - p.y });
    ways.get(b.b)?.push({ x: p.x - q.x, y: p.y - q.y });
  }
  const reads = new Map<number, string>();
  const asked = new Map<string, string | undefined>();
  const read = (a: AtomAt, bonded: boolean, right: boolean) => {
    if (a.abbrev) return readFromBond(a, bonded, right);
    const key = `${bonded} ${right} ${a.el}`;
    if (!asked.has(key)) asked.set(key, readFromBond(a, bonded, right));
    return asked.get(key);
  };
  let sided = false;
  const alone = new Map<number, string>();
  for (const [id, out] of ways) {
    const a = at.get(id)!;
    const [as, turned] = [read(a, out.length > 0, false), read(a, out.length > 0, true)];
    // (one that reads only turned round: by which side its bonds are on, and counted again as that changes)
    if (as == null && turned != null) sided = true;
    const label = as ?? (bondsFromRight(out) ? turned : undefined);
    if (label != null) reads.set(id, label);
    else if (!out.length) {
      const el = givenAlone(a);
      if (el) alone.set(id, el);
    }
  }
  // (a charge given to a label is on an atom of its group there)
  const { drawing: counted, heads } = labelsAsAtoms({ atoms: reads.size ? atoms.map((a) => (!a.abbrev && reads.has(a.id) ? { ...a, el: reads.get(a.id)! } : a)) : atoms, bonds });
  const hs = undrawnHydrogens(counted);
  const index = new Map(counted.atoms.map((a, i) => [a.id, i]));
  const taken = electronsBonded(
    counted.atoms.map((a) => ({ el: a.el, hs: hs.get(a.id) ?? 0, ...(a.charge ? { charge: a.charge } : {}), ...(a.radical ? { radical: a.radical } : {}) })),
    counted.bonds.flatMap((b) => {
      const [p, q] = [index.get(b.a), index.get(b.b)];
      return p == null || q == null ? [] : [{ ...b, a: p, b: q, ...boundAt(b, index) }];
    }),
  );
  const pairs = new Map(
    atoms.map((a) => {
      // (a neutral reagent's: an N's or a P's one, an O's or an S's two)
      const el = alone.get(a.id);
      if (el) return [a.id, el === "N" || el === "P" ? 1 : 2];
      const i = labelled(a) ? (reads.has(a.id) ? index.get(heads.get(a.id) ?? -1) : undefined) : index.get(a.id);
      const x = i == null ? undefined : counted.atoms[i];
      return [a.id, x ? lonePairsAt(x.el, x.charge ?? 0, taken[i!], unpairedOf(x.radical)) : 0];
    }),
  );
  pairsKept.set(bonds, { atoms, own, sided, pairs });
  return pairs;
}

/**
 * How many lone pairs atom `a` of a drawing has to leave an arrow from (`pairsOf`): none at NH4+, BH4- or a metal, one at AsPh3, two at
 * TeMe2; and a label's of the atom that carries its bonds - two at OEt, one at NMe2, none at NO2 -, or, alone on the page, of the atom it
 * gives a pair from: one at NEt3, two at THF.
 */
export function lonePairsOn(a: Pick<AtomAt, "id">, atoms: readonly AtomAt[], bonds: readonly BondAt[]): number {
  return pairsOf(atoms, bonds).get(a.id) ?? 0;
}

/**
 * What an arrow leaves its atom from (the maintainer, 2026-10-11): a
 * fishhook from a radical's dot; else, from an atom with a negative charge,
 * its charge's mark - unless the arrow is set to leave from a lone pair; else
 * a lone pair.
 */
export function tailOf(a: Pick<AtomAt, "el" | "charge" | "radical">, push: Pick<Relation, "shape">): "radical" | "charge" | "pair" {
  if (push.shape?.half && a.radical) return "radical";
  if ((a.charge ?? 0) < 0 && !push.shape?.fromPair) return "charge";
  return "pair";
}

/** How far round a bare vertex an arrow keeps, in bonds. */
const BARE_CLEAR = 0.12;
/** How far past its label's ink, in ems of the labels. */
const LABEL_CLEAR = 0.15;

/** How far an arrow keeps from an atom, toward `u`: past its label's ink - the `box` round it - or round its bare vertex. */
function clearOf(box: LabelBox | undefined, fontSize: number, bondLength: number): (u: P) => number {
  if (!box) return () => BARE_CLEAR * bondLength;
  return (u: P) => {
    const tx = u.x > 1e-9 ? box.right / u.x : u.x < -1e-9 ? box.left / -u.x : Infinity;
    const ty = u.y > 1e-9 ? box.top / u.y : u.y < -1e-9 ? box.bottom / -u.y : Infinity;
    return Math.min(tx, ty) + LABEL_CLEAR * fontSize;
  };
}

/**
 * What of a drawing the arrows are laid by (`pushShapes`), as one string:
 * its labels and where its lines run - so that a drawing laid out again
 * the same, as at each frame of a zoom where its lines are held at their
 * least width on the screen, lays the arrows out no more (found on Windows,
 * 2026-10-16: with arrows on the page, a zoom stuttered).
 */
export function laidKey(drawn: Pick<Layout, "texts" | "lines">): string {
  // (positions to a millionth of a bond, which is all an arrow could move by)
  const r = (v: number) => Math.round(v * 1e6);
  let lines = "";
  for (const l of drawn.lines) lines += `${r(l.x1)},${r(l.y1)},${r(l.x2)},${r(l.y2)};`;
  return JSON.stringify(drawn.texts) + "|" + lines;
}

/**
 * Each electron-pushing arrow's curve of the page's relations, by its id -
 * from and to its ends among `atoms` (in the order the layout's `labels`
 * number them), bent as it says or laid as Meno lays it, clear of the bonds
 * and labels, coming onto an atom from behind any bond another arrow takes
 * from it - its head half or full: those whose ends are drawn. One leaves a
 * lone pair where its atom has one (`lonePairsOn`), by the drawing's one
 * count of its bonds.
 */
export function pushShapes(
  relations: readonly Relation[],
  atoms: readonly AtomAt[],
  bonds: readonly BondAt[],
  /** The drawing they are laid on: its labels, and its lines - the bonds as drawn, a double bond's second line with them. */
  drawn: Pick<Layout, "texts" | "lines">,
  opts: LayoutOptions,
  fontSize: number,
  m: PushMeasures,
  /** An end of one being drawn out, where the pointer is: that end of the arrow `of` there. */
  pointer?: { of: number; end: "from" | "to"; at: P },
): { push: Relation; shape: PushShape; from: PushEndAt; to: PushEndAt }[] {
  const pushes = electronArrows(relations);
  if (!pushes.length) return [];
  const labels = drawn.texts;
  const index = new Map(atoms.map((a, i) => [a.id, i]));
  const labelOf = new Map(labels.filter((t) => t.atom != null).map((t) => [t.atom!, t]));
  const bondOf = new Map(bonds.map((b) => [b.id, b]));
  const atomAt = (id: number) => {
    const i = index.get(id);
    return i == null ? null : atoms[i];
  };
  // which way each atom's bonds leave it
  const ways = new Map<number, { to: number; u: P }[]>();
  for (const b of bonds) {
    const p = atomAt(b.a);
    const q = atomAt(b.b);
    if (!p || !q) continue;
    const u = unit({ x: q.x - p.x, y: q.y - p.y });
    ways.set(b.a, [...(ways.get(b.a) ?? []), { to: b.b, u }]);
    ways.set(b.b, [...(ways.get(b.b) ?? []), { to: b.a, u: { x: -u.x, y: -u.y } }]);
  }
  // what the arrows keep clear of: the bonds' lines, the labels' boxes, the atoms
  const set = labelSetOf(opts);
  const scene: PushScene = {
    segments: bonds.flatMap((b) => {
      const p = atomAt(b.a);
      const q = atomAt(b.b);
      return p && q ? [[p, q] as const] : [];
    }),
    wedges: bonds.flatMap((b) => {
      const p = atomAt(b.a);
      const q = atomAt(b.b);
      return p && q && wedged(b) ? [[p, q] as const] : [];
    }),
    boxes: labels.map((t) => {
      const box = labelBox(t, fontSize, set);
      const on = t.atom != null ? atoms[t.atom] : t.markOf != null ? atoms[t.markOf] : undefined;
      return { min: { x: t.x - box.left, y: t.y - box.bottom }, max: { x: t.x + box.right, y: t.y + box.top }, ...(on ? { at: on } : {}) };
    }),
    atoms,
  };
  // (the bonds the arrows take electrons from, and so break: a single bond - a double or triple one gives up a pair and stays, as a carbonyl's C=O does as a nucleophile adds)
  const broken = pushes.flatMap((q) => {
    const from = q.ends[0];
    const b = "bond" in from ? bondOf.get(from.bond) : undefined;
    return b && b.order === 1 ? [b] : [];
  });
  // an atom's marks as the drawing has them: its negative charge's and its radical's, each a middle and how far it reaches
  const marksOf = (i: number) => {
    const out: { charge?: { c: P; r: number }; radical?: { c: P; r: number } } = {};
    for (const t of labels) {
      if (t.atom !== i && t.markOf !== i) continue;
      for (const run of placeLabel(t, fontSize, set)) {
        if (run.mark === "radical") out.radical = markCircle(run);
        else if (run.mark === "charge" && run.text !== "+") out.charge = markCircle(run);
        // (a charge of more than one, written small beside its symbol: 2\u2212)
        else if (!run.mark && !run.sub && run.size < fontSize && /^\d*[\u2212-]$/.test(run.text)) {
          const m = markExtent([run], set);
          out.charge = { c: { x: m.x, y: m.y }, r: Math.max(m.halfW, m.halfH) };
        }
      }
    }
    return out;
  };
  const endAt = (e: Ref, tail: boolean, push: Pick<Relation, "shape">): PushEndAt | null => {
    if ("atom" in e) {
      const a = atomAt(e.atom);
      if (!a) return null;
      const out = ways.get(e.atom) ?? [];
      // (the side its label's H's are written on is taken, as a bond's is: a lone pair goes beside the symbol)
      const label = labelOf.get(index.get(e.atom)!);
      const written: P[] = [];
      let box = label && labelBox(label, fontSize, set);
      const pair = tail && lonePairsOn(a, atoms, bonds) > 0;
      // (a label alone on the page gives its pair from the letter it writes for it, wherever that is in it)
      const gives = pair && label && box && !out.length && labelled(a) && readFromBond(a, false, false) == null ? givenAlone(a) : undefined;
      const off = gives ? letterAt(label!, a.el, gives, box!, fontSize, set) : 0;
      if (box && off) box = { ...box, left: box.left + off, right: box.right - off };
      if (box) {
        const more = 0.3 * fontSize;
        if (box.right > box.left + more) written.push({ x: 1, y: 0 });
        if (box.left > box.right + more) written.push({ x: -1, y: 0 });
        if (box.top > box.bottom + more) written.push({ x: 0, y: 1 });
        if (box.bottom > box.top + more) written.push({ x: 0, y: -1 });
      }
      // (at its head, the bonds another arrow breaks there: it comes in from behind them)
      const losing = tail ? [] : broken.flatMap((b) => (b.a === e.atom || b.b === e.atom ? out.filter((w) => w.to === (b.a === e.atom ? b.b : b.a)).map((w) => w.u) : []));
      // (its tail: a radical's dot, a negative charge's mark, or a lone pair)
      const leaves = tail ? tailOf(a, push) : "pair";
      const marks = leaves === "pair" ? {} : marksOf(index.get(e.atom)!);
      const mark = leaves === "radical" ? marks.radical : leaves === "charge" ? marks.charge : undefined;
      return {
        atom: off ? { x: a.x + off, y: a.y } : a,
        ...(off ? { label: a } : {}),
        clear: clearOf(box, fontSize, m.bondLength),
        pair: pair && !mark && !push.shape?.noPair,
        ...(mark ? { mark } : {}),
        bonds: [...out.map((w) => w.u), ...written],
        ...(losing.length ? { losing } : {}),
      };
    }
    const ends = "bond" in e ? bondOf.get(e.bond) && [bondOf.get(e.bond)!.a, bondOf.get(e.bond)!.b] : "gap" in e ? e.gap : null;
    const p = ends && atomAt(ends[0]);
    const q = ends && atomAt(ends[1]);
    if (!p || !q) return null;
    if (!("bond" in e)) return { gap: [p, q] };
    // the bond as drawn: its lines along it, near its axis - its middle, and how far they reach either side
    const axis = unit({ x: q.x - p.x, y: q.y - p.y });
    const normal = { x: -axis.y, y: axis.x };
    const length = Math.hypot(q.x - p.x, q.y - p.y);
    const along = (x: number, y: number) => (x - p.x) * axis.x + (y - p.y) * axis.y;
    const off = (x: number, y: number) => (x - p.x) * normal.x + (y - p.y) * normal.y;
    const lines = drawn.lines.filter((l) => {
      const dx = l.x2 - l.x1;
      const dy = l.y2 - l.y1;
      const dl = Math.hypot(dx, dy);
      if (dl < 1e-9 || Math.abs(dx * axis.y - dy * axis.x) / dl > 0.09) return false;
      const t = along((l.x1 + l.x2) / 2, (l.y1 + l.y2) / 2);
      return t > 0 && t < length && Math.abs(off((l.x1 + l.x2) / 2, (l.y1 + l.y2) / 2)) < 0.35 * m.bondLength;
    });
    let middle: P | undefined;
    const reach = { left: m.thickness / 2, right: m.thickness / 2 };
    if (lines.length) {
      // (the middle of the line nearest its axis - shortened where a label stands at an end)
      const main = lines.reduce((b, l) => (Math.abs(off((l.x1 + l.x2) / 2, (l.y1 + l.y2) / 2)) < Math.abs(off((b.x1 + b.x2) / 2, (b.y1 + b.y2) / 2)) ? l : b));
      const t = (along(main.x1, main.y1) + along(main.x2, main.y2)) / 2;
      middle = { x: p.x + axis.x * t, y: p.y + axis.y * t };
      for (const l of lines) {
        const o = off((l.x1 + l.x2) / 2, (l.y1 + l.y2) / 2);
        reach.left = Math.max(reach.left, o + m.thickness / 2);
        reach.right = Math.max(reach.right, -o + m.thickness / 2);
      }
    }
    // (the side of the bond away from the rest of its structure: where its other bonds do not go)
    const [ia, ib] = ends;
    const others = [...(ways.get(ia) ?? []).filter((w) => w.to !== ib), ...(ways.get(ib) ?? []).filter((w) => w.to !== ia)];
    const n = unit({ x: -(q.y - p.y), y: q.x - p.x });
    const lean = others.reduce((sum, w) => sum + w.u.x * n.x + w.u.y * n.y, 0);
    return { bond: [p, q], ...(middle ? { middle } : {}), reach, ...(Math.abs(lean) > 1e-6 ? { outside: lean > 0 ? { x: -n.x, y: -n.y } : n } : {}) };
  };
  const free = (at: P): PushEndAt => ({ gap: [at, at] });
  // (each arrow keeps clear of those laid before it, as of the bonds: a leaving group's curl on the far side from the attack)
  const laid: (readonly [P, P])[] = [];
  const marks: P[] = [];
  return pushes.flatMap((push) => {
    const from = pointer?.of === push.id && pointer.end === "from" ? free(pointer.at) : endAt(push.ends[0], true, push);
    const to = pointer?.of === push.id && pointer.end === "to" ? free(pointer.at) : endAt(push.ends[1], false, { shape: { noPair: true } });
    if (!from || !to) return [];
    const shape = pushShape(from, to, push.shape?.bend, { ...scene, segments: [...scene.segments, ...laid], arrows: marks }, m);
    if (!shape) return [];
    const pts = Array.from({ length: 13 }, (_, i) => pointAt(shape, i / 12));
    for (let i = 1; i < pts.length; i++) laid.push([pts[i - 1], pts[i]]);
    marks.push(...pts);
    return [{ push, shape, from, to }];
  });
}

/** The atoms an arrow's ends are kept by, by id: its atom, its bond's two, or the two of the gap it goes to. */
function endAtoms(push: Pick<Relation, "ends">, bonds: ReadonlyMap<number, Pick<Bond, "a" | "b">>): number[] | null {
  const of = (e: Ref): number[] | null => {
    if ("atom" in e) return [e.atom];
    if ("gap" in e) return [...e.gap];
    const b = "bond" in e ? bonds.get(e.bond) : undefined;
    return b ? [b.a, b.b] : null;
  };
  const a = of(push.ends[0]);
  const b = of(push.ends[1]);
  return a && b ? [...a, ...b] : null;
}

/** Where those atoms are, by id - of every arrow of the page's relations, an electron-pushing arrow or an arrow between atoms. */
export function endPlaces(relations: readonly Relation[], atoms: readonly Pick<AtomAt, "id" | "x" | "y">[], bonds: readonly Pick<Bond, "id" | "a" | "b">[]): Map<number, P> {
  const bondOf = new Map(bonds.map((b) => [b.id, b]));
  const wanted = new Set(relations.flatMap((q) => endAtoms(q, bondOf) ?? []));
  return new Map(atoms.flatMap((a) => (wanted.has(a.id) ? [[a.id, { x: a.x, y: a.y }] as const] : [])));
}

/**
 * Arrows as they were laid (`pushShapes`, their ends' atoms then at `was`),
 * carried with those atoms to where they are now - each turned and moved
 * as its ends' atoms were, together, not laid again: while a gesture moves
 * or turns what they are drawn on, each frame draws them, and they are
 * laid out once it ends. None where an arrow's ends were not carried so -
 * one end moved, the other not.
 */
export function carriedShapes<T extends { push: Relation; shape: PushShape; from: PushEndAt; to: PushEndAt }>(
  laid: readonly T[],
  was: ReadonlyMap<number, P>,
  atoms: readonly Pick<AtomAt, "id" | "x" | "y">[],
  bonds: readonly Pick<Bond, "id" | "a" | "b">[],
): T[] | null {
  const bondOf = new Map(bonds.map((b) => [b.id, b]));
  const now = new Map(atoms.map((a) => [a.id, a]));
  const out: T[] = [];
  for (const one of laid) {
    const ids = [...new Set(endAtoms(one.push, bondOf) ?? [])];
    if (!ids.length || ids.some((id) => !was.has(id) || !now.has(id))) return null;
    const a = ids.map((id) => was.get(id)!);
    const b = ids.map((id) => now.get(id)!);
    // (the turn from the first end's atom to the farthest of the others; then each of them where it takes them)
    let far = 0;
    for (let k = 1; k < a.length; k++) if (Math.hypot(a[k].x - a[0].x, a[k].y - a[0].y) > Math.hypot(a[far].x - a[0].x, a[far].y - a[0].y)) far = k;
    const angle = far ? Math.atan2(b[far].y - b[0].y, b[far].x - b[0].x) - Math.atan2(a[far].y - a[0].y, a[far].x - a[0].x) : 0;
    const c = Math.cos(angle);
    const sn = Math.sin(angle);
    const pt = (p: P): P => ({ x: (p.x - a[0].x) * c - (p.y - a[0].y) * sn + b[0].x, y: (p.x - a[0].x) * sn + (p.y - a[0].y) * c + b[0].y });
    const reach = Math.max(1, ...a.map((p) => Math.hypot(p.x - a[0].x, p.y - a[0].y)));
    if (a.some((p, k) => Math.hypot(pt(p).x - b[k].x, pt(p).y - b[k].y) > 1e-6 * reach)) return null;
    const { shape } = one;
    out.push({ ...one, shape: { start: pt(shape.start), c1: pt(shape.c1), c2: pt(shape.c2), end: pt(shape.end), dots: shape.dots.map((d) => ({ ...d, c: pt(d.c) })) } });
  }
  return out;
}

/** Where an electron-pushing arrow drawn to `p` ends: the atom or the bond under the pointer, else the gap between two atoms not bonded whose middle `p` is near - where a bond forms - else nowhere. */
export function pushTargetAt(
  p: P,
  hovered: { atomId: number | null; bondId: number | null },
  atoms: readonly AtomAt[],
  bonds: readonly Pick<Bond, "id" | "a" | "b">[],
  bondLength: number,
): Ref | null {
  if (hovered.atomId != null) return { atom: hovered.atomId };
  if (hovered.bondId != null) return { bond: hovered.bondId };
  const L = bondLength;
  // (an atom or a bond at the pointer, where none is lit yet: the pointer came straight onto it)
  const part = partAt(p, atoms, bonds, L);
  if (part) return part;
  const near = atoms.filter((a) => Math.hypot(a.x - p.x, a.y - p.y) < 2.2 * L);
  if (near.some((a) => Math.hypot(a.x - p.x, a.y - p.y) < 0.45 * L)) return null;
  const bonded = new Set(bonds.map((b) => (b.a < b.b ? `${b.a}-${b.b}` : `${b.b}-${b.a}`)));
  let best: { gap: [number, number]; d: number } | null = null;
  for (let i = 0; i < near.length; i++)
    for (let j = i + 1; j < near.length; j++) {
      const a = near[i];
      const b = near[j];
      const apart = Math.hypot(a.x - b.x, a.y - b.y);
      if (apart < 0.6 * L || apart > 3.2 * L || bonded.has(a.id < b.id ? `${a.id}-${b.id}` : `${b.id}-${a.id}`)) continue;
      const d = Math.hypot((a.x + b.x) / 2 - p.x, (a.y + b.y) / 2 - p.y);
      if (d < 0.4 * L && (!best || d < best.d)) best = { gap: [a.id, b.id], d };
    }
  return best ? { gap: best.gap } : null;
}

/** The atom at `p` - within 0.35 of a bond of it - or else the bond, within a quarter of one of its line; none, else. */
export function partAt(p: P, atoms: readonly AtomAt[], bonds: readonly Pick<Bond, "id" | "a" | "b">[], bondLength: number): Ref | null {
  const L = bondLength;
  let atom: { id: number; d: number } | null = null;
  for (const a of atoms) {
    const d = Math.hypot(a.x - p.x, a.y - p.y);
    if (d < 0.35 * L && (!atom || d < atom.d)) atom = { id: a.id, d };
  }
  if (atom) return { atom: atom.id };
  const at = new Map(atoms.map((a) => [a.id, a]));
  let bond: { id: number; d: number } | null = null;
  for (const b of bonds) {
    const u = at.get(b.a);
    const v = at.get(b.b);
    if (!u || !v) continue;
    const dx = v.x - u.x;
    const dy = v.y - u.y;
    const t = Math.max(0, Math.min(1, ((p.x - u.x) * dx + (p.y - u.y) * dy) / Math.max(dx * dx + dy * dy, 1e-12)));
    const d = Math.hypot(u.x + t * dx - p.x, u.y + t * dy - p.y);
    if (d < 0.25 * L && (!bond || d < bond.d)) bond = { id: b.id, d };
  }
  return bond ? { bond: bond.id } : null;
}

/**
 * A curve laid for ends at `was` carried to ends at `now` - turned, scaled and moved as the line between them was - so that one settling
 * keeps to its ends as they move.
 */
export function carriedTo(shape: PushShape, was: readonly [P, P], now: readonly [P, P]): PushShape {
  const a = { x: was[1].x - was[0].x, y: was[1].y - was[0].y };
  const b = { x: now[1].x - now[0].x, y: now[1].y - now[0].y };
  const l2 = a.x * a.x + a.y * a.y;
  if (l2 < 1e-18) return shape;
  // (the turn and scale that takes a to b, as a complex number b / a)
  const c = (b.x * a.x + b.y * a.y) / l2;
  const sn = (b.y * a.x - b.x * a.y) / l2;
  const pt = (p: P): P => ({ x: (p.x - was[0].x) * c - (p.y - was[0].y) * sn + now[0].x, y: (p.x - was[0].x) * sn + (p.y - was[0].y) * c + now[0].y });
  return { start: pt(shape.start), c1: pt(shape.c1), c2: pt(shape.c2), end: pt(shape.end), dots: shape.dots.map((d) => ({ ...d, c: pt(d.c) })) };
}
