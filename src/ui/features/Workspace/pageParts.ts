/**
 * The parts of the app's page, by name (docs/ARCHITECTURE.md, *The parts of the page*), and which of them a workspace is mounted with:
 * said once, by Workspace's `parts`, to all that is drawn in it.
 *
 * "all", the default, is every part there is. "drawing" is the 2D page alone, for a page that is not Meno's. What is left out is not
 * there: no button is greyed, no key is taken for it.
 *
 * What a list offers - a row of Quick Add, a row of a menu, a kind a paste puts down - says which part it is of, and the list is
 * filtered once, where it is made (`useOffered`). What mounts a whole part asks for that one at its door (`usePartsGiven`).
 */
import { createContext, useContext, useMemo } from "react";
import { platform, type Platform } from "../../../lib/platform";

/** What a shell may not have: the parts of the platform that are null where it has none. */
type Ability = { [K in keyof Platform]: null extends Platform[K] ? K : never }[keyof Platform];

type PartRecord = {
  /** What of the platform it cannot be without: where one of them is null, the part is not there. */
  needs: readonly Ability[];
  /** What it brings to the page. */
  brings: string;
};

export const PARTS = {
  drawing: { needs: [], brings: "Structures, arrows, words, marks and projections, drawn and styled: the page itself, always there." },
  molecules: { needs: [], brings: "Molecules in 3D: put down, made from a drawing, turned, measured and rendered." },
  pictures: { needs: [], brings: "Pictures and films laid on the page." },
  files: { needs: ["files"], brings: "Files opened, dropped, saved and exported, and what is kept for another time." },
  texts: { needs: [], brings: "The column at the page's side, and the texts in it." },
  pdfs: { needs: ["pdf"], brings: "PDFs on the page and in the column, and what is read out of them." },
  slides: { needs: [], brings: "Slides and print frames, their steps, and the talk given from them." },
  steps: { needs: [], brings: "A workflow's sets, steps and wires." },
  calculations: { needs: ["jobs"], brings: "A workflow's steps run and stopped." },
  results: { needs: [], brings: "What calculations gave: their energies, lists, logs and files." },
  conversations: { needs: ["plugins"], brings: "Conversations with a model, on the page." },
} as const satisfies Record<string, PartRecord>;

export type PagePart = keyof typeof PARTS;

/** What a workspace is mounted with: every part there is, now and later, or the one or those named. The drawing is always there. */
export type PageParts = "all" | PagePart | readonly PagePart[];

export type PartsGiven = ReadonlySet<PagePart>;

const NAMES = Object.keys(PARTS) as PagePart[];

/** Every part, whatever the shell has. */
export const EVERY_PART: PartsGiven = new Set(NAMES);

/** Of `parts`, those that are there in the shell Meno runs in. */
export function partsHere(parts: PageParts, shell: Pick<Platform, Ability> = platform()): PartsGiven {
  const asked = (part: PagePart) => (typeof parts === "string" ? parts === "all" || parts === part : parts.includes(part));
  const has = (part: PagePart) => (PARTS[part].needs as readonly Ability[]).every((ability) => shell[ability] !== null);
  return new Set(NAMES.filter((part) => part === "drawing" || (asked(part) && has(part))));
}

/** An entry of a list the page offers. */
export type OfPart = {
  /** The part it is of; of several, it is there only with all of them. */
  part: PagePart | readonly PagePart[];
  /** Whether it changes what the page was given; unset, taken as if it did. A molecule turned, its frames gone through and a measurement put on it or taken off change nothing given. */
  changes?: boolean;
};

/** What a page is used for: edited, as Meno's own always is; or looked at, what it was given staying as it is. */
export type PageUse = "edited" | "looked at";

/** Whether an entry is offered on a page with the parts `given`, put to `use`: on one looked at, only what is said to change nothing. */
export const offeredWith =
  (given: PartsGiven, use: PageUse = "edited") =>
  ({ part, changes = true }: OfPart): boolean =>
    (use === "edited" || !changes) && (typeof part === "string" ? given.has(part) : part.every((p) => given.has(p)));

/** `entries`, each that names no part of its own being of `part`. */
export const ofPart = <T extends Partial<OfPart>>(part: OfPart["part"], entries: readonly T[]): (T & OfPart)[] => entries.map((entry) => ({ ...entry, part: entry.part ?? part }));

export const PagePartsGiven = createContext<PartsGiven>(EVERY_PART);

/** The parts the page drawn in has. */
export const usePartsGiven = (): PartsGiven => useContext(PagePartsGiven);

/** What the page drawn in is used for: said once, by Workspace's `use`. */
export const PageUseGiven = createContext<PageUse>("edited");
export const usePageUse = (): PageUse => useContext(PageUseGiven);

/** What the page lies on: "white", its paper, as ever; "transparent", nothing: what stands for the paper is cut out of it, and all else is as on white. Said once, by Workspace's `ground`. */
export type PageGround = "white" | "transparent";
export const PageGroundGiven = createContext<PageGround>("white");
/** Whether the page drawn in has no paper. */
export const useNoPaper = (): boolean => useContext(PageGroundGiven) === "transparent";

/** Whether an entry is offered on the page drawn in. */
export function useOffered(): (entry: OfPart) => boolean {
  const given = usePartsGiven();
  const use = usePageUse();
  return useMemo(() => offeredWith(given, use), [given, use]);
}
