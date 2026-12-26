import * as THREE from "three";
import { Suspense, useCallback, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useEditor } from "../store";
import type { Model, RecordSwap } from "../store/types";
import { layoutAtomOf, layoutBonds } from "../layoutOptions";
import { DrawnLayoutContext, useDrawnLayout } from "./drawnLayoutContext";
import { Bonds2D } from "./Bonds2D";
import JoinCaps2D from "./JoinCaps2D";
import Wedges2D from "./Wedges2D";
import Fills2D from "./Fills2D";
import { Texts2D } from "./Labels2D";
import { recordsOf, shownRecord, STACK_SWAP_MS } from "../utils/stacks";
import type { LayoutOptions } from "../../../../lib/chem/layout2d";
import { highestLevel } from "../../../../lib/doc/level";
import { atLevel } from "../pageGl/levels";
import { layoutByStructure, structureLayouts } from "../../../../lib/chem/layoutStructures";
import { becomingOf, type Becoming } from "../utils/becoming";
import { Becoming2D } from "./Becoming2D";

const easeInOutCubic = (u: number) => {
  const t = Math.min(Math.max(u, 0), 1);
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
};

/**
 * A record drawn here: the one its stack shows, ready and out of sight
 * (`rest`) - its labels set already, so that it goes at once when it is let
 * go of - or one coming into view, or going; and since when. Records
 * going out of sight as their stack is stacked again go as one, as they
 * stood (`as`), fading where they are (`still`). Of two that become one
 * another atom for atom, neither is drawn on the way: what is, is the way
 * between them (`way`).
 */
type Going = { stack: number; record: number; atoms: number[]; mode: "rest" | "in" | "out"; start: number; as?: Model; still?: true; way?: Way };

/**
 * A record becoming the next, atom for atom (utils/becoming): since when; whether its letters are all set - until then the one let go
 * of is drawn, as it stood; and when it was left on the way, for a third record, if it was: it fades from there, as it then was.
 */
type Way = { stack: number; becoming: Becoming; start: number; ready: boolean; left?: number };

/** How the record of `from` (its atoms, by id) becomes that of `to`, drawn as the page is; none, where they share too little. */
function wayOf(model: Model, stack: number, from: readonly number[], to: readonly number[], start: number, opts: LayoutOptions, laidAt: number): Way | undefined {
  const part = (its: ReadonlySet<number>): Model => ({ atoms: model.atoms.filter((a) => its.has(a.id)), bonds: model.bonds.filter((b) => its.has(b.a) && its.has(b.b)) });
  const [a, b] = [part(new Set(from)), part(new Set(to))];
  if (!a.atoms.length || !b.atoms.length) return undefined;
  const becoming = becomingOf(a, b, opts, laidAt);
  return becoming.of ? { stack, becoming, start, ready: false } : undefined;
}

/**
 * Stacks of drawings going over from one record to the next (utils/stacks,
 * EditorState `recordSwaps`): atom for atom where the two share a core
 * (`wayOf`), else the one let go of fading where it stands as
 * the next comes in where it will stand, neither growing nor shrinking -
 * each drawn here, in the drawing's style, apart from the drawing, which
 * draws the next once it is there. Gone through quickly, a stack draws the last two it let go of
 * as they go, no more; one let go of before it had all come into view goes
 * from as far as it had come.
 */
export default function StackSwap2D() {
  const swaps = useEditor((s) => s.recordSwaps);
  const full = useEditor((s) => s.fullModel);
  const shown = useEditor((s) => s.recordsShown);
  const { opts, laidAt } = useDrawnLayout();
  const ways = useRef(new Map<string, Way>());
  const going = useRef(new Map<string, Going>());
  const seen = useRef<Record<number, RecordSwap>>({});
  const now = performance.now();
  const list = going.current;
  const keyOf = (stack: number, record: number) => `${stack}-${record}`;
  // (gone, or there: done with)
  for (const [key, g] of list) {
    if (now - g.start < STACK_SWAP_MS) continue;
    if (g.mode === "out") list.delete(key);
    else if (g.mode === "in") list.set(key, { ...g, mode: "rest", way: undefined });
  }
  for (const [key, w] of ways.current) if (now - (w.left ?? w.start) >= STACK_SWAP_MS) ways.current.delete(key);
  // a stack going over: the one let go of going - from as far as it had come - and the next coming
  if (seen.current !== swaps) {
    const was = seen.current;
    seen.current = swaps;
    for (const [key, swap] of Object.entries(swaps)) {
      const stack = Number(key);
      if (was[stack] === swap) continue;
      const before = [...list.values()].find((g) => g.stack === stack && g.mode !== "out");
      const record = full.atoms.find((a) => a.id === swap.to[0])?.stack?.record;
      // (the one let go of becoming the next, atom for atom, where they share a core - but not from the middle of its own
      //  coming, as where steps come faster than one can be followed: from there both fade)
      const way = before && before.mode === "rest" && record != null && !swap.gone?.atoms.length ? wayOf(full, stack, before.atoms, swap.to, swap.start, opts, laidAt) : undefined;
      if (way) ways.current.set(`${stack}-${swap.start}`, way);
      for (const w of ways.current.values()) if (w.stack === stack && w !== way) w.left ??= now;
      if (before) {
        const came = before.mode === "in" ? Math.min(1, (now - before.start) / STACK_SWAP_MS) : 1;
        // (one that was on its way there atom for atom was not drawn itself: the way there fades)
        if (before.way && before.mode === "in") list.delete(keyOf(stack, before.record));
        else list.set(keyOf(stack, before.record), way ? { ...before, mode: "out", start: swap.start, way, still: true } : { ...before, mode: "out", start: now - (1 - came) * STACK_SWAP_MS, still: true, way: undefined });
      }
      const outs = [...list.entries()].filter(([, g]) => g.stack === stack && g.mode === "out");
      for (const [k] of outs.slice(0, -2)) list.delete(k);
      if (record != null) list.set(keyOf(stack, record), { stack, record, atoms: swap.to, mode: "in", start: swap.start, ...(way ? { way } : {}) });
      // (stacked again: the others fading where they stood, all as one)
      if (swap.gone?.atoms.length) list.set(`${stack}-gone-${swap.start}`, { stack, record: -1, atoms: swap.from, mode: "out", start: swap.start, as: swap.gone, still: true });
    }
  }
  // each stack's record shown, ready to go; none for one no longer shown
  const showing = new Map<number, number>();
  for (const a of full.atoms) if (a.stack && !a.stack.spread && !showing.has(a.stack.id)) showing.set(a.stack.id, shownRecord(full, a.stack.id, shown) ?? a.stack.record);
  for (const [key, g] of list) if (g.mode === "rest" && showing.get(g.stack) !== g.record) list.delete(key);
  for (const [stack, record] of showing) {
    const key = keyOf(stack, record);
    const records = recordsOf(full, stack);
    const atoms = records.find((r) => r.record === record)?.atoms;
    const g = list.get(key);
    if (!atoms || records.length < 2) {
      if (g?.mode === "rest") list.delete(key);
    } else if (!g) list.set(key, { stack, record, atoms, mode: "rest", start: 0 });
    // (as it is now: drawn onto, it goes with what was drawn on it)
    else if (g.mode !== "out" && (g.atoms.length !== atoms.length || g.atoms.some((id, i) => id !== atoms[i]))) list.set(key, { ...g, atoms });
  }
  return (
    <>
      {[...list.entries()].map(([key, g]) => (
        <RecordGoing key={key} going={g} model={g.as ?? full} />
      ))}
      {[...ways.current.entries()].map(([key, w]) => (
        <group key={key} userData={atLevel(highestLevel(full.atoms.filter((a) => a.stack?.id === w.stack)))}>
          <OnTheWay way={w} />
        </group>
      ))}
    </>
  );
}

/** One record becoming the next, from the moment its letters are set. */
function OnTheWay({ way }: { way: Way }) {
  const invalidate = useThree((s) => s.invalidate);
  const group = useRef<THREE.Group>(null!);
  const [, frame] = useState(0);
  const ready = useCallback(() => {
    way.ready = true;
    invalidate();
  }, [way, invalidate]);
  const now = performance.now();
  const t = Math.min(1, ((way.left ?? now) - way.start) / STACK_SWAP_MS);
  const much = way.left == null ? 1 : 1 - easeInOutCubic((now - way.left) / STACK_SWAP_MS);
  useFrame(() => {
    group.current.visible = way.ready;
    if (t < 1 || much < 1) {
      invalidate();
      frame((k) => k + 1);
    }
  });
  return (
    <group ref={group} position={[0, 0, 0.02]} visible={false}>
      <Becoming2D way={way.becoming} t={t} u={easeInOutCubic(t)} much={much} ready={ready} />
    </group>
  );
}

/** One record as it goes or comes, or ready to: drawn in a layout of its own, about its middle. */
function RecordGoing({ going, model }: { going: Going; model: Model }) {
  const { opts, laidAt } = useDrawnLayout();
  const invalidate = useThree((s) => s.invalidate);
  // (as it is - and once it goes, as it was as it began to go: what it is drawn from all the way)
  const kept = useRef<Model | null>(null);
  if (going.mode !== "out" || !kept.current) {
    const ids = new Set(going.atoms);
    const atoms = model.atoms.filter((a) => ids.has(a.id));
    const bonds = model.bonds.filter((b) => ids.has(b.a) && ids.has(b.b));
    const was = kept.current;
    const same = <T,>(p: readonly T[], q: readonly T[]) => p.length === q.length && p.every((x, i) => x === q[i]);
    if (!was || !same(atoms, was.atoms) || !same(bonds, was.bonds)) kept.current = { atoms, bonds };
  }
  const part = kept.current!;
  const value = useMemo(() => {
    const drawn = part.atoms.map((a) => layoutAtomOf(a));
    const index = new Map(drawn.map((a, i) => [a.id, i]));
    const laid = layoutBonds(part.bonds, index);
    // (at the zoom the drawing is laid out at, as it is)
    return { atoms: drawn, bonds: laid, opts, layout: layoutByStructure(drawn, laid, opts, laidAt, structureLayouts()), laidAt };
  }, [part, opts, laidAt]);
  const middle = useMemo(() => {
    const xs = value.atoms.map((a) => a.x);
    const ys = value.atoms.map((a) => a.y);
    return xs.length ? { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 } : { x: 0, y: 0 };
  }, [value]);
  const outer = useRef<THREE.Group>(null!);
  const inner = useRef<THREE.Group>(null!);
  useFrame(() => {
    const t = going.mode === "rest" ? 1 : Math.min(1, (performance.now() - going.start) / STACK_SWAP_MS);
    const u = easeInOutCubic(t);
    // (never larger or smaller: where it stands, fading)
    const scale = 1;
    // (becoming the next atom for atom: as it was until the way there is drawn, and then not at all - the next, once it is there)
    const seenBy = going.mode === "rest" ? 0 : going.way ? (going.mode === "out" ? (going.way.ready ? 0 : 1) : t < 1 ? 0 : 1) : going.mode === "out" ? 1 - u : u;
    outer.current.position.set(middle.x, middle.y, going.mode === "out" ? 0.02 : 0.01);
    outer.current.scale.setScalar(scale);
    inner.current.position.set(-middle.x, -middle.y, 0);
    outer.current.visible = seenBy > 1e-3;
    if (!outer.current.visible) return;
    inner.current.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (m && !Array.isArray(m)) {
        if (!m.transparent) {
          m.transparent = true;
          m.needsUpdate = true;
        }
        m.opacity = seenBy;
      }
      if ("fillOpacity" in o) {
        const text = o as unknown as { fillOpacity: number; outlineWidth?: number | string; outlineOpacity?: number };
        text.fillOpacity = seenBy;
        if (text.outlineWidth) text.outlineOpacity = seenBy;
      }
    });
    if (t < 1) invalidate();
  });
  return (
    <group ref={outer} visible={false} userData={atLevel(highestLevel(part.atoms))}>
      <group ref={inner}>
        <DrawnLayoutContext.Provider value={value}>
          <Fills2D />
          <Bonds2D />
          <JoinCaps2D />
          <Wedges2D />
          <Suspense fallback={null}>
            <Texts2D texts={value.layout.texts} moved fade={false} />
          </Suspense>
        </DrawnLayoutContext.Provider>
      </group>
    </group>
  );
}
