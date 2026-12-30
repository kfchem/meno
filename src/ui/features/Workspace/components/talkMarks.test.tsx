/**
 * Meno's own attention marks in a talk (docs/PRESENTING.md), through the real components: the sign beside a thing that says what is wrong, or
 * only how it is; the rings of an atom with too many bonds, and, dashed, of what is unsure as it was read or as it is drawn; and those of a
 * configuration left open. None is there while a talk is given, and each is again as it ends. The mark's HTML and its icons' atlas, which
 * need a page, are stood in for.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import type { ChemMarks } from "../chem/marks";
import { editorLayoutOptions } from "../layoutOptions";
import ChemMarks2D from "./ChemMarks2D";
import { DrawnLayoutContext, DrawnZoomContext, drawnZoomOf, type DrawnLayout } from "./drawnLayoutContext";
import NotesMark3D from "./NotesMark3D";
import OpenStereo2D from "./OpenStereo2D";
import { mountedOn } from "./pageMounted.fixture";
import "../../../../testing/slidesThere";
import { measured } from "../../../../testing/timeouts";

vi.mock("../pageGl/PageIcons", () => ({ default: (p: { items: readonly { icon: string; opacity?: number }[] }) => <group name="signs" userData={{ items: p.items }} /> }));
vi.mock("./PageHtml", () => ({ default: () => null }));
vi.mock("./PageTip", () => ({ default: () => null }));

const mounted: (() => Promise<unknown>)[] = [];
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  vi.unstubAllGlobals();
});

const ATOMS = [1, 2, 3].map((id) => ({ id, el: "C", x: 1.5 * id, y: 0, r: 0.9 }));
const drawn = { atoms: ATOMS, bonds: [], opts: editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE)), layout: { zoom: 1, texts: [], lines: [], fills: [] }, laidAt: 1 } as unknown as DrawnLayout;
const marks = { valence: new Map([[1, { valence: 5 }]]), centres: new Map(), doubleBonds: new Map() } as unknown as ChemMarks;

describe("in a talk", () => {
  it("none of Meno's own attention marks is seen; as it ends each is there again", async () => {
    const page = await mountedOn(() => (
      <DrawnLayoutContext.Provider value={drawn}>
        <DrawnZoomContext.Provider value={drawnZoomOf(20)}>
          <group name="rings">
            <ChemMarks2D marks={marks} unsure={{ atoms: new Set([2]), bonds: new Set() }} read={{ atoms: new Map([[3, "Check this group."]]), bonds: new Map() }} />
          </group>
          <group name="open">
            <OpenStereo2D atoms={[2]} bonds={[]} />
          </group>
          <NotesMark3D notes={["1 part unsure"]} />
          <NotesMark3D notes={[]} info={["From a figure"]} />
        </DrawnZoomContext.Provider>
      </DrawnLayoutContext.Provider>
    ));
    mounted.push(page.unmount);
    // (the window's frames, by which a sign fades: as many a second as a screen has)
    vi.stubGlobal("requestAnimationFrame", (f: (t: number) => void) => setTimeout(() => f(performance.now()), 16));
    vi.stubGlobal("cancelAnimationFrame", (id: number) => clearTimeout(id));
    await page.does(() => {
      page.store.getState().pasteModel({ atoms: ATOMS, bonds: [] } as never);
      page.store.getState().addSlide({ x: 0, y: 0, w: 20, h: 15 } as never);
    });
    /** What is seen once all that comes or goes has done so: the rings' outlines, the open centres' rings, and the signs. */
    const seen = async () => {
      for (let i = 0; i < 40; i++) await page.frame(1 / 30);
      await page.again();
      await page.does(() => new Promise<void>((done) => setTimeout(done, 500)) as never);
      for (let i = 0; i < 40; i++) await page.frame(1 / 30);
      const strong = (name: string, is: (m: THREE.Material) => boolean) => {
        let n = 0;
        page.three.scene.getObjectByName(name)?.traverseVisible((o) => {
          const m = (o as THREE.Mesh).material as THREE.Material | undefined;
          if ((o as THREE.Mesh).isMesh && m && is(m) && m.opacity > 0.01) n++;
        });
        return n;
      };
      const signs: string[] = [];
      page.three.scene.traverse((o) => void (o.name === "signs" && signs.push(...(o.userData.items as { icon: string; opacity?: number }[]).filter((s) => s.opacity !== 0).map((s) => s.icon))));
      return { rings: strong("rings", (m) => m.userData.most === 1), open: strong("open", () => true), signs: signs.length };
    };
    const all = { rings: 3, open: 1, signs: 2 };
    expect(await seen()).toEqual(all);
    await page.does(() => page.store.getState().present(0));
    expect(page.store.getState().presenting).not.toBeNull();
    expect(await seen()).toEqual({ rings: 0, open: 0, signs: 0 });
    await page.does(() => page.store.getState().endPresenting());
    expect(await seen()).toEqual(all);
  }, measured(1_650));
});
