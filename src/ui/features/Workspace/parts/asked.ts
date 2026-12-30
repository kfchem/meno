/**
 * What a gesture on a page does with a part (./registry), said once for all parts: done where the part is there, kept till it comes where it
 * is not, and where it could not be fetched said by the page's own notice mark - one mark for a part, however many gestures waited for it.
 * Nothing of the page was changed then, and the next gesture asks for the part anew.
 *
 * What changes the page is done as the part comes as it would have been with the part there (`onceThere`): once, however often it was asked
 * while it waited; between two of the person's steps, as a step to undo of its own, the frames it fits and what they move in it; and not
 * where an undo took it back. What is asked of things on the page is kept with those things: ./askedAbout.
 */
import type { DocumentStore } from "../../../../lib/doc";
import { begunIn, type Begun } from "../../../../lib/doc/begun";
import type { WorkspaceDocument } from "../document";
import { onceFree } from "../store/gesture";
import type { EditorState } from "../store/types";
import { need, part, toCome, whenThere, type Doors, type PartName } from "./registry";

/** What a part is asked for by, as the page names it. */
const ASKED_BY: { readonly [N in PartName]: string } = { calculations: "Calculations", cleaning: "Clean up and 3D structure", column: "Texts and tables", conversations: "Conversation", exporting: "Export and copied pictures", looks: "Styles", pictureReading: "Read as structure", plugins: "Plugins online", presenting: "Slides and print frames", renders: "Render", workflow: "Workflow" };

/** What is said of a part that could not be fetched. */
export const notFetched = (name: PartName): string => `${ASKED_BY[name]}: a part of Meno could not be loaded, so nothing was done. Try again to load it once more.`;

/** How each page says it: by its notice mark, which holds one thing at a time. */
const marks = new WeakMap<object, (said: string) => void>();

/** `say` puts words by the notice mark of the page whose store is `on`; what ends it. */
export function saidOn(on: object, say: (said: string) => void): () => void {
  marks.set(on, say);
  return () => void (marks.get(on) === say && marks.delete(on));
}

const sayLost = (name: PartName, on: object | null) => on && marks.get(on)?.(notFetched(name));

/** `act` done with a part's door: at once, in the same turn, where it is there. `on`: the store of the page the gesture was made on. */
export const doWith = <N extends PartName>(name: N, on: object, act: (door: Doors[N]) => void): void => whenThere(name, act, () => sayLost(name, on));

/** The document each page is drawn from, for what waits on it. */
const docs = new WeakMap<object, DocumentStore<WorkspaceDocument>>();
export const drawnFrom = (on: object, doc: DocumentStore<WorkspaceDocument>): void => void docs.set(on, doc);

/** What waits on a page for a part, the last asked last: what it is, where it is asked once however often; where in the history it was asked; what lets it go. */
type Waits = { same?: string; begun?: Begun; letGo: () => void };
const waiting = new WeakMap<object, Waits[]>();

/** Something asked on the page `on` waits from now on, and an undo knows of it (`undoOfWaiting`): what it gives says that it does no longer. */
export function waits(on: object, letGo: () => void, same?: string): () => void {
  const doc = docs.get(on);
  const mine: Waits = { same, begun: doc && begunIn(doc), letGo: () => (over(), letGo()) };
  const over = () => {
    mine.begun?.end();
    waiting.set(on, (waiting.get(on) ?? []).filter((w) => w !== mine));
  };
  waiting.set(on, [...(waiting.get(on) ?? []), mine]);
  return over;
}

/** Whether `same` (`onceThere`) waits on the page `on`. */
export const askedAlready = (on: object, same: string): boolean => !!waiting.get(on)?.some((w) => w.same === same);

/**
 * Steps of the history asked for (`n`, lib/doc/takeSteps `holdSteps`) while something waits on the page `on` for a part. One undo with
 * nothing done since the last was asked takes back that, as it would have were the part there, and nothing else: true. Any other lets go
 * of all that waits: done after it, it would put out of the history what is to be redone, and nobody would see why.
 */
export function undoOfWaiting(on: object, n: number): boolean {
  const all = waiting.get(on) ?? [];
  const last = all[all.length - 1];
  if (n === -1 && last && (last.begun?.passedBy(n) ?? true)) {
    last.letGo();
    return true;
  }
  for (const w of all) w.letGo();
  return false;
}

/**
 * What puts on the page something a part draws, done as that part is there to draw it: at once, in the same turn, but where it is still to
 * come. `same`: what is asked, in words that are the same where the same is asked again: while it waits it is asked once.
 */
export function onceThere(name: PartName, on: object, act: () => void, same?: string): void {
  if (!toCome(name)) return act();
  if (same !== undefined && askedAlready(on, same)) return;
  const page = on as { getState(): EditorState; subscribe(told: (now: EditorState) => void): () => void };
  let gone = false;
  let stop = () => {};
  const over = waits(on, () => ((gone = true), stop()), same);
  whenThere(
    name,
    () => {
      if (gone) return;
      stop = onceFree(page, () => {
        over();
        const doc = docs.get(on);
        const before = doc?.getState();
        act();
        // (the press that asked for it was let go long since, and the frames settled then: settled for this, in its step)
        if (doc && before && doc.getState() !== before) page.getState().settleFrames(before, true);
      });
    },
    () => {
      over();
      if (!gone) sayLost(name, on);
    },
  );
}

/** The same for what waits anyway: a part's door once it is there, or null where it could not be fetched, which is said. Where the part may be there already, `part(name) ??` before it spares the wait. `on` null: asked in no page, as the app's own window does, which has every part. */
export const doorFor = async <N extends PartName>(name: N, on: object | null): Promise<Doors[N] | null> =>
  part(name) ??
  (await need(name).catch(() => {
    sayLost(name, on);
    return null;
  }));

/** What waits anyway asked of a part, whose own refusals are said by who asks: in the same turn where the part is there, else as it comes; refused in the words of `notFetched` where it could not be fetched. */
export const askedOf = <N extends PartName, T>(name: N, ask: (door: Doors[N]) => Promise<T>): Promise<T> => {
  const there = part(name);
  return there
    ? ask(there)
    : need(name).then(ask, (why: unknown) => {
        console.warn(why);
        throw new Error(notFetched(name));
      });
};
