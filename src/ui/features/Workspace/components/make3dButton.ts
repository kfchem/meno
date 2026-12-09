/**
 * The round 3D button of a selection (Make3dButton2D, docs/EDITOR-2D.md,
 * *What is done to a selection*): whether it is shown, and where. It is
 * shown while the selection is structures selected whole - every structure
 * it touches has all of its atoms selected, one structure or several - and
 * the menu's *3D structure* would make something of them; a selection that
 * holds a part of a structure has none, as it has no port. It stands where
 * a level line through the selection's turn handle meets an upright line
 * through the selection's port (the workflow's, on its right edge): worked
 * out by the very functions those two are placed by, so that it is level
 * with the one and over the other. Pure, but for where each canvas's
 * button is now (`setMake3dButtonHit`).
 */
import type { Style3D } from "../../../../lib/chem/style3d";
import { magnifiedOfAtom } from "../../../../lib/chem/magnified2d";
import { drawnBox } from "../../../../utils/importers";
import { structuresMade } from "../chem/make3d";
import type { Model, Molecule3D, PictureItem, Turn3D } from "../store/types";
import type { Frame } from "../workflow/entries";
import { selectionFrame } from "../workflow/selectionSet";
import { handleOf, selectionExtent } from "./selectionExtent";
import { SPRING_POP, TAU, follow, sprung } from "../../../theme/motion";

/** The button's radius, in page pixels: it grows and shrinks with the page. */
export const MAKE3D_BUTTON_PX = 12;

/** What else is selected, and how it is shown, that the handle's and the port's places take in. */
export type Make3dAround = {
  molecules: readonly Molecule3D[];
  sel3d: ReadonlySet<number>;
  style: Style3D;
  turns: Record<number, Turn3D>;
  frames: Record<number, number>;
  pictures?: readonly PictureItem[];
  /** Where each labelled atom's label reaches as the page draws it (workflow/selectionSet `labelReach`). */
  labels?: ReadonlyMap<number, Frame>;
  /** A camera in perspective's height over the page, as the handle takes it. */
  eyeHeight?: number;
};

/**
 * Where the button's middle stands, and the top edge of the highest
 * structure shown magnified among what it would make (whose mark stands on
 * that edge: `markTop`, null with none) - or null where the atoms are not
 * structures selected whole (a part of any structure among them), or where
 * a 3D structure of them would make nothing (a bare atom alone, no atom of
 * the drawing). Whole or not is the port's own test (`selectionFrame`
 * takes no frame round a part of a structure), so that the button and the
 * port never disagree on it. Across: the selection's port
 * (`selectionFrame`'s right edge, as Workflow2D puts it); up: its turn
 * handle (`selectionExtent`, `handleOf`, as Selection2D puts it).
 */
export function make3dButtonAt(model: Model, atoms: Iterable<number>, around: Make3dAround): { x: number; y: number; markTop: number | null; handle: { x: number; y: number }; port: { x: number; y: number }; box?: { x0: number; x1: number; y0: number; y1: number } } | null {
  const selected = new Set(atoms);
  const made = structuresMade(model, selected);
  if (!made.length) return null;
  // (a part of a structure among them: no frame, no port - and no button)
  const frame = selectionFrame(model, selected, around.molecules, around.sel3d, around.style, around.turns, around.frames, around.labels);
  if (!frame) return null;
  const extent = selectionExtent(model, selected, around.molecules, around.sel3d, around.turns, around.frames, around.style, around.eyeHeight, around.pictures);
  if (!extent) return null;
  const handle = handleOf(extent);
  let markTop: number | null = null;
  for (const part of made) {
    if (!part.atoms.some((a) => magnifiedOfAtom(a) !== 1)) continue;
    const top = drawnBox(part).maxY;
    markTop = markTop == null ? top : Math.max(markTop, top);
  }
  return { x: frame.x1, y: handle.y, markTop, handle, port: { x: frame.x1, y: (frame.y0 + frame.y1) / 2 }, box: extent.box };
}

/** How tall a magnification mark stands over its structure's top edge, in screen pixels: its line, 18, and its hairline above and below (MagnifiedMark). */
export const MARK_HIGH_PX = 20;

/**
 * Where the button's middle stands up, at `zoom` (screen pixels a page unit):
 * level with the handle, or - where that would bring it onto a magnification
 * mark - just clear above the mark, its foot a screen pixel over the mark's
 * top. `radius`: the button's, in page units, as it is drawn now.
 */
export function make3dButtonHigh(at: { y: number; markTop: number | null }, radius: number, zoom: number): number {
  if (at.markTop == null) return at.y;
  const markFoot = at.markTop;
  const markHead = at.markTop + MARK_HIGH_PX / Math.max(zoom, 1e-9);
  // (clear of it already: wholly above its head, or wholly below its foot)
  if (at.y - radius > markHead || at.y + radius < markFoot) return at.y;
  return markHead + 1 / Math.max(zoom, 1e-9) + radius;
}

/** Where a canvas's 3D button is, and how far round it a press takes it, in page units - none where it is not shown. */
export type Make3dButtonHit = { x: number; y: number; reach: number } | null;
const hits = new WeakMap<object, Make3dButtonHit>();

/** Where `store`'s canvas's 3D button is now (Make3dButton2D). */
export function setMake3dButtonHit(store: object, hit: Make3dButtonHit): void {
  hits.set(store, hit);
}

/** Whether `p` (on the page) lies on `store`'s canvas's 3D button: a press there is the button's, and nothing of the drawing under it is pointed at. */
export function onMake3dButton(store: object, p: { x: number; y: number }): boolean {
  const h = hits.get(store);
  return !!h && Math.hypot(p.x - h.x, p.y - h.y) <= h.reach;
}

/** How large the button has grown, as a share of its size, and how fast it is growing. */
export type Grown = { scale: number; velocity: number };
/** How large it is as it begins to come into view, and when it has gone. */
export const GROWN_FROM = 0.6;

/**
 * How large the button has grown `dt` seconds on (`grown` as it was), as it
 * comes into view (`coming`) or goes: coming, on a spring towards its size
 * (`SPRING_POP`) - a small swell past it that settles - or, where the system
 * asks for less motion (`still`), eased there with no swell; going, eased
 * back towards `GROWN_FROM` with no swell, its speed forgotten, so that
 * coming again it starts from where it is, at rest. The same object where
 * it has settled.
 */
export function make3dGrown(grown: Grown, coming: boolean, dt: number, still: boolean): Grown {
  const to = coming ? 1 : GROWN_FROM;
  if (grown.scale === to && grown.velocity === 0) return grown;
  if (!coming || still) {
    const scale = follow(grown.scale, to, dt, TAU.base);
    return { scale: Math.abs(scale - to) < 1e-3 ? to : scale, velocity: 0 };
  }
  const next = sprung(grown.scale, grown.velocity, 1, dt, SPRING_POP);
  if (Math.abs(next.value - 1) < 1e-4 && Math.abs(next.velocity) < 1e-3) return { scale: 1, velocity: 0 };
  return { scale: next.value, velocity: next.velocity };
}
