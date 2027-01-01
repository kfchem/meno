import { groupName, type IsomerConfiguration } from "../../../../lib/chem/perception/stereo/configuration";
import { identityText, type IdentityInput } from "../../../../lib/chem/identity";
import { EXAMINE_MS, MOST_ISOMERS, stereoGraphOf } from "../../../../lib/chem/stereoOpen";
import { smilesInput } from "../../../../lib/layout/smilesInput";
import type { OptionValues } from "../../../../lib/options";
import type { ChemClient } from "../../../../lib/roles/client";
import { anyGroup, anyOpen, countedWith, halvesMade, openStereo, StereoNotRead, stereoisomersOf, type OpenStereo } from "../chem/openStereo";
import { isomersDrawn } from "../chem/isomersDrawn";
import { onBondSaid } from "../chem/groupHalves";
import type { DrawnAnswer, DrawnAsked, DrawnValue } from "./programs";
import { ASK } from "./asked";
import { stereoOpenSaid } from "../chem/openSaid";
import { STEREO_OPTIONS } from "./stereoOptions";

/** Whether an option holds a number: one emptied is not said. */
const given = (v: string | number | boolean | undefined): boolean => String(v ?? "").trim() !== "" && Number.isFinite(Number(v));

/** How *Stereoisomers* does its work, in its card's line: what it does with stereo left open, and what each of its two numbers bounds - never a bare number, which says of itself neither how many stereoisomers nor how long. */
export function stereoisomersHow(values: Record<string, string | number | boolean>): string {
  const open = STEREO_OPTIONS[0].type === "choice" ? STEREO_OPTIONS[0].choices.find((c) => c.value === values.open)?.label : undefined;
  return [
    `Stereo left open: ${open ?? String(values.open)}`,
    ...(given(values.most) ? [`at most ${Number(values.most)} stereoisomers of one`] : []),
    ...(given(values.within) ? [`${Number(values.within)} s to look at one`] : []),
  ].join(" \u00b7 ");
}

/** Who counts them, as what the step works out is signed: Meno, by the way it counts them - another, should the same drawing ever be counted otherwise. */
export const MENO_COUNTS = { id: "meno", version: "1", uses: [] };

/** Whether two SMILES are of one compound, by Meno's identity: one Meno cannot read is of none. */
export function sameStereoisomer(a: string, b: string): boolean {
  if (a === b) return true;
  try {
    return identityText(smilesInput(a) as IdentityInput) === identityText(smilesInput(b) as IdentityInput);
  } catch {
    return false;
  }
}

/** One stereoisomer found of a structure: its configuration, that its drawing is laid out from, where it is sent (`configuration`), its drawing and SMILES, why it is not known to hold - or, of a plugin's it could not draw, why. */
type Found = { configured: IsomerConfiguration; configuration?: IsomerConfiguration; molblock?: string; smiles: string; unsure?: string[]; error?: string };

/** The stereoisomers of a structure as the plugin chosen to find them gives them (chem/openStereo `stereoisomersOf`), in the order of their SMILES. */
async function isomersOfPlugin(
  chem: Pick<ChemClient, "request">,
  molblocks: readonly string[],
  open: OpenStereo,
  asked: { most: number; within: number; drawings: boolean },
): Promise<{ isomers: Found[]; leftOut: string[] } | { tooMany: number } | { tooLong: true } | { another: string }> {
  // (a request's own two minutes past the time it is given: the plugin looks at the time between its tries, never within one)
  const made = await stereoisomersOf(chem, molblocks, open, { most: asked.most, whole: true, withinMs: asked.within, drawings: asked.drawings }, asked.within + 2 * 60_000);
  if ("tooMany" in made) return { tooMany: made.tooMany.bound };
  if ("another" in made) return { another: `${made.another} of its ${made.of} stereoisomers came back as another one, or still open` };
  if (!("isomers" in made)) return { tooLong: true };
  return { isomers: [...made.isomers].sort((p, q) => (p.smiles < q.smiles ? -1 : p.smiles > q.smiles ? 1 : 0)), leftOut: [] };
}

/** What is said of a structure's stereoisomers not known to hold: which of them, by their places from 1, and why each - of `n`, none said where none is. */
function notKnownLines(unsure: readonly (readonly string[])[]): string[] {
  const why = [...new Set(unsure.flat())];
  return why.map((w) => {
    const at = unsure.flatMap((u, k) => (u.includes(w) ? [k + 1] : []));
    return `not known to hold: ${at.length === unsure.length ? `any of the ${unsure.length}` : `${at.join(", ")} of ${unsure.length}`} (${w})`;
  });
}

/**
 * *Stereoisomers* on one structure - its parts' MOL blocks, read as one -
 * all of it Meno's, no plugin asked (chem/openStereo, chem/menoIsomers,
 * chem/isomersDrawn) - or, where a plugin is chosen to find them (`chosen`),
 * what is open Meno's to read, and its stereoisomers that plugin's alone. Kept as drawn where nothing is left open, or nothing
 * it leaves open can go more than one way (a bridgehead its rings fix);
 * else each stereoisomer, every open stereocentre and double bond given, as
 * a drawing, in a fixed order - by its SMILES - or, the option says so, set
 * aside, or asked about: the question, with each stereoisomer it could be,
 * and what *Every* makes of it. One a ring system cannot take is left out,
 * said on what is made (*a bridgehead turned into its cage*); one not known
 * to hold is kept, and said too. Of a structure with AND or OR groups that
 * leaves stereo open too, whose halves are no answers to what is left open,
 * only all of them or none is asked; of one with OR groups alone - each one
 * of the two, not known which - which of its halves it is; an AND group is
 * a mixture of both, with nothing to ask. An allene's axis left
 * open is always set aside (no stereoisomer of it is given), and so is one
 * with more stereoisomers than `most`, whole: never some of them; and one
 * given in a way its rings cannot take. One not counted within its time is
 * set aside alone; one of whose stereoisomers a plugin gives some as another,
 * whole. A C=N whose E/Z is none of its own is never enumerated,
 * and said so on what it gives.
 */
export async function stereoisomersAnswer(molblocks: readonly string[], options: OptionValues, chosen: Pick<ChemClient, "request"> | null = null): Promise<DrawnAnswer | DrawnAsked> {
  const most = Number(options.most ?? MOST_ISOMERS);
  const within = Number(options.within ?? EXAMINE_MS / 1000);
  let open;
  try {
    open = await openStereo(null, molblocks);
  } catch (e) {
    if (!(e instanceof StereoNotRead)) throw e;
    return { aside: e.message, kind: e.problem != null ? "valence" : "unreadable" };
  }
  const said = open.drawn.said;
  const bonds = open.groups.onBonds.map(onBondSaid);
  const groupsNote = (lines: string[]): Record<string, DrawnValue> =>
    lines.length ? { stereo_groups: { value: lines.join("; "), unit: "none", method: "AND and OR groups (V3000 enhanced stereo), each turned as a whole" } } : {};
  // (what Meno's count says of what it gives: what it leaves out, and which are not known to hold - lib/chem/isomers)
  let counted: string[] = [];
  const note = (lines: string[] = bonds): { properties?: Record<string, DrawnValue> } => {
    const properties: Record<string, DrawnValue> = {
      ...(said ? { stereo_not_enumerated: { value: said, unit: "none" as const, method: "C=N bonds whose E/Z moves by tautomerism (InChI Technical Manual v1.04)" } } : {}),
      ...(counted.length ? { stereoisomers_said: { value: counted.join("; "), unit: "none" as const, method: "Meno's count of stereoisomers" } } : {}),
      ...groupsNote(lines),
    };
    return Object.keys(properties).length ? { properties } : {};
  };
  const grouped = anyGroup(open);
  if (!anyOpen(open.left) && !grouped) return { as: "drawn", ...note() };
  if (open.left.cumulenes.length) return { aside: "an allene's axis left open, which a drawing in 2D cannot give", kind: "axis" };
  // (set aside is for stereo left open: a group's halves, drawn as such, are made)
  const aside = options.open === "aside" && anyOpen(open.left);
  const made = chosen
    ? await isomersOfPlugin(chosen, molblocks, open, { most, within: within * 1000, drawings: !aside })
    : await isomersDrawn(open.read, molblocks, countedWith(open), { most, within: within * 1000, doubles: open.perceived.doubles });
  if ("tooMany" in made) return { aside: `more than the ${most} stereoisomers made of one (up to ${made.tooMany})`, kind: "too many" };
  if ("tooLong" in made) return { aside: `took more than ${within} s to examine`, kind: "too long" };
  if ("notCounted" in made) return { aside: made.notCounted, kind: "not counted" };
  if ("another" in made) return { aside: made.another, kind: "another stereoisomer" };
  // (of a structure with groups: its halves, in Meno's order - each that is left open by SMILES, within it the half as drawn first -
  //  what is said of them on each: chem/groupHalves)
  const isomers: readonly Found[] = made.isomers;
  const halves = grouped ? halvesMade(open, molblocks, isomers) : null;
  const ordered = halves ? halves.made.map((h) => h.isomer) : isomers;
  const lines = halves ? [...(halves.made.some((h) => h.half) ? [`in order: ${halves.made.map((h) => h.half?.plain).join("; ")}`] : []), ...halves.said, ...bonds] : bonds;
  const notDrawn = "notDrawn" in made ? made.notDrawn : undefined;
  counted = [...(made.leftOut.length ? [`left out: ${made.leftOut.join("; ")}`] : []), ...(notDrawn ? [`not told apart: ${notDrawn.said}`] : []), ...notKnownLines(ordered.map((i) => i.unsure ?? []))];
  if (ordered.length <= 1) return { as: "drawn", ...note(halves ? [...halves.said, ...bonds] : bonds) };
  if (aside) return { aside: `stereo left open: ${ordered.length} stereoisomers`, kind: "stereo open" };
  // (a plugin's that it could not draw - an adduct it cannot write back as drawn: set aside, in its words)
  const failed = ordered.find((i) => i.error != null || i.molblock == null);
  if (failed) return { aside: failed.error ?? "what it was made into could not be drawn", kind: "drawing" };
  // (each with its configuration, where a plugin sends it: laid out from that, not from the block's wedges)
  const every = {
    made: ordered.map((i) => i.molblock!),
    smiles: ordered.map((i) => i.smiles),
    ...(ordered.some((i) => i.configuration) ? { configurations: ordered.map((i) => i.configuration) } : {}),
    ...note(lines),
  };
  if (options.open !== ASK) return every;
  if (!anyOpen(open.left)) {
    const { groups } = open.groups;
    if (!groups.length || groups.some((g) => g.kind !== "or")) return every;
    const said = `${groups.map(groupName).join(", ")}: ${groups.length === 1 ? "" : "each "}one of the two, not known which`;
    const atoms = [...new Set(groups.flatMap((g) => g.centres))].sort((p, q) => p - q);
    return { ask: { kind: "half", said, atoms, bonds: [], choices: every.smiles, every: every.made.length }, made: every };
  }
  const bondsOf = stereoGraphOf(molblocks)?.bonds ?? [];
  const { bonds: doubles } = open.left;
  const atoms = open.left.atoms.filter((a) => !notDrawn?.atoms.includes(a));
  return {
    ask: {
      kind: "stereo",
      said: stereoOpenSaid({ centres: atoms.length, bonds: doubles.length }) ?? "its stereo not specified",
      atoms: [...atoms],
      bonds: doubles.flatMap((i): [number, number][] => (bondsOf[i] ? [[bondsOf[i].a, bondsOf[i].b]] : [])),
      choices: grouped ? [] : every.smiles,
      every: every.made.length,
    },
    made: every,
  };
}
