import { afterEach, expect, it, vi } from "vitest";
import * as THREE from "three";
import { Suspense } from "react";
import { STYLE_3D } from "../../../../lib/chem/style3d";
import PagePlaced from "../pageGl/PagePlaced";
import type { Shape } from "../pageGl/shapes";
import type { Molecule3D } from "../store/types";
import Molecules3D from "./Molecules3D";
import { mountedOn } from "./pageMounted.fixture";

// A molecule moving in one of its vibrations: its atoms go to and fro; its chip, and the list of its vibrations that hangs from it,
// stand still under it (docs/WORKSPACE.md, *Results*), so the next row to press is where it was.

vi.mock("../../../../lib/calc/workers", () => ({ readerClient: () => Promise.reject(new Error("no workers in tests")) }));
vi.mock("./WarmShaders3D", () => ({ default: () => null }));
vi.mock("./PageHtml", () => ({ default: () => null }));
vi.mock("../utils/occlusions", async (actual) => ({ ...(await actual<object>()), askOcclusion: () => new Promise(() => undefined) }));
/** The boxes the page's chips are drawn as, as last given to WebGL. */
const given = vi.hoisted(() => ({ boxes: [] as { key: string; y1: number }[] }));
vi.mock("../pageGl/PageShapes", async (whole) => ({
  ...(await whole<object>()),
  default: ({ items }: { items: readonly Shape[] }) => {
    const chips = items.filter((s) => s.kind === "box") as unknown as { key: string; y1: number }[];
    if (chips.length) given.boxes = chips;
    return null;
  },
}));
vi.mock("../pageGl/PageTexts", () => ({ default: () => null }));
vi.mock("../pageGl/PagePolys", () => ({ default: () => null }));
vi.mock("../pageGl/PageIcons", () => ({ default: () => null }));
vi.mock("./PageTip", () => ({ default: () => null }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** A bent molecule of three atoms, its middle one the lowest, and a made-up vibration that takes that one down and the others up. */
const bent = {
  id: 1,
  title: "Bent",
  atoms: [{ el: "O", x: 0, y: -0.4, z: 0 }, { el: "H", x: 0.8, y: 0.2, z: 0 }, { el: "H", x: -0.8, y: 0.2, z: 0 }],
  bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 0, a2: 2, order: 1 }],
  at: { x: 0, y: 0 },
  calc: { source: "made-up", results: [{ on: "list", id: "modes", group: "Vibrations", label: "Vibrations", columns: [{ label: "Mode" }], rows: [{ cells: ["1"], move: [0, -1, 0, 0, 0.5, 0, 0, 0.5, 0] }] }] },
} as unknown as Molecule3D;

it("a molecule's chip stands still while a vibration moves its atoms", async () => {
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
  // (a molecule in 3D asks for no canvas of its own where there is no document)
  vi.stubGlobal("document", undefined);
  // (its chip fades in a frame after it is there)
  vi.stubGlobal("requestAnimationFrame", (f: (t: number) => void) => setTimeout(() => f(performance.now()), 0));
  vi.stubGlobal("cancelAnimationFrame", (id: number) => clearTimeout(id));
  await page.does(() => page.store.setState((s) => ({ ...s, molecules3d: [bent] })));
  const m4 = new THREE.Matrix4();
  /** How high each atom's ball stands on the page. */
  const balls = () => {
    let found: number[] = [];
    page.three.scene.traverse((o) => {
      if (o instanceof THREE.InstancedMesh && o.geometry instanceof THREE.SphereGeometry && o.count === 3 && o.userData.counted !== undefined) found = [0, 1, 2].map((i) => (o.getMatrixAt(i, m4), m4.elements[13]));
    });
    return found;
  };
  const frames = async (n: number) => {
    const seen: { chip: number; low: number }[] = [];
    for (let k = 0; k < n; k++) {
      clock += 1000 / 60;
      await page.frame();
      seen.push({ chip: given.boxes.find((b) => b.key === "chip:1")?.y1 ?? NaN, low: balls()[0] });
    }
    return seen;
  };
  await frames(90);
  const [rest] = await frames(1);
  await page.does(() => page.store.setState((s) => ({ ...s, lists3d: { 1: { list: "modes", row: 0, pointed: null } } })));
  // (two and a half periods of it)
  const moving = await frames(180);
  const low = moving.map((s) => s.low);
  expect(Math.max(...low) - Math.min(...low)).toBeGreaterThan(0.5);
  expect(Math.max(...moving.map((s) => Math.abs(s.chip - rest.chip)))).toBeLessThan(1e-3);
  await page.unmount();
});
