/**
 * What a gesture on a page does with a part (./registry), said once for all parts: done where the part is there, kept till it comes where it
 * is not, and where it could not be fetched said by the page's own notice mark - one mark for a part, however many gestures waited for it.
 * Nothing of the page was changed then, and the next gesture asks for the part anew.
 */
import { sayOfWorkspace } from "../../../notices";
import { need, part, whenThere, type Doors, type PartName } from "./registry";

/** What a notice that a part could not be fetched is headed with: what the person asked for. */
const ASKED_FOR: { readonly [N in PartName]: string } = { conversations: "Conversation" };

/** What it says. */
export const NOT_FETCHED = "A part of Meno could not be loaded, so nothing was done. Try again to load it once more.";

const sayLost = (name: PartName, on: object) => sayOfWorkspace({ id: `part ${name}`, title: ASKED_FOR[name], text: NOT_FETCHED }, undefined, on);

/** `act` done with a part's door: at once, in the same turn, where it is there. `on`: the store or the document of the page the gesture was made on. */
export const doWith = <N extends PartName>(name: N, on: object, act: (door: Doors[N]) => void): void => whenThere(name, act, () => sayLost(name, on));

/** The same for what waits anyway: a part's door once it is there, or null where it could not be fetched, which is said. Where the part may be there already, `part(name) ??` before it spares the wait. */
export const doorFor = async <N extends PartName>(name: N, on: object): Promise<Doors[N] | null> =>
  part(name) ??
  (await need(name).catch(() => {
    sayLost(name, on);
    return null;
  }));
