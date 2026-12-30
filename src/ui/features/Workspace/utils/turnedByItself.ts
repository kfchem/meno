/** Molecules in 3D turning by themselves on a page shown in a site's (docs/ARCHITECTURE.md, *Molecules in 3D in any page*); the app itself never turns one unasked. */
import { Quaternion, Vector3 } from "three";
import type { EditorState } from "../store/types";
import { hiddenInStacks } from "./stacks";

/** How long a molecule takes to turn once round by itself, in ms. */
const TURNS_ROUND_IN = 20_000;
/** The longest step it turns by at once, in ms: after a frame that was long in coming it goes on from where it stood. */
const TURN_STEP_MOST = 50;
const UPRIGHT = new Vector3(0, 1, 0);

/**
 * The molecules in 3D of `store` turned by themselves, each about its own middle, where the author of `el`, an element of a site's page, asks for it (`attribute` is "on"):
 * while their page is drawn, in front or beside the one in front, and for good till the visitor's first press, key or wheel in `el`. Never
 * where the visitor asks for less motion, and nothing is asked of the browser while `el` is out of sight. It is told
 * whether the page is drawn (`drawn`); `gone` ends it. `by` keeps whether the visitor has touched it, for the next time.
 */
export function turnedByItself(el: HTMLElement, attribute: string, store: { getState: () => EditorState }, by: { touched: boolean } = { touched: false }): { drawn(is: boolean): void; gone(): void } {
  const less = matchMedia("(prefers-reduced-motion: reduce)");
  let [isDrawn, seen, frame, last] = [false, false, 0, 0];
  const step = (now: number) => {
    const angle = (Math.min(last ? now - last : 0, TURN_STEP_MOST) / TURNS_ROUND_IN) * 2 * Math.PI;
    last = now;
    const { molecules3d, stacksShown, turns3d, setTurn3d } = store.getState();
    const hidden = hiddenInStacks(molecules3d, stacksShown);
    const further = new Quaternion().setFromAxisAngle(UPRIGHT, angle);
    for (const { id } of molecules3d) if (!hidden.has(id)) setTurn3d(id, new Quaternion(...(turns3d[id] ?? [0, 0, 0, 1])).premultiply(further).normalize().toArray());
    frame = requestAnimationFrame(step);
  };
  const look = () => {
    const turns = isDrawn && seen && !by.touched && !less.matches && el.getAttribute(attribute) === "on";
    if (turns === !!frame) return;
    if (!turns) cancelAnimationFrame(frame);
    last = 0;
    frame = turns ? requestAnimationFrame(step) : 0;
  };
  const sight = new IntersectionObserver((all) => {
    seen = all[all.length - 1].isIntersecting;
    look();
  });
  sight.observe(el);
  const asked = new MutationObserver(look);
  asked.observe(el, { attributeFilter: [attribute] });
  const touch = () => {
    by.touched = true;
    look();
  };
  const TOUCHES = ["pointerdown", "keydown", "wheel"] as const;
  for (const name of TOUCHES) el.addEventListener(name, touch, { capture: true, passive: true });
  less.addEventListener("change", look);
  return {
    drawn(is) {
      isDrawn = is;
      look();
    },
    gone() {
      isDrawn = false;
      look();
      sight.disconnect();
      asked.disconnect();
      for (const name of TOUCHES) el.removeEventListener(name, touch, { capture: true });
      less.removeEventListener("change", look);
    },
  };
}
