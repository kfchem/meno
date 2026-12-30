import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act, useLayoutEffect } from "react";
import { _roots, advance, createRoot, extend } from "@react-three/fiber";
import { EditorProvider, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import { DrawnLayoutProvider } from "./DrawnLayout";
import { useDrawnLayout, type DrawnLayout } from "./drawnLayoutContext";
import MovePreview2D from "./MovePreview2D";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { STYLE_PRESETS } from "../../../../lib/chem/style";
import type { Drawn } from "../store/types";
import { measured } from "../../../../testing/timeouts";

// A label in a chain - CMe2 - is one row or two, by where the bonds beside it lie (lib/chem/layout2d `offTheBonds`). While an atom beside it
// eases to its place each frame is laid out as it is, and between the two ways there may be places where a third is the clear one: the label
// changes once on its way all the same, from as it was to as it is at the end. Told frame by frame, by the real provider.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

/** A renderer that draws nothing, but tells each time it is asked to draw a frame. */
function counted(onFrame: () => void): object {
  const none = () => undefined;
  const handler: ProxyHandler<object> = {
    get(target, key) {
      if (key === "then" || typeof key === "symbol") return undefined;
      if (key in target) return (target as Record<string, unknown>)[key];
      return new Proxy(none, handler);
    },
    apply: () => undefined,
  };
  const domElement = { style: {}, dataset: {}, addEventListener: none, removeEventListener: none, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) };
  return new Proxy({ render: onFrame, getPixelRatio: () => 1, domElement, xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none } }, handler);
}

const mounted: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  vi.restoreAllMocks();
});

/** A zigzag of six, made up: its fourth atom, in a valley, a label. */
const chain = (el: string): Drawn =>
  ({
    atoms: [0, 1, 2, 3, 4, 5].map((i) => ({ id: i + 1, x: i * L * Math.cos(Math.PI / 6), y: i % 2 ? 0 : L / 2, r: 0.9, el: i === 3 ? el : "C" })),
    bonds: [0, 1, 2, 3, 4].map((i) => ({ id: i + 1, a: i + 1, b: i + 2, order: 1 })),
    arrows: [],
    pluses: [],
  }) as unknown as Drawn;

/** A page with that chain in the style `preset`, the atom on the label's right `deg` degrees round it where given; how its label was set in each frame drawn. */
async function page(el: string, preset: string, deg?: number) {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  await act(async () => {
    doc.edit("a style", (d) => ({ ...d, style: { preset, changes: {} } as never }));
    store.getState().pasteModel(chain(el));
  });
  const ids = doc.getState().model.atoms.map((a) => a.id);
  /** The atom beside the label, on its right, put `deg` degrees round it. */
  const put = (deg: number) =>
    act(async () =>
      void doc.edit("a move", (d) => {
        const at = d.model.atoms.find((a) => a.id === ids[3])!;
        const to = { x: at.x + L * Math.cos((deg * Math.PI) / 180), y: at.y + L * Math.sin((deg * Math.PI) / 180) };
        return { ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (a.id === ids[4] ? { ...a, ...to } : a)) } };
      }),
    );
  if (deg != null) await put(deg);
  let latest: DrawnLayout | null = null;
  function Seen() {
    const drawn = useDrawnLayout();
    useLayoutEffect(() => void (latest = drawn));
    return null;
  }
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  const frames: string[] = [];
  const formNow = () => {
    const i = latest!.atoms.findIndex((a) => a.id === ids[3]);
    return latest!.layout.texts.find((t) => t.atom === i)?.stack ?? "row";
  };
  await act(async () => {
    await root.configure({ gl: counted(() => frames.push(formNow())) as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutProvider>
          <Seen />
          <MovePreview2D />
        </DrawnLayoutProvider>
      </EditorProvider>,
    );
  });
  mounted.push(() => act(async () => void root.unmount()));
  const state = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): never } }>).get(canvas)!.store.getState();
  let t = 0;
  const frame = async (n = 1) => {
    for (let i = 0; i < n; i++) {
      t += 1 / 60;
      await act(async () => void advance(t, true, state));
    }
  };
  await frame(30);
  frames.length = 0;
  /** The atom beside the label dragged by a pointer that goes `by` over `steps` frames, then rests: how the label was set in each frame, and for which place. */
  const dragged = async (by: { x: number; y: number }, steps: number) => {
    const st = () => store.getState();
    const at = st().model.atoms.find((a) => a.id === ids[4])!;
    const seen: { form: string; to: string }[] = [];
    await act(async () => st().beginMoveDrag(ids[4], { x: at.x, y: at.y }));
    for (let i = 1; i <= steps + 30; i++) {
      const k = Math.min(1, i / steps);
      await act(async () => st().updateMovePointer(at.x + by.x * k, at.y + by.y * k));
      await frame();
      const to = st().moveDrag.to;
      seen.push({ form: formNow(), to: to ? `${to.x.toFixed(3)} ${to.y.toFixed(3)}` : "" });
    }
    return seen;
  };
  return { frame, frames, put, formNow, dragged };
}

/** What was drawn, each way once for as long as it stayed. */
const ways = (frames: readonly string[]) => frames.filter((f, i) => f !== frames[i - 1]);

describe("a label in a chain as the atom beside it eases to its place", () => {
  // (from up at its right, a valley, to down there, a peak, and on to where its row is clear)
  const FROM = [60, 30, 0];
  const TO = [-30, -45, -60, -75, -90, -120];

  it.each(STYLE_PRESETS.map((p) => p.id))("changes once at the most in %s, to what it is at rest there", async (preset) => {
    let changed = 0;
    for (const el of ["CMe2", "NBoc"]) {
      const w = await page(el, preset);
      for (const from of FROM)
        for (const to of TO) {
          await w.put(from);
          await w.frame(30);
          w.frames.length = 0;
          await w.put(to);
          await w.frame(30);
          // (at rest as it is where it was never on its way)
          const there = await page(el, preset, to);
          const drawn = ways(w.frames);
          expect(drawn.length, `${el} from ${from} to ${to}: ${drawn.join(", ")}`).toBeLessThanOrEqual(2);
          expect(w.formNow(), `${el} at ${to}`).toBe(there.formNow());
          changed += drawn.length - 1;
        }
    }
    expect(changed).toBeGreaterThan(8);
  }, measured(3_200));

  it("stays as it is while the bonds beside it have it so, and is never drawn a third way: CMe2 from under to a row, with no line over it between", async () => {
    const w = await page("CMe2", "meno");
    await w.put(-90);
    await w.frame(30);
    expect(ways(w.frames)).toEqual(["below", "row"]);
    // (two frames as it was, till the bond comes near its second line)
    expect(w.frames.filter((f) => f === "below").length).toBeGreaterThanOrEqual(2);
  });

  it("changes once where the place is given again at every step, as a drag gives it", async () => {
    const w = await page("CMe2", "rsc");
    for (let i = 0; i < 8; i++) {
      await w.put(-60);
      await w.frame();
    }
    await w.frame(30);
    expect(ways(w.frames)).toEqual(["below", "above"]);
  });

  it("changes once for each place the dragged atom snaps to, going past places with a third way between: under, a row for a frame, under again, over", async () => {
    let changed = 0;
    for (const { id } of STYLE_PRESETS)
      for (const steps of [20, 60]) {
        const w = await page("CMe2", id);
        const seen = await w.dragged({ x: 0, y: -2.5 * L }, steps);
        for (const to of new Set(seen.map((s) => s.to))) {
          const i = seen.findIndex((s) => s.to === to);
          // (as it was set the frame before, and in each it is on its way there)
          const drawn = ways(["below", ...seen.map((s) => s.form)].slice(i, i + 1 + seen.filter((s) => s.to === to).length));
          expect(drawn.length, `${id}, ${steps} frames: ${drawn.join(", ")}`).toBeLessThanOrEqual(2);
          changed += drawn.length - 1;
        }
        expect(ways(seen.map((s) => s.form)).slice(0, 2), id).toEqual(["below", "above"]);
      }
    expect(changed).toBeGreaterThanOrEqual(10);
  }, measured(1_750));

  it("stays one row all the way where its atom has an H of its own: CHPh, whatever the bonds beside it", async () => {
    for (const { id } of STYLE_PRESETS) {
      const w = await page("CHPh", id);
      for (const to of [-90, 60, -30, 0]) {
        await w.put(to);
        await w.frame(30);
      }
      expect(ways(w.frames), id).toEqual(["row"]);
    }
  });
});
