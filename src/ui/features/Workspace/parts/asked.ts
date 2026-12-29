/**
 * What a gesture on a page does with a part (./registry), said once for all parts: done where the part is there, kept till it comes where it
 * is not, and where it could not be fetched said by the page's own notice mark - one mark for a part, however many gestures waited for it.
 * Nothing of the page was changed then, and the next gesture asks for the part anew.
 */
import { need, part, toCome, whenThere, type Doors, type PartName } from "./registry";

/** What a part is asked for by, as the page names it. */
const ASKED_BY: { readonly [N in PartName]: string } = { calculations: "Calculations", cleaning: "Clean up and 3D structure", column: "Texts and tables", conversations: "Conversation", looks: "Styles", pictureReading: "Read as structure", presenting: "Slides and print frames", renders: "Render", workflow: "Workflow" };

/** What is said of a part that could not be fetched. */
export const notFetched = (name: PartName): string => `${ASKED_BY[name]}: a part of Meno could not be loaded, so nothing was done. Try again to load it once more.`;

/** How each page says it: by its notice mark, which holds one thing at a time. */
const marks = new WeakMap<object, (said: string) => void>();

/** `say` puts words by the notice mark of the page whose store is `on`; what ends it. */
export function saidOn(on: object, say: (said: string) => void): () => void {
  marks.set(on, say);
  return () => void (marks.get(on) === say && marks.delete(on));
}

const sayLost = (name: PartName, on: object) => marks.get(on)?.(notFetched(name));

/** `act` done with a part's door: at once, in the same turn, where it is there. `on`: the store of the page the gesture was made on. */
export const doWith = <N extends PartName>(name: N, on: object, act: (door: Doors[N]) => void): void => whenThere(name, act, () => sayLost(name, on));

/** What puts on the page something a part draws, done as that part is there to draw it: at once, in the same turn, but where it is still to come. */
export const onceThere = (name: PartName, on: object, act: () => void): void => (toCome(name) ? doWith(name, on, act) : act());

/** The same for what waits anyway: a part's door once it is there, or null where it could not be fetched, which is said. Where the part may be there already, `part(name) ??` before it spares the wait. */
export const doorFor = async <N extends PartName>(name: N, on: object): Promise<Doors[N] | null> =>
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
