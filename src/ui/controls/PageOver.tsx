import { useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import { AnimatePresence, usePresence } from "motion/react";
import { useLeaving } from "../theme/leaving";
import { DURATION, EASE_LEAVE } from "../theme/motion";

/**
 * How one page goes over the other, and the room with them: `quick`, and
 * both ways even, so that neither is half there, or half gone, in a frame
 * (as an opening card's lines are: theme/opening `curveOf`). The browser's
 * own, begun with the frame that first shows it: a page slow to be made -
 * its pictures drawn - is seen to come all the same.
 */
const OVER: KeyframeAnimationOptions = { duration: DURATION.quick * 1000, easing: `cubic-bezier(${EASE_LEAVE.join(",")})` };

/**
 * A panel's pages, one shown at a time - a section of Settings, Drawing or
 * 3D in Styles - by its name (`page`): the one chosen comes in over the one
 * left, which stays in its place under it till it is there, as a tab does
 * (views/Deck); and the room goes from the one's height to the other's in
 * that time, so that a panel scrolled down goes along with it to where the
 * new one ends. The one left takes no click, no key and no focus from the
 * moment another is chosen, and is not read out. Another chosen - or the
 * first again - while they go over: on from what is seen.
 */
export default function PageOver({ page, children }: { page: string; children: ReactNode }) {
  const room = useRef<HTMLDivElement>(null);
  const going = useRef<Animation | null>(null);
  // (the page it opens with is simply there; so is any in a view that eases nothing)
  const was = useRef<string | null>(null);
  useLayoutEffect(() => {
    const el = room.current;
    const eases = was.current !== null && was.current !== page;
    was.current = page;
    if (!el?.animate || !eases) return;
    const pages = [...el.children] as HTMLElement[];
    const from = going.current ? el.offsetHeight : pages.find((p) => p.hasAttribute("data-leaving"))?.offsetHeight;
    const come = pages.find((p) => !p.hasAttribute("data-leaving"));
    if (from == null || !come) return;
    // (as high as it was from now on, till the easing has it: shorter for a moment, a panel scrolled down goes back up at once)
    el.style.height = `${from}px`;
    const between = heightsSeen(el, from, come.offsetHeight);
    const run = el.animate(heights(between), OVER);
    // (a line that comes into the new page meanwhile has its room too)
    const grows = new ResizeObserver(() => {
      if (between[0] === from) (run.effect as KeyframeEffect).setKeyframes(heights([from, come.offsetHeight]));
    });
    grows.observe(come);
    going.current?.cancel();
    going.current = run;
    el.style.height = "";
    // (cut off below meanwhile, not beside: nothing past the room makes the panel longer than it)
    el.style.overflowY = "clip";
    run.oncancel = () => grows.disconnect();
    run.onfinish = () => {
      grows.disconnect();
      if (going.current !== run) return;
      going.current = null;
      el.style.overflowY = "";
    };
  }, [page]);
  return (
    <div ref={room} className="relative">
      <AnimatePresence>
        <Page key={page} was={was}>
          {children}
        </Page>
      </AnimatePresence>
    </div>
  );
}

const heights = (between: readonly number[]) => between.map((h) => ({ height: `${h}px` }));

/**
 * The heights a room now `from` high goes between, `to` in the end: those
 * two - but where the panel it is in is scrolled down further than the new
 * page reaches, only as much as brings the panel back up, so that it goes
 * evenly in the whole time and not in its last frame.
 */
function heightsSeen(room: HTMLElement, from: number, to: number): [number, number] {
  let panel = room.parentElement;
  while (panel && !/auto|scroll/.test(getComputedStyle(panel).overflowY)) panel = panel.parentElement;
  if (!panel?.scrollTop) return [from, to];
  // (as high as this, with all else in the panel, it is just full: nothing to scroll)
  const full = panel.clientHeight - (panel.scrollHeight - from);
  const held = full + panel.scrollTop;
  return to < held ? [held, Math.max(to, full)] : [from, to];
}

/** One of the pages: coming, there or going (`was`: the page shown before this drawing of them, none as they open). */
function Page({ was, children }: { was: RefObject<string | null>; children: ReactNode }) {
  const at = useRef<HTMLDivElement>(null);
  const fade = useRef<Animation | null>(null);
  const made = useRef(false);
  const [here, gone] = usePresence();
  const { held } = useLeaving();
  useLayoutEffect(() => {
    const el = at.current;
    const from = !made.current ? 0 : el && fade.current ? getComputedStyle(el).opacity : 1;
    const opens = !made.current && was.current === null;
    made.current = true;
    if (opens) return;
    // (nothing eased: gone as soon as the pages round it know it goes, which they do after this)
    if (!el?.animate) return here ? undefined : queueMicrotask(gone);
    el.style.display = "";
    // (gone, it stays unseen till it is taken away)
    const run = el.animate([{ opacity: from }, { opacity: here ? 1 : 0 }], { ...OVER, fill: here ? "none" : "forwards" });
    fade.current?.cancel();
    fade.current = run;
    run.onfinish = () => {
      if (fade.current !== run) return;
      fade.current = null;
      if (here) return;
      // (out of the panel's length at once, before the room is opened again: it is taken off the page a moment later)
      el.style.display = "none";
      gone();
    };
  }, [here]); // eslint-disable-line react-hooks/exhaustive-deps -- (as it comes and as it goes, once each)
  return (
    <div ref={at} {...held} inert={!here} className={here ? "flow-root" : "flow-root absolute inset-x-0 top-0"}>
      {children}
    </div>
  );
}
