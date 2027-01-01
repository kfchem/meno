import { useEffect, useRef, useState } from "react";
import { AnimatePresence, animate, motion, useMotionValue, usePresence, useReducedMotion } from "motion/react";
import { EASE, EASE_LEAVE, LEAVE } from "../../../theme/motion";
import { APPEAR_MS, HELD_MOST_MS } from "../utils/appear";
import { giveWay, type PageComing } from "../utils/pageComing";
import { comeInFor, EMPTY_PAGE_MARK, emptyPageMarkMotion, markUnderPointer, pointerInsideMark, pointerRippleMotion } from "../utils/emptyPage";

/** What the empty page says, in its two short lines (docs/WORKSPACE.md, *An empty page*). */
export const EMPTY_PAGE_LINES = ["Double-click to add", "or drop a file"] as const;
/** The whole of it as one sentence, for a screen reader. */
export const EMPTY_PAGE_LINE = "Double-click to add, or drop a file.";
/** The same where no file can be dropped (../pageParts): its first line alone. */
const NO_FILES_LINE = "Double-click to add.";

/** Where a ripple grows from: its own middle, as an SVG shape's box (not the drawing's corner). */
const FROM_MIDDLE = { transformBox: "fill-box", transformOrigin: "center" } as const;

/**
 * Whether the pointer rests inside the mark, and the ripples it has had born (`markUnderPointer`). The mark takes no pointer: the page
 * under it hears every press, drag, wheel and menu as anywhere else; this only listens on the window, stopping nothing, and measures the
 * mark's middle once and again only as the space it stands in is resized - never per move. A touch has no hover: only a mouse or a pen.
 */
function useMarkUnderPointer(lessMotion: boolean) {
  const mark = useRef<SVGSVGElement>(null);
  const [under, setUnder] = useState({ awake: false, born: 0 });
  const less = useRef(lessMotion);
  less.current = lessMotion;
  useEffect(() => {
    const svg = mark.current;
    if (!svg) return;
    let middle = { x: 0, y: 0 };
    const measure = () => {
      const r = svg.getBoundingClientRect();
      middle = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    };
    measure();
    const space = new ResizeObserver(measure);
    space.observe(svg.closest("[data-empty-page-line]") ?? svg);
    const at = (inside: boolean) => setUnder((was) => markUnderPointer(was, inside, less.current));
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "touch") at(pointerInsideMark(e.clientX - middle.x, e.clientY - middle.y));
    };
    const out = (e: PointerEvent) => {
      if (!e.relatedTarget) at(false);
    };
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerout", out, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      space.disconnect();
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerout", out);
      window.removeEventListener("resize", measure);
    };
  }, []);
  return { mark, under };
}

/**
 * The mark: a small dot with one faint thin ring round it, in Meno's colour. As the line appears, and twice more a few seconds apart, it
 * is a double-click drawn as water: the dot dips twice, and at each dip a ripple is born at it and spreads to the mark's edge, fading as
 * it slows, the second just after the first (`EMPTY_PAGE_MARK`, `emptyPageMarkMotion`); then it rests. Where the pointer rests inside
 * it, it wakes: the dot and the ring brighten and one ripple is born, and it stays bright and still until the pointer leaves. Where the
 * system asks for less motion, it only rests, and only brightens under the pointer. The dot and the ring are drawn at their brightest,
 * each in a group that holds them down to rest. Scale and opacity only.
 */
function Mark() {
  const still = !!useReducedMotion();
  const { mark, under } = useMarkUnderPointer(still);
  const m = EMPTY_PAGE_MARK;
  const c = m.size / 2;
  const moves = emptyPageMarkMotion();
  const ease = under.awake ? { duration: m.awake.wakeIn, ease: EASE } : { duration: m.awake.sleepIn, ease: EASE_LEAVE };
  const toRest = (rest: number, bright: number) => (under.awake ? 1 : rest / bright);
  return (
    <svg ref={mark} width={m.size} height={m.size} viewBox={`0 0 ${m.size} ${m.size}`} fill="none" stroke="currentColor" strokeWidth={1.4} className="text-accel-base" aria-hidden>
      <motion.g initial={false} animate={{ opacity: toRest(m.ring.opacity, m.awake.ring) }} transition={ease}>
        <circle data-mark="ring" cx={c} cy={c} r={m.ring.r} opacity={m.awake.ring} />
      </motion.g>
      {!still &&
        moves.ripples.map((ripple, i) => (
          <motion.circle key={i} data-mark="ripple" cx={c} cy={c} r={m.ripple.to} vectorEffect="non-scaling-stroke" style={FROM_MIDDLE} initial={moves.rest.ripple} animate={ripple} />
        ))}
      {under.born > 0 && (
        <motion.circle key={`pointer-${under.born}`} data-mark="pointer-ripple" cx={c} cy={c} r={m.ripple.to} vectorEffect="non-scaling-stroke" style={FROM_MIDDLE} initial={moves.rest.ripple} animate={pointerRippleMotion()} />
      )}
      <motion.g initial={false} animate={{ opacity: toRest(m.dot.opacity, m.awake.dot) }} transition={ease}>
        <motion.circle data-mark="dot" cx={c} cy={c} r={m.dot.r} fill="currentColor" stroke="none" opacity={m.awake.dot} style={FROM_MIDDLE} initial={moves.rest.dot} animate={still ? undefined : moves.dip} />
      </motion.g>
    </svg>
  );
}

/** Whether `show` has held for `still` seconds: false at once as it stops holding. */
function useHeldFor(show: boolean, still: number): boolean {
  const [held, setHeld] = useState(show && still <= 0);
  useEffect(() => {
    if (!show) return setHeld(false);
    if (still <= 0) return setHeld(true);
    const after = setTimeout(() => setHeld(true), still * 1000);
    return () => clearTimeout(after);
  }, [show, still]);
  return show && held;
}

/**
 * How opaque the line is: come in as it is first shown, and gone as it stops holding - eased out (`LEAVE`), or, where structures are
 * coming onto the page (`page`), as they come (utils/pageComing `giveWay`), written to the line itself in the frame that draws them.
 */
function useLineOpacity(page: PageComing | undefined) {
  const [present, gone] = usePresence();
  const lessMotion = !!useReducedMotion();
  const opacity = useMotionValue(0);
  const words = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (present) {
      const come = animate(opacity, 1, { duration: comeInFor(lessMotion), ease: EASE });
      return () => come.stop();
    }
    let leave: { stop: () => void } | null = null;
    const ease = () => void (leave = animate(opacity, 0, { ...LEAVE, onComplete: gone }));
    if (!page?.any()) {
      ease();
      return () => leave?.stop();
    }
    const show = (left: number) => {
      if (words.current) words.current.style.opacity = String(left);
    };
    const unhear = giveWay(page, show, gone, ease);
    // (the drawing not told of again - its window put away as it came: eased out by itself)
    const late = setTimeout(ease, HELD_MOST_MS + APPEAR_MS);
    return () => {
      clearTimeout(late);
      unhear();
      leave?.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as it comes, and as it goes
  }, [present]);
  return { opacity, words };
}

function Line({ right, page, drops }: { right: number; page?: PageComing; drops: boolean }) {
  const { opacity, words } = useLineOpacity(page);
  return (
    <motion.div
      role="img"
      aria-label={drops ? EMPTY_PAGE_LINE : NO_FILES_LINE}
      data-empty-page-line
      className="pointer-events-none absolute inset-y-0 left-0 z-10 flex select-none items-center justify-center"
      style={{ right, opacity }}
    >
      <div ref={words} className="flex flex-col items-center gap-[5px]">
        <Mark />
        <span className="text-xs text-gh-gray">{EMPTY_PAGE_LINES[0]}</span>
        {drops && <span className="text-[11px] text-gh-gray">{EMPTY_PAGE_LINES[1]}</span>}
      </div>
    </motion.div>
  );
}

/**
 * One quiet mark (`Mark`) and two short lines in the middle of the page in view, where it holds nothing at all and nothing is in hand or
 * on its way (`show`): come in once that has held for a still while (`still`, `EMPTY_PAGE_MARK.still`), faded in over
 * `EMPTY_PAGE_MARK.comeIn` (at once where the system asks for less motion), and eased out as it stops holding - as a structure coming
 * onto the page comes, where that is why (`page`: `useLineOpacity`). Not an object of the page - never saved, exported, printed,
 * selected or filmed: HTML over it, taking no pointer, still as the page is zoomed or moved.
 * `drops`: whether a file can be dropped, and is spoken of.
 * `right`: how much of the page's right side is covered (the column over it), so the line stands in the middle of what is seen.
 */
export default function EmptyPageLine({ show, right = 0, still = EMPTY_PAGE_MARK.still, page, drops = true }: { show: boolean; right?: number; still?: number; page?: PageComing; drops?: boolean }) {
  const shown = useHeldFor(show, still);
  return <AnimatePresence>{shown && <Line key="empty-page-line" right={right} page={page} drops={drops} />}</AnimatePresence>;
}
