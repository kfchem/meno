import { afterEach, describe, expect, it, vi } from "vitest";
import type { Placed } from "../pageGl/PagePlaced";
import { chipPlate, CHIP_SHUT } from "../pageGl/chips";
import type { Model } from "../store/types";
import { drawnBox } from "../../../../utils/importers";
import { mountedOn } from "./pageMounted.fixture";
import { propertiesBoxes } from "../utils/propertiesPlace";
import { styleOf } from "../../../../lib/chem/style";
import PropertyChips2D from "./PropertyChips2D";
import { carrying } from "../store/gesture";

// What a structure shows of its properties, as the page places it (docs/WORKSPACE.md, *Properties under a structure*).

const placed = vi.hoisted(() => ({ now: new Map<string, unknown>(), looked: false }));
vi.mock("../pageGl/PagePlaced", async (whole) => ({ ...(await whole<object>()), usePlaced: (p: { key: string } | null) => void (p && placed.now.set(p.key, p)) }));
vi.mock("../store/lookedAt", async (whole) => ({ ...(await whole<object>()), lookedAt: () => placed.looked }));
afterEach(() => {
  placed.now.clear();
  placed.looked = false;
  vi.unstubAllGlobals();
});

const methanol = (dx = 0, shown = true) =>
  ({
    atoms: [{ id: 1, el: "C", x: dx, y: 0, r: 0.2, ...(shown ? { propertiesShown: true } : {}) }, { id: 2, el: "O", x: 1.4 + dx, y: 0, r: 0.2 }],
    bonds: [{ id: 3, a: 1, b: 2, order: 1 }],
  }) as unknown as Model;
const the = () => placed.now.get("properties:1") as Placed | undefined;

async function page(model: Model, more: object = {}) {
  const p = await mountedOn(() => <PropertyChips2D />);
  const set = (m: Model, also: object = {}) => p.does(() => p.store.setState((s) => ({ ...s, model: m, fullModel: m, ...also }) as never));
  await set(model, more);
  for (let i = 0; i < 3; i++) await p.frame();
  return { ...p, set };
}

describe("the chip of a structure's properties", () => {
  it("is placed only where the structure says so, a control, on the same plate as a molecule's chip at rest", async () => {
    const p = await page(methanol(0, false));
    expect(the()).toBeUndefined();
    await p.set(methanol());
    for (let i = 0; i < 2; i++) await p.frame();
    expect(the()).toMatchObject({ control: true, eased: "whole" });
    const drawn = the()!.draw({ x: 0, y: 0 }, { zoom: 1, dpr: 1 });
    expect(drawn.shapes).toEqual([chipPlate("properties:1", drawn.box!, CHIP_SHUT.fill, CHIP_SHUT.opacity, 0)]);
    await p.unmount();
  });
  it("hangs under the structure, lower under its number, and moves as one with it", async () => {
    const p = await page(methanol());
    const at = () => ({ ...the()!.anchor.position });
    const bare = at();
    expect(bare.y).toBeLessThan(drawnBox(methanol()).minY);
    await p.set(methanol(5));
    await p.frame();
    expect(at().x - bare.x).toBeCloseTo(5, 6);
    expect(at().y).toBeCloseTo(bare.y, 6);
    await p.unmount();
    const numbered = await page(methanol(), { captions: [{ id: 9, x: 0.7, y: -2, text: "1", of: { atom: 1 } }] });
    expect(at().y).toBeLessThan(-2);
    await numbered.unmount();
  });
  it("stands in the very room kept for it", async () => {
    const p = await page(methanol(3));
    for (let i = 0; i < 60; i++) await p.frame();
    const { x, y } = the()!.anchor.position;
    const drawn = the()!.draw({ x, y }, { zoom: 1, dpr: 1 }).box!;
    const [room] = propertiesBoxes(p.store.getState(), styleOf(p.store.getState().docStyle));
    for (const k of ["x0", "x1", "y0", "y1"] as const) expect(room[k]).toBeCloseTo(drawn[k], 2);
  });

  it("is at its place clear of a word from the first, keeps that step while its structure is carried, and glides to its new place once let go", async () => {
    const style = styleOf((await mountedOn(() => null)).store.getState().docStyle);
    const [bare] = propertiesBoxes({ model: methanol() }, style);
    const captions = [{ id: 9, x: bare.x0, y: (bare.y0 + bare.y1) / 2, text: "70%" }];
    const middle = (b: { x0: number; x1: number }) => (b.x0 + b.x1) / 2;
    const p = await page(methanol(), { captions });
    const place = (m: Model) => middle(propertiesBoxes({ model: m, captions } as never, style)[0]);
    const x = () => the()!.anchor.position.x;
    const step = place(methanol()) - middle(bare);
    expect(step).toBeGreaterThan(0.1);
    expect(x()).toBeCloseTo(place(methanol()), 6);
    const letGo = carrying();
    // (past the word, and far from it: the step is as it was, frame by frame)
    for (const dx of [-0.5, -2, 40]) {
      await p.set(methanol(dx), { captions });
      await p.frame();
      expect(x()).toBeCloseTo(middle(bare) + dx + step, 6);
    }
    await p.does(async () => {
      letGo();
      await new Promise((r) => setTimeout(r, 5));
    });
    await p.frame();
    const first = x();
    expect(first).toBeGreaterThan(middle(bare) + 40 + 0.05 * step);
    expect(first).toBeLessThan(middle(bare) + 40 + step);
    for (let i = 0; i < 90; i++) await p.frame();
    expect(x()).toBeCloseTo(middle(bare) + 40, 2);
    await p.unmount();
  });

  it("gives its menu the row under the pointer, every value and all of it, and is hidden from there but on a page only looked at", async () => {
    const p = await page(methanol());
    const ask = () => p.does(() => the()!.on!.menu!("properties:1", "exactMass", { screen: { x: 1, y: 2 } } as never));
    await ask();
    const menu = p.store.getState().workflowMenu!;
    expect(menu.lines![menu.properties!.at]).toEqual({ name: "Copy exact mass", text: "32.0262" });
    expect(menu.properties!.atom).toBe(1);
    expect(menu.properties!.all.split("\n").slice(0, 4)).toEqual(["Formula: CH4O", "Mol. wt.: 32.04", "Exact mass: 32.0262", "Anal. Calcd: C, 37.49; H, 12.58; O, 49.93"]);
    placed.looked = true;
    await ask();
    expect(p.store.getState().workflowMenu!.properties!.atom).toBeUndefined();
    expect(p.store.getState().workflowMenu!.lines).toHaveLength(7);
    await p.unmount();
  });
});
