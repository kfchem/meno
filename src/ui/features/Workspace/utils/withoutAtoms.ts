/**
 * A molecule in 3D with some of its atoms taken out: everything it says of
 * its atoms, bonds and residues by their places says it of the ones left,
 * at their new places. Pure: over the molecule.
 */
import { atomsTogether } from "../../../../utils/structureParsers";
import type { Biopolymer } from "../../../../lib/chem/biopolymer";
import { recordsLeft } from "../../../../lib/chem/entryRecords";
import type { Molecule3D } from "../store/types";
import { drawnOf } from "./partOf3d";

/** Where each of `n` things is once those of `gone` are out; null, it is one of them. */
function placesWithout(n: number, gone: ReadonlySet<number>): (number | null)[] {
  let k = 0;
  return Array.from({ length: n }, (_, i) => (gone.has(i) ? null : k++));
}

/** The things of a list that are left, by their places as they were. */
const kept = <T>(list: readonly T[], to: readonly (number | null)[]): T[] => list.filter((_, i) => to[i] != null);
/** Places as they are now: those gone, left out. */
const now = (places: readonly number[], to: readonly (number | null)[]): number[] => places.flatMap((i) => to[i] ?? []);
/** What is said by place, said by the places as they are now. */
const nowBy = <T>(said: Record<number, T>, to: readonly (number | null)[]): Record<number, T> =>
  Object.fromEntries(Object.entries(said).flatMap(([i, v]) => (to[Number(i)] == null ? [] : [[to[Number(i)], v]])));

/** An entry's chains and residues without some atoms: a residue none of whose atoms is left goes with them. */
function biopolymerWithout(bp: Biopolymer, to: readonly (number | null)[]): { bp: Biopolymer; residues: (number | null)[] } {
  const { names, residueOf, structure } = bp;
  const still = new Set(kept(residueOf, to));
  const residues = placesWithout(bp.residues.length, new Set(bp.residues.flatMap((_, r) => (still.has(r) ? [] : [r]))));
  return {
    bp: {
      ...bp,
      names: kept(names, to),
      residueOf: kept(residueOf, to).map((r) => residues[r]!),
      residues: kept(bp.residues, residues),
      structure: kept(structure, residues),
      ...recordsLeft(bp, (list) => kept(list, to)),
    },
    residues,
  };
}

/**
 * A molecule without some of its atoms (`gone`), their bonds with them. A
 * measure of one of them goes, and a forming bond to one; so does what a calculation said of it - its
 * energies, its results - which was of all its atoms. Where it stands on
 * the page is as it was: its middle moves, and the caller says where it is
 * then seen (./molecule3d `heldAs`).
 */
export function withoutAtoms(m: Molecule3D, gone: ReadonlySet<number>): Molecule3D {
  if (!gone.size) return m;
  const to = placesWithout(m.atoms.length, gone);
  const isGone = (i: number) => to[i] == null;
  const bondTo = placesWithout(m.bonds.length, new Set(m.bonds.flatMap((b, k) => (isGone(b.a1) || isGone(b.a2) ? [k] : []))));
  const { frames, biopolymer, fileResidues, chainsDrawn, hydrogensAdded, ligandOrders, unknownOrders, measures, forming, drawnFrom, centres, stereo, atomNumbers, mapFrames, locants, mirrors, together, calc: _calc, energies: _energies, zero: _zero, converged: _converged, imaginary: _imaginary, ...rest } = m;
  const atoms = kept(m.atoms, to);
  const chains = biopolymer && biopolymerWithout(biopolymer, to);
  // (what is chosen to be seen of its chains, in either look: said of the residues that are left)
  const residueAt = new Map(chains?.residues.flatMap((k, r) => (k == null ? [] : [[r, k] as const])));
  const drawn = chains && chainsDrawn ? Object.entries(chainsDrawn).flatMap(([look, said]) => { const left = drawnOf(said, chains.bp, residueAt); return left ? [[look, left] as const] : []; }) : [];
  const added = hydrogensAdded?.map((h) => ({ ...h, atoms: now(h.atoms, to) })).filter((h) => h.atoms.length);
  const measured = measures?.filter((x) => !x.atoms.some(isGone)).map((x) => ({ ...x, atoms: now(x.atoms, to) }));
  const joined = forming?.flatMap(([a, b]): [number, number][] => (isGone(a) || isGone(b) ? [] : [[to[a]!, to[b]!]]));
  const about = centres?.filter((c) => !isGone(c.metal) && !c.atoms.some(isGone)).map((c) => ({ metal: to[c.metal]!, atoms: now(c.atoms, to) }));
  const numbered = atomNumbers?.atoms ? { ...atomNumbers, atoms: now(atomNumbers.atoms, to) } : atomNumbers;
  const inOne = together ? atomsTogether(atoms.flatMap((a) => [a.x, a.y, a.z])) : 0;
  const both = (s: { atoms: number[]; bonds: number[] }) => ({ atoms: now(s.atoms, to), bonds: now(s.bonds, bondTo) });
  const bothBy = (s: { atoms: Record<number, string>; bonds: Record<number, string> }) => ({ atoms: nowBy(s.atoms, to), bonds: nowBy(s.bonds, bondTo) });
  return {
    ...rest,
    atoms,
    bonds: kept(m.bonds, bondTo).map((b) => ({ ...b, a1: to[b.a1]!, a2: to[b.a2]! })),
    ...(frames ? { frames: frames.map((xyz) => xyz.filter((_, k) => !isGone(Math.floor(k / 3)))) } : {}),
    ...(chains ? { biopolymer: chains.bp } : {}),
    ...(fileResidues ? { fileResidues: biopolymerWithout(fileResidues, to).bp } : {}),
    ...(drawn.length ? { chainsDrawn: Object.fromEntries(drawn) } : {}),
    ...(added?.length ? { hydrogensAdded: added } : {}),
    ...(ligandOrders ? { ligandOrders: chains ? nowBy(ligandOrders, chains.residues) : ligandOrders } : {}),
    ...(unknownOrders ? { unknownOrders: now(unknownOrders, to) } : {}),
    ...(measured?.length ? { measures: measured } : {}),
    ...(joined?.length ? { forming: joined } : {}),
    ...(drawnFrom ? { drawnFrom: kept(drawnFrom, to) } : {}),
    ...(about?.length ? { centres: about } : {}),
    ...(stereo
      ? {
          stereo: {
            ...bothBy(stereo),
            ...(stereo.chosen ? { chosen: both(stereo.chosen) } : {}),
            ...(stereo.shown ? { shown: both(stereo.shown) } : {}),
            ...(stereo.said ? { said: bothBy(stereo.said) } : {}),
          },
        }
      : {}),
    // (its numbers were on atoms now gone alone: it shows none)
    ...(numbered && (!numbered.atoms || numbered.atoms.length) ? { atomNumbers: numbered } : {}),
    ...(mapFrames ? { mapFrames: mapFrames.map((f) => f && kept(f, to)) } : {}),
    ...(locants ? { locants: locants.flatMap(([i, text]): typeof locants => (isGone(i) ? [] : [[to[i]!, text]])) } : {}),
    // (an atom left that plays the part of one gone: its mirror image cannot be said)
    ...(mirrors ? { mirrors: mirrors.map((f) => (f && !f.some((j, i) => !isGone(i) && isGone(j)) ? kept(f, to).map((j) => to[j]!) : null)) } : {}),
    ...(inOne ? { together: inOne } : {}),
  };
}
