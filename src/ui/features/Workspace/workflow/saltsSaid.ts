/**
 * What a set's count line says of the ions in it that could be paired in more than one way (docs/WORKFLOWS.md, *A salt is one structure*):
 * two different cations between two different anions, none nearer its own. None is guessed: each is a structure by itself, and said so.
 */
import { structuresTogether } from "../chem/saltsDrawn";
import type { WorkflowSet } from "../store/types";
import { setMembers, type Page } from "./entries";

export function saltsSaid(page: Page, set: WorkflowSet): string[] {
  const { structures } = setMembers(page, set);
  const n = structuresTogether(page, structures).untold.length;
  return n ? [`${n} ions that could pair in more than one way, each counted alone: move each salt's ions together`] : [];
}
