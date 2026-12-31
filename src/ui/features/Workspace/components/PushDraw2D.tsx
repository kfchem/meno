import * as THREE from "three";
import { frameStep } from "../../../theme/motion";
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { linkOutlines, pushMeasures, pushOutlines } from "../../../../lib/chem/pushArrow";
import { linkMeasures } from "../../../../lib/chem/relationArrow";
import { COLORS } from "../../../theme/colors";
import { markStrength } from "./blueMark";
import { lightStep, unlit } from "./ringTiming";
import { DOUBLE_CLICK_MS } from "../constants";
import { useEditor, useEditorStore } from "../store";
import type { Relation } from "../store/types";
import { sameRef, type Ref } from "../../../../lib/chem/reference";
import { pageAt } from "../utils/page";
import { partAt, pushTargetAt } from "../../../../lib/chem/relationEnds";
import { pushShapes } from "../utils/pushes";
import { linkShapes, linkTargetAt } from "../utils/links";
import { useDrawingStyle } from "../useDrawingStyle";
import { useDrawnLayout } from "./drawnLayoutContext";
import { polyTriangles } from "./polyTriangles";
import { writeCursor } from "../../../theme/cursors";
import { useHost } from "../../../../lib/page/host";
import { heardAt } from "../../../page";

/**
 * An electron-pushing arrow being drawn (docs/EDITOR-2D.md,
 * *Electron-pushing arrows*): begun from an atom's or a bond's menu - or
 * from Quick Add, when the first atom or bond pressed is where it starts -
 * it follows the pointer, button up, and comes to the atom or bond under
 * it, or to the gap between two atoms where a bond would form; a click
 * there puts it down, one step. A press that ends on one, from a drag that
 * began on the menu's icon, does the same. A click on nothing, Escape or a
 * right press lets it go. Begun by a right drag from an atom or a bond
 * (utils/rightDrag, `held`), it follows the pointer with the button held,
 * and as the button comes up is put down on the end under it - or, on
 * nothing, let go; Escape lets it go too.
 *
 * An arrow between atoms (docs/EDITOR-2D.md, *Arrows between atoms*) is
 * drawn the same way, from an atom - or the H written in its label - to
 * another: never a bond or a gap, which are no atoms.
 */
/** Two ends no arrow can join: the same part - or, for an arrow between atoms, on the same atom (an atom and the H written in its label). */
const sameEnd = (a: Ref, b: Ref, link?: boolean) => sameRef(a, b) || (!!link && "atom" in a && "atom" in b && a.atom === b.atom);

export default function PushDraw2D() {
  const host = useHost();
  const draw = useEditor((s) => s.pushDraw);
  const bonds = useEditor((s) => s.model.bonds);
  const store = useEditorStore();
  const { atoms, layout, opts } = useDrawnLayout();
  const style = useDrawingStyle();
  const { camera, gl, invalidate } = useThree();
  const m = useMemo(() => pushMeasures(style, NOMINAL_BOND_LENGTH), [style]);
  const lm = useMemo(() => linkMeasures(style, NOMINAL_BOND_LENGTH), [style]);

  useEffect(() => {
    if (!draw) return;
    const el = gl.domElement;
    const toWorld = (cx: number, cy: number) => {
      const r = el.getBoundingClientRect();
      const p = pageAt(((cx - r.left) / r.width) * 2 - 1, -(((cy - r.top) / r.height) * 2 - 1), camera);
      return { x: p.x, y: p.y };
    };
    const over = (e: Event) => heardAt(e) === el;
    const targetAt = (cx: number, cy: number) => {
      const s = store.getState();
      if (s.pushDraw?.link) return linkTargetAt(toWorld(cx, cy), s.hovered, atoms, layout, opts, opts.fontPx, NOMINAL_BOND_LENGTH);
      return pushTargetAt(toWorld(cx, cy), s.hovered, atoms, s.model.bonds, NOMINAL_BOND_LENGTH);
    };
    const put = (d: NonNullable<ReturnType<typeof store.getState>["pushDraw"]>, from: NonNullable<typeof d.from>, to: NonNullable<typeof d.to>) => {
      const s = store.getState();
      if (d.link) s.addLink(from, to);
      else s.addPush(from, to, d.half);
    };
    const onMove = (e: PointerEvent) => {
      const s = store.getState();
      const d = s.pushDraw;
      if (!d) return;
      const to = d.from && over(e) ? targetAt(e.clientX, e.clientY) : null;
      s.setPushDraw({ ...d, pointer: toWorld(e.clientX, e.clientY), to: to && d.from && !sameEnd(to, d.from, d.link) ? to : null });
    };
    // (the click, and the menu, that end a press are the arrow's too - a
    // right press lets it go, and opens no menu: as a chain's do, ChainGuide2D)
    const swallow = (ev: Event) => {
      ev.stopPropagation();
      ev.preventDefault();
    };
    const swallowEnd = () => {
      for (const type of ["click", "contextmenu"]) window.addEventListener(type, swallow, { capture: true, once: true });
      window.setTimeout(() => {
        for (const type of ["click", "contextmenu"]) window.removeEventListener(type, swallow, { capture: true });
      }, 400);
    };
    // (where it is begun or put down: the press is its, nothing else's)
    const onDown = (e: PointerEvent) => {
      const s = store.getState();
      const d = s.pushDraw;
      if (!d || !over(e)) return;
      e.preventDefault();
      e.stopPropagation();
      swallowEnd();
      if (e.button !== 0) return s.setPushDraw(null);
      s.suppressDoubleClick(DOUBLE_CLICK_MS);
      if (!d.from) {
        // (from Quick Add: the atom or the bond pressed is where it starts - an arrow between atoms, the atom, or the H
        // written in its label)
        const h = s.hovered;
        const from = d.link
          ? targetAt(e.clientX, e.clientY)
          : h.atomId != null
            ? { atom: h.atomId }
            : h.bondId != null
              ? { bond: h.bondId }
              : partAt(toWorld(e.clientX, e.clientY), atoms, s.model.bonds, NOMINAL_BOND_LENGTH);
        s.setPushDraw(from ? { ...d, from, pointer: toWorld(e.clientX, e.clientY) } : null);
        return;
      }
      const to = targetAt(e.clientX, e.clientY) ?? d.to;
      if (to && !sameEnd(to, d.from, d.link)) put(d, d.from, to);
      s.setPushDraw(null);
    };
    // (a drag from the menu's icon, let go on an end: put down there - a right drag's, let go anywhere: put down on an end, or let go)
    const onUp = (e: PointerEvent) => {
      const s = store.getState();
      const d = s.pushDraw;
      if (d?.from && d.held != null && e.button === d.held) {
        const to = over(e) ? targetAt(e.clientX, e.clientY) : null;
        if (to && !sameEnd(to, d.from, d.link)) put(d, d.from, to);
        s.setPushDraw(null);
        s.suppressDoubleClick(DOUBLE_CLICK_MS);
        return;
      }
      if (!d?.from || !over(e) || e.button !== 0) return;
      const to = targetAt(e.clientX, e.clientY);
      if (!to || sameEnd(to, d.from, d.link)) return;
      put(d, d.from, to);
      s.setPushDraw(null);
      s.suppressDoubleClick(DOUBLE_CLICK_MS);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      store.getState().setPushDraw(null);
    };
    window.addEventListener("pointermove", onMove, true);
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("pointerup", onUp, true);
    host.addEventListener("keydown", onKey, true);
    // (Meno's crosshair written on the canvas itself: over all else asked for there while it is drawn)
    writeCursor(el, "crosshair");
    return () => {
      window.removeEventListener("pointermove", onMove, true);
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("pointerup", onUp, true);
      host.removeEventListener("keydown", onKey, true);
      writeCursor(el, null);
    };
    // (begun, or let go: the listeners are the drawing's while it lasts)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!draw, store, gl, camera, atoms, layout, opts, host]);

  // the arrow as it would be put down: to the end under the pointer, or to the pointer
  const preview = useMemo(() => {
    if (!draw?.from || !draw.pointer) return null;
    if (draw.link) {
      // (to the pointer, the end there a point no arrow keeps clear of; to an atom, as it will be put down)
      const link: Relation = { id: -1, kind: "link", ends: [draw.from, draw.to ?? draw.from] };
      const [one] = linkShapes([link], atoms, bonds, layout, opts, opts.fontPx, lm, draw.to ? undefined : { of: -1, end: "to", at: draw.pointer });
      if (!one) return null;
      const positions: number[] = [];
      for (const pts of linkOutlines(one.shape, [true, true], "open", false, lm)) if (pts.length >= 3) for (const i of polyTriangles(pts)) positions.push(pts[i].x, pts[i].y, 0);
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      return g;
    }
    const push: Relation = { id: -1, kind: "electrons", ends: [draw.from, draw.to ?? draw.from], ...(draw.half ? { shape: { half: true } } : {}) };
    const [one] = pushShapes([push], atoms, bonds, layout, opts, opts.fontPx, m, draw.to ? undefined : { of: -1, end: "to", at: draw.pointer });
    if (!one) return null;
    const positions: number[] = [];
    const polys = [...pushOutlines(one.shape, draw.half, m), ...one.shape.dots.map((d) => Array.from({ length: 20 }, (_, k) => ({ x: d.c.x + d.r * Math.cos((k * Math.PI) / 10), y: d.c.y + d.r * Math.sin((k * Math.PI) / 10) })))];
    for (const pts of polys) if (pts.length >= 3) for (const i of polyTriangles(pts)) positions.push(pts[i].x, pts[i].y, 0);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    return g;
  }, [draw, atoms, bonds, layout, opts, m, lm]);
  // It comes in and goes out as the lines of a drag do (components/ringTiming), let go where it last was; on the end it has
  // found it is the arrow itself, whole, and the arrow put down there takes its place at once.
  const mesh = useRef<THREE.Mesh>(null!);
  const seen = useRef(unlit());
  const found = !!draw?.to;
  const color = draw?.link ? (style.linkArrowColor ?? opts.bondColor ?? "black") : (opts.bondColor ?? "black");
  const none = useMemo(() => new THREE.BufferGeometry(), []);
  useEffect(() => {
    invalidate();
    if (!preview) return;
    const m = mesh.current;
    const was = m.geometry;
    m.geometry = preview;
    if (was !== none) was.dispose();
    m.userData.found = found;
    (m.material as THREE.MeshBasicMaterial).color.set(found ? color : COLORS.highlight);
  }, [preview, found, color, none, invalidate]);
  useEffect(() => {
    const m = mesh.current;
    return () => m.geometry.dispose();
  }, []);
  useFrame((_, dt) => {
    const m = mesh.current;
    if (!preview && seen.current.u === 0) return;
    if (!preview && m.userData.found) seen.current = unlit();
    const { u, s } = lightStep(seen.current, !!preview, frameStep(dt || 0.016));
    m.visible = u > 0;
    (m.material as THREE.MeshBasicMaterial).opacity = found ? 1 : markStrength(s);
    if (u !== (preview ? 1 : 0)) invalidate();
  });
  return (
    <mesh ref={mesh} geometry={none} visible={false} renderOrder={22} frustumCulled={false} raycast={() => {}}>
      <meshBasicMaterial color={COLORS.highlight} toneMapped={false} depthTest={false} depthWrite={false} transparent opacity={0} side={THREE.DoubleSide} />
    </mesh>
  );
}
