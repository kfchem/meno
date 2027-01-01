/**
 * A structure's stereoisomers as drawings, for a step (workflow/stereoisomers): each that Meno counts (chem/menoIsomers), as the structure's
 * MOL block with nothing said against its configuration, that configuration - which Meno's engine lays it out from (chem/fromSmiles
 * `madeDrawn`) - and its SMILES as Meno writes it. No plugin is asked, and none is tried in 3D.
 */
import { unmarked, withoutEither, withoutGroups } from "../../../../lib/chem/askedAs";
import { identity, type IdentityInput } from "../../../../lib/chem/identity";
import type { Stereoisomer } from "../../../../lib/chem/isomers";
import type { IsomerConfiguration } from "../../../../lib/chem/perception/stereo/configuration";
import { smilesWritten } from "../../../../lib/chem/smiles";
import { chemMolblock } from "../../../../lib/roles/molblock";
import { NotInTime } from "../../../../lib/work/keptWorker";
import { moleculesToEditorModel, readMoleculesFromText } from "../../../../utils/importers";
import { editorModelOf } from "../utils/io";
import { standings } from "./drawnSmiles";
import { squareStated } from "./identityOf";
import { countedIsomers, eachGiven, type BlocksRead, type CountedWith } from "./menoIsomers";

/** One stereoisomer drawn: its configuration - which its drawing is laid out from (`configuration`) -, the block it is drawn from, its SMILES, and why it is not known to hold, where it is not. */
export type IsomerDrawn = { configured: IsomerConfiguration; configuration: IsomerConfiguration; molblock: string; smiles: string; unsure: string[] };

/** Centres whose two forms no drawing shows and no SMILES of Meno's writes - a P or an As with a hydrogen not drawn: two neighbours give no side -, by the blocks' atoms, and what is said of them. */
export type NotDrawn = { atoms: number[]; said: string };

/** What a structure's stereoisomers come to: each that a drawing tells from the rest, in the order of their SMILES, what is left out of them, and what none of them shows; or more than `most`, how many there can be; or not counted within the time; or why they are not counted. */
export type IsomersDrawn = { isomers: IsomerDrawn[]; leftOut: string[]; notDrawn?: NotDrawn } | { tooMany: number } | { tooLong: true } | { notCounted: string };

/** `molblocks`, read as one: its atoms and bonds in their order, one block after another. */
const modelOf = (molblocks: readonly string[]) => editorModelOf(moleculesToEditorModel(molblocks.flatMap((b) => readMoleculesFromText(b, "mol")), { asWritten: true }).model);

/** `isomers`, the centres `at` (by the folded structure's places) given in none of them: those alike then, once. */
function alikeOnce(isomers: readonly Stereoisomer[], at: ReadonlySet<number>): Stereoisomer[] {
  const found = new Map<string, Stereoisomer>();
  for (const x of isomers) {
    const input: IdentityInput = { ...x.input, atoms: x.input.atoms.map((a, k) => (at.has(k) ? { ...a, tetra: undefined } : a)) };
    const { text } = identity(input);
    if (!found.has(text)) found.set(text, { ...x, text, input });
  }
  return [...found.values()];
}

/** A structure, every place given, as Meno writes its SMILES: of its centres those `centres` alone, by its atoms - one whose turn is the same molecule is no stereocentre - and how a metal's donors stand, where that tells it from another (`square`: a metal drawn square planar beyond doubt). */
function smilesOf(g: IdentityInput, centres: ReadonlySet<number>, square: (metal: number) => boolean): string {
  const stands = g.arrangements?.length || g.shaped?.length ? standings(g, square).stands : null;
  const atoms = g.atoms.map((a, k) => ({ el: a.el, hs: a.hs ?? 0, ...(a.charge ? { charge: a.charge } : {}), ...(a.isotope ? { isotope: a.isotope } : {}), ...(a.tetra && centres.has(k) ? { tetra: { neighbours: [...a.tetra.neighbours], volume: a.tetra.volume } } : {}), ...(stands?.has(k) ? { stands: stands.get(k)! } : {}) }));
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
  let given = await eachGiven(read, molblocks, counted.isomers, beside.groups);
  // (a centre with two neighbours drawn has no side to be drawn on: what differs there alone is one drawing, and it is said)
  const unseen = [...new Set(given.flatMap((x) => x.configuration.centres.flatMap((c) => (c.neighbours.length < 3 ? [c.atom] : []))))].sort((p, q) => p - q);
  if (unseen.length) given = await eachGiven(read, molblocks, alikeOnce(counted.isomers, new Set(unseen.map((a) => read.inputAt.indexOf(a)))), beside.groups);
  if (given.length > asked.most) return { tooMany: given.length };
  const elements = [...new Set(unseen.map((a) => read.input.atoms[a].el))].sort();
  const notDrawn = unseen.length ? { atoms: unseen, said: `the two forms at ${elements.join(" and ")} with a hydrogen, which no drawing shows` } : null;
  const model = modelOf(molblocks);
  const one = molblocks.length === 1 ? molblocks[0] : chemMolblock(model);
  const groups = beside.groups?.groups ?? [];
  const plain = groups.length ? withoutGroups([one], groups.flatMap((g) => g.centres)) : [one];
  const isomers = given.map(({ configuration, isomer }): IsomerDrawn => ({
    configured: configuration,
    configuration,
    molblock: withoutEither(unmarked(plain, [configuration], asked.doubles), configuration.doubles.map((d) => d.bond))[0],
    smiles: smilesOf(isomer.input, new Set(configuration.centres.map((c) => read.inputAt.indexOf(c.atom))), (m) => squareStated(model, read.inputAt[m])),
    unsure: isomer.unsure ?? [],
  }));
  return { isomers: isomers.sort((p, q) => (p.smiles < q.smiles ? -1 : p.smiles > q.smiles ? 1 : 0)), leftOut: counted.leftOut, ...(notDrawn ? { notDrawn } : {}) };
}
