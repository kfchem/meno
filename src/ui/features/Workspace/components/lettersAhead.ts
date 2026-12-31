import { GROUPS } from "../../../../lib/chem/abbreviations";
import { labelFont } from "../../../../lib/chem/labelFonts";
import { askLetters, isAtHand } from "./setLetters";
import { pressHeld } from "./pressHeld";

/** The elements a chemist draws, but for the odd one. */
const USUAL = ["C", "N", "O", "S", "P", "F", "Cl", "Br", "I", "B", "Si", "Se", "Li", "Na", "K", "Mg", "Zn", "Sn", "Pd", "D"];

/**
 * The runs the labels of a drawing are nearly always made of, as they are drawn (lib/chem/layout2d `placeLabel`): the usual elements; H,
 * and how many; charges of more than one (of one, its sign is a mark drawn with the lines); Meno's own groups, as they stand behind an
 * atom's symbol (OMe: O, Me), and the commonest of them alone at the left end of a bond, their last letter on it (P, h).
 */
export const RUNS_AHEAD: readonly string[] = [
  ...new Set([...USUAL, "H", "2", "3", "4", "2+", "3+", "2\u2212", ...GROUPS.map((g) => g.label), ...GROUPS.flatMap((g) => (g.free ? [g.label.slice(0, -1), g.label.slice(-1)] : []))]),
];

/** So many of them asked for at a time, the next once these are set. */
export const FEW = 4;
/** What a turn of it may take of the page's time, in milliseconds: none begun where less is left before the next frame. */
const LEAST_MS = 5;
/** Where the browser tells no idle time: how long after the last turn the next is, and how late it may come and the page still count as idle. */
const TURN_MS = 60;
const LATE_MS = 8;

type Idle = { requestIdleCallback?: (f: (left: { timeRemaining(): number }) => void) => number; cancelIdleCallback?: (id: number) => void };

/** `f` called once the page has nothing else to do - however long that takes -, and nothing on it is held; what stops it. */
function onceIdle(f: () => void): () => void {
  const { requestIdleCallback: idle, cancelIdleCallback: cancel } = globalThis as Idle;
  let stop = () => {};
  const wait = () => {
    if (idle && cancel) {
      const id = idle((left) => (left.timeRemaining() < LEAST_MS || pressHeld() ? wait() : f()));
      stop = () => cancel(id);
      return;
    }
    const due = performance.now() + TURN_MS;
    const id = setTimeout(() => (performance.now() - due > LATE_MS || pressHeld() ? wait() : f()), TURN_MS);
    stop = () => clearTimeout(id);
  };
  wait();
  return () => stop();
}

/**
 * The runs of `RUNS_AHEAD` set in the typeface `family`, read from the file `font`, before any label asks for them: off the page's
 * thread as all letters are, a few at a time, and only while the page is idle. A label that becomes one of them is then drawn in the
 * same frame as its bonds; one of others, a frame or two after them: nothing waits for letters. What stops it.
 */
export function setAhead(font: string, family: string | undefined): () => void {
  const { shown } = labelFont(family);
  const left = RUNS_AHEAD.map((t) => shown(t)).filter((t) => !isAtHand(font, t));
  let stop = () => {};
  let on = true;
  const next = () => {
    if (on && left.length) stop = onceIdle(() => askLetters(left.splice(0, FEW).map((text) => ({ font, text, size: 1 })), next));
  };
  next();
  return () => {
    on = false;
    stop();
  };
}
