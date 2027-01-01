import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { layoutByStructure, structureLayouts } from "../../../../lib/chem/layoutStructures";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { STYLE_3D } from "../../../../lib/chem/style3d";
import { drawnBox } from "../../../../utils/importers";
import { blocksOf } from "../chem/blocks3d";
import { editorLayoutOptions, layoutAtomOf, layoutBonds } from "../layoutOptions";
import { MAKE3D_ICON_PATHS } from "../make3dIcon";
import { MENU_ICONS } from "../menuIcons";
import { pageIconDrawing } from "../pageGl/icons";
import type { Model } from "../store/types";
import { pageLength } from "../utils/pageScale";
import { SET_PAD } from "../workflow/look";
import { labelReach, selectionFrame } from "../workflow/selectionSet";
import { GROWN_FROM, MAKE3D_BUTTON_PX, MARK_HIGH_PX, clearOfMarks, make3dButtonAt, make3dButtonHigh, make3dGrown, onMake3dButton, setMake3dButtonHit, type Grown } from "./make3dButton";
import { cornerMarksReach, signLift } from "../utils/cornerMarks";
import { atomAs } from "../utils/figures";
import { unwedgedMark } from "../utils/layoutMarks";
import { NOTES_MARK_PX } from "../utils/molecule3d";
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

/** `model` read from a figure, its O (id 7) marked unsure: a notice's sign at its top right (FigureNotes2D). */
function readWithUnsureO(model: Model): Model {
  const atoms = model.atoms.map((a) => ({ ...a, seen: { sha256: "e".repeat(64), page: 0, x: a.x, y: a.y, bond: 14.4 } }));
  const o = atoms.findIndex((a) => a.id === 7);
  atoms[o] = { ...atoms[o], unsure: { said: ["Drawn as O"], as: atomAs(atoms[o], model.bonds) } };
  return { ...model, atoms } as Model;
}

describe("the 3D button of a selection: where it stands", () => {
  it("level with the turn handle and over the port, for a benzene selected whole: worked out by hand", () => {
    const ring = benzene(1);
    const at = make3dButtonAt(ring, [1, 2, 3, 4, 5, 6], NOTHING_ELSE)!;
    // (the port: the rightmost atom, half a bond more; the handle: three quarters of a bond over the top atom)
    expect(at.x).toBeCloseTo(L * Math.sin(Math.PI / 3) + L / 2, 9);
    expect(at.y).toBeCloseTo(L + 0.75 * L, 9);
    expect(at.marks).toEqual([]);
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

  it("is shown only for structures selected whole: not for one atom of a larger structure, the two atoms of one of its bonds, all but one of its atoms, nor a whole structure with one atom of another", () => {
    const ring = benzene(1);
    expect(make3dButtonAt(ring, [4], NOTHING_ELSE)).toBeNull();
    expect(make3dButtonAt(ring, [2, 3], NOTHING_ELSE)).toBeNull();
    expect(make3dButtonAt(ring, [1, 2, 3, 4, 5], NOTHING_ELSE)).toBeNull();
    const two = joined(benzene(1, 0, 0), benzene(21, -4 * L, 2 * L));
    expect(make3dButtonAt(two, [1, 2, 3, 4, 5, 6, 21], NOTHING_ELSE)).toBeNull();
    // (nor where a molecule in 3D is selected with the part: the part decides)
    expect(make3dButtonAt(ring, [4], { ...NOTHING_ELSE, sel3d: new Set([1]) })).toBeNull();
    // (and the port, whose own test it is, takes no frame round any of these)
    expect(selectionFrame(ring, new Set([1, 2, 3, 4, 5]), [], new Set(), STYLE_3D, {}, {})).toBeNull();
  });

  it("stands where it stood before only whole structures showed it: one benzene, and two, each selected whole", () => {
    // (the numbers the function gave for these selections when any part showed the button too)
    expect(L).toBe(1.8);
    expect(make3dButtonAt(benzene(1), [1, 2, 3, 4, 5, 6], NOTHING_ELSE)).toMatchObject({ x: 2.45884572681199, y: 3.1500000000000004, marks: [] });
    const two = joined(benzene(1, 0, 0), benzene(21, -4 * L, 2 * L));
    expect(make3dButtonAt(two, [1, 2, 3, 4, 5, 6, 21, 22, 23, 24, 25, 26], NOTHING_ELSE)).toMatchObject({ x: 2.45884572681199, y: 6.75, marks: [] });
  });

  it("for two structures selected whole: over the port right of the right one, level with the handle over the higher", () => {
    const low = benzene(1, 0, 0);
    const high = benzene(21, -4 * L, 2 * L);
    const at = make3dButtonAt(joined(low, high), [1, 2, 3, 4, 5, 6, 21, 22, 23, 24, 25, 26], NOTHING_ELSE)!;
    expect(at.x).toBeCloseTo(L * Math.sin(Math.PI / 3) + L / 2, 9);
    expect(at.y).toBeCloseTo(3 * L + 0.75 * L, 9);
  });

  it("over the port past a label at the structure's right: an OH there", () => {
    const { model, labels } = phenol(1);
    const at = make3dButtonAt(model, [1, 2, 3, 4, 5, 6, 7], { ...NOTHING_ELSE, labels })!;
    const oh = labels.get(7)!;
    expect(oh.x1).toBeGreaterThan(2 * L);
    expect(at.x).toBeCloseTo(oh.x1 + SET_PAD, 9);
  });

  it("at 150 %: level with the handle over the atoms as drawn, over the port, clear of the drawn ink - and moved up just clear of the magnification mark where that would reach it", () => {
    const { model, layout, labels } = phenol(1.5);
    const at = make3dButtonAt(model, [1, 2, 3, 4, 5, 6, 7], { ...NOTHING_ELSE, labels })!;
    // (the atoms as drawn: the ring's top atoms 1.5 times as far out)
    expect(at.y).toBeCloseTo(1.5 * L * Math.sin(Math.PI / 3) + 0.75 * L, 9);
    expect(at.x).toBe(selectionFrame(model, new Set([1, 2, 3, 4, 5, 6, 7]), [], new Set(), STYLE_3D, {}, {}, labels)!.x1);
    // (its foot over the ink's top as the page draws it)
    expect(at.y - R).toBeGreaterThan(layout.bounds.max.y);
    // (the mark stands on the top edge the mark is put by)
    expect(at.marks).toHaveLength(1);
    expect(at.marks[0]).toMatchObject({ magnified: true, signed: false });
    expect(at.marks[0].top).toBeCloseTo(drawnBox(model).maxY, 9);
    // (close in, the mark is short on the page: the button stays level with the handle; far out, the mark is tall: just clear above it)
    expect(make3dButtonHigh(at, R, 100)).toBe(at.y);
    const far = 10;
    const up = make3dButtonHigh(at, R, far);
    expect(up).toBeGreaterThan(at.y);
    expect(up - R).toBeCloseTo(at.marks[0].top + (MARK_HIGH_PX + 1) / far, 9);
  });

  it("with a notice (read from a figure, a part unsure): its sign hangs beside the corner, under its top - the button stays level with the handle at every zoom, clear above the sign", () => {
    const { model, labels } = phenol(1);
    const read = readWithUnsureO(model);
    const at = make3dButtonAt(read, [1, 2, 3, 4, 5, 6, 7], { ...NOTHING_ELSE, labels })!;
    const top = drawnBox(read).maxY;
    expect(at.marks).toHaveLength(1);
    expect(at.marks[0]).toMatchObject({ magnified: false, signed: true });
    expect(at.marks[0].top).toBeCloseTo(top, 9);
    // (known answer: three quarters of a bond over the ring's top atoms - its foot half a bond over the top edge, the sign's own top,
    //  at every zoom: the sign hangs under that edge, scaled with the page as the button is)
    expect(at.y).toBeCloseTo(L * Math.sin(Math.PI / 3) + 0.75 * L, 9);
    for (const zoom of [0.5, 2, 10, 40, 200]) expect(make3dButtonHigh(at, R, zoom)).toBe(at.y);
    expect(at.y - R - top).toBeGreaterThan(pageLength(NOTES_MARK_PX));
    // (brought down into the view by its top edge, it comes no lower than just clear above the sign: its foot a screen pixel over
    //  the top edge - and no higher than its own place)
    const zoom = 20;
    const down = clearOfMarks({ x: at.x, y: top }, { x: at.x, y: at.y }, at.marks, R, zoom);
    expect(down.x).toBe(at.x);
    expect(down.y - R).toBeCloseTo(top + 1 / zoom, 9);
    expect(clearOfMarks({ x: at.x, y: at.y - 0.01 }, { x: at.x, y: at.y }, at.marks, R, zoom)).toEqual({ x: at.x, y: at.y - 0.01 });
    // (none: where it is brought to)
    expect(clearOfMarks({ x: at.x, y: top }, { x: at.x, y: at.y }, [], R, zoom)).toEqual({ x: at.x, y: top });
  });

  it("with a grey mark (read from a figure, said to be checked): at the same corner as the sign, the button kept clear of it alike", () => {
    const { model, labels } = phenol(1);
    const read = readWithUnsureO(model);
    const checked = { ...read, atoms: read.atoms.map((a) => (a.seen ? { ...a, seen: { ...a.seen, checked: true as const } } : a)) };
    const at = make3dButtonAt(checked, [1, 2, 3, 4, 5, 6, 7], { ...NOTHING_ELSE, labels })!;
    expect(at.marks).toHaveLength(1);
    expect(at.marks[0]).toMatchObject({ magnified: false, signed: true });
    expect(at.marks[0].top).toBeCloseTo(drawnBox(checked).maxY, 9);
    // (drawn by hand: no mark)
    expect(make3dButtonAt(model, [1, 2, 3, 4, 5, 6, 7], { ...NOTHING_ELSE, labels })!.marks).toEqual([]);
  });

  it("with a layout's mark (a centre whose wedges Clean-up took off, ringed): its notice's sign at the same corner, the button kept clear of it alike", () => {
    const { model, labels } = phenol(1);
    const atoms = model.atoms.map((a) => (a.id === 1 ? { ...a, unsure: unwedgedMark(a, model.bonds, "they are drawn crossed, saying neither way round") } : a));
    const marked = { ...model, atoms } as Model;
    const at = make3dButtonAt(marked, [1, 2, 3, 4, 5, 6, 7], { ...NOTHING_ELSE, labels })!;
    expect(at.marks).toHaveLength(1);
    expect(at.marks[0]).toMatchObject({ magnified: false, signed: true });
    expect(at.marks[0].top).toBeCloseTo(drawnBox(marked).maxY, 9);
  });

  it("with a notice and shown at 150 %: the sign and the magnification mark in one row over the corner, the button just clear above the row where it would reach it", () => {
    const { model, labels } = phenol(1.5);
    const read = readWithUnsureO(model);
    const at = make3dButtonAt(read, [1, 2, 3, 4, 5, 6, 7], { ...NOTHING_ELSE, labels })!;
    const top = drawnBox(read).maxY;
    expect(at.marks).toHaveLength(1);
    expect(at.marks[0]).toMatchObject({ magnified: true, signed: true });
    // (close in, the row is short on the page: level with the handle)
    expect(make3dButtonHigh(at, R, 100)).toBe(at.y);
    // (far out, the row is tall: its head the magnification mark's, 20 screen pixels - the sign in the row, its middle level with the
    //  mark's, reaches 10 screen pixels and half its own height up - and the button's foot a screen pixel over it)
    const far = 10;
    expect(signLift(far, 1)).toBeLessThan(MARK_HIGH_PX / far);
    expect(make3dButtonHigh(at, R, far) - R).toBeCloseTo(top + (MARK_HIGH_PX + 1) / far, 9);
    // (very close in, the sign - scaled with the page - is the taller of the two: the head is its own)
    const close = 80;
    expect(cornerMarksReach(at.marks[0], close)!.head - top).toBeCloseTo(MARK_HIGH_PX / 2 / close + pageLength(NOTES_MARK_PX) / 2, 9);
    expect(cornerMarksReach(at.marks[0], close)!.head - top).toBeGreaterThan(MARK_HIGH_PX / close);
    // (and of a structure without its notice: just the magnification mark, as before)
    const sure = make3dButtonAt(model, [1, 2, 3, 4, 5, 6, 7], { ...NOTHING_ELSE, labels })!;
    expect(sure.marks[0]).toMatchObject({ magnified: true, signed: false });
    expect(make3dButtonHigh(sure, R, far)).toBeCloseTo(make3dButtonHigh(at, R, far), 9);
  });

  it("clear above each structure's marks where several are selected: moved past a lower one onto a higher, past that too", () => {
    const zoom = 5;
    const marks = [
      { top: 0, magnified: true, signed: false },
      { top: MARK_HIGH_PX / zoom + R, magnified: true, signed: true },
    ];
    const up = make3dButtonHigh({ y: 0, marks }, R, zoom);
    const head = cornerMarksReach(marks[1], zoom)!.head;
    expect(up).toBeCloseTo(head + 1 / zoom + R, 9);
    // (clear of both)
    for (const m of marks) {
      const r = cornerMarksReach(m, zoom)!;
      expect(up - R > r.head || up + R < r.foot).toBe(true);
    }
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

describe("the 3D button's icon", () => {
  it("is the menu's icon: the same paths, drawn in lines on the 20-unit square as Meno's own icons are, from one home", () => {
    const menu = renderToStaticMarkup(MENU_ICONS.make3d);
    for (const d of MAKE3D_ICON_PATHS) expect(menu).toContain(`d="${d}"`);
    expect(menu).toContain('viewBox="0 0 20 20"');
    expect(menu).toContain('fill="none"');
    expect(menu).toContain('stroke-width="1.8"');
    expect(menu).toContain('stroke-linecap="round"');
    expect(menu).toContain('stroke-linejoin="round"');
    expect(menu).not.toContain("<text");
    // (the page's: the very same drawing, at the size it is asked for)
    const page = renderToStaticMarkup(pageIconDrawing("make3d")!(20));
    expect(page).toBe(menu);
    expect(renderToStaticMarkup(pageIconDrawing("make3d")!(96))).toContain('width="96"');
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
