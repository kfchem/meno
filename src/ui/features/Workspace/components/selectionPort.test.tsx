import { afterEach, expect, it, vi } from "vitest";
import { Suspense } from "react";
import { STYLE_3D } from "../../../../lib/chem/style3d";
import type { HitHandlers } from "../pageGl/PageHits";
import type { Region } from "../pageGl/hits";
import type { Ring, Shape } from "../pageGl/shapes";
import { PX } from "../workflow/look";
import { selectionFrame } from "../workflow/selectionSet";
import { DrawnLayoutProvider } from "./DrawnLayout";
import { mountedOn } from "./pageMounted.fixture";
import SelectionPort2D, { PORTS_ORDER } from "./SelectionPort2D";

// The port on a selection's right edge, on a page with no workflow: where it stands, how it looks, and what a press on it does
// (docs/WORKFLOWS.md, *Sets*). What draws a workflow is not mounted here.

type Layer = { shapes: readonly Shape[]; regions: readonly Region[]; on: HitHandlers; order: number };
const drawn = vi.hoisted(() => ({ now: null as unknown }));
vi.mock("../pageGl/PageLayer", () => ({ default: (props: unknown) => ((drawn.now = props), null) }));

afterEach(() => vi.unstubAllGlobals());

/** The port on a page holding a water and an ammonia, and what is heard on its window. */
async function page() {
  const heard = new Map<string, ((e: unknown) => void)[]>();
  const p = await mountedOn(() => (
    <DrawnLayoutProvider>
      <Suspense fallback={null}>
        <SelectionPort2D />
      </Suspense>
    </DrawnLayoutProvider>
  ));
  vi.stubGlobal("window", {
    ...window,
    addEventListener: (k: string, f: (e: unknown) => void) => void heard.set(k, [...(heard.get(k) ?? []), f]),
    removeEventListener: (k: string, f: (e: unknown) => void) => void heard.set(k, (heard.get(k) ?? []).filter((x) => x !== f)),
  });
  Object.assign(document.documentElement, { dataset: {} });
  // (the canvas alone, whatever point is asked for)
  Object.assign(document, { elementFromPoint: () => Object.assign(p.three.gl.domElement, { closest: () => null }) });
  await p.does(() => {
    p.store.getState().addAtom(0, 0, "O");
    p.store.getState().addAtom(20, 0, "N");
  });
  const st = () => p.store.getState();
  const event = (x: number, y: number) => ({ button: 0, clientX: x, clientY: y, stopPropagation: () => undefined, preventDefault: () => undefined });
  return {
    ...p,
    st,
    layer: () => drawn.now as Layer,
    ring: () => (drawn.now as Layer).shapes[0] as Ring | undefined,
    choose: (ids: number[]) => p.does(() => st().setSel({ atoms: new Set(ids), bonds: new Set() })),
    press: (x = 400, y = 300) => p.does(() => (drawn.now as Layer).on.down!("port:selection", "port", { event: event(x, y) } as never)),
    say: (k: string, x: number, y: number) => p.does(() => (heard.get(k) ?? []).forEach((f) => f(event(x, y)))),
    listening: () => [...heard.values()].flat().length,
  };
}

it("stands half-way down the right edge of the frame a set would take, over the chips, and takes the pointer there; nothing selected, none", async () => {
  const p = await page();
  expect(p.layer().shapes).toEqual([]);
  const id = p.st().model.atoms[0].id;
  await p.choose([id]);
  const ring = p.ring()!;
  const f = selectionFrame(p.st().model, new Set([id]), [], new Set(), STYLE_3D, {}, {})!;
  expect(ring).toMatchObject({ kind: "ring", key: "port:selection", z: 5 });
  // (round its label as drawn, which may reach further than the frame of its atoms alone)
  expect(ring.x).toBeGreaterThanOrEqual(f.x1);
  expect(ring.x - f.x1).toBeLessThan(20 * PX);
  expect(ring.y).toBeGreaterThan(f.y0);
  expect(ring.y).toBeLessThan(f.y1);
  expect(p.layer().regions).toMatchObject([{ key: "port:selection", part: "port", circle: { x: ring.x, y: ring.y }, cursor: "crosshair" }]);
  expect(p.layer().order).toBe(PORTS_ORDER);
  await p.unmount();
});

it("pressed, makes the selection a set and draws a wire out of it, to where it is let go: Quick Add there, on empty space", async () => {
  const p = await page();
  const id = p.st().model.atoms[0].id;
  await p.choose([id]);
  const at = p.ring()!;
  await p.press();
  const [set] = p.st().sets;
  expect(p.st().sets).toHaveLength(1);
  // (where it stood: on that set's right edge, half-way down)
  expect([set.x1, (set.y0 + set.y1) / 2]).toEqual([at.x, at.y]);
  expect(p.st().sel.atoms.size).toBe(0);
  expect(p.st().wireDrag).toMatchObject({ from: { set: set.id } });
  // (gone while a wire is drawn: it takes no press)
  expect(p.layer().regions).toEqual([]);
  await p.say("pointermove", 480, 300);
  expect(p.st().wireDrag!.at.x).toBeGreaterThan(0);
  await p.say("pointerup", 480, 300);
  expect(p.st().wireDrag).toBeNull();
  expect(p.st().quickAdd).toMatchObject({ x: 480, y: 300, wire: { set: set.id } });
  expect(p.listening()).toBe(0);
  await p.unmount();
});

it("let go on empty space opens Quick Add though the pointer came onto the port straight from a molecule in 3D, and not where one lies under the drop", async () => {
  // (as the page's molecules say what is under the pointer: at a move with no button held alone - Molecules3D - one lying left of x = 450)
  const canvas = (p: Awaited<ReturnType<typeof page>>) =>
    Object.assign(p.three.gl.domElement, {
      dispatchEvent: (e: { type: string; buttons: number; clientX: number }) => {
        if (e.type === "pointermove" && e.buttons === 0) p.st().setHovered3d(e.clientX < 450 ? { id: 7 } : null);
        return true;
      },
    });
  for (const [x, before, opens] of [[480, { id: 7 }, true], [420, null, false]] as const) {
    const p = await page();
    canvas(p);
    await p.choose([p.st().model.atoms[0].id]);
    await p.press();
    // (said once the set is made: that step lets go of a molecule the document does not hold, as this one)
    await p.does(() => p.st().setHovered3d(before));
    await p.say("pointermove", x, 300);
    await p.say("pointerup", x, 300);
    expect([x, p.st().quickAdd?.wire != null]).toEqual([x, opens]);
    await p.unmount();
  }
});

it("is none where what is selected lies in a set on the page: the port there is the set's", async () => {
  const p = await page();
  const id = p.st().model.atoms[0].id;
  await p.does(() => void p.st().addSet({ x0: -3, x1: 3, y0: -3, y1: 3 }));
  await p.choose([id]);
  expect(p.layer().regions).toEqual([]);
  await p.unmount();
});

it("is none while a wire is drawn out of something else, the selection as it is, and there again as it is let go", async () => {
  const p = await page();
  await p.choose([p.st().model.atoms[0].id]);
  await p.does(() => p.st().setWorkflowView({ wireDrag: { from: { set: 9 }, at: { x: 5, y: 5 } } }));
  expect([p.layer().regions, p.st().sel.atoms.size]).toEqual([[], 1]);
  await p.does(() => p.st().setWorkflowView({ wireDrag: null }));
  expect(p.layer().regions).toHaveLength(1);
  await p.unmount();
});
