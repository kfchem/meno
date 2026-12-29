/**
 * A flat drawing as text, by the one writer of each kind: what Export writes into a file (../fileActions `structureFileText`), what Copy as
 * SMILES copies (../clipboardActions), and what a page that shows the drawing gives of it (src/web/structure). No file, no clipboard and no
 * store is reached from here.
 */
import { withLinkGroups } from "../../../../lib/chem/linkSgroups";
import { NOT_STATED_WHY } from "../../../../lib/chem/ligandsNotStated";
import { writeMolfile, writeSdf } from "../../../../lib/chem/molWriter";
import type { Drawn, Model } from "../store/types";
import { seenDrawing } from "../utils/stacks";
import { structuresIn } from "./structuresIn";
import { forFlatReaders } from "./drawing";
import { metalsWhy, smilesToCopy } from "./drawnSmiles";
import { notStatedIn } from "./notStatedIn";
import { reactionFileText, reactionForSmiles } from "./reactionFile";
import { repeatsWhy } from "./repeatUnits";

/** How a file is titled, and which version of the format it is written in. */
type Written = { title?: string; version?: "V3000" | "auto" };

/** The drawing as a MOL file: of a stack of drawings, the record it shows (utils/stacks). */
export const molfileText = (drawn: Drawn, as: Written = {}): string => writeMolfile(forFlatReaders(seenDrawing(drawn)), as);

/** Structures drawn as an SD file's record. */
export const sdfText = (model: Model, as: Written = {}): string => writeSdf(forFlatReaders(model), as);

/** The drawing's one reaction as an RXN file; throws, saying why, where it is not one. */
export const rxnText = (drawn: Drawn, { title, version }: Written = {}): string => reactionFileText(seenDrawing(drawn), title, version);

/** The structures drawn, each with its atoms. */
const structuresOf = (drawn: Drawn) => structuresIn(drawn, drawn.atoms.map((a) => a.id));

/** How many structures are drawn. */
export const structureCount = (drawn: Drawn): number => structuresOf(drawn).length;

/**
 * The drawing as SMILES - a reaction as a reaction SMILES, never its molecules as one mixture - with the atoms at which it states stereo
 * that is not written (`left`); or, in a sentence's end, why it has none: a metal whose ligands are not stated has no composition to write
 * (lib/chem/ligandsNotStated), nor has a repeat unit counted by a letter (./repeatUnits), a label whose formula does not say which ligands
 * hold its metals together (./drawnSmiles), or a bond to some one of several atoms (./etaLines).
 */
export function smilesText(drawn: Drawn): { smiles: string; left?: number[]; reaction: boolean } | { why: string } {
  const unstated = notStatedIn(drawn);
  if (unstated.length) return { why: `${[...new Set(unstated.map((a) => a.el))].join(", ")}: ${NOT_STATED_WHY}` };
  const why = structuresOf(drawn).map((s) => repeatsWhy(s)).find((w) => w) ?? metalsWhy(drawn);
  if (why) return { why };
  const reaction = reactionForSmiles(drawn);
  if (reaction) return "why" in reaction ? reaction : { ...reaction, reaction: true };
  const { smiles, left, why: none } = smilesToCopy(drawn);
  return none ? { why: none } : { smiles, left, reaction: false };
}

/** The kinds of text a drawing shown in a page is given as. */
export type DrawnTextKind = "smiles" | "molfile" | "sdf" | "rxn";

/** The drawing as `kind`, as Export and Copy as SMILES write it, a file with no title; throws, saying why, where it has none. */
export function drawnText(drawn: Drawn, kind: DrawnTextKind): string {
  if (kind === "rxn") return rxnText(drawn);
  if (kind !== "smiles") return (kind === "sdf" ? sdfText : molfileText)(withLinkGroups(drawn, drawn.relations));
  const written = smilesText(drawn);
  if ("why" in written) throw new Error(`This drawing has no SMILES: ${written.why}.`);
  return written.smiles;
}
