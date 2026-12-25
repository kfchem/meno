import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type * as THREE from "three";
import { FRAME_ORDER } from "../utils/page";
import { useEditorStore } from "../store";
import { talkAwayOf } from "./talkAway";
import { talkFadesOf } from "./talkFades";
import { PageMix } from "./pageMix";
import type { Kept, Mix } from "./talkMotion";
import { blackDrawn, stageOf, type Black } from "./stage";
import { TalkMorphs } from "./TalkMorphs";
import { TalkTurns } from "./talkTurns";
import { renderPage } from "../pageGl/levels";
import { anyLevel } from "../utils/pageOrder";

/**
 * The page drawn as a talk's steps have it (docs/PRESENTING.md, *Steps*): without the things that are not there and, as one comes or
 * goes, as a mix of pictures of the page with it and without it (./talkFades, ./pageMix) - so that whatever it is, and whatever it
 * lies over or casts its shadow on, it comes evenly, and nothing else changes. And a slide that comes by a fade, as a mix of the page
 * seen there and of what was seen before; and in it, each thing on its way to being another where it is by then (./TalkMorphs).
 * Nothing at all but while a talk with steps or such slides is given.
 */
export default function TalkPage() {
  const store = useEditorStore();
  const fades = talkFadesOf(store);
  const active = useSyncExternalStore(
    useMemo(
      () => (f: () => void) => {
        const stops = [fades.on(f), store.subscribe(f)];
        return () => stops.forEach((stop) => stop());
      },
      [fades, store],
    ),
    () => fades.active,
  );
  return active ? <Drawn /> : null;
}

function Drawn() {
  const store = useEditorStore();
  const fades = talkFadesOf(store);
  const away = talkAwayOf(store);
  const get = useThree((s) => s.get);
  const gl = useThree((s) => s.gl);
  // (each picture of it drawn as its things lie over one another: docs/EDITOR-2D.md, *Front and back*)
  const mix = useMemo(() => new PageMix(gl, (scene, camera) => renderPage(gl, scene, camera, anyLevel(store.getState()))), [gl, store]);
  useEffect(() => () => mix.dispose(), [mix]);
  // (whole again, and drawn so once this no longer draws it)
  useLayoutEffect(
    () => () => {
      away.put([]);
      get().invalidate();
    },
    [away, get],
  );

  const stage = stageOf(store);
  const turns = useMemo(() => new TalkTurns(), []);
  useEffect(() => {
    const camera = () => get().camera as THREE.OrthographicCamera;
    fades.turner = {
      ready: (a, b) => turns.ready(a, b, away),
      setOut: (its, round) => turns.setOut(its, camera(), round),
      view: () => ({ x: camera().position.x, y: camera().position.y, zoom: camera().zoom, black: stage.black }),
    };
    away.onTheirWay = (key) => turns.onItsWay(key);
    return () => void (fades.turner = away.onTheirWay = null);
  }, [fades, turns, get, stage, away]);
  // (how the page is to be seen now, told to what goes to where it is by then)
  const look = useCallback(
    (now: number): Mix => {
      const mix = fades.seen(now);
      turns.show(fades.turned(now), fades.round(now));
      return mix;
    },
    [fades, turns],
  );
  const draw = useCallback(
    (scene: THREE.Scene, camera: THREE.Camera, still: boolean, black: Black | null, seen: Mix) => {
      mix.draw(seen, scene, camera as THREE.OrthographicCamera, (part, by) => turns.put(part, by, away, by !== camera), still, black);
      // (what else is done for a frame is done with everything where it lies)
      turns.rest(away);
    },
    [mix, away, turns],
  );
  // (as a slide comes by a fade, what is black about it is drawn, not laid over the page - until the veil is laid again: ./Presenter)
  const blackNow = useCallback(() => (store.getState().presenting ? blackDrawn(stage) : null), [store, stage]);
  // (the page as it is seen, kept as it is asked for: before anything of it has changed or the view has gone)
  useEffect(() => {
    const keeper = (as: Kept) => {
      const { scene, camera } = get();
      const drawn = blackDrawn(stage);
      mix.keep(as, () => draw(scene, camera, false, drawn, look(performance.now())), drawn ? null : stage.black);
    };
    fades.keeper = keeper;
    return () => {
      if (fades.keeper === keeper) fades.keeper = null;
    };
  }, [mix, fades, draw, look, stage, get]);

  // While nothing else of the page changes, the pictures of it that are mixed are kept from one frame to the next, and only their
  // shares change: drawn here, frame by frame, with none of the canvas's work. A frame the canvas is asked for is drawn as ever.
  useEffect(() => {
    let asked: number | null = null;
    const frame = () => {
      asked = null;
      if (!fades.moving) return;
      asked = requestAnimationFrame(frame);
      const { scene, camera, internal, invalidate } = get();
      if (internal.frames > 0) return;
      // (what goes by the canvas's own frames - a molecule's atoms, each to its place - goes on by them: to the last, where it is at rest again)
      const went = turns.byFrames;
      const seen = look(performance.now());
      if (went || turns.byFrames) return invalidate();
      draw(scene, camera, true, blackNow(), seen);
    };
    const begin = () => {
      if (asked === null && fades.moving) asked = requestAnimationFrame(frame);
    };
    const stop = fades.on(begin);
    begin();
    return () => {
      stop();
      if (asked !== null) cancelAnimationFrame(asked);
    };
  }, [fades, turns, get, draw, look, blackNow]);

  // (in the place of the canvas's own drawing, after all that is done for a frame; and how it is to be seen, before any of it)
  const seen = useRef<Mix | null>(null);
  useFrame(() => void (seen.current = look(performance.now())), FRAME_ORDER.turning);
  useFrame(({ scene, camera, invalidate }) => {
    draw(scene, camera, false, blackNow(), seen.current ?? look(performance.now()));
    if (turns.byFrames) invalidate();
  }, 1);
  return <TalkMorphs turns={turns} />;
}
