import * as THREE from "three";
import type { Cut } from "../components/cutOut";

/**
 * The page drawn level by level (utils/pageOrder; docs/EDITOR-2D.md, *Front
 * and back*). Within a level its things lie over one another by their
 * heights, their order of drawing and the depth they write, as ever; a level
 * lies over the one under it whole, whatever those say. So each level is
 * drawn by itself, from the back, the depth and the stencil cleared between.
 *
 * What a thing is drawn by says its level in its `userData` (`atLevel`), for
 * itself and all that is in it. What says none - what is selected, handles,
 * carets, previews, guides, frames, cards, chips - lies over everything, and
 * is drawn last: no mark goes out of sight behind a thing brought to the
 * front. A page with everything on one level is drawn in one go, as it was
 * before there were levels.
 */
type Level = number | null;

const DATA = new Map<Level, { pageLevel: Level }>();
/** The `userData` of what is drawn on level `level`: the same object for the same level. */
export function atLevel(level: number | undefined): { pageLevel: Level } {
  return dataOf(level ?? 0);
}
function dataOf(level: Level): { pageLevel: Level } {
  let d = DATA.get(level);
  if (!d) DATA.set(level, (d = { pageLevel: level }));
  return d;
}
/** The `userData` of what lies over everything, in a thing that lies on a level: its handles. */
export const OVER_ALL = dataOf(null);
/** The `userData` of a light lying over everything that takes the pointer: it takes it as what it lights does, on level `level`, so that what covers that is taken. */
export const litOverAll = (level: number): { pageLevel: Level; pageLevelOf: () => number } => ({ pageLevel: null, pageLevelOf: () => level });
/** The `userData` of what lies as what it is in does: a mark not lying over everything now. */
export const AS_ITS_OWN = {};
/** The `userData` of what holds a molecule in 3D on level `level`: what is lit and shaded in space. */
export const solidAt = (level: number | undefined): { pageLevel: Level; solid: true } => ({ pageLevel: level ?? 0, solid: true });

/** Handles and chips by their order of drawing, whatever they are in: over everything too. (A molecule in 3D and all that stands in it is drawn from 60 to 102.) */
const overAll = (order: number): boolean => (order >= 38 && order <= 48) || order > 102;

/**
 * What a mark's material says where it lies under the drawing's ink - the
 * shade of what is selected, the ring behind an atom: drawn last, over the
 * ink, it is to look as if it lay under it. Its colour is given times its
 * strength (three's `premultipliedAlpha`), which over a page is the same as
 * without, and lets `renderPage` blend it so.
 */
export const UNDER_INK = { premultipliedAlpha: true, userData: { underInk: true } } as const satisfies THREE.MaterialParameters;

/** The level an object is on, as it or what it is in says; null, over everything. `at`: the hit's own, where one object draws many (`userData.pageLevelOf`). */
export function levelOfObject(o: THREE.Object3D | null, instance?: number): Level {
  if (o && overAll(o.renderOrder)) return null;
  for (let at = o; at; at = at.parent) {
    const of = at.userData.pageLevelOf as ((instance?: number) => number) | undefined;
    if (of) return of(instance);
    const level = at.userData.pageLevel as Level | undefined;
    if (level !== undefined) return level;
  }
  return null;
}

const drawn = (o: THREE.Object3D): boolean => {
  const x = o as { isMesh?: boolean; isLine?: boolean; isPoints?: boolean; isSprite?: boolean };
  return !!(x.isMesh || x.isLine || x.isPoints || x.isSprite);
};

/** The objects of one level, each with the layers it is on. */
type Pass = { level: Level; objects: THREE.Object3D[]; layers: number[]; solid: boolean };

/** The page's objects by level, from the back, what lies over everything last; `overSolids`, drawn in each pass that has a molecule in 3D. */
function passesOf(page: THREE.Scene): { passes: Pass[]; overSolids: THREE.Mesh[] } {
  const by = new Map<Level, Pass>();
  const overSolids: THREE.Mesh[] = [];
  const see = (o: THREE.Object3D, level: Level, solid: boolean) => {
    if (!o.visible) return;
    const own = o.userData.pageLevel as Level | undefined;
    if (own !== undefined) [level, solid] = [own, o.userData.solid === true];
    // (one not on the page's own layer is drawn by another pass, never here: utils/screenShade)
    if (drawn(o) && o.layers.mask & 1) {
      if (o.userData.overSolids) overSolids.push(o as THREE.Mesh);
      else {
        const on = overAll(o.renderOrder) ? null : level;
        let pass = by.get(on);
        if (!pass) by.set(on, (pass = { level: on, objects: [], layers: [], solid: false }));
        pass.objects.push(o);
        pass.layers.push(o.layers.mask);
        pass.solid ||= solid;
      }
    }
    for (const c of o.children) see(c, level, solid);
  };
  see(page, null, false);
  return { passes: [...by.values()].sort((a, b) => (a.level ?? Infinity) - (b.level ?? Infinity)), overSolids };
}

/**
 * The page drawn as `camera` sees it: in one go where nothing on it is on a
 * level but 0 (`levels` false), else a level at a time.
 */
export function renderPage(r: THREE.WebGLRenderer, page: THREE.Scene, camera: THREE.Camera, levels: boolean): void {
  if (!levels) return r.render(page, camera);
  const { passes, overSolids } = passesOf(page);
  if (passes.length < 2) return r.render(page, camera);
  const { background, matrixWorldAutoUpdate } = page;
  const { autoClear } = r;
  const casts = r.shadowMap.needsUpdate;
  const solids = passes.filter((p) => p.solid).length;
  const on = (p: Pass, is: boolean) => p.objects.forEach((o, i) => (o.layers.mask = is ? p.layers[i] : 0));
  for (const p of passes) on(p, false);
  let shaded: Pass | null = null;
  const sheets = overSolids.map((o) => ({ o, mask: o.layers.mask, m: o.material as THREE.Material, was: { depthTest: (o.material as THREE.Material).depthTest, depthFunc: (o.material as THREE.Material).depthFunc } }));
  try {
    passes.forEach((p, i) => {
      if (i) {
        // (over what is drawn already: nothing of it is cleared but how deep it lies)
        r.autoClear = false;
        page.background = null;
        page.matrixWorldAutoUpdate = false;
        r.clear(false, true, true);
      }
      // (the shadows: cast in the pass that draws the molecules they fall on - in each, where several do, by what each draws)
      if (r.shadowMap.enabled) r.shadowMap.needsUpdate = p.solid && (casts || solids > 1);
      for (const s of sheets) {
        s.o.layers.mask = p.solid ? s.mask : 0;
        // (only where this pass drew something deep: a molecule's hollows are not shaded on what covers it)
        Object.assign(s.m, { depthTest: true, depthFunc: THREE.GreaterDepth });
      }
      if (p.level === null && page.userData.noPaper) shaded = shadeOnNoPaper(r, page, camera, p);
      const blends = p.level === null && !page.userData.noPaper ? underInk(p.objects) : [];
      on(p, true);
      r.render(page, camera);
      on(p, false);
      for (const b of blends) Object.assign(b.m, b.was);
    });
  } finally {
    for (const p of shaded ? [...passes, shaded] : passes) on(p, true);
    for (const s of sheets) {
      s.o.layers.mask = s.mask;
      Object.assign(s.m, s.was);
    }
    page.background = background;
    page.matrixWorldAutoUpdate = matrixWorldAutoUpdate;
    r.autoClear = autoClear;
    if (casts && !solids) r.shadowMap.needsUpdate = true;
  }
}

type Blend = Pick<THREE.Material, "blending" | "blendEquation" | "blendSrc" | "blendDst" | "blendEquationAlpha" | "blendSrcAlpha" | "blendDstAlpha">;

/** As it was blended, to be put back. */
const blendOf = (m: THREE.Material): Blend => ({
  blending: m.blending, blendEquation: m.blendEquation, blendSrc: m.blendSrc, blendDst: m.blendDst,
  blendEquationAlpha: m.blendEquationAlpha, blendSrcAlpha: m.blendSrcAlpha, blendDstAlpha: m.blendDstAlpha,
});

/** What is drawn keeps how much of it there is. */
const KEPT_ALPHA = { blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } as const;
/** Laid under all that is drawn: only where there is room. */
const LAID_UNDER = { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneMinusDstAlphaFactor, blendDst: THREE.OneFactor, blendEquationAlpha: null, blendSrcAlpha: null, blendDstAlpha: null } as const;

/** What of `p` lies under the ink (`UNDER_INK`), on a page with no paper: what is drawn takes its colour as on white (`underInk`), and then it is laid under that, where there is nothing. Taken out of `p`, which goes over it. */
function shadeOnNoPaper(r: THREE.WebGLRenderer, page: THREE.Scene, camera: THREE.Camera, p: Pass): Pass | null {
  const under: Pass = { ...p, objects: [], layers: [] };
  const rest: Pass = { ...p, objects: [], layers: [] };
  p.objects.forEach((o, i) => {
    const m = (o as THREE.Mesh).material as THREE.Material | undefined;
    const to = m?.userData?.underInk ? under : rest;
    to.objects.push(o);
    to.layers.push(p.layers[i]);
  });
  if (!under.objects.length) return null;
  const cut = (is: number) => blends.forEach(({ m }) => m.userData.cut && ((m.userData.cut as Cut).value = is));
  const blends = underInk(under.objects);
  under.objects.forEach((o, i) => (o.layers.mask = under.layers[i]));
  for (const { m } of blends) Object.assign(m, KEPT_ALPHA);
  cut(0);
  r.render(page, camera);
  cut(1);
  for (const { m } of blends) Object.assign(m, LAID_UNDER);
  r.render(page, camera);
  for (const { m, was } of blends) Object.assign(m, was);
  for (const o of under.objects) o.layers.mask = 0;
  Object.assign(p, { objects: rest.objects, layers: rest.layers });
  return under;
}

/**
 * The materials among `objects` that lie under the ink (`UNDER_INK`),
 * blended to look so over it: one with a strength, the page times its
 * colour that strong - ink stays as dark, the page takes its colour - and
 * one solid, the darker of the two, so that where its parts overlap it is
 * as even as it is under. With what each was, to be put back.
 */
function underInk(objects: readonly THREE.Object3D[]): { m: THREE.Material; was: Blend }[] {
  const out = new Map<THREE.Material, Blend>();
  for (const o of objects) {
    const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    for (const x of Array.isArray(m) ? m : m ? [m] : []) {
      if (!x.userData.underInk || out.has(x)) continue;
      out.set(x, blendOf(x));
      Object.assign(
        x,
        x.transparent
          ? { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneMinusSrcAlphaFactor }
          : { blending: THREE.CustomBlending, blendEquation: THREE.MinEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor },
      );
    }
  }
  return [...out].map(([m, was]) => ({ m, was }));
}

/** What is under a pointer, as three's raycaster gives it. */
type Met = { object: THREE.Object3D; instanceId?: number; point: THREE.Vector3 };

/** Whether a hit is one: a thing met by the box round it says for itself whether the point is on it (`userData.takes`). */
const taken = (h: Met): boolean => {
  const takes = h.object.userData.takes as ((p: THREE.Vector3) => boolean) | undefined;
  return !takes || takes(h.point);
};

/** The highest level any of `hits` lies on; -Infinity where none lies on one. */
export function topLevel(hits: readonly Met[]): number {
  let top = -Infinity;
  for (const h of hits) {
    const level = levelOfObject(h.object, h.instanceId);
    if (level != null && level > top && taken(h)) top = level;
  }
  return top;
}

/**
 * What of `hits` the pointer takes, on a page with things on several
 * levels: what lies over everything first - handles, chips - then what is
 * on the highest level any lies on, as they came; what that covers takes
 * nothing.
 */
export function hitsOnTop<H extends Met>(hits: readonly H[]): H[] {
  const met = hits.filter(taken).map((h) => ({ h, level: levelOfObject(h.object, h.instanceId) }));
  const top = met.reduce((a, m) => Math.max(a, m.level ?? -Infinity), -Infinity);
  return [...met.filter((m) => m.level === null), ...met.filter((m) => m.level === top)].map((m) => m.h);
}
