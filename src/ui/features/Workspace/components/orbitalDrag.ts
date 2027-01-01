import type { EditorStore } from "../store";
import { FREE_MS } from "../constants";
import { onBond, orbitalCatches, pointed, turnable } from "../../../../lib/chem/orbitals";
import { sameRef } from "../../../../lib/chem/reference";
import { isFree } from "../../../../lib/chem/relation";
import { guideMove, holdsGuidesOff, type Held } from "../utils/guiding";
import { orbitalCatch, orbitalSizeSnapped, orbitalTurnStops } from "../utils/orbitalCatch";
import { orbitalPageOf, wayOf, type OrbitalDrawn, type OrbitalPut } from "../utils/orbitals";
import { turnSnapped } from "../utils/selection";
import { JOIN_REACH } from "../utils/stroke";
import { hostOf } from "../../../../lib/page/host";

type Pt = { x: number; y: number };

/** The orbitals a drag has in hand: whether they have let go of the steps they are turned and sized by, and whether Escape has let them go. */
export type InHand = { ids: ReadonlySet<number>; free: boolean; dropped: boolean };

/**
 * A drag of the orbital `d` from the press `from` (docs/EDITOR-2D.md, *Orbital lobes*), all of it one step, which Escape takes back:
 * - by its handle (`grip`), turned about its middle as far as the pointer goes round it, and as long as the pointer is far - with every
 *   orbital selected with it;
 * - by a lobe, one that points the way it is put on an atom is turned so too; pulled out past its tip by more than a bond's reach, it
 *   comes off its atom and is carried, as one free on the page is from the first, and one that points no way of its own;
 * - carried, it goes where the pointer does, lined up with what is near, and catches on an atom or a bond it can be on, laid there as
 *   Meno lays it - on the one it was on, as it lay - till it is carried out of reach again. The key that holds the guides off (Alt, ⌘)
 *   holds the catching off too.
 * A turn and a size go by their stops, and freely after a pause (utils/orbitalCatch). `hand` hears what it has in hand, and null as it
 * ends. What it gives is told the pointer's moves from the first on.
 */
export function orbitalDrag(store: EditorStore, toPage: (cx: number, cy: number) => Pt, d: OrbitalDrawn, from: Pt, grip: boolean, hand: (h: InHand, over: boolean) => void): (m: PointerEvent) => void {
  const host = hostOf(store);
  const st = store.getState();
  const page = orbitalPageOf(st.model);
  const { orbital } = d;
  const id = orbital.id;
  const was = st.relations;
  const together = st.selPushes.has(id) ? was.filter((r) => r.kind === "orbital" && st.selPushes.has(r.id)) : [orbital];
  const shapes = new Map(together.map((r) => [r.id, r.shape!]));
  const own = orbital.shape!;
  const form = own.form!;
  const turns = turnable(form, isFree(orbital));
  const alone = together.length === 1;
  const gesture = `drag-${performance.now()}`;
  const held: InHand = { ids: new Set(shapes.keys()), free: false, dropped: false };
  hand(held, false);

  // --- turned and sized -----------------------------------------------------
  const first = d.lobes[0];
  const far = (p: Pt) => Math.hypot(p.x - d.about.x, p.y - d.about.y);
  const tipFar = far(first.tip);
  // (a label's room before the lobe begins is not of its size)
  const base = pointed(form) ? Math.max(0, far(first.curve[6])) : 0;
  const off = grip ? tipFar - far(from) : 0;
  const stops = orbitalTurnStops(orbital, was, page, held.ids);
  const { sizes } = orbitalCatches(
    orbital,
    was.filter((r) => r.id === id || !held.ids.has(r.id)),
    page,
  );
  let angle = Math.atan2(from.y - d.about.y, from.x - d.about.x);
  let gone = 0;
  let by = 0;
  const turn = (p: Pt) => {
    const a = Math.atan2(p.y - d.about.y, p.x - d.about.x);
    gone += Math.atan2(Math.sin(a - angle), Math.cos(a - angle));
    angle = a;
    by = turns ? turnSnapped(gone, held.free, stops.from, stops.upright) : 0;
    const size = own.size ?? 1;
    const times = grip ? orbitalSizeSnapped(size * (Math.max(far(p) + off - base, 0) / Math.max(tipFar - base, 1e-9)), sizes, held.free) / size : 1;
    store.getState().updateOrbitals(
      [...shapes.keys()],
      (r) => {
        const w = shapes.get(r.id)!;
        return { ...(w.way != null ? { way: w.way + (by * 180) / Math.PI } : {}), ...(grip ? { size: (w.size ?? 1) * times } : {}) };
      },
      gesture,
    );
  };

  // --- carried ----------------------------------------------------------------
  /** Carried: where on it the pointer has it, from its middle, and the way it points off an atom; null, turned and sized. */
  let carried: { grab: Pt; way: number } | null = !grip && alone && (isFree(orbital) || !turns) ? { grab: { x: from.x - d.about.x, y: from.y - d.about.y }, way: wayOf(st.model, orbital) } : null;
  // (lined up, and kept to one axis by Shift, from where it was as the drag began - or as it first came off what it was on: utils/guiding)
  let home: { p: Pt; at: Pt } | null = isFree(orbital) ? { p: from, at: orbital.at } : null;
  let guide: ReturnType<typeof guideMove> | null = null;
  const unguided = () => {
    guide?.end();
    guide = null;
  };
  const put = (to: OrbitalPut) => store.getState().placeOrbital(id, to, gesture, was);
  const carry = (m: { clientX: number; clientY: number }, p: Pt, keys: Held) => {
    const { grab, way } = carried!;
    const at = { x: p.x - grab.x, y: p.y - grab.y };
    const on = holdsGuidesOff(keys) ? null : orbitalCatch(store.getState().model, form, at);
    if (on) {
      unguided();
      const e = orbital.ends[0];
      put(e && sameRef(e, on) ? { on, ...(own.way != null ? { way: own.way } : {}), swapped: !!own.swapped } : { on });
      return;
    }
    home ??= { p, at };
    if (!guide) {
      put({ at: home.at, way });
      guide = guideMove(store, toPage, { x: m.clientX, y: m.clientY }, { orbital: id });
    }
    const go = guide.step(p.x - home.p.x, p.y - home.p.y, keys);
    put({ at: { x: home.at.x + go.x, y: home.at.y + go.y }, way });
  };

  // --- as the pointer goes ----------------------------------------------------
  let last: PointerEvent | null = null;
  let pause: ReturnType<typeof setTimeout> | null = null;
  const apply = (keys: Held) => {
    const p = toPage(last!.clientX, last!.clientY);
    if (!carried && !grip && alone && !onBond(form) && far(p) > tipFar + JOIN_REACH * d.bond) {
      // (off its atom, the point it was pressed at under the pointer, turned as far as it was)
      const [c, s] = [Math.cos(by), Math.sin(by)];
      const g = { x: from.x - d.about.x, y: from.y - d.about.y };
      carried = { grab: { x: g.x * c - g.y * s, y: g.x * s + g.y * c }, way: (own.way ?? 0) + (by * 180) / Math.PI };
    }
    if (carried) carry(last!, p, keys);
    else turn(p);
  };
  const onMove = (m: PointerEvent) => {
    last = m;
    apply(m);
    // (a pause lets go of the steps, as a bond's does)
    if (pause != null) clearTimeout(pause);
    pause = carried
      ? null
      : setTimeout(() => {
          held.free = true;
          apply(m);
        }, FREE_MS);
  };
  const quit = () => {
    if (pause != null) clearTimeout(pause);
    unguided();
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", quit, true);
    host.removeEventListener("keydown", onKey, true);
    host.removeEventListener("keyup", onKey, true);
    hand(held, true);
  };
  const onKey = (k: KeyboardEvent) => {
    // (Shift, and the guides held off, from the moment they are pressed or let go, the pointer still or not)
    if (k.key !== "Escape") return void (carried && last && apply(k));
    if (k.type !== "keydown") return;
    k.preventDefault();
    k.stopPropagation();
    held.dropped = true;
    quit();
    store.getState().dropOrbitalChange(gesture);
  };
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", quit, true);
  host.addEventListener("keydown", onKey, true);
  host.addEventListener("keyup", onKey, true);
  return onMove;
}
