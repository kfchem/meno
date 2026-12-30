/**
 * Where what a part of the page (../pageParts) runs is had: its door, one module of its own in this folder (docs/ARCHITECTURE.md, *A part
 * fetched when it is needed*). Everything outside a part takes from it through `part` and by no import.
 *
 * Who loads a part is the shell's matter, said in one place each: `./all`, which the desktop app begins with, gives every door as it is
 * loaded, so nothing there is ever waited for; `./onNeed`, which a page that is not Meno's begins with, says how each is fetched. The two
 * are the whole difference.
 */
import type { PagePart } from "../pageParts";
import type { calculations } from "./calculations";
import type { cleaning } from "./cleaning";
import type { column } from "./column";
import type { conversations } from "./conversations";
import type { exporting } from "./exporting";
import type { looks } from "./looks";
import type { pictureReading } from "./pictureReading";
import type { plugins } from "./plugins";
import type { presenting } from "./presenting";
import type { renders } from "./renders";
import type { workflow } from "./workflow";

/** The parts that have a door, and what each gives. One that is no part by name (`PARTS`) is of what asks for it: `cleaning`, `column`, `exporting`, `looks`, `pictureReading`, `plugins`, `presenting`, `renders`, `workflow`. */
export type Doors = {
  calculations: typeof calculations;
  cleaning: typeof cleaning;
  column: typeof column;
  conversations: typeof conversations;
  exporting: typeof exporting;
  looks: typeof looks;
  pictureReading: typeof pictureReading;
  plugins: typeof plugins;
  presenting: typeof presenting;
  renders: typeof renders;
  workflow: typeof workflow;
};
export type PartName = keyof Doors;

/** Of the parts by name, those with a door. */
export type PartWithDoor = PartName & PagePart;

type Kept = { act: () => void; lost: (why: unknown) => void };
type Entry = { door: unknown; fetch: (() => Promise<unknown>) | null; coming: Promise<unknown> | null; kept: Kept[]; heard: Set<() => void> };

const entries = new Map<PartName, Entry>();
const entry = (name: PartName): Entry => {
  let e = entries.get(name);
  if (!e) entries.set(name, (e = { door: null, fetch: null, coming: null, kept: [], heard: new Set() }));
  return e;
};

/** A part's door, there from now on: what was kept for it is done, in the order it was asked, before anything drawn hears of it. */
export function give<N extends PartName>(name: N, door: Doors[N]): void {
  const e = entry(name);
  if (e.door) return;
  e.door = door;
  e.coming = null;
  for (const { act } of e.kept.splice(0)) {
    try {
      act();
    } catch (error) {
      // (one act that fails takes none of the others with it)
      console.error(error);
    }
  }
  for (const hear of [...e.heard]) hear();
}

/** How a part's door is fetched, once it is needed. */
export function giveLater<N extends PartName>(name: N, fetch: () => Promise<Doors[N]>): void {
  entry(name).fetch = fetch;
}

/** A part's door, or null where it is not there: never a promise, so that what is there is used in the same turn. */
export const part = <N extends PartName>(name: N): Doors[N] | null => (entries.get(name)?.door ?? null) as Doors[N] | null;

/** Whether a part is fetched here, and has not come: never so in the app. What waits for a part only then costs nothing where all are there. */
export const toCome = (name: PartName): boolean => {
  const e = entries.get(name);
  return !!e?.fetch && !e.door;
};

/** A part's door, fetched where it is not there yet: once, however many ask. One that could not be fetched is asked for anew by the next. */
export function need<N extends PartName>(name: N): Promise<Doors[N]> {
  const e = entry(name);
  if (e.door) return Promise.resolve(e.door as Doors[N]);
  if (!e.coming) {
    const coming = (e.fetch ? e.fetch() : Promise.reject(new Error(`Nothing says where the part "${name}" is had.`))).then(
      (door) => {
        give(name, door as Doors[N]);
        return part(name)!;
      },
      (why: unknown) => {
        if (e.coming === coming) e.coming = null;
        for (const { lost } of e.kept.splice(0)) lost(why);
        throw why;
      },
    );
    e.coming = coming;
  }
  return e.coming as Promise<Doors[N]>;
}

/**
 * What a gesture does with a part, done: at once, in the same turn, where the part is there, as it always is in the app; else kept, and
 * done as the part comes, after what was kept before it. `lost`, where it could not be fetched: nothing was done, and nothing is kept.
 */
export function whenThere<N extends PartName>(name: N, act: (door: Doors[N]) => void, lost: (why: unknown) => void): void {
  const there = part(name);
  if (there) return act(there);
  entry(name).kept.push({ act: () => act(part(name)!), lost });
  need(name).catch(() => {});
}

const askedAhead = new Set<PartName>();

/** A part fetched before it is needed, where a gesture that needs it is likely next: once. One that does not come is said to nobody, and is asked for anew when it is needed. */
export function ahead(name: PartName): void {
  if (part(name) || askedAhead.has(name)) return;
  askedAhead.add(name);
  need(name).catch(() => {});
}

/** `hear` called as the part comes; what stops it. */
export function onGiven(name: PartName, hear: () => void): () => void {
  const { heard } = entry(name);
  heard.add(hear);
  return () => void heard.delete(hear);
}
