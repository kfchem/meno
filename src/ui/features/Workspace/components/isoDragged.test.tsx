/** The slider of a surface's value (CalcList3D): what is a hand's drag, which the surface follows, and what a step, which it goes over to. */
import { container, FakeNode } from "../../../../test/fakeDom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { ListResult } from "../../../../lib/calc/results";
import CalcList3D from "./CalcList3D";

type Slider = Record<"onPointerDown" | "onPointerMove" | "onKeyDown" | "onChange", (e: unknown) => void>;
let root: Root | null = null;
beforeEach(() => {
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  Object.assign(FakeNode.prototype, { getBoundingClientRect: () => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }) });
});
afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  vi.unstubAllGlobals();
});

it("says a value dragged to from one pressed beside the handle or set by a key", async () => {
  const onIso = vi.fn();
  const list = { on: "list", id: "k", group: "Orbitals", label: "Orbitals", columns: [], rows: [{ cells: [], surface: { ask: "a" } }] } as unknown as ListResult;
  const at = container();
  root = createRoot(at as unknown as Element);
  await act(async () => root!.render(<CalcList3D list={list} chosen={0} onChoose={() => {}} onPoint={() => {}} onClose={() => {}} iso={0.05} isoStart={0.05} onIso={onIso} area={at as unknown as Element} />));
  const all: Slider[] = [];
  const walk = (n: FakeNode) => {
    const props = Object.entries(n).find(([k]) => k.startsWith("__reactProps$"))?.[1] as (Slider & { "aria-label"?: string }) | undefined;
    if (props?.["aria-label"] === "Isovalue") all.push(props);
    for (const c of n.childNodes) walk(c);
  };
  walk(at);
  expect(all).toHaveLength(1);
  const [slider] = all;
  const change = () => {
    slider.onChange({ target: { value: "500" } });
    return onIso.mock.calls[onIso.mock.calls.length - 1][1] as boolean;
  };
  // (the pointer over it, nothing pressed; then pressed beside its handle, which goes there)
  slider.onPointerMove({ buttons: 0 });
  expect(change()).toBe(false);
  slider.onPointerDown({ buttons: 1 });
  expect(change()).toBe(false);
  slider.onPointerMove({ buttons: 1 });
  expect(change()).toBe(true);
  // (let go; a key)
  slider.onPointerMove({ buttons: 0 });
  slider.onKeyDown({ key: "ArrowLeft" });
  expect(change()).toBe(false);
  // (dragged, let go, and pressed again beside its handle)
  slider.onPointerMove({ buttons: 1 });
  slider.onPointerDown({ buttons: 1 });
  expect(change()).toBe(false);
});
