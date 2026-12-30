/**
 * What each plugin of the list online (./catalogue) is on this computer, beside those here: worked out of the list as it was read, by what
 * offers one - apart from the reading, which a page that is not Meno's fetches only when a plugin is asked for.
 */
import type { Catalogue, CatalogueEntry } from "./catalogue";
import { CONTRACTS } from "./declared";
import { compareVersions } from "./depends";
import { SYSTEM_NAMES } from "./here";
import type { System } from "./manifest";
import type { RoleId } from "./roles";

/**
 * What Settings offers of a plugin on offer, beside the version of it
 * that is here, if any:
 * - `add`: none of it is here;
 * - `update`: an older version is here;
 * - `here`: this version, or a newer one, is;
 * - `not-here`: it is not made for this system, or for this Meno; `why` says which.
 */
export type Offer = { entry: CatalogueEntry; offer: "add" | "update" | "here" } | { entry: CatalogueEntry; offer: "not-here"; why: string };

/** What each plugin on offer is, beside what is here (`here`, each plugin's version by its id), on this system, for this Meno. */
export function offersOf(catalogue: Catalogue, here: ReadonlyMap<string, string>, system: System | null, contracts: readonly number[] = CONTRACTS): Offer[] {
  return catalogue.plugins.map((entry): Offer => {
    const mine = here.get(entry.id);
    // (one that says what this Meno does not know: a newer Meno's)
    if (entry.newer) return { entry, offer: "not-here", why: mine ? "Its newer versions are for a newer Meno" : "It is for a newer Meno" };
    if (!contracts.includes(entry.contract)) return { entry, offer: "not-here", why: mine ? "Its newer versions are for a newer Meno" : "It is for a newer Meno" };
    if (system && entry.systems.length && !entry.systems.includes(system)) return { entry, offer: "not-here", why: `For ${entry.systems.map((s) => SYSTEM_NAMES[s]).join(" and ")} only` };
    if (mine == null) return { entry, offer: "add" };
    return { entry, offer: compareVersions(mine, entry.version) < 0 ? "update" : "here" };
  });
}

/** The plugins on offer that fill a role, for this system and this Meno, not here yet: what Meno offers where a role is asked of and no plugin here fills it. */
export function offeredFor(role: RoleId, offers: readonly Offer[]): CatalogueEntry[] {
  return offers.filter((o) => o.offer === "add" && o.entry.roles.includes(role)).map((o) => o.entry);
}
