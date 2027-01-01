import { useFrame, useThree } from "@react-three/fiber";
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { DURATION, frameStep } from "../../../theme/motion";
import { useEditor, useEditorStore } from "../store";
import { usePageSeen } from "../components/pageSeen";
import type { Rect, Region } from "./hits";
import { usePageHits, type HitHandlers } from "./PageHits";
import PageTip from "../components/PageTip";
import type { TipAt } from "../components/markTip";
import { PORTS_Z } from "../workflow/look";
import type { PageIcon } from "./icons";
import PageIcons from "./PageIcons";
import PagePolys, { type PagePoly } from "./PagePolys";
import PageShapes, { PAGE_GL_ORDER } from "./PageShapes";
import PageTexts from "./PageTexts";
import type { Shape } from "./shapes";
import { seenBox, type SeenBox } from "../components/keepInView";
import type { PageText } from "./texts";

/** What the page's hover tip says (components/PageTip), and the middle and size of what it is about, in the page's units. */
export type PageTipAt = TipAt;

/**
 * What a placed thing draws where it stands (`at`, the page's units): its
 * boxes, its words, its icons and filled shapes, the places that take the
 * pointer; what the page's tip says for it, while a part of it is pointed
 * at that says something; and the room it takes (`box`), where a fit is to
 * take it in (`usePlacedBoxes`).
 */
export type Drawn = { shapes: readonly Shape[]; texts: readonly PageText[]; icons?: readonly PageIcon[]; polys?: readonly PagePoly[]; regions?: readonly Region[]; tip?: PageTipAt; box?: Rect };

/**
 * How the page is seen as a thing is drawn: its zoom, and the screen's device pixels to its own - what lays a chip's bars on whole device
 * pixels -, and what of the page is in view (`seen`), for what finds its room in it as it opens: a view moved draws nothing again.
 */
export type PageView = { zoom: number; dpr: number; seen?: SeenBox | null };

/**
 * Where what is raised is drawn among the page's WebGL - an opened chip -
 * over all the rest of it, the words of the chips beside it and R and S
 * beside their molecules (components/StereoInk3D) among them: as its HTML
 * was laid over the rest of the page's HTML.
 */
export const RAISED_ORDER = PAGE_GL_ORDER + 12;

/** Where the page's tip lies among its HTML: over the workflow's ports (`PORTS_Z`) as an opened chip was, so nothing hides it. */
const RAISED_Z: [number, number] = [PORTS_Z + 3, PORTS_Z + 1];

/**
 * A thing placed on the page by something that moves - a molecule's frames
 * chip, hanging below the molecule as it turns - drawn by WebGL with every
 * other such thing at once (`PagePlaced`): where `anchor` is on the page, as
 * `draw` draws it there; gone while a talk is given, where
 * it is something to work the page with (`control`: a frames chip - App.css
 * `.meno-control-chip`, docs/PRESENTING.md); told of the pointer by `on`.
 * `raised`, it is drawn over all the rest (`RAISED_ORDER`: an opened chip);
 * `zoomed`, drawn again as the zoom changes, where how it is drawn depends
 * on it (`PageView`: bars on whole device pixels). `eased`, it comes and
 * goes as a mark of the page does (docs/LOOK.md, *Motion*): evenly over
 * `DURATION.base`, going still drawn as it last was; `going`, that alone,
 * for one that comes by a strength of its own.
 */
export type Placed = {
  key: string;
  anchor: THREE.Object3D;
  draw: (at: { x: number; y: number }, view: PageView) => Drawn;
  control?: boolean;
  raised?: boolean;
  zoomed?: boolean;
  eased?: "whole" | "going";
  on?: HitHandlers;
};

/** How strong one that comes or goes is drawn, and whether a frame of its way was drawn yet. */
type OnWay = { strength: number; begun?: true };
/** One no more there: as it was last drawn, by who placed it. */
type Leaving = OnWay & Pick<Placed, "control" | "raised"> & { drawn: Drawn; by: object };

type Registry = { set: (key: string, p: Placed | null, by: object) => void; boxes: () => readonly Rect[] };
const Placements = createContext<Registry | null>(null);

/** `placed` drawn on the page with the rest (`PagePlaced`) while it is given; none, gone. */
export function usePlaced(placed: Placed | null): void {
  const all = useContext(Placements);
  const key = placed?.key;
  const [by] = useState<object>(() => ({}));
  useEffect(() => {
    if (placed) all?.set(placed.key, placed, by);
  });
  // (gone with what it is of, as it gives nothing, and as its key becomes another - a stack's chip, as its stack goes over to its next: the
  //  same chip still, as strong as it was)
  useEffect(() => (all && key != null ? () => all.set(key, null, by) : undefined), [all, key, by]);
}

/** The room the things placed on the page take, as they were last drawn there (`Drawn` `box`), in the page's units: asked as a fit is made, each as large on the page at any zoom. */
export function usePlacedBoxes(): () => readonly Rect[] {
  return useContext(Placements)?.boxes ?? none;
}
const none = (): readonly Rect[] => [];

const at = new THREE.Vector3();

/**
 * Every thing placed under it (`usePlaced`) drawn by WebGL at once - one set
 * of boxes, one of words, one layer of places taking the pointer - each
 * where its anchor is now: read every frame, drawn again only where one has
 * moved, or one has come or gone; those that work the page faded out while a talk is given, and back after.
 */
export default function PagePlaced({ children }: { children?: ReactNode }) {
  const { camera, invalidate, gl, size } = useThree();
  const view = useRef<PageView>({ zoom: 1, dpr: 1 });
  const placed = useRef(new Map<string, Placed>());
  const where = useRef(new Map<string, { x: number; y: number }>());
  const [version, setVersion] = useState(0);
  const dirty = useRef(true);
  const boxes = useRef<readonly Rect[]>([]);
  // (those on their way in, and those going; each as it was last drawn; and what the page held as it was opened: what a file opened or a tab
  //  chosen shows, and a page not yet seen, is there at once, however long after it - a molecule's anchor is there only once it is drawn)
  const coming = useRef(new Map<string, OnWay>());
  const leaving = useRef(new Map<string, Leaving>());
  const last = useRef(new Map<string, Drawn>());
  const store = useEditorStore();
  const pageSeen = usePageSeen();
  const pageKey = useEditor((s) => s.pageKey);
  const opened = useRef<{ molecules3d: unknown; model: unknown } | null>(null);
  /** Another page come, and no frame of it drawn yet: what was placed on the one before goes with it. */
  const turned = useRef(false);
  useLayoutEffect(() => {
    const { molecules3d, model } = store.getState();
    opened.current = { molecules3d, model };
    turned.current = true;
    // (and what was on its way on the page before goes with that page)
    dirty.current = true;
    invalidate();
    coming.current.clear();
    leaving.current.clear();
  }, [pageKey, store, invalidate]);
  const registry = useMemo<Registry>(
    () => ({
      set: (key, p, by) => {
        const now = store.getState();
        const atOnce = now.presenting != null || !pageSeen();
        const was = placed.current.get(key);
        if (p) {
          const its = [...leaving.current].find(([k, l]) => k === key || l.by === by);
          if (its) leaving.current.delete(its[0]);
          // (the page's molecules and drawings as it was opened with them: what is placed comes with it)
          const asOpened = opened.current?.molecules3d === now.molecules3d && opened.current?.model === now.model;
          if (!was && !atOnce && (its || (p.eased === "whole" && !asOpened))) coming.current.set(key, { strength: its?.[1].strength ?? 0 });
          placed.current.set(key, p);
        } else {
          const drawn = last.current.get(key);
          if (was?.eased && drawn && !atOnce && !turned.current) leaving.current.set(key, { strength: coming.current.get(key)?.strength ?? 1, drawn, by, control: was.control, raised: was.raised });
          for (const of of [placed, where, coming, last]) of.current.delete(key);
        }
        dirty.current = true;
        invalidate();
      },
      boxes: () => boxes.current,
    }),
    [invalidate, store, pageSeen],
  );
  // (whether a talk is given, and how far shown what works the page is: faded out over a short time as one begins, and back)
  const talking = useEditor((s) => s.presenting != null);
  const controls = useRef(talking ? 0 : 1);
  useEffect(() => invalidate(), [talking, invalidate]);
  /** `now` a frame of `dt` seconds nearer `to`, over Meno's quick time. */
  const toward = (now: number, to: number, dt: number) => {
    const step = frameStep(dt) / DURATION.quick;
    return to > now ? Math.min(to, now + step) : Math.max(to, now - step);
  };
  useFrame((_, dt) => {
    turned.current = false;
    const zoom = (camera as THREE.OrthographicCamera).zoom || 1;
    const dpr = gl.getPixelRatio();
    if (zoom !== view.current.zoom || dpr !== view.current.dpr) {
      view.current = { zoom, dpr };
      for (const p of placed.current.values()) if (p.zoomed) dirty.current = true;
    }
    const controlsTo = talking ? 0 : 1;
    if (controls.current !== controlsTo) {
      controls.current = toward(controls.current, controlsTo, dt);
      dirty.current = true;
      invalidate();
    }
    for (const [ways, to] of [[coming.current, 1], [leaving.current, 0]] as const)
      for (const [key, w] of ways) {
        const step = frameStep(dt, !w.begun) / DURATION.base;
        w.begun = true;
        w.strength = to ? Math.min(1, w.strength + step) : Math.max(0, w.strength - step);
        if (w.strength === to) ways.delete(key);
        dirty.current = true;
        invalidate();
      }
    for (const [key, p] of placed.current) {
      p.anchor.getWorldPosition(at);
      const was = where.current.get(key);
      if (!was || Math.abs(was.x - at.x) > 1e-5 || Math.abs(was.y - at.y) > 1e-5) {
        where.current.set(key, { x: at.x, y: at.y });
        dirty.current = true;
      }
    }
    if (dirty.current) {
      dirty.current = false;
      setVersion((v) => v + 1);
    }
  });
  const drawn = useMemo(() => {
    // (the rest, and what is raised over it: each its boxes, filled shapes, words and icons)
    const layers = [0, 1].map(() => ({ shapes: [] as Shape[], polys: [] as PagePoly[], texts: [] as PageText[], icons: [] as PageIcon[] }));
    const regions: Region[] = [];
    const handlers = new Map<string, HitHandlers>();
    const taken: Rect[] = [];
    let tip: PageTipAt | null = null;
    const now: PageView = { ...view.current, seen: seenBox(camera as THREE.OrthographicCamera, size.width, size.height, 0) };
    /** What is drawn of one, `strength` strong, less where it works the page while a talk is given: how strong, then. */
    const put = (d: Drawn, p: Pick<Placed, "control" | "raised">, strength: number): number => {
      const fade = (p.control ? controls.current : 1) * strength;
      if (fade <= 0) return 0;
      const faded = <T extends { opacity?: number }>(x: T): T => (fade < 1 ? { ...x, opacity: (x.opacity ?? 1) * fade } : x);
      const layer = layers[p.raised ? 1 : 0];
      for (const s of d.shapes) layer.shapes.push(faded(s));
      for (const q of d.polys ?? []) layer.polys.push(faded(q));
      for (const t of d.texts) layer.texts.push(faded(t));
      for (const i of d.icons ?? []) layer.icons.push(faded(i));
      return fade;
    };
    // (what goes takes no pointer, nor any room; what comes does from the first)
    for (const l of leaving.current.values()) put(l.drawn, l, l.strength);
    for (const [key, p] of placed.current) {
      const w = where.current.get(key);
      if (!w) continue;
      const d = p.draw(w, now);
      last.current.set(key, d);
      if (!put(d, p, coming.current.get(key)?.strength ?? 1)) continue;
      // (none taking the pointer while it is faded out)
      const works = !p.control || controls.current === 1;
      if (works) for (const r of d.regions ?? []) regions.push(r);
      if (works && d.tip) tip = d.tip;
      if (d.box) taken.push(d.box);
      if (p.on) handlers.set(key, p.on);
    }
    return { layers, regions, handlers, tip, taken };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version: drawn again as anchors move, things come and go
  }, [version]);
  useEffect(() => {
    boxes.current = drawn.taken;
  }, [drawn]);
  usePageHits(drawn.regions, {
    down: (key, part, e) => drawn.handlers.get(key)?.down?.(key, part, e),
    hover: (key, part, on) => drawn.handlers.get(key)?.hover?.(key, part, on),
    move: (key, part, e) => drawn.handlers.get(key)?.move?.(key, part, e),
    menu: (key, part, e) => drawn.handlers.get(key)?.menu?.(key, part, e),
  });
  return (
    <Placements.Provider value={registry}>
      {children}
      <PageTip at={drawn.tip} zoom={view.current.zoom} zIndexRange={RAISED_Z} />
      {drawn.layers.map((l, k) => {
        const order = k ? RAISED_ORDER : PAGE_GL_ORDER;
        // (a layer's filled shapes over its boxes, its words and icons over both; what is raised over all the rest)
        return (
          <group key={k}>
            <PageShapes items={l.shapes} order={order} />
            <PagePolys items={l.polys} order={order + 0.5} />
            <PageTexts items={l.texts} order={order + 1} />
            <PageIcons items={l.icons} order={order + 1} />
          </group>
        );
      })}
    </Placements.Provider>
  );
}
