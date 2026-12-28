/** What a drawing shows of configuration, by atom id: the one reading Clean-up's checks, *Turn over* and the groups labels hold compare by. Pure. */
import { chemistry } from "../../../../lib/chem/molecule";
import { plainHydrogenAtoms } from "../../../../lib/chem/perception/fold";
import { ofTheStructure } from "../../../../lib/chem/perception/graph";
import { saidOf, type Said } from "../../../../lib/chem/perception/stereo/compare";
import { carboxylatesOnMetals } from "../../../../lib/chem/perception/stereo/movingCN";
import { readStereoOnce } from "../../../../lib/layout/drawnOnce";
import type { Model } from "../store/types";
import { drawingOf, readAs } from "./drawing";

/** What of an atom's chemistry the core's test of a plain hydrogen reads (perception/fold `FoldedAtom`): any more keeps an H an atom. */
const READ_BY_THE_CORE: ReadonlySet<string> = new Set(["charge", "isotope", "radical", "map"]);

/**
 * Which atoms of `part` are plain hydrogens, by their places, as the core tells one (perception/fold `plainHydrogenAtoms`): an H with no
 * mass number, charge, unpaired electron or map, on one single bond to an atom neither an H nor a metal ligands are drawn round - its
 * bonds those of `bonds`, as each caller counts them. An H carrying anything more the page keeps (a valence, a query, a group of a file)
 * is kept an atom, as the core keeps one with a mark it reads.
 */
export function plainHydrogensOf(part: Model, bonds: readonly { a: number; b: number; order: number }[]): boolean[] {
  const plain = plainHydrogenAtoms({
    atoms: part.atoms.map((a) => ({
      el: readAs(a),
      ...(a.charge ? { charge: a.charge } : {}),
      ...(a.isotope ? { isotope: a.isotope } : {}),
      ...(a.radical ? { radical: a.radical } : {}),
      ...(a.map ? { mapped: true as const } : {}),
    })),
    bonds: bonds.map(({ a, b, order }) => ({ a, b, order })),
  });
  return plain.map((p, i) => p && Object.keys(chemistry(part.atoms[i])).every((k) => READ_BY_THE_CORE.has(k)));
}

/**
 * The stereochemistry `m` shows, by atom id (lib/chem/perception/stereo/compare
 * `saidOf`): an H drawn on its own is a plain H where it is only an H (no
 * mass number, charge or anything more), each double bond's groups given
 * from its lower id's end first, and each axis's sense taken against the
 * lowest-id neighbour at each end. The C=O of a carboxylate on two metals
 * says none, whichever way it is drawn (perception/stereo/movingCN): in a
 * ring of eight, as [Pd(OAc)(ppy)]2 is drawn, it would be read as cis or
 * trans, and as the other once its atoms are moved a little.
 */
export function stereoOf(m: Model): Said {
  const d = drawingOf(m);
  // (the structure's bonds only, as the reader takes them: an H drawn with a hydrogen bond is still its centre's own. An H on a metal
  //  of the d or f block is no plain H, as identity keeps it an atom: the core's test says so)
  const plain = plainHydrogensOf(m, d.bonds.filter(ofTheStructure));
  const read = readStereoOnce(d.atoms, d.bonds);
  const sideless = read.cisTrans.size ? carboxylatesOnMetals(d.atoms.map(({ el = "C" }) => ({ el })), d.bonds) : new Map();
  const shown = sideless.size ? { ...read, cisTrans: new Map([...read.cisTrans].filter(([k]) => !sideless.has(k))) } : read;
  return saidOf(d.atoms, d.bonds, m.atoms.map((a) => a.id), (i) => plain[i], shown);
}
