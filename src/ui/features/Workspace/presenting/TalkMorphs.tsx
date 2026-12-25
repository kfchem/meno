import { useCallback, useEffect, useMemo, useReducer, useRef, useSyncExternalStore } from "react";
import { createPortal, useThree } from "@react-three/fiber";
import { useEditor, useEditorStore } from "../store";
import type { EditorState, Slide } from "../store/types";
import type { LayoutOptions } from "../../../../lib/chem/layout2d";
import { Becoming2D } from "../components/Becoming2D";
import { useDrawnLayout } from "../components/drawnLayoutContext";
import RelationsOnWay from "../components/RelationsOnWay";
import { becomingOf, type Becoming } from "../utils/becoming";
import { morphsNear, morphsOf, partsOfPair, type Morph } from "./morphs";
import { slideFit } from "./slides";
import { stageOf } from "./stage";
import { talkFadesOf } from "./talkFades";
import { Turn, type TalkTurns } from "./talkTurns";
import { easeInOut } from "./zoomPath";

/** How long the page rests, in ms, before the next pair of the talk is made ready: a click on goes before it. */
const REST_MS = 60;

const middleOf = (s: Slide) => ({ x: s.x, y: s.y });

/** How a pair of the talk becomes one another, each drawn as it is on the page. */
function wayOf(st: EditorState, m: Morph, opts: LayoutOptions, laidAt: number): Becoming | null {
  const of = partsOfPair(st, m.from, m.into, m.slides);
  return of && becomingOf(of.a, of.b, opts, laidAt, of.said);
}

/**
 * The structures of a talk that become others, made ready while the page rests - every pair's way worked out once, the nearest
 * first; and those the talk can come to next drawn ahead, unseen, their letters set - and drawn by ./TalkPage once they set out
 * (./talkTurns). One not ready yet as it is come to goes over by a fade.
 */
export function TalkMorphs({ turns }: { turns: TalkTurns }) {
  const store = useEditorStore();
  const fades = talkFadesOf(store);
  const { opts, laidAt } = useDrawnLayout();
  const presenting = useEditor((s) => s.presenting);
  const slides = useEditor((s) => s.slides);
  const model = useEditor((s) => s.model);
  const [, again] = useReducer((n: number) => n + 1, 0);

  // (the ways worked out, for the drawing and the style they are of)
  const ways = useRef<{ of: readonly unknown[]; by: Map<string, Becoming | null> }>({ of: [], by: new Map() });
  const of = [model, slides, opts];
  if (of.some((x, i) => x !== ways.current.of[i])) ways.current = { of, by: new Map() };

  const at = presenting?.at ?? null;
  useEffect(() => {
    if (at === null) return;
    const left = morphsOf(store.getState(), at);
    let timer: number | null = null;
    const next = () => {
      timer = window.setTimeout(next, REST_MS);
      if (fades.moving) return;
      while (left.length && ways.current.by.has(left[0].key)) left.shift();
      const m = left.shift();
      if (!m) {
        window.clearTimeout(timer);
        return;
      }
      ways.current.by.set(m.key, wayOf(store.getState(), m, opts, laidAt));
      again();
    };
    next();
    return () => void (timer !== null && window.clearTimeout(timer));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- laidAt: a layout at another zoom is the same drawing (utils/largeZoom)
  }, [at, model, slides, opts, store, fades]);

  // (drawn: those next, and those on their way still)
  const drawn = useRef<Morph[]>([]);
  const near = presenting ? morphsNear(store.getState(), presenting).filter((m) => ways.current.by.get(m.key)) : [];
  drawn.current = [...near, ...drawn.current.filter((m) => ways.current.by.get(m.key) && turns.isOn(m.a, m.b) && !near.some((n) => n.key === m.key))];
  useEffect(() => fades.on(() => !fades.moving && again()), [fades]);
  return (
    <>
      {drawn.current.map((m) => (
        <OneTurn key={m.key} a={m.a} b={m.b} from={m.slides?.from} to={m.slides?.to} way={ways.current.by.get(m.key)!} turns={turns} />
      ))}
    </>
  );
}

/** A pair drawn on its way, in a scene of its own; where it goes from one slide to the next, `from` the one `to` the other. */
function OneTurn({ a, b, from, to, way, turns }: { a: string; b: string; from?: Slide; to?: Slide; way: Becoming; turns: TalkTurns }) {
  const store = useEditorStore();
  const get = useThree((s) => s.get);
  const turn = useMemo(() => {
    const seen = (s: Slide) => {
      const { width, height } = get().size;
      return slideFit(s, width, height, stageOf(store).top);
    };
    return new Turn(a, b, from && to ? { from: middleOf(from), to: middleOf(to), view: (end) => seen(end ? to : from) } : null);
  }, [a, b, from, to, get, store]);
  useEffect(() => turns.add(turn), [turns, turn]);
  const { at, much, round } = useSyncExternalStore(turn.subscribe, turn.now);
  const ready = useCallback(() => void (turn.isReady = true), [turn]);
  return createPortal(
    <>
      <Becoming2D way={way} t={at} u={easeInOut(at)} much={much} ready={ready} />
      <RelationsOnWay way={way} a={a} b={b} from={from} to={to} t={at} u={easeInOut(at)} much={much} round={round} />
    </>,
    turn.scene,
    { camera: turn.camera },
  );
}
