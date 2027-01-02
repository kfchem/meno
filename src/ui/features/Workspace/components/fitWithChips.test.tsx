import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import PagePlaced from "../pageGl/PagePlaced";
import type { Model, Molecule3D } from "../store/types";
import { drawnBox } from "../../../../utils/importers";
import { madeRoom } from "../utils/fitExtent";
import FitToContent2D from "./FitToContent2D";
import { mountedOn } from "./pageMounted.fixture";
import PropertyChips2D from "./PropertyChips2D";
import StackChips2D from "./StackChips2D";
import { propertiesBoxes } from "../utils/propertiesPlace";
import { styleOf } from "../../../../lib/chem/style";
import { viewGoalOf } from "./viewGoal";
import { createEditorStore } from "../store";
import { createWorkspaceDocument } from "../document";

// Fit to content shows what hangs under a molecule too: its name's chip, drawn below it, and a stack's (docs/WORKSPACE.md, *Fit to content*).

vi.mock("../pageGl/PageTexts", () => ({ default: () => null }));
vi.mock("../pageGl/PageShapes", async (whole) => ({ ...(await whole<object>()), default: () => null }));
vi.mock("../pageGl/PagePolys", () => ({ default: () => null }));
vi.mock("../pageGl/PageIcons", () => ({ default: () => null }));
vi.mock("../components/PageTip", () => ({ default: () => null }));

afterEach(() => vi.unstubAllGlobals());

/** The canvas, 800 by 600 screen pixels, as the fixture has it. */
const H = 600;

/** A page of `content` fitted once it has been shown: where the fit takes the view, and the page's lowest and highest points in it. */
async function fitted(content: object) {
  let nonce = 0;
  const page = await mountedOn(() => (
    <PagePlaced>
      <FitToContent2D trigger={nonce} />
      <StackChips2D />
      <PropertyChips2D />
    </PagePlaced>
  ));
  Object.assign(page.three.gl.domElement, { closest: () => null, querySelectorAll: () => [] });
  // (something there first, and the view on it: the fit that follows is one asked for)
  await page.does(() => page.store.setState((s) => ({ ...s, captions: [{ id: 90, x: 0, y: 0, text: "a" }] }) as never));
  nonce = 1;
  await page.again();
  await page.does(() => page.store.setState((s) => ({ ...s, captions: [], ...content }) as never));
  for (let i = 0; i < 3; i++) await page.frame();
  nonce = 2;
  await page.again();
  const cam = page.three.camera as THREE.OrthographicCamera;
  const goal = viewGoalOf(cam) ?? { zoom: cam.zoom, x: cam.position.x, y: cam.position.y };
  await page.unmount();
  return { goal, foot: goal.y - H / 2 / goal.zoom, head: goal.y + H / 2 / goal.zoom };
}

/** A tall chain of carbons in 3D, lone on the page, `more` said of it. */
const chain = (more: Partial<Molecule3D>): Molecule3D =>
  ({ id: 1, atoms: Array.from({ length: 5 }, (_, i) => ({ el: "C", x: 0, y: 1.5 * (i - 2), z: 0 })), bonds: [0, 1, 2, 3].map((a) => ({ a1: a, a2: a + 1, order: 1 })), at: { x: 0, y: 0 }, ...more }) as unknown as Molecule3D;

describe("Fit to content", () => {
  it("keeps the name under a lone molecule in 3D within the window", async () => {
    const bare = await fitted({ molecules3d: [chain({})] });
    const named = await fitted({ molecules3d: [chain({ title: "Pentane" })] });
    // (bare, its lowest atom stands 48 px over the window's foot: named, its chip's foot does, or a little higher)
    const low = bare.foot + 48 / bare.goal.zoom;
    const chipFoot = low - madeRoom(0).below;
    expect((chipFoot - named.foot) * named.goal.zoom).toBeGreaterThanOrEqual(48 - 1e-6);
    expect((chipFoot - named.foot) * named.goal.zoom).toBeLessThan(56);
    // (and the molecule's head is no nearer the top than it was)
    expect((named.head - (bare.head - 48 / bare.goal.zoom)) * named.goal.zoom).toBeGreaterThanOrEqual(48 - 1e-6);
  });

  it("and the chip of a stack of drawings, as it stands there", async () => {
    const atoms = [0, 1].flatMap((r) => Array.from({ length: 5 }, (_, i) => ({ id: 10 * (r + 1) + i, el: "C", x: i % 2, y: 1.6 * i, stack: { id: 7, record: r } })));
    const bonds = [0, 1].flatMap((r) => [0, 1, 2, 3].map((i) => ({ id: 100 * (r + 1) + i, a: 10 * (r + 1) + i, b: 10 * (r + 1) + i + 1, order: 1 })));
    const model = { atoms, bonds } as unknown as Model;
    const at = await fitted({ model, fullModel: model });
    const chipFoot = drawnBox({ atoms: model.atoms.slice(0, 5), bonds: model.bonds.slice(0, 4) }).minY - madeRoom(0).below;
    expect((chipFoot - at.foot) * at.goal.zoom).toBeGreaterThanOrEqual(48 - 1e-6);
  });

  it("and the chip of a structure's properties", async () => {
    const model = { atoms: Array.from({ length: 5 }, (_, i) => ({ id: i + 1, el: "C", x: i % 2, y: 1.6 * i, r: 0.2, ...(i ? {} : { propertiesShown: true }) })), bonds: [0, 1, 2, 3].map((i) => ({ id: 10 + i, a: i + 1, b: i + 2, order: 1 })) } as unknown as Model;
    const at = await fitted({ model, fullModel: model });
    const [chip] = propertiesBoxes({ model }, styleOf(createEditorStore(createWorkspaceDocument()).getState().docStyle));
    // (its foot within the window, 48 px over the window's own or a little more)
    expect((chip.y0 - at.foot) * at.goal.zoom).toBeGreaterThanOrEqual(48 - 1e-6);
    expect((chip.y0 - at.foot) * at.goal.zoom).toBeLessThan(56);
  });
});
