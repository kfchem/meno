import type { GroupStructure } from "../../src/lib/chem/ligands";
import { MENO } from "../../src/lib/chem/style";
import { isMetal } from "../../src/lib/layout/perceive";
import { asKeyLays, cleanedByEngine, complexOf, complexPlaced, namesOut } from "../../src/ui/features/Workspace/chem/cleanUp";
import { labelJudged } from "../../src/ui/features/Workspace/chem/piecesAsked";
import { complexKey, keptIdentity, packed, unpacked, type KeptComplex, type KeptName } from "../../src/ui/features/Workspace/chem/complexesKept";
import { readAs } from "../../src/ui/features/Workspace/chem/drawing";
import type { Model } from "../../src/ui/features/Workspace/store/types";
import { namedDrawn } from "../../src/ui/features/Workspace/utils/quickAddSmiles";

/** How far an atom may be from where Clean up has it for the drawing to be the one Clean up makes: what is kept is rounded to a tenth of this. */
const STAYS = 1e-3;

/** How many times a complex is cleaned up at most until it stays: every one stays after the first or the second. */
const ROUNDS = 4;

/** Whether every atom `cleaned` has still is where `drawn` has it. */
const stays = (drawn: Model, cleaned: Model): boolean => {
  const at = new Map(cleaned.atoms.map((a) => [a.id, a]));
  return drawn.atoms.every((a) => !at.has(a.id) || Math.hypot(a.x - at.get(a.id)!.x, a.y - at.get(a.id)!.y) < STAYS);
};

/** What compound the complex of `drawn` is as it is kept, its places rounded: four bonds as far off a cross as one is read may say which donors are across, or not, by the last digit. */
const said = (drawn: Model): string | null => keptIdentity(complexOf(unpacked(packed(drawn))));

/** The groups `cleaned` - `drawn` cleaned up - has by name, those `drawn` has so among them. */
const namesOf = (cleaned: Model): KeptName[] =>
  cleaned.atoms.filter(labelJudged).map((a): KeptName => {
    const b = cleaned.bonds.find((x) => x.a === a.id || x.b === a.id);
    const on = b ? (b.a === a.id ? b.b : b.a) : null;
    return a.reads ? [a.el, a.id, on, a.reads] : [a.el, a.id, on];
  });

/**
 * The compound `name` reads as (`s`), as it is kept (chem/complexesKept): as Quick Add puts one down that is not kept, and, a complex, as
 * *Clean up* draws that, with the names it writes drawn out where they have room - cleaned up until it stays where it is.
 */
export async function compoundDrawn({ name, s }: { name: string; s: GroupStructure }): Promise<KeptComplex> {
  let drawn = await asKeyLays(await complexPlaced(namedDrawn(name), MENO), MENO);
  const of = complexKey(s);
  const metals = new Set(drawn.atoms.flatMap((a) => (isMetal(readAs(a)) ? [a.id] : [])));
  // (nor is a salt's metal, joined to nothing, a complex: ceric ammonium nitrate's)
  if (!drawn.bonds.some((b) => metals.has(b.a) || metals.has(b.b))) return { name, of, ...packed(drawn) };
  const is = said(drawn);
  if (!is) throw new Error(`${name}: what compound its drawing says is not known`);
  let cleaned = await cleanedByEngine(drawn, MENO);
  for (let round = 1; !stays(drawn, cleaned); round++) {
    if (round > ROUNDS) throw new Error(`${name} does not stay where Clean up puts it`);
    const next = namesOut(cleaned, MENO);
    // (one Clean up draws with its donors no longer plainly across from each other, as its name has them, stays as it is: PCy3 Pd G4)
    if (said(next) !== is) break;
    drawn = next;
    cleaned = await cleanedByEngine(drawn, MENO);
  }
  return { name, of, is, names: namesOf(cleaned), ...packed(drawn) };
}
