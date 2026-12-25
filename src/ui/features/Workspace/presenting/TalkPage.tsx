import { useCallback, useEffect, useLayoutEffect, useMemo, useSyncExternalStore } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type * as THREE from "three";
import { useEditorStore } from "../store";
import { talkAwayOf } from "./talkAway";
import { talkFadesOf } from "./talkFades";
import { PageMix } from "./pageMix";

/**
 * The page drawn as a talk's steps have it (docs/PRESENTING.md, *Steps*): without the things that are not there and, as one comes or
 * goes, as a mix of pictures of the page with it and without it (./talkFades, ./pageMix) - so that whatever it is, and whatever it
 * lies over or casts its shadow on, it comes evenly, and nothing else changes. Nothing at all but while a talk with steps is given.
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

  const draw = useCallback(
    (scene: THREE.Scene, camera: THREE.Camera, still: boolean) => mix.draw(fades.seen(performance.now()), scene, camera, (x) => away.put(x), still),
    [mix, fades, away],
  );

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
      draw(scene, camera, true);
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
  }, [fades, get, draw]);

  // (in the place of the canvas's own drawing, after all that is done for a frame)
  useFrame(({ scene, camera }) => draw(scene, camera, false), 1);
  return null;
}
