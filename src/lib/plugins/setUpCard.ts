/**
 * The card chemistry is set up from as Meno first starts, as it stands (./firstSetUp, which sets it up), and its words: read by all that
 * says how far it has come, and by what waits for it. Apart from the setting up, which only the app's own window does.
 */
import { create } from "zustand";
import { sizeOf } from "../pyEnv";

/** A question the card shows in its place, where the set-up needs more than the card named. */
export type CardQuestion = { title: string; detail: string; sources: readonly string[] };

/** The plugin the card sets up, once known - and how much is being fetched: its own files, then its packages where its manifest says how much they are. */
export type CardPlugin = { id: string; name: string; licence: string; size?: string };

/**
 * Where the card stands:
 * - `none`: no card;
 * - `offered`: asking *Set up* or *Not now*;
 * - `going`: under way, saying what it does, and the plugin once the list names it;
 * - `asking`: stopped on a question beyond what the card named, shown in its place;
 * - `choose`: the list offers no one plugin for the role here - each to add, or why not (ui `RoleOffer`);
 * - `failed`: why, with *Try again*.
 */
export type FirstSetUpCard =
  | { phase: "none" }
  | { phase: "offered" }
  | { phase: "going"; step: SetUpStep; plugin?: CardPlugin; stopping?: true }
  | { phase: "asking"; question: CardQuestion; answer: (yes: boolean) => void }
  | { phase: "choose" }
  | { phase: "failed"; why: string };

export const useFirstSetUp = create<FirstSetUpCard>(() => ({ phase: "none" }));

/** The steps the set-up says as it goes: the list of plugins, the plugin's files, its environment. */
export type SetUpStep = "list" | "files" | "environment";

/**
 * Where a set-up of chemistry stands, in one phrase said the same in each place that says it - the card (`firstSetUpSaid`), the
 * chip at the workspace's corner and the line under Quick Add's SMILES field (ui quickAddSmiles `chemistryStep`): its step, with
 * the plugin, and how far what it downloads has come - its packages, its files: a share where one is known (lib/pyEnv
 * `useDownloads`), else how much has come (`useFetched`). Its environment's set-up is said as the download it is while its
 * packages come, and as itself before and after.
 */
export function firstSetUpStep(step: SetUpStep, plugin?: string, share?: number, bytes?: number): string {
  const done = share != null && Number.isFinite(share) ? ` (${Math.round(Math.min(1, Math.max(0, share)) * 100)}%)` : bytes ? ` (${sizeOf(bytes)} so far)` : "";
  if (step === "list" || !plugin) return "Setting up chemistry: listing the plugins online";
  if (step === "files" || done) return `Setting up chemistry: downloading ${plugin}${done}`;
  return `Setting up chemistry: setting up ${plugin}'s environment`;
}

/** The card's line: `firstSetUpStep` as a sentence. */
export const firstSetUpSaid = (step: SetUpStep, plugin?: string, share?: number, bytes?: number): string => `${firstSetUpStep(step, plugin, share, bytes)}.`;
