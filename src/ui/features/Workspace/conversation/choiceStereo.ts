/**
 * What each stereoisomer that answers a step's question is called, for a
 * model to choose by (docs/CONVERSATIONS.md, *A step's questions*): the R or
 * S of each centre and the E or Z of each double bond its SMILES gives, by
 * Meno's own reading of the CIP rules (lib/chem/cip) - in what the model
 * reads alone. The page shows a person none unless they ask for it.
 */
import { smilesInput } from "../../../../lib/layout/smilesInput";
import { cipAnswersOf } from "../chem/cipMarks";
import { nextFrame } from "../chem/decidingOff";

/** Descriptors by the atoms they are of, each by its place in the SMILES, from 1: { "3": "S" }, and a double bond's by its two, { "2=3": "E" }. */
export type ChoiceStereo = Record<string, string>;

const told = new Map<string, ChoiceStereo | null>();
/** How many are kept, the oldest let go past them: more than one step's questions read at once can have (forty, each of at most thirty-two as set). */
const TOLD_KEPT = 2000;

/** The descriptors `smiles` gives: a centre or a double bond the rules cannot tell left out; none, where it has none or does not read. */
export function choiceStereo(smiles: string): ChoiceStereo | undefined {
  let said = told.get(smiles);
  if (said === undefined) {
    said = worked(smiles);
    if (told.size >= TOLD_KEPT) told.delete(told.keys().next().value!);
    told.set(smiles, said);
  }
  return said ?? undefined;
}

function worked(smiles: string): ChoiceStereo | null {
  try {
    const input = smilesInput(smiles);
    const centres = input.atoms.flatMap((a, at) => (a.tetra ? [{ at, id: at }] : []));
    const bonds = input.bonds.flatMap((b, at) => (b.stereo ? [{ at, id: at }] : []));
    const answers = cipAnswersOf({ input, centres, bonds });
    const names = [...centres.map((c) => `${c.at + 1}`), ...bonds.map((b) => [input.bonds[b.at].a + 1, input.bonds[b.at].b + 1].sort((p, q) => p - q).join("="))];
    const said = names.flatMap((name, k): [string, string][] => {
      const a = answers[k];
      return "label" in a ? [[name, a.label]] : [];
    });
    return said.length ? Object.fromEntries(said) : null;
  } catch {
    return null;
  }
}

/** How long is worked at them before the page is let go on, in ms: half a frame's. */
const TURN_MS = 8;

/** The descriptors of all of `smiles` worked out and kept, a few at a time, the page going on between (a steroid's takes some 18 ms). */
export async function choicesTold(smiles: readonly string[]): Promise<void> {
  let since = performance.now();
  for (const one of smiles) {
    if (told.has(one)) continue;
    choiceStereo(one);
    if (performance.now() - since < TURN_MS) continue;
    await nextFrame();
    since = performance.now();
  }
}
