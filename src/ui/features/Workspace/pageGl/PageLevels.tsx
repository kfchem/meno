import { useFrame, useThree } from "@react-three/fiber";
import { useEffect } from "react";
import * as THREE from "three";
import { useEditorStore } from "../store";
import { sayTop } from "../utils/onTop";
import { anyLevel } from "../utils/pageOrder";
import { drawPage, watchOrder } from "./drawPage";
import { hitsOnTop, topLevel } from "./levels";

/**
 * The page drawn as its things lie over one another (`drawPage`), a change
 * of that eased - and, with things brought to the front or sent to the
 * back, what the pointer takes: the thing seen on top where it is, and nothing under it
 * (docs/EDITOR-2D.md, *Front and back*). The canvas's hits are sifted by
 * the levels their things lie on (`hitsOnTop`), and what finds an atom or a
 * molecule in 3D by its place is told the level on top there (utils/onTop).
 * On a page with everything on one level, all as ever.
 */
export default function PageLevels() {
  const store = useEditorStore();
  const { setEvents, camera, get } = useThree();
  useEffect(() => watchOrder(store, get), [store, get]);
  // (in place of the canvas's own drawing of it, after all that moves it; where the column stands beside the page, its pass draws both - components/PdfColumn)
  useFrame(({ gl, scene, camera, internal, invalidate }) => {
    if (internal.priority > 1) return;
    if (drawPage(store, gl, scene, camera)) invalidate();
  }, 0.5);
  useEffect(() => {
    setEvents({ filter: (hits) => (anyLevel(store.getState()) ? hitsOnTop(hits) : hits) });
    return () => setEvents({ filter: undefined });
  }, [store, setEvents]);
  useEffect(() => {
    const ray = new THREE.Raycaster();
    const at = new THREE.Vector3();
    return sayTop(store, (p) => {
      if (!anyLevel(store.getState())) return -Infinity;
      at.set(p.x, p.y, 0).project(camera);
      ray.setFromCamera(new THREE.Vector2(at.x, at.y), camera);
      return topLevel(ray.intersectObjects(get().internal.interaction, true));
    });
  }, [store, camera, get]);
  return null;
}
