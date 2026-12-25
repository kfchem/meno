import { useCallback, useEffect, useLayoutEffect, useMemo, useSyncExternalStore } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type * as THREE from "three";
import { useEditorStore } from "../store";
import { talkAwayOf } from "./talkAway";
import { talkFadesOf } from "./talkFades";
import { PageMix } from "./pageMix";
import type { Away, Kept } from "./talkMotion";
import { stageOf, type Black } from "./stage";
import { TalkMorphs } from "./TalkMorphs";
import { TalkTurns } from "./talkTurns";

/**
 * The page drawn as a talk's steps have it (docs/PRESENTING.md, *Steps*): without the things that are not there and, as one comes or
 * goes, as a mix of pictures of the page with it and without it (./talkFades, ./pageMix) - so that whatever it is, and whatever it
 * lies over or casts its shadow on, it comes evenly, and nothing else changes. And a slide that comes by a fade, as a mix of the page
 * seen there and a picture kept of what was seen before; and over it, each structure on its way to being another (./TalkMorphs).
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
  const mix = useMemo(() => new PageMix(gl), [gl]);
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
    fades.turner = { ready: (a, b) => turns.ready(a, b), setOut: (its, round) => turns.setOut(its, get().camera as THREE.OrthographicCamera, round) };
    return () => void (fades.turner = null);
  }, [fades, turns, get]);
  const draw = useCallback(
    (scene: THREE.Scene, camera: THREE.Camera, still: boolean, black: Black | null, without: Away = []) => {
      const now = performance.now();
      const seen = fades.seen(now);
      mix.draw(without.length ? seen.map((x) => (x.kept ? x : { ...x, away: [...new Set([...x.away, ...without])].sort() })) : seen, scene, camera, (x) => away.put(x), still, black);
      turns.draw(fades.turned(now).filter((x) => !without.includes(x.a)), camera as THREE.OrthographicCamera, (s, c) => mix.over(s, c), fades.round(now));
    },
    [mix, fades, away, turns],
  );
  // (as a slide comes by a fade, what is black about it is drawn, not laid over the page - to the last of it: ./Presenter)
  const blackNow = useCallback(() => (fades.keeps && store.getState().presenting ? stage.black : null), [fades, store, stage]);
  // (the page as it is seen, kept as it is asked for: before anything of it has changed or the view has gone)
  useEffect(() => {
    const keeper = (as: Kept, without: Away) => {
      const { scene, camera } = get();
      const drawn = fades.keeps;
      mix.keep(as, () => draw(scene, camera, false, drawn ? stage.black : null, without), drawn ? null : stage.black);
    };
    fades.keeper = keeper;
    return () => {
      if (fades.keeper === keeper) fades.keeper = null;
    };
  }, [mix, fades, draw, stage, get]);

  // While nothing else of the page changes, the pictures of it that are mixed are kept from one frame to the next, and only their
  // shares change: drawn here, frame by frame, with none of the canvas's work. A frame the canvas is asked for is drawn as ever.
  useEffect(() => {
    let asked: number | null = null;
    const frame = () => {
      asked = null;
      if (!fades.moving) return;
      asked = requestAnimationFrame(frame);
      const { scene, camera, internal } = get();
      if (internal.frames > 0) return;
      draw(scene, camera, true, blackNow());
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
  }, [fades, get, draw, blackNow]);

  // (in the place of the canvas's own drawing, after all that is done for a frame)
  useFrame(({ scene, camera }) => draw(scene, camera, false, blackNow()), 1);
  return <TalkMorphs turns={turns} />;
}
