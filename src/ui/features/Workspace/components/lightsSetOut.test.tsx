/**
 * Every light and shade of a selection sets out by one step, however late the first frame of it comes, and goes out evenly: words, an
 * arrow, a shape, a cycle, an electron-pushing arrow and an orbital selected together, and let go, through the real provider and the
 * real components, drawn into a scene without WebGL. Its way is declared once (./ringTiming `levelStep`).
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { useEffect } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { DURATION, TAU } from "../../../theme/motion";
import { COLORS } from "../../../theme/colors";
import type { Shape } from "../store/types";
import { DrawnLayoutProvider } from "./DrawnLayout";
import Arrows2D from "./Arrows2D";
import Captions2D from "./Captions2D";
import Cycles2D from "./Cycles2D";
import Lobes2D from "./Lobes2D";
import PushArrows2D from "./PushArrows2D";
import Shapes2D from "./Shapes2D";
import { mountedOn } from "./pageMounted.fixture";
import { levelStep, lightStep, restingAt, unlit } from "./ringTiming";
import { ROUND } from "./roundLight";

vi.mock("../../../fonts/typefaces", async (real) => ({ ...(await real<object>()), useLabelFontUrl: () => "a.woff", useCutUrls: () => ({ "": "a.woff" }), useTypefaces: () => 0 }));
vi.mock("@react-three/drei", () => ({ Text: () => null }));
// (the letters are not asked for: what is told here is what lies behind them, whole from the first)
vi.mock("./Labels2D", async (real) => ({
  ...(await real<object>()),
  WholeTexts2D: ({ texts, onDrawn, seenAs }: { texts: unknown; onDrawn?: (t: unknown) => void; seenAs?: { current: number; heard?: () => void } }) => {
    useEffect(() => {
      if (seenAs) seenAs.current = 1;
      seenAs?.heard?.();
      onDrawn?.(texts);
    }, [texts, onDrawn, seenAs]);
    return null;
  },
}));

const quit: (() => Promise<unknown>)[] = [];
afterEach(async () => {
  for (const f of quit.splice(0)) await f();
  vi.unstubAllGlobals();
});

/** The first frame's share of a way in, and of a way out, of one step of 1/60 s. */
const IN = 1 - Math.exp(-1 / 60 / TAU.quick);
const OUT = 1 / 60 / DURATION.quick;
/** A late frame: 40 ms, the most of it before the selection. */
const LATE = 0.04;

describe("a light on its way", () => {
  it("begins with one step, however late its first frame, and keeps its pace from then on", () => {
    const l = restingAt(0);
    levelStep(l, 0.38, LATE);
    expect(l.at / 0.38).toBeCloseTo(IN, 9);
    levelStep(l, 0.38, LATE);
    expect(1 - l.at / 0.38).toBeCloseTo((1 - IN) * Math.exp(-LATE / TAU.quick), 9);
    // (turned round on the way: evenly from where it is, a late frame as long as it is)
    const had = l.at;
    levelStep(l, 0, LATE);
    expect(l.at).toBeCloseTo(had * (1 - LATE / DURATION.quick), 9);
    // (at rest, and let go)
    const whole = restingAt(1);
    const seen: number[] = [];
    while (levelStep(whole, 0, seen.length ? 1 / 60 : LATE)) seen.push(whole.at);
    expect(seen).toEqual(seen.map((_, k) => expect.closeTo(Math.max(0, 1 - (k + 1) * OUT), 9)));
    expect(whole).toMatchObject({ at: 0, to: 0 });
    // (from one strength to a lesser one, no lower than that)
    const chosen = restingAt(0.38);
    for (let k = 0; k < 20; k++) levelStep(chosen, 0.18, 1 / 60);
    expect(chosen.at).toBe(0.18);
  });
  it("is slowed by nothing while what it goes to keeps moving", () => {
    const l = restingAt(0);
    levelStep(l, 1, LATE);
    for (let k = 2; k < 8; k++) {
      const was = l.at;
      levelStep(l, k, LATE);
      expect((l.at - was) / (k - was)).toBeCloseTo(1 - Math.exp(-LATE / TAU.quick), 9);
    }
  });
  it("of the pointer's own, too: one step first, and none held back where its own clock began with nothing", () => {
    const l = lightStep(unlit(), true, LATE);
    expect(l.u).toBeCloseTo(1 / 60 / DURATION.quick, 9);
    const own = lightStep(lightStep(unlit(), true, 0), true, LATE);
    expect(own.u).toBeCloseTo(LATE / DURATION.quick, 9);
  });
});

describe("everything selected together", () => {
  it("each light and shade sets out by one step, in and out, its first frame late, and all of them alike", async () => {
    const p = await mountedOn(() => (
      <DrawnLayoutProvider>
        <Shapes2D />
        <Lobes2D />
        <PushArrows2D />
        <Cycles2D />
        <Arrows2D />
        <Captions2D />
      </DrawnLayoutProvider>
    ));
    quit.push(p.unmount);
    const st = () => p.store.getState();
    await p.does(() => void st().putRead({ atoms: [{ id: 0, x: 0, y: 0, r: 0.9, el: "C" }, { id: 1, x: 1.5, y: 0, r: 0.9, el: "C" }], bonds: [{ id: 0, a: 0, b: 1, order: 1 }] } as never));
    await p.does(() => {
      st().addArrow(6, 0, 0, 4);
      st().addCaption("reflux", 6, 6);
      st().addShape({ kind: "rect", x0: -9, y0: 0, x1: -6, y1: 2 } as unknown as Omit<Shape, "id">);
      st().addCycle({ x: 0, y: -12, r: 4 } as never);
      st().addPush({ bond: st().model.bonds[0].id }, { atom: st().model.atoms[1].id }, false);
      st().addOrbitals("p", [{ atom: st().model.atoms[0].id }]);
      st().clearSel();
    });
    for (let k = 0; k < 60; k++) await p.frame();
    const blue = new THREE.Color(COLORS.highlight);
    /** How strong each light is, by its material; and each shade, by how far it is from the page's white. */
    const lights = () => {
      const out = new Map<THREE.Material, number>();
      p.three.scene.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
        if (!m?.color || Array.isArray(m)) return;
        if (m.color.equals(blue)) out.set(m, m.opacity);
        else if (m.visible && !m.transparent && (o as THREE.Mesh).geometry === ROUND) out.set(m, 1 - m.color.r);
      });
      return out;
    };
    const before = lights();
    await p.does(() => st().selectAll());
    await p.frame(LATE);
    const first = lights();
    for (let k = 0; k < 40; k++) await p.frame();
    const whole = lights();
    const shares = [...whole].filter(([m, v]) => v > (before.get(m) ?? 0) + 1e-3).map(([m, v]) => (first.get(m) ?? 0) / v);
    // (an arrow's, the words' shade, a shape's, its handles, a cycle's and its handles, an electron arrow's, an orbital's)
    expect(shares.length).toBeGreaterThanOrEqual(9);
    expect(shares).toEqual(shares.map(() => expect.closeTo(IN, 2)));
    await p.does(() => st().clearSel());
    await p.frame(LATE);
    const let1 = lights();
    const left = [...whole].filter(([m, v]) => v > (before.get(m) ?? 0) + 1e-3).map(([m, v]) => (let1.get(m) ?? 0) / v);
    expect(left).toEqual(left.map(() => expect.closeTo(1 - OUT, 2)));
    for (let k = 0; k < 12; k++) await p.frame();
    expect([...lights()].filter(([m, v]) => v > (before.get(m) ?? 0) + 1e-3)).toEqual([]);
  });
});

describe("the way of a light", () => {
  it("is declared once: no part of the page follows a strength by itself", () => {
    const own = readdirSync(__dirname).filter((f) => /\.tsx?$/.test(f) && !/\.(test|fixture)\./.test(f) && /follow\((?:\w+\.)*(?:opacity|level|lit)\b/i.test(readFileSync(join(__dirname, f), "utf8")));
    // (a ring's circle, and one look of a molecule in 3D for another: they come and go with the drawing, not with a selection)
    expect(own).toEqual(["AromaticCircles2D.tsx", "Molecule3DView.tsx"]);
  });
});
