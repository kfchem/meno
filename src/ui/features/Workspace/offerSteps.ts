/** The steps of the line offering the plugins online that fill a role (./RoleOffer): plain, to be tested without a page. */
import { addOnline } from "../../../lib/calc/addOnline";
import { ALL_PLUGINS } from "../../../lib/calc/catalog";
import type { Catalogue, CatalogueEntry } from "../../../lib/plugins/catalogue";
import { systemHere } from "../../../lib/plugins/here";
import type { System } from "../../../lib/plugins/manifest";
import { offeredFor, offersOf } from "../../../lib/plugins/offers";
import type { RoleId } from "../../../lib/plugins/roles";
import { ASKED_IN_TURN, NAMES_ROLE } from "./chem/nameLookup";
import { whenThere } from "./parts/registry";

/**
 * The plugins online offered for a role: those of the list that fill it, made for this system and this Meno, and not here already
 * (lib/plugins/offers `offersOf`). For a name to be looked up, those of either names role, in the order they would be asked.
 */
export function offeredHere(role: RoleId, catalogue: Catalogue, system: System | null = systemHere()): CatalogueEntry[] {
  const offers = offersOf(catalogue, new Map(ALL_PLUGINS.map((p) => [p.id, p.version])), system);
  return (role === NAMES_ROLE ? ASKED_IN_TURN.flat() : [role]).flatMap((r) => offeredFor(r, offers));
}

/**
 * The list, as the line appears: the one kept from before - fetched, once a
 * launch, only where the network was allowed for it already, as Settings
 * does - never asked for. Only the person's click asks (`listOnline(true)`).
 * What lists them is fetched here, where it is still to come, for that click
 * (./parts/plugins); not had, nothing is said, and the click asks anew.
 */
export const listShown = (): void =>
  whenThere(
    "plugins",
    (door) => void door.listOnline(false),
    () => {},
  );

/** A plugin offered, added: got and added (lib/calc/addOnline), then `done`; or why not, `problem`, and no `done`. */
export async function addOffered(entry: CatalogueEntry, done: () => void, problem: (why: string) => void, add: (entry: CatalogueEntry) => Promise<void> = addOnline): Promise<void> {
  try {
    await add(entry);
  } catch (e) {
    return problem(e instanceof Error ? e.message : String(e));
  }
  done();
}
