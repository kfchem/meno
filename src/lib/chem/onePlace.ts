/**
 * Which atoms of a PDB file's model are shown, where the file gives some of
 * them in more than one place: each atom once.
 *
 * A residue's atoms in one conformation share their alternate location
 * (ATOM, *Details*), and so a residue is shown in one: the first it gives
 * that has every atom of it - or, where none has, the first. A file may give
 * an atom in one place alone, as hydrogens only the one of two is refined
 * with: shown at the first whatever it lacks, the residue would be short of
 * them.
 *
 * Pure: over a file read (./pdb).
 */
import { sameResidue } from "./biopolymer";
import type { PdbAtom, PdbModel } from "./pdb";
import { bondsByDistance } from "../../utils/structureParsers";

/** The atoms of a model that are shown, and where its chains end, counted among them; and how many atoms it gives that are not, whatever their place. */
export type OnePlace = Pick<PdbModel, "atoms" | "chainEnds"> & { elsewhere: number };

/** Elements a proton goes to and from, between a residue's forms: a histidine's, an acid's. */
const POLAR = new Set(["N", "O", "S"]);

/** Where the residue `here` is shown, and those of its atoms that are, by whether each is; and how many of its atoms are shown nowhere. */
function residueInOnePlace(here: readonly PdbAtom[]): { shown: boolean[]; elsewhere: number } {
  const places = [...new Set(here.flatMap((a) => a.altLoc || []))];
  if (places.length < 2) return { shown: here.map(() => true), elsewhere: 0 };
  const namesAt = new Map(places.map((p) => [p, new Set(here.flatMap((a) => (!a.altLoc || a.altLoc === p ? [a.name] : [])))]));
  const all = new Set(here.map((a) => a.name));
  const place = places.find((p) => namesAt.get(p)!.size === all.size) ?? places[0];
  const shown = here.map((a) => !a.altLoc || a.altLoc === place);
  const names = new Set(namesAt.get(place)!);
  for (const p of places) {
    if (names.size === all.size) break;
    for (const i of joinedOn(here, place, p, names, namesAt)) {
      shown[i] = true;
      names.add(here[i].name);
    }
  }
  return { shown, elsewhere: all.size - names.size };
}

/** What a residue's atoms at one place, and those of it that have one place, are bonded to, by where they stand: each one's neighbours. */
function nearAt(here: readonly PdbAtom[], p: string): Map<number, number[]> {
  const its = here.flatMap((a, i) => (!a.altLoc || a.altLoc === p ? [i] : []));
  const near = new Map(its.map((i): [number, number[]] => [i, []]));
  for (const b of bondsByDistance(its.map((i) => ({ el: here[i].element, x: here[i].x, y: here[i].y, z: here[i].z })))) {
    near.get(its[b.a1])!.push(its[b.a2]);
    near.get(its[b.a2])!.push(its[b.a1]);
  }
  return near;
}

/**
 * The atoms a residue has at `p` alone (`names`: those it is shown with)
 * that can stand with it as it is shown, at `place`: those on atoms of it
 * that have one place, or on each other - an amine's hydrogens on its one
 * nitrogen. One on an atom that is shown elsewhere would stand off it. And
 * no proton that the residue has here at the one place and there at the
 * other (`movedFrom`): with both it would be neither of its two forms.
 */
function joinedOn(here: readonly PdbAtom[], place: string, p: string, names: ReadonlySet<string>, namesAt: ReadonlyMap<string, ReadonlySet<string>>): number[] {
  const [mine, theirs] = [nearAt(here, place), nearAt(here, p)];
  const named = (at: readonly number[]) => at.map((i) => here[i].name);
  /** The nitrogens, oxygens and sulfurs with a hydrogen the residue has at one place and lacks at the other, though it has that atom there: by name, each with those of its neighbours. */
  const protons = (near: ReadonlyMap<number, number[]>, at: string, other: ReadonlySet<string>) =>
    [...near].flatMap(([i, on]) =>
      here[i].altLoc === at && here[i].element === "H" && !other.has(here[i].name) ? on.flatMap((j) => (POLAR.has(here[j].element) && other.has(here[j].name) ? [{ i, on: here[j].name, near: named(near.get(j)!) }] : [])) : [],
    );
  const lost = protons(mine, place, namesAt.get(p)!);
  // (from one atom to another on the same third, as an acid's two oxygens and a histidine's two nitrogens are)
  const movedFrom = new Set(protons(theirs, p, namesAt.get(place)!).flatMap((h) => (lost.some((l) => l.on === h.on || l.near.some((n) => h.near.includes(n))) ? [h.i] : [])));
  let more = here.flatMap((a, i) => (a.altLoc === p && !names.has(a.name) && !movedFrom.has(i) ? [i] : []));
  for (;;) {
    const with_ = new Set(more);
    const stay = more.filter((i) => theirs.get(i)!.every((j) => !here[j].altLoc || with_.has(j)));
    if (stay.length === more.length) return more;
    more = stay;
  }
}

/**
 * The atoms of a model Meno shows, each in one place. A residue is a run of
 * atoms listed one after another (./biopolymer `sameResidue`), not every
 * atom in the file that shares its number.
 */
export function inOnePlace({ atoms, chainEnds }: Pick<PdbModel, "atoms" | "chainEnds">): OnePlace {
  const out: PdbAtom[] = [];
  // (how many of the atoms before each are shown)
  const before: number[] = [];
  let elsewhere = 0;
  for (let from = 0; from < atoms.length; ) {
    let to = from + 1;
    while (to < atoms.length && sameResidue(atoms[to], atoms[to - 1])) to++;
    const its = residueInOnePlace(atoms.slice(from, to));
    elsewhere += its.elsewhere;
    for (let i = from; i < to; i++) {
      before.push(out.length);
      if (its.shown[i - from]) out.push(atoms[i]);
    }
    from = to;
  }
  before.push(out.length);
  return { atoms: out, chainEnds: chainEnds.map((k) => before[k]), elsewhere };
}
