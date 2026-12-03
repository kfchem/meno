import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { layoutByStructure, structureLayouts } from "../../../../lib/chem/layoutStructures";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { STYLE_3D } from "../../../../lib/chem/style3d";
import { drawnBox } from "../../../../utils/importers";
import { blocksOf } from "../chem/make3d";
import { editorLayoutOptions, layoutAtomOf, layoutBonds } from "../layoutOptions";
import { MAKE3D_LETTERS } from "../make3dLetters";
import { MENU_ICONS } from "../menuIcons";
import { lettersAt, pageLetters } from "../pageGl/icons";
import { FAMILY } from "../pageGl/texts";
import type { Model } from "../store/types";
import { pageLength } from "../utils/pageScale";
import { SET_PAD } from "../workflow/look";
import { labelReach, selectionFrame } from "../workflow/selectionSet";
import { GROWN_FROM, MAKE3D_BUTTON_PX, MARK_HIGH_PX, make3dButtonAt, make3dButtonHigh, make3dGrown, onMake3dButton, setMake3dButtonHit, type Grown } from "./make3dButton";
import { SPRING_POP } from "../../../theme/motion";
import { HANDLE_ABOVE, handleOf, selectionExtent } from "./selectionExtent";

const R = pageLength(MAKE3D_BUTTON_PX);
const NOTHING_ELSE = { molecules: [], sel3d: new Set<number>(), style: STYLE_3D, turns: {}, frames: {} };

/** A benzene ring of ids `from`..`from + 5`, its bonds `from + 10`.., about `(cx, cy)`, a vertex at its top. */
function benzene(from: number, cx = 0, cy = 0): Model {
  const atoms = Array.from({ length: 6 }, (_, i) => ({ id: from + i, el: "C", x: cx + L * Math.sin((i * Math.PI) / 3), y: cy + L * Math.cos((i * Math.PI) / 3), r: 0 }));
  const bonds = atoms.map((a, i) => ({ id: from + 10 + i, a: a.id, b: atoms[(i + 1) % 6].id, order: i % 2 ? 1 : 2 }));
  return { atoms, bonds } as unknown as Model;
}

const joined = (...ms: Model[]): Model => ({ atoms: ms.flatMap((m) => m.atoms), bonds: ms.flatMap((m) => m.bonds) });

/** Phenol shown `k` times as large, its OH at the right, as the page lays it out - and where its labels reach, as the page measures them. */
function phenol(k: number) {
  const shown = k !== 1 ? { magnified: k } : {};
  const atoms = [
    ...Array.from({ length: 6 }, (_, i) => ({ id: i + 1, el: "C", x: L * Math.cos((i * Math.PI) / 3) * k, y: L * Math.sin((i * Math.PI) / 3) * k, r: 0, ...shown })),
    { id: 7, el: "O", x: 2 * L * k, y: 0, r: 0, ...shown },
  ];
  const bonds = [...atoms.slice(0, 6).map((_, i) => ({ id: 10 + i, a: i + 1, b: ((i + 1) % 6) + 1, order: i % 2 ? 1 : 2 })), { id: 20, a: 1, b: 7, order: 1 }];
  const model = { atoms, bonds } as unknown as Model;
  const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));
  const laid = model.atoms.map((a) => layoutAtomOf(a));
  const layout = layoutByStructure(laid, layoutBonds(model.bonds, new Map(model.atoms.map((a, i) => [a.id, i]))), opts, 100, structureLayouts());
  return { model, layout, labels: labelReach(layout, laid, opts) };
}

describe("the 3D button of a selection: where it stands", () => {
  it("level with the turn handle and over the port, for a benzene selected whole: worked out by hand", () => {
    const ring = benzene(1);
    const at = make3dButtonAt(ring, [1, 2, 3, 4, 5, 6], NOTHING_ELSE)!;
    // (the port: the rightmost atom, half a bond more; the handle: three quarters of a bond over the top atom)
    expect(at.x).toBeCloseTo(L * Math.sin(Math.PI / 3) + L / 2, 9);
    expect(at.y).toBeCloseTo(L + 0.75 * L, 9);
    expect(at.markTop).toBeNull();
    // (and by the very functions the handle and the port are placed by)
    const all = new Set([1, 2, 3, 4, 5, 6]);
    expect(at.x).toBe(selectionFrame(ring, all, [], new Set(), STYLE_3D, {}, {})!.x1);
    expect(at.y).toBe(handleOf(selectionExtent(ring, all, [], new Set(), {}, {}, STYLE_3D)!).y);
    expect(SET_PAD).toBe(L / 2);
    expect(HANDLE_ABOVE).toBe(0.75);
  });

  it("is not shown for a bare atom alone, nor for a selection that holds no atom of the drawing - a molecule in 3D, a picture", () => {
    const na = { atoms: [{ id: 1, el: "Na", x: 0, y: 0, r: 0, charge: 1 }], bonds: [] } as unknown as Model;
    expect(make3dButtonAt(na, [1], NOTHING_ELSE)).toBeNull();
    expect(blocksOf(na, [1])).toEqual([]);
    expect(make3dButtonAt(benzene(1), [], NOTHING_ELSE)).toBeNull();
  });

  it("stands where it would for the whole structure when a part of it is selected - a handle and a port not shown then", () => {
    const ring = benzene(1);
    expect(make3dButtonAt(ring, [4], NOTHING_ELSE)).toEqual(make3dButtonAt(ring, [1, 2, 3, 4, 5, 6], NOTHING_ELSE));
    expect(make3dButtonAt(ring, [2, 3], NOTHING_ELSE)).toEqual(make3dButtonAt(ring, [1, 2, 3, 4, 5, 6], NOTHING_ELSE));
  });

  it("for two structures: over the port right of the right one, level with the handle over the higher", () => {
    const low = benzene(1, 0, 0);
    const high = benzene(21, -4 * L, 2 * L);
    const at = make3dButtonAt(joined(low, high), [1, 21], NOTHING_ELSE)!;
    expect(at.x).toBeCloseTo(L * Math.sin(Math.PI / 3) + L / 2, 9);
    expect(at.y).toBeCloseTo(3 * L + 0.75 * L, 9);
  });

  it("over the port past a label at the structure's right: an OH there", () => {
    const { model, labels } = phenol(1);
    const at = make3dButtonAt(model, [1], { ...NOTHING_ELSE, labels })!;
    const oh = labels.get(7)!;
    expect(oh.x1).toBeGreaterThan(2 * L);
    expect(at.x).toBeCloseTo(oh.x1 + SET_PAD, 9);
  });

  it("at 150 %: level with the handle over the atoms as drawn, over the port, clear of the drawn ink - and moved up just clear of the magnification mark where that would reach it", () => {
    const { model, layout, labels } = phenol(1.5);
    const at = make3dButtonAt(model, [3], { ...NOTHING_ELSE, labels })!;
    // (the atoms as drawn: the ring's top atoms 1.5 times as far out)
    expect(at.y).toBeCloseTo(1.5 * L * Math.sin(Math.PI / 3) + 0.75 * L, 9);
    expect(at.x).toBe(selectionFrame(model, new Set([1, 2, 3, 4, 5, 6, 7]), [], new Set(), STYLE_3D, {}, {}, labels)!.x1);
    // (its foot over the ink's top as the page draws it)
    expect(at.y - R).toBeGreaterThan(layout.bounds.max.y);
    // (the mark stands on the top edge the mark is put by)
    expect(at.markTop).toBeCloseTo(drawnBox(model).maxY, 9);
    // (close in, the mark is short on the page: the button stays level with the handle; far out, the mark is tall: just clear above it)
    expect(make3dButtonHigh(at, R, 100)).toBe(at.y);
    const far = 10;
    const up = make3dButtonHigh(at, R, far);
    expect(up).toBeGreaterThan(at.y);
    expect(up - R).toBeCloseTo(at.markTop! + (MARK_HIGH_PX + 1) / far, 9);
  });

  it("takes the pointer over the whole of itself, where it is shown, and nowhere else", () => {
    const store = {};
    expect(onMake3dButton(store, { x: 0, y: 0 })).toBe(false);
    setMake3dButtonHit(store, { x: 1, y: 1, reach: R });
    expect(onMake3dButton(store, { x: 1 + 0.99 * R, y: 1 })).toBe(true);
    expect(onMake3dButton(store, { x: 1 + 1.01 * R, y: 1 })).toBe(false);
    setMake3dButtonHit(store, null);
    expect(onMake3dButton(store, { x: 1, y: 1 })).toBe(false);
  });
});

describe("the 3D button's letters", () => {
  it("are the menu's icon's: its face, weight, spacing, size and place on its box, read from the same numbers", () => {
    const icon = renderToStaticMarkup(MENU_ICONS.make3d);
    expect(icon).toContain(`viewBox="0 0 ${MAKE3D_LETTERS.box} ${MAKE3D_LETTERS.box}"`);
    expect(icon).toContain(`x="${MAKE3D_LETTERS.x}"`);
    expect(icon).toContain(`y="${MAKE3D_LETTERS.baseline}"`);
    expect(icon).toContain(`font-weight="${MAKE3D_LETTERS.weight}"`);
    expect(icon).toContain(`font-size="${MAKE3D_LETTERS.size}"`);
    expect(icon).toContain(`letter-spacing="${MAKE3D_LETTERS.letterSpacing}"`);
    expect(icon).toContain(`>${MAKE3D_LETTERS.text}</text>`);
    // (the page's: the very same numbers, drawn in the app's own face at the atlas's size)
    expect(pageLetters("make3d")).toBe(MAKE3D_LETTERS);
    const at = lettersAt(MAKE3D_LETTERS, 96, FAMILY);
    expect(at.font).toBe(`${MAKE3D_LETTERS.weight} ${MAKE3D_LETTERS.size * 4.8}px ${FAMILY}`);
    expect(at.x).toBeCloseTo(MAKE3D_LETTERS.x * 4.8, 9);
    expect(at.y).toBeCloseTo(MAKE3D_LETTERS.baseline * 4.8, 9);
    expect(at.spacingPx).toBe(0);
    expect(FAMILY.startsWith('"IBM Plex Sans"')).toBe(true);
  });
});

/** How large the button grows, frame by frame at `hz`, for `seconds`: each frame's time and scale. */
function grows(hz: number, seconds: number, coming: boolean, from: Grown = { scale: GROWN_FROM, velocity: 0 }, still = false) {
  const out: { t: number; scale: number }[] = [];
  let g = from;
  for (let i = 1; i <= Math.round(seconds * hz); i++) {
    g = make3dGrown(g, coming, 1 / hz, still);
    out.push({ t: i / hz, scale: g.scale });
  }
  return out;
}

describe("the 3D button's size as it comes and goes", () => {
  it("comes into view on its spring, a stiffness of 380 and a damping of 18", () => {
    expect(SPRING_POP).toEqual({ stiffness: 380, damping: 18 });
  });

  for (const hz of [60, 30]) {
    it(`at ${hz} frames a second, swells once a little past its size and settles: never under where it began, within 0.005 of its size by 0.6 s and staying`, () => {
      const frames = grows(hz, 2, true);
      const peak = frames.reduce((a, b) => (b.scale > a.scale ? b : a));
      expect(peak.scale).toBeGreaterThan(1.06);
      expect(peak.scale).toBeLessThan(1.09);
      expect(peak.t).toBeGreaterThan(0.1);
      expect(peak.t).toBeLessThan(0.25);
      for (const f of frames) expect(f.scale).toBeGreaterThanOrEqual(GROWN_FROM);
      // (one dip under its size after the swell, and a small one)
      const after = frames.filter((f) => f.t > peak.t);
      expect(Math.min(...after.map((f) => f.scale))).toBeGreaterThan(0.98);
      for (const f of frames) if (f.t >= 0.6) expect(Math.abs(f.scale - 1)).toBeLessThan(0.005);
    });
  }

  it("goes with no swell: smaller at every frame, never larger than where it began going, its speed forgotten", () => {
    for (const hz of [60, 30]) {
      const from = { scale: 1.05, velocity: 2 };
      const frames = grows(hz, 1, false, from);
      let last = from.scale;
      for (const f of frames) {
        expect(f.scale).toBeLessThanOrEqual(last);
        expect(f.scale).toBeGreaterThanOrEqual(GROWN_FROM);
        last = f.scale;
      }
      expect(make3dGrown(from, false, 1 / hz, false).velocity).toBe(0);
    }
  });

  it("shown again while going, starts from the size it has, at rest: no jump", () => {
    const going = grows(60, 0.1, false, { scale: 1, velocity: 0 });
    const at = going[going.length - 1].scale;
    const back = make3dGrown({ scale: at, velocity: 0 }, true, 1 / 60, false);
    expect(Math.abs(back.scale - at)).toBeLessThan(0.02);
  });

  it("where the system asks for less motion, comes in eased, with no swell past its size", () => {
    const frames = grows(60, 2, true, undefined, true);
    for (const f of frames) expect(f.scale).toBeLessThanOrEqual(1);
    expect(frames[frames.length - 1].scale).toBe(1);
  });
});
