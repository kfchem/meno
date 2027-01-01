/**
 * The structure as a drawing, for what reads its stereochemistry out of it
 * (lib/layout/drawn): each atom where it is drawn, with its depth where the
 * structure is in perspective and the H it carries undrawn, each bond with
 * its wedge narrow at the end the drawing puts it.
 *
 * And the structure as a reader that knows only wedges needs it - a MOL
 * file, a plugin: a cage drawn in perspective shows its stereochemistry by the
 * drawing itself, which such a reader cannot see, so it is given the wedges
 * (and H) that say it.
 */
import { isEndOn } from "../../../../lib/chem/layout2d";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { labelRead, placedAbbreviation, standingBeside } from "../../../../lib/chem/abbreviationPlace";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import type { AbbreviationStructure } from "../../../../lib/chem/molecule";
import type { WriterModel } from "../../../../lib/chem/molWriter";
import { readStereo, unsureStereo, wedgesRead } from "../../../../lib/layout/drawn";
import { wedgesForFlat } from "../../../../lib/layout/wedgesForFlat";
import { saidOf } from "../../../../lib/chem/perception/stereo/compare";
import { keepsAny, keptAsDrawn, keptReading } from "../configuration/kept";
import { recognisedSaid } from "../../../../lib/chem/perception/projection/depth";
import { cageViews } from "../../../../lib/layout/recognised";
import { READ_AS_HAWORTH, READ_IN_PERSPECTIVE } from "../../../../lib/chem/perception/projection/recognise";
import type { Bond, Model } from "../store/types";
import { notGivenWritten } from "../utils/arrangementInFiles";
import { byStructure, eachStructure, type StructureValues } from "../utils/byStructure";
import type { Steps } from "../utils/inTurns";
import { greatest } from "../../../../lib/chem/lists";
import { degrees, drawingOf, narrowEnd, readAs, statedHydrogens, type DrawingAtom, type DrawingBond } from "../../../../lib/layout/drawingOf";
import { structureCentre } from "../../../../lib/chem/perception/stereo/from2d";
import { boundAt } from "../../../../lib/chem/perception/faceOn";
import { valenceCounts, type Radical } from "../../../../lib/chem/perception/hydrogens";
import * as ownMath from "../../../../lib/ownMath";
import { leftInLine } from "../../../../lib/chem/openAtLabel";

// (the structure as a drawing, and what an atom is to a reader of elements: one way from a structure to the reader, the page's and a
//  figure's - lib/layout/drawingOf)
export { degrees, drawingOf, narrowEnd, readAs, readIn, undrawnHydrogens } from "../../../../lib/layout/drawingOf";

/**
 * What its bonds take of an atom's valence, as its hydrogens are counted (lib/chem/perception/hydrogens `valenceCounts`): what a new bond
 * has to find room beside (`canTakeBond`). A carbon of a ferrocene's ring drawn with a line to the iron has room for a group; H3N-BH3's
 * nitrogen, its pair lent by a plain line (lib/chem/perception/plainPair), has room for three.
 */
export function valenceTakenAt(
  id: number,
  model: { atoms: readonly { id: number; x?: number; y?: number; el?: string; abbrev?: unknown; charge?: number; radical?: Radical; valence?: number }[]; bonds: readonly (Omit<DrawingBond, "order" | "id"> & { order?: number })[] },
): number {
  const at = new Map(model.atoms.map((a, i) => [a.id, i]));
  const i = at.get(id);
  if (i == null) return 0;
  const stated = statedHydrogens(model);
  const { sum } = valenceCounts(
    model.atoms.map((a) => ({ el: readAs({ el: a.el ?? "C", abbrev: a.abbrev }), x: a.x, y: a.y, ...(a.charge ? { charge: a.charge } : {}), ...(a.radical ? { radical: a.radical } : {}), ...(stated.has(a.id) ? { hs: stated.get(a.id) } : {}) })),
    model.bonds.flatMap((b) => {
      const [p, q] = [at.get(b.a), at.get(b.b)];
      return p == null || q == null ? [] : [{ ...b, order: b.order ?? 1, a: p, b: q, ...boundAt(b, at) }];
    }),
  );
  return Math.round(sum[i]);
}

/**
 * Where a wedge or hashed wedge freshly given to bond `b` of `model` is narrow, by atom id (docs/EDITOR-2D.md, *Where a fresh wedge is
 * narrow*; IUPAC 2006 ST-1: a wedge is narrow at its stereocentre), its ends asked of in turn (lib/chem/perception/stereo/from2d
 * `structureCentre`):
 * - at the end that is a stereocentre, where the other is not: a 4-tert-butylcyclohexanol's C4, never the tert-butyl's C;
 * - else at the end that can be one, where the other cannot: tert-butyl-, isopropyl- and phenylcyclohexane's C1, never the tert-butyl's
 *   C, the isopropyl's CH or the phenyl's carbon;
 * - else - both ends or neither - at the end on the structure's side, never at a group's own centre: an atom of a ring, where the other
 *   end is in none (tert-butylbenzene's ring carbon); else, the bond in no ring, the end with more atoms other than H on its side once
 *   the bond is cut (a neopentyl's CH2, not its tert-butyl's C);
 * - else, as a wedge given no narrow end is read, the end with more bonds, its first atom on a tie (`narrowEnd`).
 * Asked of the structure `b` is in alone.
 */
export function freshNarrowEnd(
  b: { a: number; b: number },
  model: { atoms: readonly (Omit<DrawingAtom, "el"> & { el?: string })[]; bonds: readonly (Omit<DrawingBond, "order"> & { order?: number })[] },
): number {
  const byDegree = () => narrowEnd({ a: b.a, b: b.b }, degrees(model.bonds));
  // (the structure `b` is in: its atoms reached over bonds of the structure - a hydrogen bond drawn joins none)
  const near = new Map<number, number[]>();
  for (const x of model.bonds) {
    if (x.hydrogen || x.a === x.b) continue;
    near.set(x.a, [...(near.get(x.a) ?? []), x.b]);
    near.set(x.b, [...(near.get(x.b) ?? []), x.a]);
  }
  const piece = new Set([b.a]);
  for (const todo = [b.a]; todo.length; )
    for (const m of near.get(todo.pop()!) ?? []) {
      if (piece.has(m)) continue;
      piece.add(m);
      todo.push(m);
    }
  if (b.a === b.b || !piece.has(b.b) || !model.atoms.some((a) => a.id === b.a)) return byDegree();
  const d = drawingOf({
    atoms: model.atoms.filter((a) => piece.has(a.id)).map((a) => ({ ...a, el: a.el ?? "C" })),
    bonds: model.bonds.filter((x) => piece.has(x.a) && piece.has(x.b)).map((x) => ({ ...x, order: x.order ?? 1 })),
  });
  const [p, q] = [d.index.get(b.a)!, d.index.get(b.b)!];
  const [atP, atQ] = [structureCentre(d.atoms, d.bonds, p), structureCentre(d.atoms, d.bonds, q)];
  for (const k of ["is", "can"] as const) if (atP[k] !== atQ[k]) return atP[k] ? b.a : b.b;
  // (the atoms reached from `from` but by its bond to `cut`)
  const around: number[][] = d.atoms.map(() => []);
  for (const x of d.bonds) {
    if (x.hydrogen || x.a === x.b) continue;
    around[x.a].push(x.b);
    around[x.b].push(x.a);
  }
  const reached = (from: number, cut: number) => {
    const seen = new Set([from]);
    for (const todo = [from]; todo.length; ) {
      const n = todo.pop()!;
      for (const m of around[n]) {
        if ((n === from && m === cut) || seen.has(m)) continue;
        seen.add(m);
        todo.push(m);
      }
    }
    return seen;
  };
  const sideP = reached(p, q);
  // (a ring's own bond: both its ends on the structure alike)
  if (sideP.has(q)) return byDegree();
  const sideQ = reached(q, p);
  const inRing = (i: number) => around[i].some((n) => reached(n, i).has(i));
  const [ringP, ringQ] = [inRing(p), inRing(q)];
  if (ringP !== ringQ) return ringP ? b.a : b.b;
  const heavy = (side: Set<number>) => [...side].filter((i) => d.atoms[i].el !== "H").length;
  const [sizeP, sizeQ] = [heavy(sideP), heavy(sideQ)];
  if (sizeP !== sizeQ) return sizeP > sizeQ ? b.a : b.b;
  return byDegree();
}

/** Whether a bond is drawn narrow at one end: a wedge or hashed wedge, or a ring's bond in perspective toward the viewer. */
export function isWedge(b: Pick<Bond, "stereo" | "display">): boolean {
  return b.stereo === "up" || b.stereo === "down" || b.display === "wedge";
}

/**
 * The model with every wedge's narrow end given by atom (`Bond.narrow`), so
 * that a bond added or taken away beside a wedge does not move it to the
 * other end, as the end with more bonds, counted again after each edit,
 * did. A wedge whose narrow end is one of its atoms keeps it. Any other -
 * one the edit made, or whose narrow atom the edit took from it - is narrow
 * where the drawing had it before the edit (`before`, the bond by id) while
 * that is still one of its ends, and otherwise at its end with more bonds.
 */
export function wedgesHeld(model: Model, before?: Model): Model {
  // (no bond changed: none counted otherwise, so none read otherwise - an atom dragged)
  if (model.bonds === before?.bonds) return model;
  const loose = (b: Bond) => isWedge(b) && b.narrow !== b.a && b.narrow !== b.b;
  if (!model.bonds.some(loose)) return model;
  const now = degrees(model.bonds);
  const was = before ? degrees(before.bonds) : now;
  const old = new Map((before?.bonds ?? []).map((b) => [b.id, b]));
  const bonds = model.bonds.map((b) => {
    if (!loose(b)) return b;
    const p = old.get(b.id);
    const kept = p && isWedge(p) ? narrowEnd(p, was) : undefined;
    return { ...b, narrow: kept === b.a || kept === b.b ? kept : narrowEnd(b, now) };
  });
  return { ...model, bonds };
}

/** A bond's wedge changed: which way it points and where it is narrow - and, a line of hashes made a wedge, its look taken away. */
export type WedgeChange = Pick<Bond, "id"> & Partial<Pick<Bond, "stereo" | "narrow" | "display">>;

/**
 * Each wedge, hashed wedge and line of hashes of `model` that is read as stating an end, by bond id: the end it is read at, by atom id, and
 * which way (lib/layout/drawn `wedgesRead`) - a hashed wedge the wrong way round, narrow at an end group, read at the centre at its wide end.
 */
export function wedgesStating(model: Model): Map<number, { at: number; stereo: "up" | "down" }> {
  const d = drawingOf(model);
  const read = wedgesRead(d.atoms, d.bonds);
  const out = new Map<number, { at: number; stereo: "up" | "down" }>();
  let k = 0;
  for (const b of model.bonds) {
    if (!d.index.has(b.a) || !d.index.has(b.b)) continue;
    const w = read.get(k++);
    if (w) out.set(b.id, { at: model.atoms[w.narrow].id, stereo: w.stereo });
  }
  return out;
}

/** A single bond drawn as a line with no wedge of its own - hashes drawn as a line, a bold line (or a near edge's look) - as lib/layout/drawingOf takes one. */
const isLine = (b: Bond) => b.order === 1 && b.stereo !== "up" && b.stereo !== "down" && (b.display === "hashed" || b.display === "bold" || b.display === "wedge");

/** Each line (`isLine`) read as stating a centre (`wedgesStating`), by bond id: that centre, by atom id. None read where no bond is a line. */
export function linesStating(model: Model): Map<number, number> {
  if (!model.bonds.some(isLine)) return new Map();
  const line = new Set(model.bonds.filter(isLine).map((b) => b.id));
  return new Map([...wedgesStating(model)].flatMap(([id, s]) => (line.has(id) ? [[id, s.at] as const] : [])));
}

/**
 * `model` with each bond read as stating a centre written as the wedge it states, narrow at that centre (`wedgesStating`): a line - hashes
 * or a bold line - and a hashed wedge the wrong way round, narrow at its end group. What a reader that knows only wedges is handed - 3D,
 * a file, the clipboard, the plugin - so that it takes the configuration the page reads and labels, from the one reading. The model
 * itself where none is drawn so.
 */
function statedAsWedges(model: Model): Model {
  if (!model.bonds.some((b) => isLine(b) || (b.order === 1 && b.stereo === "down"))) return model;
  const stating = wedgesStating(model);
  const degree = degrees(model.bonds);
  let changed = false;
  const bonds = model.bonds.map((b) => {
    const s = stating.get(b.id);
    if (!s || (!isLine(b) && b.stereo === s.stereo && narrowEnd(b, degree) === s.at)) return b;
    changed = true;
    const { display: _look, ...rest } = b;
    return { ...(isLine(b) ? rest : b), stereo: s.stereo, narrow: s.at };
  });
  return changed ? { ...model, bonds } : model;
}

/** `b` with `c` made: its narrow end and look set, or taken away, where `c` names them. */
export function withWedgeChange(b: Bond, c: WedgeChange): Bond {
  const out: Bond = { ...b, ...(c.stereo !== undefined ? { stereo: c.stereo } : {}) };
  if ("narrow" in c) {
    if (c.narrow === undefined) delete out.narrow;
    else out.narrow = c.narrow;
  }
  if ("display" in c) {
    if (c.display === undefined) delete out.display;
    else out.display = c.display;
  }
  return out;
}

/**
 * The wedges among the bonds `ids` holds exchanged, as a turn over sees the drawing from its other side (Brecher 2008, GR-3): each that is
 * read as stating a centre states the same centre with its group on the other side - narrow at that centre, a wedge made hashes and hashes
 * (a hashed wedge, or a line of hashes) a wedge; so a hashed wedge narrow at its far end, read as stating the centre at its wide end, becomes
 * a wedge narrow at that centre. One read at no centre - a solid wedge the wrong way round, narrow at an end group - is left as it is: made
 * hashes, it would be read as stating the centre at its wide end, a configuration never drawn.
 */
export function wedgesExchanged(model: Model, ids: ReadonlySet<number>): WedgeChange[] {
  // (none of them drawn as more than a line: nothing to exchange, and the drawing not read for it)
  if (!model.bonds.some((b) => ids.has(b.id) && ((b.stereo && b.stereo !== "none") || b.display))) return [];
  const stating = wedgesStating(model);
  return wedgesTurned(model, model.bonds.flatMap((b) => {
    const s = ids.has(b.id) ? stating.get(b.id) : undefined;
    return s ? [{ bond: b, at: s.at, stereo: s.stereo }] : [];
  }));
}

/**
 * Each of `turned` - a bond, the end it states and which way - made to state that end the other way, narrow at it; those that, so made,
 * would be read at another end (or at none), left out: they are left as they are.
 */
export function wedgesTurned(model: Model, turned: readonly { bond: Bond; at: number; stereo: "up" | "down" }[]): WedgeChange[] {
  const degree = degrees(model.bonds);
  const changes = new Map<number, WedgeChange>();
  for (const { bond: b, at, stereo } of turned) {
    const wedged = b.stereo === "up" || b.stereo === "down";
    changes.set(b.id, {
      id: b.id,
      stereo: stereo === "up" ? "down" : "up",
      ...(!wedged || narrowEnd(b, degree) !== at ? { narrow: at } : {}),
      ...(b.display === "hashed" || b.display === "bold" ? { display: undefined } : {}),
    });
  }
  if (!changes.size) return [];
  const after = { ...model, bonds: model.bonds.map((b) => (changes.has(b.id) ? withWedgeChange(b, changes.get(b.id)!) : b)) };
  const read = wedgesStating(after);
  for (const { bond: b, at } of turned) {
    const r = read.get(b.id);
    if (!r || r.at !== at || r.stereo !== changes.get(b.id)!.stereo) changes.delete(b.id);
  }
  return [...changes.values()];
}

/** Whether any bond of the drawing closes a ring (a union-find over its bonds: one pass, no ring perceived). */
function holdsRing(model: Model): boolean {
  const up = new Map<number, number>();
  const root = (x: number): number => {
    let r = x;
    while (up.has(r) && up.get(r) !== r) r = up.get(r)!;
    up.set(x, r);
    return r;
  };
  for (const b of model.bonds) {
    if (b.a === b.b) continue;
    const [p, q] = [root(b.a), root(b.b)];
    if (p === q) return true;
    up.set(p, q);
  }
  return false;
}

/**
 * The Newman pairs of a drawing - two bonded atoms at one place, seen end-on (`isEndOn`) - each with its back atom (the one further
 * from the viewer) moved, for a flat reader, half a bond to the right of its front one.
 */
function endOnPairs(model: Model): { back: number; at: Model["atoms"][number] }[] {
  const byId = new Map(model.atoms.map((a) => [a.id, a]));
  const lengths = model.bonds
    .map((b) => {
      const [p, q] = [byId.get(b.a), byId.get(b.b)];
      return p && q ? ownMath.hypot(p.x - q.x, p.y - q.y) : 0;
    })
    .filter((d) => d > 1e-9)
    .sort((x, y) => x - y);
  const half = (lengths[lengths.length >> 1] ?? 1) / 2;
  return model.bonds.flatMap((b) => {
    const [p, q] = [byId.get(b.a), byId.get(b.b)];
    if (!p || !q || !isEndOn(p, q)) return [];
    const back = p.z! < q.z! ? p : q;
    const front = back === p ? q : p;
    return [{ back: back.id, at: { ...back, x: front.x + half, y: front.y } }];
  });
}

/**
 * `model` for a reader that knows only wedges, each label whose group Meno
 * draws with centres shown in perspective - a sugar's chair, a cage - made to
 * hold that group with a wedge at each: written out of its label, the group
 * would lay its atoms down flat and say none of them. Any other label as it is.
 */
function groupsSaidFlat(model: Model): Model {
  const besideOf = standingBeside(model);
  const atoms = model.atoms.map((a) => {
    if (a.abbrev || isElementSymbol(a.el)) return a;
    // (the label as it is read on its bonds, turned round on a bond's left: the file writer's own reading)
    const toward = besideOf(a.id);
    if (!labelRead(a, toward)?.atoms.some((x) => x.tetra)) return a;
    const s = placedAbbreviation(a, toward.length > 1 ? toward : (toward[0] ?? null), NOMINAL_BOND_LENGTH);
    return s?.atoms.some((x) => x.stereoCentre) ? { ...a, abbrev: saidFlat(s, toward) } : a;
  });
  return atoms.some((a, i) => a !== model.atoms[i]) ? { ...model, atoms } : model;
}

/** A group placed, with the wedges - and the H's drawn for them - that say the centres its perspective shows; none on its bonds out, which go `toward`. */
function saidFlat(s: AbbreviationStructure, toward: readonly { x: number; y: number }[]): AbbreviationStructure {
  const n = s.atoms.length;
  const at = (k: number) => s.attach[k] ?? s.attach[0] ?? 0;
  const { atoms, bonds } = drawingOf({
    atoms: [...s.atoms.map((x, i) => ({ ...x, id: i, r: 0.9 })), ...toward.map((p, k) => ({ x: p.x, y: p.y, id: n + k, r: 0.9, el: "C" }))],
    bonds: [...s.bonds.map((b, k) => ({ ...b, id: n + toward.length + k, a: b.a1, b: b.a2 })), ...toward.map((_, k) => ({ id: -1 - k, a: n + k, b: at(k), order: 1 as const }))],
  });
  const flat = wedgesForFlat(atoms, bonds, undefined, toward.map((_, k) => [n + k, at(k)]));
  const hydrogen = new Map(flat.hydrogens.map((h, k) => [h.on, n + k]));
  const out = [...s.bonds, ...flat.hydrogens.map((h, k) => ({ a1: h.on, a2: n + k, order: 1 as const }))];
  for (const w of flat.wedges) {
    const to = w.to === -1 ? hydrogen.get(w.from) : w.to;
    const k = out.findIndex((b) => (b.a1 === w.from && b.a2 === to) || (b.a2 === w.from && b.a1 === to));
    if (k >= 0) out[k] = { ...out[k], stereo: w.stereo, narrow: w.from };
  }
  return { ...s, atoms: [...s.atoms, ...flat.hydrogens.map((h) => ({ el: "H", x: h.at.x, y: h.at.y }))], bonds: out };
}

/**
 * The structure for a reader that knows only wedges: as it is, each line
 * read as a wedge written as that wedge (`statedAsWedges`), and for each
 * centre a perspective drawing shows, a wedge that says it - on a bond out
 * of it, or on an H added for the purpose (after every atom there is, so
 * the atoms there are keep their places in a MOL file). A ring drawn in
 * perspective with no depth, recognised as one (lib/chem/perception/projection/depth), is
 * such a drawing too: a drawing with no depth and no ring is passed on as
 * it is, unread - and so is a label's group (`groupsSaidFlat`).
 * `recognised` false leaves those out, for a reader that
 * asks nothing of stereochemistry (the valence marks): reading every ring
 * of a page is not done on the page's own thread for nothing. A metal whose
 * arrangement is marked as not given is said to be (utils/arrangementInFiles).
 */
export function forFlatReaders(drawnGiven: Model, recognised = true): WriterModel {
  const flat = wedgesSaid(drawnGiven, recognised);
  return recognised ? notGivenWritten(flat, drawnGiven) : flat;
}

/** `forFlatReaders`, its configuration alone. */
function wedgesSaid(drawnGiven: Model, recognised: boolean): WriterModel {
  // (each line read as stating a centre written as the wedge it states: the reading the page labels, the one reading)
  const given = recognised ? groupsSaidFlat(statedAsWedges(drawnGiven)) : statedAsWedges(drawnGiven);
  if (!given.atoms.some((a) => a.z != null) && !(recognised && holdsRing(given))) return given;
  const drawn = drawingOf(given);
  // (each centre a perspective drawing shows written from what the drawing keeps, where it keeps any - 3D and the files take the
  //  configuration kept - else from what its marks and depth read; both read as the drawing stands)
  const kept = keepsAny(given)
    ? keptAsDrawn(given, drawn, keptReading(given, saidOf(drawn.atoms, drawn.bonds, given.atoms.map((a) => a.id), () => false, readStereo(drawn.atoms, drawn.bonds))).said).tetra
    : undefined;
  // (a Newman pair's two atoms are drawn at one place: read as they stand, then the back atom written half a bond off the front one -
  //  for a reader of a flat file each centre's four bonds go four ways, the wedges placed for that - never two atoms at one place)
  const pairs = endOnPairs(given);
  const read = kept ?? (pairs.length ? readStereo(drawn.atoms, drawn.bonds).tetra : undefined);
  const model: Model = pairs.length ? { ...given, atoms: given.atoms.map((a) => pairs.find((p) => p.back === a.id)?.at ?? a) } : given;
  const { atoms, bonds } = pairs.length ? drawingOf(model) : drawn;
  const flat = wedgesForFlat(atoms, bonds, read);
  if (!flat.wedges.length) return pairs.length ? model : given;
  const ids = model.atoms.map((a) => a.id);
  let next = Math.max(0, greatest(ids), greatest(model.bonds.map((b) => b.id))) + 1;
  const outAtoms = [...model.atoms];
  // (each wedge there is held where it is narrow, before an H is added beside it)
  const outBonds: Bond[] = [...wedgesHeld(model).bonds];
  const hydrogen = new Map<number, number>();
  for (const h of flat.hydrogens) {
    const id = next++;
    outAtoms.push({ id, x: h.at.x, y: h.at.y, r: 0.9, el: "H" });
    outBonds.push({ id: next++, a: ids[h.on], b: id, order: 1 });
    hydrogen.set(h.on, id);
  }
  for (const w of flat.wedges) {
    const from = ids[w.from];
    const to = w.to === -1 ? hydrogen.get(w.from)! : ids[w.to];
    const k = outBonds.findIndex((b) => (b.a === from && b.b === to) || (b.a === to && b.b === from));
    if (k < 0) continue;
    const b = outBonds[k];
    outBonds[k] = { ...b, stereo: w.stereo, narrow: from };
  }
  return { atoms: outAtoms, bonds: outBonds };
}

/**
 * The stereocentres and double bonds the drawing shows only by luck, by id
 * (lib/layout/drawn `unsureStereo`): marked on the canvas, as a valence
 * problem is, so that none is shown as if it were certain (the maintainer,
 * 2026-10-11). While a gesture is under way (`moving`), a structure it only
 * carries keeps what was found: a turn keeps every angle, and what of the
 * reading goes by the way a drawing lies on the page - a Haworth ring's, a
 * Fischer projection's - is read again, once, when the gesture ends.
 */
export function unsureOf(model: Model, kept?: StructureValues<Unsure>, moving = false): { atoms: Set<number>; bonds: Set<number>; said: Map<number, string> } {
  // (a structure at a time, what was found in each kept while it is the same - see byStructure)
  const found = kept ? byStructure(model, kept, unsureIn, moving) : [unsureIn(model)];
  return { atoms: new Set(found.flatMap((f) => f.atoms)), bonds: new Set(found.flatMap((f) => f.bonds)), said: new Map(found.flatMap((f) => f.said ?? [])) };
}

/** What `unsureOf` finds in `model`, a structure a step, before it is on the page (utils/drawnAhead): what it keeps then, `kept` as it was left as it is. */
export function* unsureAhead(model: Model, kept: StructureValues<Unsure>): Steps<StructureValues<Unsure>> {
  const next = { ...kept };
  yield* eachStructure(model, next, unsureIn);
  return next;
}

/**
 * The stereocentres and double bonds a drawing shows only by luck, by id; see `unsureOf` - and, for an atom of a ring drawn in perspective
 * that is not read (lib/chem/perception/projection/depth), what its mark says: why, and what to draw.
 */
export type Unsure = { atoms: number[]; bonds: number[]; said?: [number, string][] };

function unsureIn(model: Model): Unsure {
  // (a wedge, a double bond, or a bold or hashed line, which may leave a centre open - lib/layout/drawingOf takes a single bond so drawn
  //  for a line: one cheap test of the bonds, nothing read where a structure has none)
  const line = (b: Bond) => b.order === 1 && (b.display === "bold" || b.display === "hashed" || b.display === "wedge");
  // (or a centre of a ring drawn in space, which shows its configuration by its place alone, or is said not to)
  const wedged = model.bonds.some((b) => b.stereo === "up" || b.stereo === "down" || b.order === 2 || line(b)) || model.atoms.some((a) => a.stereoCentre != null && a.z != null);
  if (!wedged && !holdsRing(model)) return { atoms: [], bonds: [] };
  const { atoms, bonds } = drawingOf(model);
  const found = wedged ? unsureStereo(atoms, bonds) : { atoms: [], bonds: [], said: new Map<number, string>() };
  // (the bonds as drawingOf takes them: those between atoms there are)
  const ids = new Set(model.atoms.map((a) => a.id));
  const kept = model.bonds.filter((b) => ids.has(b.a) && ids.has(b.b));
  // (a ring taken for one drawn in perspective but not read: the unread mark on each of its atoms that carries a group and could be a
  //  centre, its words on it - "No R or S:" and why, as the R or S asked of it says - as a crossed wedge's is; nothing is silent)
  const unread = new Map([...recognisedSaid(atoms, bonds, cageViews)].filter(([, words]) => words !== READ_IN_PERSPECTIVE && words !== READ_AS_HAWORTH));
  const around = (i: number) => bonds.flatMap((b) => (b.a === i ? [b.b] : b.b === i ? [b.a] : []));
  const marked = [...unread.keys()].filter((i) => atoms[i].hs <= 1 && around(i).some((n) => !unread.has(n)) && !found.atoms.includes(i));
  return {
    atoms: [...found.atoms, ...marked].map((i) => model.atoms[i].id),
    // (and each double bond a move left in line at a label's group, straight on though it is: ./heldGroup `inLineMarked`)
    bonds: [...new Set([...found.bonds.map((i) => kept[i].id), ...kept.filter(leftInLine).map((b) => b.id)])],
    // (a centre a line leaves open: the line's words, as a structure read from a figure notes them - lib/chem/perception/stereo/from2d
    //  `lineOpenSaid`)
    ...(marked.length || found.said.size
      ? { said: [...[...found.said].map(([i, words]): [number, string] => [model.atoms[i].id, words]), ...marked.map((i): [number, string] => [model.atoms[i].id, `No R or S: ${unread.get(i)!}.`])] }
      : {}),
  };
}
