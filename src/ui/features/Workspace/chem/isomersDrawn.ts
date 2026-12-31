/**
 * A structure's stereoisomers as drawings, for a step (workflow/stereoisomers): each that Meno counts (chem/menoIsomers), as the structure's
 * MOL block with nothing said against its configuration, that configuration - which Meno's engine lays it out from (chem/fromSmiles
 * `madeDrawn`) - and its SMILES as Meno writes it. No plugin is asked, and none is tried in 3D.
 */
import { unmarked, withoutEither, withoutGroups } from "../../../../lib/chem/askedAs";
import type { IdentityInput } from "../../../../lib/chem/identity";
import type { IsomerConfiguration } from "../../../../lib/chem/perception/stereo/configuration";
import { smilesWritten } from "../../../../lib/chem/smiles";
import { chemMolblock } from "../../../../lib/roles/molblock";
import { NotInTime } from "../../../../lib/work/keptWorker";
import { moleculesToEditorModel, readMoleculesFromText } from "../../../../utils/importers";
import { editorModelOf } from "../utils/io";
import { countedIsomers, eachGiven, type BlocksRead, type CountedWith } from "./menoIsomers";

/** One stereoisomer drawn: its configuration - which its drawing is laid out from (`configuration`) -, the block it is drawn from, its SMILES, and why it is not known to hold, where it is not. */
export type IsomerDrawn = { configured: IsomerConfiguration; configuration: IsomerConfiguration; molblock: string; smiles: string; unsure: string[] };

/** What a structure's stereoisomers come to: each drawn, in the order of their SMILES, and what is left out of them; or more than `most`, how many there can be; or not counted within the time; or why they are not counted. */
export type IsomersDrawn = { isomers: IsomerDrawn[]; leftOut: string[] } | { tooMany: number } | { tooLong: true } | { notCounted: string };

/** `molblocks`, read as one, as one block: its atoms and bonds in their order, one block after another. */
function asOne(molblocks: readonly string[]): string {
  if (molblocks.length === 1) return molblocks[0];
  return chemMolblock(editorModelOf(moleculesToEditorModel(molblocks.flatMap((b) => readMoleculesFromText(b, "mol")), { asWritten: true }).model));
}

/** A structure, every place given, as Meno writes its SMILES: of its centres those `centres` alone, by its atoms - one whose turn is the same molecule is no stereocentre. */
function smilesOf(g: IdentityInput, centres: ReadonlySet<number>): string {
  const atoms = g.atoms.map((a, k) => ({ el: a.el, hs: a.hs ?? 0, ...(a.charge ? { charge: a.charge } : {}), ...(a.isotope ? { isotope: a.isotope } : {}), ...(a.tetra && centres.has(k) ? { tetra: { neighbours: [...a.tetra.neighbours], volume: a.tetra.volume } } : {}) }));
  const bonds = g.bonds.map((b) => ({ a1: b.a, a2: b.b, order: b.order, ...(b.stereo ? { cisTrans: { refs: [b.stereo.refs[0], b.stereo.refs[1]] as [number, number], cis: b.stereo.cis } } : {}) }));
  return smilesWritten(atoms, bonds, 0, { axes: g.axes, cumulated: g.cumulated }).text;
}

/** Every stereoisomer of a structure read, at most `most` of them, counted within `within` ms; `doubles`, its double bonds by their places, none marked against what is given. */
export async function isomersDrawn(read: BlocksRead, molblocks: readonly string[], beside: CountedWith, asked: { most: number; within: number; doubles: readonly number[] }): Promise<IsomersDrawn> {
  let counted;
  try {
    counted = await countedIsomers(read, beside, asked.within);
  } catch (e) {
    if (e instanceof NotInTime) return { tooLong: true };
    throw e;
  }
  if (!("isomers" in counted)) return counted;
  if (counted.isomers.length > asked.most) return { tooMany: counted.isomers.length };
  const one = asOne(molblocks);
  const groups = beside.groups?.groups ?? [];
  const plain = groups.length ? withoutGroups([one], groups.flatMap((g) => g.centres)) : [one];
  const isomers = (await eachGiven(read, molblocks, counted.isomers, beside.groups)).map(({ configuration, isomer }): IsomerDrawn => ({
    configured: configuration,
    configuration,
    molblock: withoutEither(unmarked(plain, [configuration], asked.doubles), configuration.doubles.map((d) => d.bond))[0],
    smiles: smilesOf(isomer.input, new Set(configuration.centres.map((c) => read.inputAt.indexOf(c.atom)))),
    unsure: isomer.unsure ?? [],
  }));
  return { isomers: isomers.sort((p, q) => (p.smiles < q.smiles ? -1 : p.smiles > q.smiles ? 1 : 0)), leftOut: counted.leftOut };
}
