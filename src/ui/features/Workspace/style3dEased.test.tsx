import { container } from "../../../test/fakeDom";
import { afterEach, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { STYLE_3D, type Style3D } from "../../../lib/chem/style3d";
import { useEasedStyle3D } from "./style3d";

// The page's style in 3D as its canvas is given it (./style3d `useEasedStyle3D`): its looks at once, the same ones, for the molecules to
// go over to by themselves; its light a step at a time.

let root: Root | null = null;
afterEach(async () => {
  await act(async () => root?.unmount());
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("gives a look chosen at once, and keeps it as the light is changed after it", async () => {
  let clock = 0;
  let waiting: (() => void)[] = [];
  vi.spyOn(performance, "now").mockImplementation(() => clock);
  vi.stubGlobal("requestAnimationFrame", (f: () => void) => waiting.push(f));
  vi.stubGlobal("cancelAnimationFrame", () => (waiting = []));
  const given: Style3D[] = [];
  const Canvas = ({ style }: { style: Style3D }) => (given.push(useEasedStyle3D(style)), null);
  root = createRoot(container() as unknown as Element);
  const draw = (style: Style3D) => act(async () => root!.render(<Canvas style={style} />));
  const frame = () => act(async () => { clock += 1000 / 60; for (const f of waiting.splice(0)) f(); });
  await draw(STYLE_3D);
  const thick = { ...STYLE_3D, primary: { ...STYLE_3D.primary, bondRadius: 0.3 } };
  given.length = 0;
  await draw(thick);
  expect(given.every((s) => s === thick)).toBe(true);
  const dim = { ...thick, keyLight: thick.keyLight / 2 };
  given.length = 0;
  await draw(dim);
  for (let f = 0; f < 30; f++) await frame();
  expect(given.every((s) => s.primary === thick.primary && s.secondary === thick.secondary)).toBe(true);
  const light = given.map((s) => s.keyLight);
  light.forEach((v, k) => k && expect((light[k - 1] - v) / dim.keyLight, `step ${k}`).toBeLessThan(0.25));
  expect(given.length).toBeGreaterThan(10);
  expect(given[given.length - 1]).toBe(dim);
});
