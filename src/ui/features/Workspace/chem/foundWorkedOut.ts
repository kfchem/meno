/**
 * What is said of a compound found by its name whose service gave its
 * structure alone (./nameLookup `structureOnly`: a SMILES or a MOL block,
 * nothing more), worked out by Meno from that structure - the service is
 * asked no chemistry. Its formula and charge as Meno reads the drawing a
 * found structure's formula is checked on (`formulaOfDrawn`); its
 * covalently bound parts; and its stereocentres and stereo double bonds,
 * defined and not, by Meno's own candidates, as a drawing's open stereo is
 * read (./menoIsomers). What cannot be worked out - a SMILES Meno does
 * not read or cannot lay out, stereo that takes too long - is left out,
 * never guessed: its row then says less.
 */
import { candidates } from "../../../../lib/chem/perception/stereo/candidates";
import { moleculesToEditorModel, readMoleculesFromText } from "../../../../utils/importers";
import type { Model } from "../store/types";
import { editorModelOf } from "../utils/io";
import { blocksRead, decidingAwaited, leftByMeno } from "./menoIsomers";
import { formulaOfDrawn, formulaWritten, type NamedStructure } from "./nameLookup";

/** How a structure given alone is worked out: its SMILES made a MOL block - null where it is not read or laid out - the page given back while stereo is decided (`pause`), and how long that may take (`ms`). */
export type WorkOutSteps = {
  molblock: (smiles: string) => Promise<string | null>;
  pause: () => Promise<void>;
  ms: number;
};

/** How many covalently bound parts a drawing has: its atoms joined by its bonds, each set one part. */
export function partsOf(model: Pick<Model, "atoms" | "bonds">): number {
  const up = new Map<number, number>(model.atoms.map((a) => [a.id, a.id]));
  const root = (id: number): number => {
    let r = id;
    while (up.get(r) !== r) r = up.get(r)!;
    up.set(id, r);
    return r;
  };
  for (const b of model.bonds) if (up.has(b.a) && up.has(b.b)) up.set(root(b.a), root(b.b));
  return new Set(model.atoms.map((a) => root(a.id))).size;
}

/** A MOL block's formula, charge and parts as Meno reads them; none of what it cannot read - an atom that is no element, a label - and nothing where the block does not read. */
export function toldOfBlock(block: string): Pick<NamedStructure, "formula" | "charge" | "parts"> {
  const parsed = readMoleculesFromText(block, "mol");
  if (!parsed.length) return {};
  // (a label written out into its block as its atoms is read as those atoms, as a structure's stereo is read: ./menoIsomers `blocksRead`)
  const model = editorModelOf(moleculesToEditorModel(parsed, { asWritten: true }).model);
  if (!model.atoms.length) return {};
  const formula = formulaOfDrawn(model);
  return { ...(formula ? { formula: formulaWritten(formula), charge: formula.charge } : {}), parts: partsOf(model) };
}

/**
 * A MOL block's stereocentres and stereo double bonds, each defined and not: defined, those it gives a configuration - a wedge, a
 * double bond's geometry - among Meno's candidates; not defined, those it leaves open where the choice changes the compound
 * (./menoIsomers `leftByMeno`: never methylcyclohexane's ring CH). A run of cumulated double bonds counts once, as InChI counts
 * it: an even one - an allene's axis - with the stereocentres, an odd one - its cis or trans - with the double bonds; a biaryl's
 * axis with neither. Null where Meno does not read the block's stereo.
 */
export async function stereoOfBlock(block: string, pause: () => Promise<void>): Promise<Pick<NamedStructure, "centres" | "doubleBonds"> | null> {
  const read = blocksRead([block]);
  if (!read) return null;
  await decidingAwaited(read, pause);
  const { left } = leftByMeno([block], read);
  const g = read.folded;
  const pair = (p: number, q: number) => (p < q ? `${p},${q}` : `${q},${p}`);
  const runsGiven = new Set([...(g.axes ?? []), ...(g.cumulated ?? [])].map((x) => pair(x.atoms[0], x.atoms[1])));
  const given = candidates(g);
  const centres = given.filter((c) => (c.kind === "centre" && g.atoms[c.at].tetra) || (c.kind === "axis" && runsGiven.has(pair(...c.ends)))).length;
  const doubles = given.filter((c) => (c.kind === "bond" && g.bonds[c.at].stereo) || (c.kind === "cumulated" && runsGiven.has(pair(...c.ends)))).length;
  // (a run left open: once, by how many double bonds it has - not each of its double bonds, which `left.bonds` holds besides)
  const openAxes = left.cumulated.filter((run) => run.length % 2 === 0).length;
  const openRuns = left.cumulated.length - openAxes;
  const openDoubles = left.bonds.filter((b) => !left.cumulenes.includes(b)).length;
  return { centres: { defined: centres, undefined: left.atoms.length + openAxes }, doubleBonds: { defined: doubles, undefined: openDoubles + openRuns } };
}

/** `p`, or null once `ms` have gone by first - or where it fails. */
function inTimeOrNone<T>(p: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((done) => {
    const timer = setTimeout(() => done(null), ms);
    p.then(
      (v) => (clearTimeout(timer), done(v)),
      () => (clearTimeout(timer), done(null)),
    );
  });
}

/** A compound found, what is said of it worked out by Meno where its service gave its structure alone; as it came otherwise. */
export async function workedOut(f: NamedStructure, steps: WorkOutSteps): Promise<NamedStructure> {
  if (!f.structureOnly) return f;
  const block = f.molblock ?? (f.smiles !== undefined ? await steps.molblock(f.smiles).catch(() => null) : null);
  if (!block) return f;
  const told = toldOfBlock(block);
  const stereo = await inTimeOrNone(stereoOfBlock(block, steps.pause), steps.ms);
  return { ...f, ...told, ...(stereo ?? {}) };
}
