import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, type ReactNode } from "react";
import { useThree } from "@react-three/fiber";
import { shallow } from "zustand/shallow";
import { useShallow } from "zustand/react/shallow";
import type * as THREE from "three";
import { useEditor, useEditorStore } from "../store";
import type { Arrow, EditorState, Shape, Slide, Thing } from "../store/types";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { type LayoutOptions, type Vec2 } from "../../../../lib/chem/layout2d";
import { pushMeasures } from "../../../../lib/chem/pushArrow";
import { arrowMeasures } from "../../../../lib/chem/reactionArrow";
import type { Relation } from "../../../../lib/chem/relation";
import { linkMeasures } from "../../../../lib/chem/relationArrow";
import { asBonds, bondLinePtOf, moved } from "../../../../lib/chem/shapes";
import { resolveStyle, type DrawingStyle } from "../../../../lib/chem/style";
import type { Style3D } from "../../../../lib/chem/style3d";
import { Becoming2D } from "../components/Becoming2D";
import { arrowsAsLaid, wordsAsLaid } from "../utils/arrowWords";
import { useDrawnLayout } from "../components/drawnLayoutContext";
import { POINT_FALLBACK, SHAPES_STEP, SHAPES_Z } from "../components/shapeLayer";
import { useStyle3D } from "../style3d";
import { useDrawingStyle } from "../useDrawingStyle";
import { sharedAsked } from "../utils/atomsShared";
import { sharedOff } from "../utils/atomsSharedOff";
import { becomingOf, type Becoming } from "../utils/becoming";
import { pushesShown, type PushShown } from "../utils/pushesShown";
import { curveMoved, oneCurve, oneForm, oneShape } from "./drawnBetween";
import { InBetween, type Between, type CurveSeen } from "./InBetween";
import { wayBetween, type WayOfTwo } from "./moleculesBetween";
import { morphsNear, morphsOf, partOfStructure, partsOfPair, type Morph } from "./morphs";
import { placeOf } from "./placing";
import { slideFit } from "./slides";
import { stageOf } from "./stage";
import { TalkAhead, type ToMake } from "./talkAhead";
import { talkFadesOf } from "./talkFades";
import { Turn, type TalkTurns } from "./talkTurns";
import { TalkWays } from "./talkWays";
import { atLevel } from "../pageGl/levels";
import { levelOfThing } from "../utils/pageOrder";

/** How long the page rests, in ms, before the next pair of the talk is made ready: a click on goes before it. */
const REST_MS = 60;

const middleOf = (s: Slide) => ({ x: s.x, y: s.y });

/** How a pair is drawn on its way (./talkTurns `DrawnAs`): what it is drawn by between the two, and whether of one form or of the two's two; or atom for atom, by the two themselves (`atoms`); or what stands for either of them, where its own drawing cannot be moved. */
type Made = { between: Between; as: "one" | "sides" } | { stand: [Becoming | null, Becoming | null]; as: "atoms" | "moved" };

/** What the page is drawn by, for what is drawn as it is. */
type Drawer = { opts: LayoutOptions; laidAt: number; style: DrawingStyle; style3d: Style3D; curves: readonly PushShown[] };

/** What a pair of one kind is drawn by on its way - two structures by the atoms they share (`of`, utils/atomsShared) -; none, where they are of two, or have none of their own. */
function betweenOf(st: EditorState, { from, into, slides }: Morph, { opts, laidAt, style, curves }: Drawer, shared?: number[] | null): Extract<Made, { between: unknown }> | null {
  if ("structure" in from || "structure" in into) {
    const of = "structure" in from && "structure" in into && partsOfPair(st, from.structure, into.structure, slides);
    return of ? { between: { structure: becomingOf(of.a, of.b, opts, laidAt, of.said, shared) }, as: "one" } : null;
  }
  if (from.thing !== into.thing) return null;
  // (each from the middle of its slide, where it goes over from one to the next)
  const [d, e] = slides ? [slides.from, slides.to] : [{ x: 0, y: 0 }, { x: 0, y: 0 }];
  const ofOne = (one: boolean) => (one ? "one" : "sides");
  const both = <T extends { id: number }>(all: readonly T[]): [T, T] | null => {
    const [p, q] = [from, into].map((t) => all.find((x) => x.id === t.id));
    return p && q ? [p, q] : null;
  };
  switch (from.thing) {
    case "arrow": {
      const two = both(arrowsAsLaid(st, opts));
      if (!two) return null;
      const seen = (a: Arrow, by: Vec2) => ({ arrow: { ...a, x: a.x - by.x, y: a.y - by.y }, measures: arrowMeasures(resolveStyle(style, a.look), NOMINAL_BOND_LENGTH), color: a.color ?? opts.bondColor ?? "black" });
      return { between: { arrows: [seen(two[0], d), seen(two[1], e)] }, as: ofOne(oneForm(...two)) };
    }
    case "caption": {
      const two = both(wordsAsLaid(st, opts));
      if (!two) return null;
      const [p, q] = two;
      return { between: { words: [{ ...p, x: p.x - d.x, y: p.y - d.y }, { ...q, x: q.x - e.x, y: q.y - e.y }] }, as: "one" };
    }
    case "shape": {
      const two = both(st.shapes);
      if (!two || !oneShape(...two)) return null;
      const line = bondLinePtOf(opts);
      const seen = (s: Shape, by: Vec2) => moved(asBonds(s, line), { x: -by.x, y: -by.y });
      const z = two.map((s) => SHAPES_Z + st.shapes.indexOf(s) * SHAPES_STEP) as [number, number];
      return { between: { shapes: [seen(two[0], d), seen(two[1], e)], z, pointPx: opts.pointPx ?? POINT_FALLBACK, ink: opts.bondColor ?? "black" }, as: "one" };
    }
    case "relation": {
      const [two, laid] = [both(st.relations), both(curves)];
      if (!two || !laid) return null;
      const [push, link] = [pushMeasures(style, NOMINAL_BOND_LENGTH), linkMeasures(style, NOMINAL_BOND_LENGTH)];
      const ink = opts.bondColor ?? "black";
      const seen = (of: Relation, { shape }: PushShown, by: Vec2): CurveSeen => ({ of, shape: curveMoved({ dots: [], ...shape }, { x: -by.x, y: -by.y }), push, link, color: of.color ?? (of.kind === "link" ? (style.linkArrowColor ?? ink) : ink) });
      return { between: { curves: [seen(two[0], laid[0], d), seen(two[1], laid[1], e)] }, as: ofOne(oneCurve(...two)) };
    }
    default:
      return null;
  }
}

/** How two molecules in 3D go, the one to the other, as they are turned and shown now; none, where they are not of one compound (./moleculesBetween). */
function atomsOf(st: EditorState, { from, into, slides }: Pick<Morph, "from" | "into" | "slides">, style: Style3D): WayOfTwo | null {
  if ("structure" in from || "structure" in into || from.thing !== "molecule" || into.thing !== "molecule") return null;
  const [a, b] = [from, into].map(({ id }) => {
    const m = st.molecules3d.find((x) => x.id === id);
    return m && { m, frame: st.frames3d[id], turn: st.turns3d[id] };
  });
  return a && b ? wayBetween(a, b, style, slides && [middleOf(slides.from), middleOf(slides.to)]) : null;
}

/** How a pair of the talk becomes one another, each drawn as it is on the page. */
function madeOf(st: EditorState, { m, of }: ToMake, by: Drawer): Made | null {
  const between = betweenOf(st, m, by, of);
  if (between) return between;
  if (!placeOf(st, m.from) || !placeOf(st, m.into)) return null;
  if (atomsOf(st, m, by.style3d)) return { stand: [null, null], as: "atoms" };
  const itself = (t: Thing): Becoming | null => {
    const part = "structure" in t ? partOfStructure(st.model, t.structure) : null;
    return part && becomingOf(part, part, by.opts, by.laidAt, new Map(part.atoms.map((a) => [a.id, a.id])));
  };
  return { stand: [itself(m.from), itself(m.into)], as: "moved" };
}

/** A pair's two structures as their atoms are matched; none, where they are not two structures. */
function askedOf(st: EditorState, { from, into, slides }: Morph) {
  const two = "structure" in from && "structure" in into && partsOfPair(st, from.structure, into.structure, slides);
  return two ? sharedAsked(two.a, two.b, two.said) : null;
}

/** What of the page a pair's way is made from: another of any of these, and it is made again. */
const madeFrom = (st: EditorState): readonly unknown[] => [st.model, st.slides, st.arrows, st.pluses, st.captions, st.shapes, st.inks, st.pictures, st.pdfs, st.texts, st.cycles, st.relations, st.molecules3d];

/**
 * The things of a talk that become others, made ready while the page rests - every pair's way worked out once, the nearest first, which
 * atoms two structures share off the thread the drawing runs on (./talkAhead); and
 * those the talk can come to next drawn ahead, unseen, their letters set - and put on the page by ./TalkPage once they set out
 * (./talkTurns). One not ready yet as it is come to goes over by a fade.
 */
export function TalkMorphs({ turns }: { turns: TalkTurns }) {
  const store = useEditorStore();
  const fades = talkFadesOf(store);
  const { opts, laidAt } = useDrawnLayout();
  const style = useDrawingStyle();
  const style3d = useStyle3D();
  const presenting = useEditor((s) => s.presenting);
  const [, again] = useReducer((n: number) => n + 1, 0);

  // (the ways worked out, for the page and the style they are of; one on its way as either changes is drawn on as it set out, and goes
  //  over into the page as it is now where one of its two is another by then)
  const from = useEditor(useShallow(madeFrom));
  const ways = useMemo(() => new TalkWays<Made>(), []);
  ways.page([...from, opts, style, style3d], (m) => turns.isOn(m.a, m.b));
  useLayoutEffect(() => {
    const those = ways.changed(store.getState());
    if (those.length) fades.changed(those, performance.now());
  }, [from, ways, store, fades]);

  // (what is asked for is waited for till the talk is over: another slide asks the same of the pairs it has still to come)
  const talk = useRef<AbortController | null>(null);
  useEffect(() => {
    const mine = (talk.current = new AbortController());
    return () => mine.abort();
  }, []);

  const at = presenting?.at ?? null;
  useEffect(() => {
    if (at === null) return;
    const page = madeFrom(store.getState());
    const ahead = new TalkAhead(morphsOf(store.getState(), at), (m) => askedOf(store.getState(), m), (two) => sharedOff(two, talk.current?.signal));
    let timer: number | null = null;
    const next = () => {
      timer = window.setTimeout(next, REST_MS);
      // (an answer is of the page it was asked of: of another, all are made anew in a moment)
      if (fades.moving || !shallow(madeFrom(store.getState()), page)) return;
      const one = ahead.next((m) => ways.has(m));
      if (one === "waits") return;
      if (!one) {
        window.clearTimeout(timer);
        return;
      }
      ways.put(store.getState(), one.m, madeOf(store.getState(), one, { opts, laidAt, style, style3d, curves: pushesShown(store) }));
      again();
    };
    next();
    return () => void (timer !== null && window.clearTimeout(timer));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- laidAt: a layout at another zoom is the same drawing (utils/largeZoom)
  }, [at, from, opts, style, style3d, store, fades, ways]);

  // (drawn: those next, and those on their way still)
  const drawn = useRef<Morph[]>([]);
  const near = presenting ? morphsNear(store.getState(), presenting).filter((m) => ways.made(m)) : [];
  drawn.current = [...near, ...drawn.current.filter((m) => ways.made(m) && turns.isOn(m.a, m.b) && !near.some((n) => n.key === m.key))];
  useEffect(() => fades.on(() => !fades.moving && again()), [fades]);
  return (
    <>
      {drawn.current.map((m) => (
        <OneTurn key={m.key} m={m} made={ways.made(m)!} turns={turns} style={style3d} />
      ))}
    </>
  );
}

/** A pair on its way, not seen but as ./talkTurns puts it on the page: over and under the rest as the two are. */
function OneTurn({ m, made, turns, style }: { m: Morph; made: Made; turns: TalkTurns; style: Style3D }) {
  const store = useEditorStore();
  const get = useThree((s) => s.get);
  const { a, b, from: one, into: other } = m;
  const [from, to] = [m.slides?.from, m.slides?.to];
  const as = made.as;
  const turn = useMemo(() => {
    const seen = (s: Slide) => {
      const { width, height } = get().size;
      return slideFit(s, width, height, stageOf(store).top);
    };
    const lie = () => {
      const [p, q] = [placeOf(store.getState(), one), placeOf(store.getState(), other)];
      return p && q && { a: p, b: q };
    };
    return new Turn(a, b, as, lie, from && to ? { from: middleOf(from), to: middleOf(to), view: (end) => seen(end ? to : from) } : null, () => atomsOf(store.getState(), { from: one, into: other, ...(from && to ? { slides: { from, to } } : {}) }, style));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the two things are told by their keys: each list of pairs names them anew
  }, [a, b, as, from, to, get, store, style]);
  useEffect(() => turns.add(turn), [turns, turn]);
  // (all of it there to be drawn, once each of its drawings has its letters)
  const waits = useRef(0);
  waits.current = "between" in made ? (made.as === "one" ? 1 : 2) : made.stand.filter((x) => x).length;
  const told = useMemo(() => new Set<number>(), [turn, made]); // eslint-disable-line react-hooks/exhaustive-deps -- for each anew
  useEffect(() => void (turn.isReady = told.size >= waits.current), [turn, told]);
  const ready = useCallback(
    (i: number) => {
      told.add(i);
      turn.isReady = told.size >= waits.current;
    },
    [turn, told],
  );
  // (on the level of the page each of the two lies on; one drawing of both, on the higher, so that nothing under either comes over it)
  const lies = [one, other].map((t) => levelOfThing(store.getState(), t));
  if ("between" in made && made.as === "one") {
    return (
      <Unseen level={Math.max(...lies)} put={(g) => void (turn.drawn = g)}>
        <InBetween way={made.between} side={0} turn={turn} ready={() => ready(0)} />
      </Unseen>
    );
  }
  return (
    <>
      {([0, 1] as const).map((i) => {
        const way = "stand" in made ? made.stand[i] : null;
        if ("stand" in made && !way) return null;
        return (
          <Unseen key={i} level={lies[i]} put={(g) => void (turn.stand[i] = g)}>
            {"between" in made ? <InBetween way={made.between} side={i} turn={turn} ready={() => ready(i)} /> : <Becoming2D way={way!} t={0} u={0} ready={() => ready(i)} />}
          </Unseen>
        );
      })}
    </>
  );
}

/** A group put on the page by what draws it, and not there till then. */
function Unseen({ level, put, children }: { level: number; put: (g: THREE.Group | null) => void; children: ReactNode }) {
  const latest = useRef(put);
  latest.current = put;
  const ref = useCallback((g: THREE.Group | null) => {
    if (g) g.visible = false;
    latest.current(g);
  }, []);
  return <group ref={ref} userData={atLevel(level)}>{children}</group>;
}
