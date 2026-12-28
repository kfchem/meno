/**
 * The atom stereo parity a CTfile carries in its atom block (V2000's `sss`, V3000's `CFG`; BIOVIA, "CTfile Formats", the atom block's
 * table, and Appendix A, *Stereo Notes*): written so that a reader that takes the parity finds the configuration the bond markings state.
 * The text has readers ignore it ("Ignored when read"), so Meno writes it and reads none: what a file states is read from its wedges and
 * its coordinates, as before.
 *
 * As Appendix A defines it: the atoms round a stereocentre numbered 1 to 4 in increasing atom number (their place in the atom block), a
 * hydrogen the highest numbered; the centre seen with the bond to atom 4 behind the plane of 1, 2 and 3; 1, 2, 3 clockwise is 1 (odd),
 * counterclockwise 2 (even); a centre with an either bond 3.
 */
import { boundAt } from "./perception/faceOn";
import { valenceCounts } from "./perception/hydrogens";
import { hydrogensFolded, plainHydrogenAtoms } from "./perception/fold";
import { ofTheStructure } from "./perception/graph";
import { candidates } from "./perception/stereo/candidates";
import { parity } from "./perception/stereo/geometry";
import { readStereo, type DrawnAtom, type DrawnBond } from "./perception/stereo/from2d";
import { ELEMENTS } from "./elements";
import type { WriterModel } from "./molWriter";

const SYMBOLS = new Set(ELEMENTS.map((e) => e.symbol));

/**
 * Each atom's parity, by id: 1 or 2 for a centre the bond markings state, 3 for a centre at a wavy bond; none for any other atom (0).
 * The centres and their hydrogens are the core's: each atom's hydrogens as the core counts them (perception/hydrogens
 * `valenceCounts`; a valence the file sets leaves what its bonds do not take), the configuration the wedges state as the drawing's
 * reader reads it (perception/stereo/from2d), and a wavy bond's centre one wherever the core takes a place for one (perception/stereo
 * `candidates`): a sulfoxide's S and a phosphine's P, by their lone pairs, as a carbon of four groups.
 */
export function atomParities(model: WriterModel): Map<number, 1 | 2 | 3> {
  const out = new Map<number, 1 | 2 | 3>();
  if (!model.bonds.some((b) => b.stereo === "up" || b.stereo === "down" || b.stereo === "wavy")) return out;
  const index = new Map(model.atoms.map((a, i) => [a.id, i]));
  const degree = new Map<number, number>();
  for (const b of model.bonds) if (ofTheStructure(b)) for (const id of [b.a, b.b]) degree.set(id, (degree.get(id) ?? 0) + 1);
  // (the end a wedge is narrow at, as the writer writes it: the one said, else the end with more bonds)
  const narrowOf = (b: WriterModel["bonds"][number]) =>
    b.narrow === b.a || b.narrow === b.b ? b.narrow : (degree.get(b.a) ?? 0) >= (degree.get(b.b) ?? 0) ? b.a : b.b;
  const ends = model.bonds.flatMap((b) => {
    const [p, q] = [index.get(b.a), index.get(b.b)];
    return p == null || q == null ? [] : [{ b, p, q }];
  });
  const counts = valenceCounts(
    model.atoms.map((a) => ({ el: a.el, x: a.x, y: a.y, ...(a.charge ? { charge: a.charge } : {}), ...(a.radical ? { radical: a.radical } : {}) })),
    ends.map(({ b, p, q }) => ({ a: p, b: q, order: b.order, ...(b.dative ? { dative: true } : {}), ...(b.coordination ? { coordination: true } : {}), ...(b.hydrogen ? { hydrogen: true } : {}), ...boundAt(b, index) })),
  );
  const hs = model.atoms.map((a, i) => (a.valence != null ? Math.max(0, a.valence - Math.round(counts.drawn[i])) : counts.hs[i]));
  const atoms: DrawnAtom[] = model.atoms.map((a, i) => ({ x: a.x, y: a.y, el: a.el, hs: hs[i], ...(a.charge ? { charge: a.charge } : {}), ...(a.isotope ? { isotope: a.isotope } : {}), ...(a.radical ? { radical: a.radical } : {}) }));
  const bonds: DrawnBond[] = ends.map(({ b, p, q }) => {
    const wedge = b.stereo === "up" || b.stereo === "down" ? { narrow: index.get(narrowOf(b))!, stereo: b.stereo } : undefined;
    return { a: p, b: q, order: b.order, ...(wedge ? { wedge } : {}), ...(b.stereo === "wavy" ? { either: true } : {}) };
  });
  const isH = (n: number) => n === -1 || atoms[n].el === "H";
  for (const [c, t] of readStereo(atoms, bonds).tetra) {
    // (four groups, a hydrogen among them counted: a centre by its lone pair has no parity in the text)
    if (t.neighbours.length !== 4 || !SYMBOLS.has(atoms[c].el ?? "C")) continue;
    // (in increasing atom number, a hydrogen the highest: the permutation's sign carries the volume over)
    const volume = parity(t.neighbours.map((n) => (isH(n) ? Infinity : n))) === 1 ? t.volume : -t.volume;
    // (the first three's volume, seen from the centre, positive where 1, 2, 3 turn counterclockwise with 4 behind them)
    out.set(model.atoms[c].id, volume > 0 ? 2 : 1);
  }
  // (a centre at a wavy bond: either - a place the core takes for a centre, its plain hydrogens counted among its atom's)
  if (!model.bonds.some((b) => b.stereo === "wavy")) return out;
  const graph = {
    atoms: model.atoms.map((a, i) => ({ el: a.el, hs: hs[i], ...(a.charge ? { charge: a.charge } : {}), ...(a.isotope ? { isotope: a.isotope } : {}), ...(a.radical ? { radical: a.radical } : {}), ...(a.map ? { mapped: true as const } : {}) })),
    bonds: ends.filter(({ b }) => ofTheStructure(b)).map(({ b, p, q }) => ({ a: p, b: q, order: b.order })),
  };
  const folded = plainHydrogenAtoms(graph);
  const kept: number[] = [];
  folded.forEach((f, i) => f || kept.push(i));
  const centres = new Set(candidates(hydrogensFolded(graph)).flatMap((x) => (x.kind === "centre" ? [kept[x.at]] : [])));
  for (const b of model.bonds) {
    if (b.stereo !== "wavy") continue;
    const c = narrowOf(b);
    const i = index.get(c);
    if (i != null && !out.has(c) && centres.has(i)) out.set(c, 3);
  }
  return out;
}
