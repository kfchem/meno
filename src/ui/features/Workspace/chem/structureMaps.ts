/**
 * Atom maps between any structures on the page (docs/ATOM-MAPPING.md, *Between
 * structures on the page*): made from the right-click menu of two or more
 * selected - the one right-clicked Before, each other After - and kept on the
 * page, not on an arrow. A map is the same as an arrow's (chem/atomMap
 * `ArrowAtomMap`: Before its reactant side, After its product side); what it
 * shows goes on the drawing and on its structures' molecules in 3D as an
 * arrow's does: in 3D, every atom's number, its hydrogens' with it - here
 * worked out for both (`numbers3d`).
 */
import type { Molecule } from "../../../../lib/chem/molecule";
import { writeMolfile3d } from "../../../../lib/chem/molWriter";
import { numberedLike } from "../../../../lib/chem/referenceNumbering";
import type { Arrow, ArrowAtomMap, Model, Molecule3D } from "../store/types";
import { linkOf } from "../utils/drawnLink";
import { linesOf, mapShows, mapStanding } from "./atomMap";
import { aloneNumbers, schemeNumbers, type MapNumbers } from "./schemeNumbers";

/** A map kept between two structures on the page, numbered as it was made; made on a catalytic cycle's arrow (chem/cycleMaps), of that cycle, by its id: it goes with it. */
export type StructureMap = { id: number; map: ArrowAtomMap; cycle?: number };

/**
 * Any map on the page as what it shows is written from it: an arrow's, with
 * that arrow's kind, heads and branches - a map of an arrow come to mean no reaction
 * shows nothing (chem/atomMap `mapStanding`) - or one between structures.
 */
export type PageMap = { map: ArrowAtomMap } & Partial<Pick<Arrow, "kind" | "heads" | "branches">>;

/**
 * Each atom's number on a ready map's sides in 3D, as the map alone numbers
 * them (chem/schemeNumbers): Before's heavy atoms one after another as they
 * stand in 3D - the numbers the drawing shows - then its hydrogens, after
 * them in the same order; each of After's atoms its Before atom's. 0 for none.
 */
export function sideNumbers(map: ArrowAtomMap): { before: number[]; after: number[] } {
  const { before, after } = aloneNumbers(map);
  return { before, after };
}

/** Which map on the page: an arrow's, or one between structures. */
export type MapKey = { arrow: number } | { structureMap: number };

/** Any map on the page, as a scheme reads it (chem/schemeNumbers): which map it is, and where it stands - its arrow's middle, or the middle of its Before as drawn. */
export type PageMapAt = PageMap & { key: MapKey; at: { x: number; y: number } };

/** Every map on the page: the arrows', in their order, then those between structures. */
export function pageMaps(page: { arrows: readonly Arrow[]; structureMaps?: readonly StructureMap[]; model: Pick<Model, "atoms"> }): PageMapAt[] {
  const out: PageMapAt[] = [];
  for (const a of page.arrows) if (a.atomMap) out.push({ map: a.atomMap, kind: a.kind, heads: a.heads, branches: a.branches, key: { arrow: a.id }, at: { x: a.x, y: a.y } });
  if (!page.structureMaps?.length) return out;
  const place = new Map(page.model.atoms.map((a) => [a.id, a]));
  for (const m of page.structureMaps) {
    const atoms = m.map.reactant.drawnFrom.flatMap((id) => (id != null && place.has(id) ? [place.get(id)!] : []));
    const box = atoms.length ? atoms.reduce((b, a) => ({ x0: Math.min(b.x0, a.x), x1: Math.max(b.x1, a.x), y0: Math.min(b.y0, a.y), y1: Math.max(b.y1, a.y) }), { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity }) : null;
    out.push({ map: m.map, key: { structureMap: m.id }, at: box ? { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 } : { x: 0, y: 0 } });
  }
  return out;
}

/** Whether two keys name one map. */
export const sameMap = (p: MapKey, q: MapKey) => ("arrow" in p ? "arrow" in q && p.arrow === q.arrow : "structureMap" in q && p.structureMap === q.structureMap);

/** The page's maps in their schemes: each map, and by its place, its numbers and its scheme - none where it does not stand. */
export type PageSchemes = {
  maps: PageMapAt[];
  /** By its place in `maps`: its numbers and its scheme, or none where it does not stand. */
  of: (MapNumbers & { keys: MapKey[]; shown: boolean; own: number[] | null } | null)[];
};

/** The page last read into schemes, and what they were: read again only once its drawing, its arrows or its maps between structures are others. */
let lastRead: { arrows: readonly Arrow[]; structureMaps?: readonly StructureMap[]; model: Model; out: PageSchemes } | null = null;

/**
 * The page's maps in their schemes (chem/schemeNumbers): of each map that stands - shown or hidden - its numbers, and its scheme's maps
 * and whether any of them is shown. A map that does not stand (of a drawing changed since, or of an arrow that means no reaction) is in none.
 */
export function pageSchemes(page: { arrows: readonly Arrow[]; structureMaps?: readonly StructureMap[]; model: Model }): PageSchemes {
  if (lastRead && lastRead.arrows === page.arrows && lastRead.structureMaps === page.structureMaps && lastRead.model === page.model) return lastRead.out;
  const out = schemesRead(page);
  lastRead = { arrows: page.arrows, structureMaps: page.structureMaps, model: page.model, out };
  return out;
}

function schemesRead(page: { arrows: readonly Arrow[]; structureMaps?: readonly StructureMap[]; model: Model }): PageSchemes {
  const maps = pageMaps(page);
  const standing = maps.map((m, k) => ({ m, k })).filter(({ m }) => mapShows(mapStanding({ ...m, atomMap: m.map }, page.model)));
  const found = schemeNumbers(standing.map(({ m }) => m));
  const of: PageSchemes["of"] = maps.map(() => null);
  standing.forEach(({ k }, s) => {
    const n = found.maps[s];
    const scheme = found.schemes[n.scheme];
    of[k] = { ...n, keys: scheme.maps.map((x) => standing[x].m.key), shown: scheme.maps.some((x) => standing[x].m.map.shown), own: scheme.own };
  });
  return { maps, of };
}

/** Of `pageSchemes`, the map `key` names, or none where it does not stand. */
export function schemeOfMap(schemes: PageSchemes, key: MapKey): PageSchemes["of"][number] {
  const k = schemes.maps.findIndex((m) => sameMap(m.key, key));
  return k < 0 ? null : schemes.of[k];
}

/**
 * The molecules in 3D on the page a side is made of: each one still its
 * drawing's (utils/drawnLink `linkOf`) whose atoms are those of a run of the
 * side's atoms - the same drawn atom each, and the same elements, in order -
 * which is how a side taken from the page (chem/useAtomMaps) is made of
 * them; or, `anyLink`, whatever has become of its drawing since (to take
 * numbers off it). By molecule id, where its first atom is in the side.
 */
export function sideMolecules(side: ArrowAtomMap["reactant"], molecules3d: readonly Molecule3D[], model: Model, anyLink = false): Map<number, number> {
  const out = new Map<number, number>();
  for (const m of molecules3d) {
    if (!m.drawnFrom) continue;
    const first = m.drawnFrom.find((id) => id != null);
    if (first == null) continue;
    for (let from = side.drawnFrom.indexOf(first); from >= 0; from = side.drawnFrom.indexOf(first, from + 1)) {
      // (the drawn atom of its first that has one: back to where its own first atom stands in the side)
      const start = from - m.drawnFrom.indexOf(first);
      if (start < 0 || start + m.atoms.length > side.atoms.length) continue;
      const same = m.atoms.every((a, i) => a.el === side.atoms[start + i].el && m.drawnFrom![i] === side.drawnFrom[start + i]);
      if (!same) continue;
      // (its tie to the drawing asked last, of the side's own molecules alone: it reads the structure through)
      if (anyLink || linkOf(m, model) === "live") out.set(m.id, start);
      break;
    }
  }
  return out;
}

/**
 * A side's numbers on one of its molecules in 3D, frame by frame: each frame
 * numbered as the side's own geometry - the map was made on it - by
 * lib/chem/referenceNumbering `numberedLike`, so that a conformer that puts
 * two alike atoms (a methyl's hydrogens) each in the other's place has their
 * numbers swapped with them. A frame whose numbering is not resolved has
 * none (null).
 */
function framesNumbered(m: Molecule3D, side: ArrowAtomMap["reactant"], start: number, n: readonly number[]): (number[] | null)[] {
  const reference: Molecule = {
    atoms: m.atoms.map((a, i) => ({ ...a, x: side.atoms[start + i].x, y: side.atoms[start + i].y, z: side.atoms[start + i].z })),
    bonds: m.bonds,
  } as Molecule;
  const at = (xyz: readonly number[]): Molecule => ({ atoms: m.atoms.map((a, i) => ({ ...a, x: xyz[3 * i], y: xyz[3 * i + 1], z: xyz[3 * i + 2] })), bonds: m.bonds }) as Molecule;
  const frames = [m.atoms.flatMap((a) => [a.x, a.y, a.z]), ...(m.frames ?? []).filter((f) => f.length === 3 * m.atoms.length)];
  return numberedLike(reference, frames.map(at)).map((r) => {
    if (!("order" in r)) return null;
    // (order[i]: the frame's atom that is the reference's atom i - which carries atom i's number)
    const out = new Array<number>(m.atoms.length).fill(0);
    r.order.forEach((k, i) => (out[k] = n[start + i] ?? 0));
    return out;
  });
}

/** The molecules in 3D of the sides of any of `maps`, whatever has become of their drawing since: those a map's numbers may stand on. */
export function molecules3dOf(maps: readonly Pick<PageMap, "map">[], molecules3d: readonly Molecule3D[], model: Model): Set<number> {
  return new Set(maps.flatMap(({ map }) => [map.reactant, map.product].flatMap((side) => [...sideMolecules(side, molecules3d, model, true).keys()])));
}

/**
 * What maps put on the page's molecules in 3D - an arrow's and those
 * between structures alike (`PageMap`): each atom's number, by molecule id
 * (0 for none), on the molecules of ready maps shown - frame by frame
 * (`framesNumbered`), the first frame's and the rest's apart - and the
 * molecules of any map, shown or not, to be cleared of numbers it put there.
 * A map's numbers are its scheme's where given (chem/schemeNumbers), else
 * its own alone; a molecule two maps of one scheme number has the same
 * number on each atom from either, and takes each from the first that
 * gives it one.
 */
export function numbers3d(
  maps: readonly (PageMap & { numbers?: { before: readonly number[]; after: readonly number[] } })[],
  molecules3d: readonly Molecule3D[],
  model: Model,
): { numbers: Map<number, { first: number[]; rest: (number[] | null)[] }>; touched: Set<number> } {
  const numbers = new Map<number, { first: number[]; rest: (number[] | null)[] }>();
  const touched = new Set<number>();
  for (const { map, numbers: given, ...arrow } of maps) {
    const sides = [
      { side: map.reactant, key: "before" as const },
      { side: map.product, key: "after" as const },
    ];
    const ready = map.shown && mapShows(mapStanding({ ...arrow, atomMap: map }, model));
    const n = ready ? (given ?? sideNumbers(map)) : null;
    for (const { side, key } of sides) {
      // (a map of a drawing changed since: its numbers taken off its molecules, whatever their tie to it now)
      for (const [id, start] of sideMolecules(side, molecules3d, model, true)) {
        touched.add(id);
        const m = molecules3d.find((x) => x.id === id)!;
        if (!n || linkOf(m, model) !== "live") continue;
        const [first, ...rest] = framesNumbered(m, side, start, n[key]);
        const had = numbers.get(id);
        const these = { first: first ?? new Array<number>(m.atoms.length).fill(0), rest };
        numbers.set(id, had ? { first: merged(had.first, these.first)!, rest: had.rest.map((f, k) => merged(f, these.rest[k] ?? null)) } : these);
      }
    }
  }
  return { numbers, touched };
}

/** Two numberings of one frame as one: each atom's from the first that gives it one; a frame neither numbers, none. */
function merged(p: number[] | null, q: number[] | null): number[] | null {
  if (!p) return q;
  if (!q) return p;
  return p.map((k, i) => k || q[i] || 0);
}

/**
 * What a map's sides in 3D hold, in words for its menu: how many conformers
 * each side's molecule has and so how many pairs of them there are, Before
 * by After - said before any are made ("Conformers: 6 × 3 = 18 pairs") - and
 * how many frames could not be numbered ("Not numbered: 2 of 6 conformers
 * of Before"). None where a side has no molecule in 3D on the page.
 */
export function conformersSaid(map: ArrowAtomMap, molecules3d: readonly Molecule3D[], model: Model): string[] {
  const counted = (side: ArrowAtomMap["reactant"]) => {
    const ms = [...sideMolecules(side, molecules3d, model).keys()].map((id) => molecules3d.find((m) => m.id === id)!);
    if (!ms.length) return null;
    const frames = ms.reduce((t, m) => Math.max(t, 1 + (m.frames ?? []).filter((f) => f.length === 3 * m.atoms.length).length), 0);
    const unnumbered = ms.reduce((t, m) => t + (m.mapFrames ?? []).filter((f) => f == null).length, 0);
    return { frames, unnumbered };
  };
  const before = counted(map.reactant);
  const after = counted(map.product);
  if (!before || !after) return [];
  const one = (k: number) => (k === 1 ? "1 conformer" : `${k} conformers`);
  const pairs = before.frames * after.frames;
  return [
    `Conformers: ${before.frames} × ${after.frames} = ${pairs} ${pairs === 1 ? "pair" : "pairs"}${pairs > MOST_PAIRS ? `, more than ${MOST_PAIRS} at once` : ""}`,
    ...(before.unnumbered ? [`Not numbered: ${before.unnumbered} of ${one(before.frames)} of Before`] : []),
    ...(after.unnumbered ? [`Not numbered: ${after.unnumbered} of ${one(after.frames)} of After`] : []),
  ];
}

/** A map as pasted, its conformers paired (`pairs`) only where each side's one molecule in 3D came with it: frames of molecules left behind are none of the copy's, whose reaction in 3D is then written of the map's own two. */
export function pairsHeld(map: ArrowAtomMap, molecules3d: readonly Molecule3D[], model: Model): ArrowAtomMap {
  if (!map.pairs || [map.reactant, map.product].every((side) => sideMolecules(side, molecules3d, model).size === 1)) return map;
  const { pairs: _pairs, ...rest } = map;
  return rest;
}

/**
 * The most pairs of conformers *Pair conformers* makes: past it, the
 * lowest-energy k of each side, k as large as keeps them within it. The
 * maintainer's number is still to come; this is the one place it is set.
 */
export const MOST_PAIRS = 1000;

/** Of `n` and `m` conformers, how many of each are paired: all, or the k of each - fewer where a side has fewer - whose pairs stay within `most`. */
export function pairedCounts(n: number, m: number, most = MOST_PAIRS): [number, number] {
  if (n * m <= most) return [n, m];
  let k = 1;
  while (k < Math.max(n, m) && Math.min(n, k + 1) * Math.min(m, k + 1) <= most) k++;
  return [Math.min(n, k), Math.min(m, k)];
}

/**
 * A side's one molecule in 3D and its frames numbered by the map, lowest
 * energy first (as they come, where its file gives none): each frame's
 * atoms' numbers. Null where the side is not one molecule in 3D on the page.
 */
function sideFrames(side: ArrowAtomMap["reactant"], numbers: readonly number[], molecules3d: readonly Molecule3D[], model: Model): { molecule: Molecule3D; frames: { at: number; numbers: number[] }[] } | null {
  const held = [...sideMolecules(side, molecules3d, model)];
  if (held.length !== 1) return null;
  const [id, start] = held[0];
  const molecule = molecules3d.find((m) => m.id === id)!;
  if (start !== 0 || molecule.atoms.length !== side.atoms.length) return null;
  const numbered = framesNumbered(molecule, side, 0, numbers);
  const energy = (f: number) => (Number.isFinite(molecule.energies?.[f]) ? molecule.energies![f] : Infinity);
  const frames = numbered.flatMap((n, at) => (n ? [{ at, numbers: n }] : []));
  frames.sort((p, q) => energy(p.at) - energy(q.at) || p.at - q.at);
  return { molecule, frames };
}

/**
 * What *Pair conformers* would pair on a ready map whose sides are each one
 * molecule in 3D with more than one conformer between them: how many there
 * are, Before by After, and those it pairs - all, or past `MOST_PAIRS` the
 * lowest-energy k of each (`pairedCounts`), by frame. Null where there is
 * nothing to pair.
 */
export function conformerPairs(map: ArrowAtomMap, molecules3d: readonly Molecule3D[], model: Model): { of: [number, number]; before: number[]; after: number[] } | null {
  if (!map.complete) return null;
  const n = sideNumbers(map);
  const before = sideFrames(map.reactant, n.before, molecules3d, model);
  const after = sideFrames(map.product, n.after, molecules3d, model);
  if (!before || !after || before.frames.length * after.frames.length < 2) return null;
  const [k, l] = pairedCounts(before.frames.length, after.frames.length);
  return { of: [before.frames.length, after.frames.length], before: before.frames.slice(0, k).map((f) => f.at), after: after.frames.slice(0, l).map((f) => f.at) };
}

/**
 * The conformers a map pairs (`pairs`) written as one SD file: for each
 * pair, Before's frame and After's, each atom written at its number's place
 * - the reactants' numbering, as *Export reaction in 3D* writes the map's
 * own two. Null where a frame paired is gone, or no longer numbered.
 */
export function pairedSdf(map: ArrowAtomMap, molecules3d: readonly Molecule3D[], model: Model, title: string, numbers: readonly number[] = aloneNumbers(map).file.before): string | null {
  if (!map.pairs) return null;
  // (each atom's line from 1, in its number's order - a scheme's numbers have gaps in one step - each of After's its Before atom's)
  const line = linesOf(numbers);
  const mapping = map.maps[map.chosen] ?? map.maps[0] ?? [];
  const n = { before: line.map((k) => k + 1), after: map.product.atoms.map((_, j) => (mapping[j] >= 0 ? line[mapping[j]] + 1 : 0)) };
  const before = sideFrames(map.reactant, n.before, molecules3d, model);
  const after = sideFrames(map.product, n.after, molecules3d, model);
  if (!before || !after) return null;
  const record = (side: { molecule: Molecule3D; frames: { at: number; numbers: number[] }[] }, at: number, name: string) => {
    const f = side.frames.find((x) => x.at === at);
    if (!f) return null;
    const m = side.molecule;
    const xyz = at === 0 ? m.atoms.flatMap((a) => [a.x, a.y, a.z]) : (m.frames ?? []).filter((x) => x.length === 3 * m.atoms.length)[at - 1];
    if (!xyz) return null;
    const atoms = new Array<{ el: string; x: number; y: number; z: number; charge?: number }>(m.atoms.length);
    m.atoms.forEach((a, i) => (atoms[f.numbers[i] - 1] = { el: a.el, x: xyz[3 * i], y: xyz[3 * i + 1], z: xyz[3 * i + 2], ...(a.charge ? { charge: a.charge } : {}) }));
    const bonds = m.bonds.map((b) => ({ a1: f.numbers[b.a1] - 1, a2: f.numbers[b.a2] - 1, order: b.order, ...(b.quadruple ? { quadruple: true as const } : {}) }));
    return writeMolfile3d(atoms, bonds, { title: `${title} ${name}` }) + "$$$$\n";
  };
  let out = "";
  for (const b of map.pairs.before)
    for (const a of map.pairs.after) {
      const r = record(before, b, `reactant conformer ${b + 1}`);
      const p = record(after, a, `product conformer ${a + 1}`);
      if (r == null || p == null) return null;
      out += r + p;
    }
  return out;
}

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isIndex = (v: unknown, n: number): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < n;

/** A side of a map as a workspace's file has it, or null where it is not one. */
function sideRead(v: unknown): ArrowAtomMap["reactant"] | null {
  const s = v as { atoms?: unknown; bonds?: unknown; drawnFrom?: unknown } | null;
  if (!s || !Array.isArray(s.atoms) || !Array.isArray(s.bonds) || !Array.isArray(s.drawnFrom) || s.drawnFrom.length !== s.atoms.length) return null;
  const n = s.atoms.length;
  const atoms: ArrowAtomMap["reactant"]["atoms"] = [];
  for (const a of s.atoms as { el?: unknown; x?: unknown; y?: unknown; z?: unknown; charge?: unknown; isotope?: unknown }[]) {
    if (typeof a?.el !== "string" || !isNum(a.x) || !isNum(a.y) || !isNum(a.z) || (a.charge != null && !Number.isInteger(a.charge)) || (a.isotope != null && !Number.isInteger(a.isotope))) return null;
    atoms.push({ el: a.el, x: a.x, y: a.y, z: a.z, ...(a.charge ? { charge: a.charge as number } : {}), ...(a.isotope ? { isotope: a.isotope as number } : {}) });
  }
  const bonds: ArrowAtomMap["reactant"]["bonds"] = [];
  for (const b of s.bonds as { a1?: unknown; a2?: unknown; order?: unknown; quadruple?: unknown }[]) {
    if (!isIndex(b?.a1, n) || !isIndex(b.a2, n) || !isNum(b.order)) return null;
    bonds.push({ a1: b.a1, a2: b.a2, order: b.order, ...(b.quadruple === true ? { quadruple: true } : {}) });
  }
  const drawnFrom = (s.drawnFrom as unknown[]).map((id) => (Number.isInteger(id) ? (id as number) : null));
  return { atoms, bonds, drawnFrom };
}

/** Whether `v` is a map's conformers paired: Before's frames and After's, each a frame's number, one at least each. */
function pairsRead(v: unknown): boolean {
  const p = v as { before?: unknown; after?: unknown } | null;
  const frames = (x: unknown) => Array.isArray(x) && x.length > 0 && x.every((f) => Number.isInteger(f) && f >= 0);
  return !!p && frames(p.before) && frames(p.after);
}

/** Whether `v` numbers `n` atoms 1 to n, each once. */
function numbersRead(v: unknown, n: number): boolean {
  return Array.isArray(v) && v.length === n && new Set(v).size === n && v.every((k) => Number.isInteger(k) && k >= 1 && k <= n);
}

/** Before's atoms whose numbers are Meno's own, as a file keeps them: each an atom's index, none twice. */
function ownRead(v: unknown, n: number): boolean {
  return Array.isArray(v) && new Set(v).size === v.length && v.every((k) => Number.isInteger(k) && k >= 0 && k < n);
}

/** A map as a workspace's file or a copy's record has it - an arrow's (`atomMap`) or one between structures alike - read whole, or null where it is not one. */
export function readMap(v: unknown): ArrowAtomMap | null {
  const m = v as Partial<Record<keyof ArrowAtomMap, unknown>> | null | undefined;
  const reactant = sideRead(m?.reactant);
  const product = sideRead(m?.product);
  if (!m || typeof m.drawnAs !== "string" || !reactant || !product || !Array.isArray(m.maps)) return null;
  const all = m.maps as unknown[];
  // (a partial map's product atoms with none -1; a complete one's every one paired)
  const complete = m.complete === true;
  if (!all.every((k) => Array.isArray(k) && k.length === product.atoms.length && k.every((r) => isIndex(r, reactant.atoms.length) || (!complete && r === -1)))) return null;
  if (!isIndex(m.chosen, Math.max(1, all.length))) return null;
  const numbered = numbersRead(m.numbers, reactant.atoms.length);
  // (the structures left out as it was made, none of its own atoms; and those taken in with a doubt, each of its own: another's, as a paste once left them, are none)
  const own = new Set([...reactant.drawnFrom, ...product.drawnFrom]);
  const idsRead = (v: unknown, its: boolean) => (Array.isArray(v) ? (v as unknown[]).filter((id): id is number => Number.isInteger(id) && own.has(id as number) === its) : []);
  const [left, doubted] = [idsRead(m.left, false), idsRead(m.doubted, true)];
  return {
    drawnAs: m.drawnAs,
    reactant,
    product,
    maps: all as number[][],
    complete: complete && all.length > 0,
    chosen: m.chosen,
    shown: m.shown !== false,
    // (Before's numbers, where renumbered: each atom one of 1 to n, none twice - else as it holds them)
    ...(numbered ? { numbers: m.numbers as number[] } : {}),
    // (and with them those Meno's own order numbered: kept only with the numbers)
    ...(numbered && ownRead(m.own, reactant.atoms.length) ? { own: m.own as number[] } : {}),
    // (its conformers paired, by frame: kept where each is a frame's number, a frame not there said so when it is written)
    ...(pairsRead(m.pairs) ? { pairs: m.pairs as { before: number[]; after: number[] } } : {}),
    ...(left.length ? { left } : {}),
    ...(doubted.length ? { doubted } : {}),
  };
}

/** The maps between structures a workspace's file or a copy's record keeps (`structureMaps`), each read whole (`readMap`) or left out; numbered from 1, in order. */
export function readStructureMaps(v: unknown): { maps: StructureMap[]; left: number } {
  const maps: StructureMap[] = [];
  let left = 0;
  for (const e of Array.isArray(v) ? v : []) {
    const { map: kept, cycle } = (e ?? {}) as { map?: unknown; cycle?: unknown };
    const map = readMap(kept);
    // (with it the catalytic cycle it was made on, by its id in the file)
    if (map) maps.push({ id: maps.length + 1, map, ...(Number.isInteger(cycle) ? { cycle: cycle as number } : {}) });
    else left++;
  }
  return { maps, left };
}
