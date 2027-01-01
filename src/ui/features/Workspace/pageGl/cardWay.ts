/**
 * What a step's card says, shut, going over to other words (docs/LOOK.md, *Motion*): its setting, and its state with its icon, a log's
 * line and the bar, each in the place of what it was - that goes as this comes, a line the same in both staying as it is -, and what
 * moves with them, the state's place under the setting and the card's height, all in one time, `DURATION.base`, and evenly. What only
 * counts on, the seconds of a run or how many of its jobs have ended, is written at once, as on the opened card (workflow/StepCard).
 * Another change on the way goes on from what is drawn. Pure but for the hook: the time is given.
 */
import { useEffect, useReducer, useRef } from "react";
import { DURATION, frameStep } from "../../../theme/motion";
import { secondsFrom } from "../../../controls/seconds";
import { runningFor } from "../workflow/cardState";
import { CARD, cardLines, type CardFaceOf } from "./cardFace";

/** What a card says that goes over. */
export type CardSaid = Pick<CardFaceOf, "summary" | "state" | "said" | "saidInWords" | "progress" | "high">;
/**
 * One of its two parts, as strong as it is drawn: what is said now, and what it was, going. Each by a number of its own (`id`, 0 what
 * the card said first), so that what goes is the same words on the page as before, and those that come have their letters set as they come.
 */
export type PartWay = { id: number; now: number; was: readonly { id: number; of: CardSaid; strength: number }[] };
/** How a card is drawn: how strong each part's words are and, on its way, how far under its top its state begins and how high it is, in page px. */
export type CardOnWay = { summary: PartWay; state: PartWay; stateTop?: number; height?: number };
type Drawn = CardOnWay & { stateTop: number; height: number };

type Part = "summary" | "state";
const PARTS = ["summary", "state"] as const;
/** A strength at or under this is none: nothing drawn. */
const NONE = 1e-6;

/** A part's words as the same or others: what only counts on is no other. */
function keyOf(part: Part, c: CardSaid): string {
  if (part === "summary") return c.summary;
  const { state } = c;
  const words = state.clock ? state.text.slice(state.clock.words.length) : state.turning ? state.text.replace(/\d+/g, "0") : state.text;
  return [state.icon, state.clock != null, words, c.said != null, c.progress != null].join("|");
}

/** How far under a card's top its state's words begin, in page px, its setting `lines` lines long. */
export const stateTopOf = (lines: number) => CARD.hair + CARD.top + CARD.whoLine + lines * CARD.line + CARD.stateTop;

const laidOf = (c: CardSaid) => {
  const l = cardLines(c);
  return { stateTop: stateTopOf(l.summary.length), height: l.height };
};

export class CardWay {
  private is: CardSaid;
  /** How far on the way, 0 to 1, and from what. */
  private u = 1;
  private from: Drawn | null = null;
  private ids = { summary: 0, state: 0 };
  private to = { stateTop: 0, height: 0 };

  constructor(c: CardSaid) {
    this.is = c;
  }

  get moving(): boolean {
    return this.u < 1;
  }

  /** The card says `c` now, `share` of the whole way after it was last told: how it is drawn, or null where it is as it was first seen. */
  step(c: CardSaid, share: number): CardOnWay | null {
    this.u = Math.min(1, this.u + share);
    const other = PARTS.filter((part) => keyOf(part, c) !== keyOf(part, this.is));
    if (other.length) {
      const seen = this.drawn();
      const from = { ...seen };
      for (const part of other) {
        // (as it was a moment ago - an undo of what changed it: on from as strong as that is still drawn)
        const back = seen[part].was.find((w) => keyOf(part, w.of) === keyOf(part, c));
        const was = [...seen[part].was.filter((w) => w !== back), { id: seen[part].id, of: stopped(this.is), strength: seen[part].now }];
        const id = back?.id ?? Math.max(...was.map((w) => w.id)) + 1;
        this.ids[part] = id;
        from[part] = { id, now: back?.strength ?? 0, was: was.filter((w) => w.strength > NONE) };
      }
      this.from = from;
      this.to = laidOf(c);
      this.u = 0;
    }
    this.is = c;
    if (this.moving) return this.drawn();
    const { summary, state } = this.ids;
    return summary || state ? { summary: { id: summary, now: 1, was: [] }, state: { id: state, now: 1, was: [] } } : null;
  }

  private drawn(): Drawn {
    const { u, from, to } = this;
    // (at rest: laid out only as it sets off)
    if (u >= 1 || !from) return { summary: { id: this.ids.summary, now: 1, was: [] }, state: { id: this.ids.state, now: 1, was: [] }, ...laidOf(this.is) };
    const part = (p: PartWay): PartWay => ({ id: p.id, now: p.now + (1 - p.now) * u, was: p.was.map((w) => ({ id: w.id, of: w.of, strength: w.strength * (1 - u) })).filter((w) => w.strength > NONE) });
    return { summary: part(from.summary), state: part(from.state), stateTop: from.stateTop + (to.stateTop - from.stateTop) * u, height: from.height + (to.height - from.height) * u };
  }
}

/** What a card said, no longer going on by the second: its time as it was written last. */
function stopped(c: CardSaid): CardSaid {
  const { clock, ...state } = c.state;
  if (!clock) return c;
  return { ...c, state: { ...state, text: runningFor(secondsFrom(clock.since, Date.now())) + state.text.slice(clock.words.length) } };
}

/** How the cards `cards` are drawn, by key, frame by frame while any is on its way: one first seen is there as it is, with none here till it says something else. */
export function useCardWays(cards: readonly CardFaceOf[]): ReadonlyMap<string, CardOnWay> {
  const ways = useRef(new Map<string, CardWay>());
  const last = useRef<{ at: number; begun: boolean } | null>(null);
  const [, tick] = useReducer((n: number) => n + 1, 0);
  const at = performance.now();
  // (the first frame of a way one step on at most, whatever the change took)
  const share = last.current ? frameStep((at - last.current.at) / 1000, last.current.begun) / DURATION.base : 0;
  const next = new Map<string, CardWay>();
  const out = new Map<string, CardOnWay>();
  let moving = false;
  for (const c of cards) {
    const way = ways.current.get(c.key) ?? new CardWay(c);
    next.set(c.key, way);
    const drawn = way.step(c, share);
    if (drawn) out.set(c.key, drawn);
    moving ||= way.moving;
  }
  ways.current = next;
  last.current = moving ? { at, begun: !last.current } : null;
  useEffect(() => {
    if (!moving) return;
    const id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  });
  return out;
}
