/**
 * How strong a page's structures are drawn as they come into view, for what is drawn over the page and gives way to them (components/
 * EmptyPageLine): told by the drawing as it works out each frame (components/DrawnLayout), so that the one goes exactly as the other
 * comes, on the drawing's own clock. By the page's store.
 */
import type { EditorState } from "../store/types";

type Told = { strength: number; heard: Set<() => void> };

const told = new WeakMap<object, Told>();

const of = (owner: object): Told => {
  let t = told.get(owner);
  if (!t) told.set(owner, (t = { strength: 0, heard: new Set() }));
  return t;
};

/** The strongest of `owner`'s structures drawn `strength` strong now (utils/appear `strengthOf`): 0 where it has none, 1 with any in view for good. */
export function tellPageComing(owner: object, strength: number): void {
  const t = of(owner);
  if (t.strength === strength) return;
  t.strength = strength;
  for (const f of [...t.heard]) f();
}

/** What a page tells of what is coming onto it. */
export type PageComing = {
  /** Whether the page holds a structure now: drawn already, or by the drawing's next frame. */
  any: () => boolean;
  /** How strong its structures are drawn, 0 to 1. */
  strength: () => number;
  /** `f` told as that changes; what stops it. */
  hear: (f: () => void) => () => void;
};

/** What is coming onto the page of `store`. */
export function pageComing(store: { getState: () => Pick<EditorState, "model"> }): PageComing {
  return {
    any: () => store.getState().model.atoms.length > 0,
    strength: () => of(store).strength,
    hear: (f) => {
      const { heard } = of(store);
      heard.add(f);
      return () => void heard.delete(f);
    },
  };
}

/**
 * What gives way to what is coming onto `page`, as it comes: `show` told how much of it is left - what the structures are drawn short of
 * whole, in the frame that draws them so, so that neither stands over the other, and all of it as long as they are held for their letters
 * and not drawn yet - and `gone` once they are whole. Structures there whole at once - drawn by hand, or too large to come eased -
 * `atOnce`: it goes by itself. What stops it.
 */
export function giveWay(page: PageComing, show: (left: number) => void, gone: () => void, atOnce: () => void): () => void {
  let stop = () => {};
  let partly = false;
  const give = () => {
    const strength = page.strength();
    if (strength >= 1) stop();
    if (strength >= 1 && !partly) return atOnce();
    partly ||= strength > 0;
    show(1 - strength);
    if (strength >= 1) gone();
  };
  stop = page.hear(give);
  give();
  return stop;
}
