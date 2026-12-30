import { afterEach, expect, it, vi } from "vitest";
import * as THREE from "three";
import { Suspense } from "react";
import { STYLE_3D } from "../../../../lib/chem/style3d";
import PagePlaced from "../pageGl/PagePlaced";
import type { Molecule3D } from "../store/types";
import { VIBRATION_PEAK } from "../utils/vibration3d";
import { WORLD_PER_ANGSTROM } from "../utils/molecule3d";
import Molecules3D from "./Molecules3D";
import { mountedOn } from "./pageMounted.fixture";

// A conformer set moving in a vibration, and another of its conformers brought in sight: the one's motion eases out and the other's in,
// no atom jumping; one that no vibrations were worked out for stands still (docs/WORKSPACE.md, *Results*).

vi.mock("../../../../lib/calc/workers", () => ({ readerClient: () => Promise.reject(new Error("no workers in tests")) }));
vi.mock("./WarmShaders3D", () => ({ default: () => null }));
/** What the page's HTML is given: nothing of it is drawn here. */
const html = vi.hoisted(() => ({ given: [] as { style?: { pointerEvents?: string }; children: { props: { className?: string; children: { props: { style: { pointerEvents?: string } } } } } }[] }));
vi.mock("./PageHtml", () => ({ default: (props: (typeof html.given)[number]) => (html.given.push(props), null) }));
vi.mock("../utils/occlusions", async (actual) => ({ ...(await actual<object>()), askOcclusion: () => new Promise(() => undefined) }));
vi.mock("../pageGl/PageShapes", async (whole) => ({ ...(await whole<object>()), default: () => null }));
vi.mock("../pageGl/PageTexts", () => ({ default: () => null }));
vi.mock("../pageGl/PagePolys", () => ({ default: () => null }));
vi.mock("../pageGl/PageIcons", () => ({ default: () => null }));
vi.mock("./PageTip", () => ({ default: () => null }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** A conformer's one vibration, at 1000 cm-1, its atoms going as `mode` says. */
const own = (mode: number[]) => ({
  vibrations: { value: { table: { columns: [{ name: "frequency", unit: "cm-1" }], rows: [[1000]] } }, unit: "none", status: "computed" },
  modes: { value: { modes: [mode] }, unit: "none", status: "computed" },
});
const xyz = [0, -0.4, 0, 0.8, 0.2, 0, -0.8, 0.2, 0];
/** Three conformers, of one geometry so that only their motions differ: the first's oxygen goes up and down, the second's to the sides, the third has none. */
const three = {
  id: 1,
  title: "Three",
  atoms: ["O", "H", "H"].map((el, i) => ({ el, x: xyz[3 * i], y: xyz[3 * i + 1], z: xyz[3 * i + 2] })),
  frames: [[...xyz], [...xyz]],
  bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 0, a2: 2, order: 1 }],
  at: { x: 0, y: 0 },
  conformerSet: true,
  numbers: [1, 2, 3],
  properties: [own([0, 1, 0, 0, 0, 0, 0, 0, 0]), own([1, 0, 0, 0, 0, 0, 0, 0, 0]), {}],
} as unknown as Molecule3D;

it("each conformer moves in its own vibration, one's easing out and the next's in; one with none stands still", async () => {
  let clock = 1000;
  vi.spyOn(performance, "now").mockImplementation(() => clock);
  const page = await mountedOn(() => (
    <PagePlaced>
      <Suspense fallback={null}>
        <Molecules3D style={STYLE_3D} />
      </Suspense>
    </PagePlaced>
  ), (e) => {
    throw e;
  });
  vi.stubGlobal("document", undefined);
  vi.stubGlobal("requestAnimationFrame", (f: (t: number) => void) => setTimeout(() => f(performance.now()), 0));
  vi.stubGlobal("cancelAnimationFrame", (id: number) => clearTimeout(id));
  await page.does(() => page.store.setState((s) => ({ ...s, molecules3d: [three] })));
  const m4 = new THREE.Matrix4();
  /** Where the oxygen's ball stands on the page. */
  const oxygen = (): [number, number] => {
    let at: [number, number] = [NaN, NaN];
    page.three.scene.traverse((o) => {
      if (!(o instanceof THREE.InstancedMesh) || !(o.geometry instanceof THREE.SphereGeometry) || o.count !== 3 || o.userData.counted === undefined) return;
      o.getMatrixAt(0, m4);
      at = [m4.elements[12], m4.elements[13]];
    });
    return at;
  };
  const frames = async (n: number) => {
    const seen: [number, number][] = [];
    for (let k = 0; k < n; k++) {
      clock += 1000 / 60;
      await page.frame();
      seen.push(oxygen());
    }
    return seen;
  };
  const reach = (seen: [number, number][], i: 0 | 1) => Math.max(...seen.map((p) => p[i])) - Math.min(...seen.map((p) => p[i]));
  const show = (frame: number) => page.does(() => page.store.getState().setFrame3d(1, frame));
  const both = 2 * VIBRATION_PEAK * WORLD_PER_ANGSTROM;

  await frames(90);
  await page.does(() => page.store.setState((s) => ({ ...s, lists3d: { 1: { list: "vibrations", row: 0, pointed: null } } })));
  await frames(120);
  const first = await frames(80);
  expect(reach(first, 1)).toBeGreaterThan(0.95 * both);
  expect(reach(first, 0)).toBeLessThan(1e-3);
  // (its chip is pressed meanwhile, to go to another: what the list hangs in lies over half of it, and takes no press but on the list)
  const list = html.given.filter((h) => h.children.props.className?.includes("meno-control-chip"));
  expect(list.length).toBeGreaterThan(0);
  expect(new Set(list.map((h) => `${h.style?.pointerEvents} ${h.children.props.children.props.style.pointerEvents}`))).toEqual(new Set(["none auto"]));

  await show(1);
  const over = [first[79], ...(await frames(120))];
  const second = await frames(80);
  expect(reach(second, 0)).toBeGreaterThan(0.95 * both);
  expect(reach(second, 1)).toBeLessThan(1e-3);
  // (from the one to the other no step longer than a motion's own fastest, 2 pi / 1.2 s of its reach, eased besides)
  const steps = over.slice(1).map((p, k) => Math.hypot(p[0] - over[k][0], p[1] - over[k][1]));
  expect(Math.max(...steps)).toBeLessThan(1.5 * (both / 2) * ((2 * Math.PI) / 1.2 / 60));

  await show(2);
  await frames(120);
  const third = await frames(80);
  expect(reach(third, 0) + reach(third, 1)).toBeLessThan(1e-3);
  // (and back: the list's row still chosen, it moves again)
  await show(0);
  await frames(120);
  expect(reach(await frames(80), 1)).toBeGreaterThan(0.95 * both);
  await page.unmount();
});
