/**
 * The plugins online as last listed: kept by ./online, which lists them and
 * gets one, and read here by what only asks.
 */
import { create } from "zustand";
import type { Catalogue, CatalogueEntry } from "./catalogue";

/**
 * The catalogue as Settings shows it:
 * - `unlisted`: none here yet, and none fetched (the network not allowed for it);
 * - `listing`: being fetched;
 * - `listed`: here - fetched now or kept from before (`kept` says why the newer one is not);
 * - `failed`: none here, and why (`problem`).
 */
export type Online = {
  state: "unlisted" | "listing" | "listed" | "failed";
  catalogue?: Catalogue;
  /** When it was fetched. */
  fetchedAt?: string;
  /** Why the one shown is the one kept from before, not one fetched now: offline, or the fetch failed. */
  kept?: string;
  problem?: string;
};

export const useOnline = create<Online>(() => ({ state: "unlisted" }));

/** A plugin on offer in the list here, by its id; none, where none is listed or it is not in it. */
export const onlineEntry = (id: string): CatalogueEntry | undefined => useOnline.getState().catalogue?.plugins.find((e) => e.id === id);
