import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { moleculesToEditorModel, readMoleculesFromText } from "../../../../utils/importers";
import { cipMarksOf } from "../chem/cipMarks";
import { blockOf } from "../chem/blocks3d";
import { blocksRead, leftByMeno } from "../chem/menoIsomers";
import type { Atom, Bond, Model } from "../store/types";
import { dropOutcome } from "../utils/dropOutcome";
import { editorModelOf } from "../utils/io";
import { chairDrawing, FIRST_FORM, seenPlaces } from "./chair";
import { projectionsIn } from "./rings";
import { measured } from "../../../../testing/timeouts";

// A chair's centres as the page marks them (chem/cipMarks) and as the step to 3D reads them (chem/make3d `blockOf`: the molblock, its R and S
// read back from it, and what Meno's own count leaves open, chem/menoIsomers `leftByMeno`) - the same at every centre, before and after two
// groups are exchanged (docs/EDITOR-2D.md, *Projections*) or one is moved to its atom's free place. The chair's two middle atoms - the low
// point of its upper line, the high point of its lower - draw their axial bond across the ring: their two groups stand on either side of the
// ring bonds, which a wedge and hashes cannot say (lib/layout/stereo `placeStereo`), and one wedge does.

const PICTURES: { form: 0 | 1; flip: boolean }[] = [
  { form: FIRST_FORM, flip: false },
  { form: FIRST_FORM, flip: true },
  { form: 0, flip: false },
  { form: 0, flip: true },
];
const pictured = (p: { form: 0 | 1; flip: boolean }) => chairDrawing({ at: { x: 0, y: 0 }, form: p.form, flip: p.flip, firstId: 1, firstBondId: 100 });
const plain = (d: ReturnType<typeof pictured>): Model => ({ atoms: d.atoms, bonds: d.bonds });

/** Where a group's atom stands at atom `id`'s `kind` of place, as the page draws it. */
function placeOf(m: Model, id: number, kind: "axial" | "equatorial") {
  const found = projectionsIn(m).find((p) => p.ring.includes(id))!;
  const k = found.index.get(id)!;
  const here = m.atoms.find((a) => a.id === id)!;
  const p = seenPlaces(found.drawing, k).find((q) => q.free.kind === kind)!;
  return { x: here.x + p.place.x - found.drawing.atoms[k].x, y: here.y + p.place.y - found.drawing.atoms[k].y };
}

/** A group drawn on `on` at its `kind` of place: its first atom `el`, then a carbon for each of `turns` (degrees, up the page from the right), drawn flat. */
type Group = { el: string; turns: number[] };
let nextId = 2000;
function withGroup(m: Model, on: number, kind: "axial" | "equatorial", g: Group): { m: Model; id: number } | null {
  const at = placeOf(m, on, kind);
  const id = nextId++;
  let out: Model = { atoms: [...m.atoms, { id, el: g.el, r: 0.9, ...at } as Atom], bonds: [...m.bonds, { id: nextId++, a: on, b: id, order: 1 } as Bond] };
  let tip = { id, ...at };
  for (const deg of g.turns) {
    const end = { x: tip.x + L * Math.cos((deg * Math.PI) / 180), y: tip.y + L * Math.sin((deg * Math.PI) / 180) };
    if (out.atoms.some((a) => Math.hypot(a.x - end.x, a.y - end.y) < 0.25 * L)) return null;
    const next = nextId++;
    out = { atoms: [...out.atoms, { id: next, el: "C", r: 0.9, ...end } as Atom], bonds: [...out.bonds, { id: nextId++, a: tip.id, b: next, order: 1 } as Bond] };
    tip = { id: next, ...end };
  }
  return { m: out, id };
}
const must = <T,>(x: T | null): T => {
  if (!x) throw new Error("not drawn");
  return x;
};

/** Group `moving` let go on its atom's other place: the drawing after, as the page makes it, and whether it was an exchange or a move. */
function dropped(m: Model, moving: number, on: number, to: "axial" | "equatorial"): { m: Model; how: "swap" | "move" | "other" } {
  const out = dropOutcome(m, moving, placeOf(m, on, to), { x: 0, y: 0 }, false);
  const moves = new Map<number, { x: number; y: number }>("swap" in out ? out.swap.map((p) => [p.id, p]) : "move" in out ? [[moving, out.move]] : []);
  const atoms = m.atoms.map((a) => (moves.has(a.id) ? { ...a, ...moves.get(a.id)! } : a));
  return { m: { atoms, bonds: m.bonds }, how: "swap" in out ? "swap" : "move" in out ? "move" : "other" };
}

const shownAll = (m: Model): Model => ({ ...m, atoms: m.atoms.map((a) => ({ ...a, stereoShown: true })) });

/** Each centre's R or S as the page marks it, as the step to 3D's molblock says it, and the atoms that step leaves open. */
function readings(m: Model): { page: Map<number, string>; made: Map<number, string>; open: number[] } {
  const page = new Map([...cipMarksOf(shownAll(m)).centres].filter(([, x]) => x === "R" || x === "S"));
  const block = blockOf(m);
  const read = blocksRead([block.molblock])!;
  const open = leftByMeno([block.molblock], read).left.atoms.map((i) => block.atoms[i]);
  const back = editorModelOf(moleculesToEditorModel(readMoleculesFromText(block.molblock, "mol"), { asWritten: true }).model);
  const marks = cipMarksOf(shownAll(back)).centres;
  const made = new Map<number, string>();
  back.atoms.forEach((a, i) => {
    const x = marks.get(a.id);
    if (block.atoms[i] != null && (x === "R" || x === "S")) made.set(block.atoms[i], x);
  });
  return { page, made, open };
}

/** What parts the two readings: a centre marked on the page and not said in the molblock, or said otherwise, or left open. */
function parted(m: Model): string[] {
  const r = readings(m);
  const ids = new Set([...r.page.keys(), ...r.made.keys()]);
  return [...[...ids].flatMap((id) => (r.page.get(id) === r.made.get(id) ? [] : [`atom ${id}: page ${r.page.get(id)}, 3D ${r.made.get(id)}`])), ...r.open.map((id) => `atom ${id} left open`)];
}

const other = (x: string | undefined) => (x === "R" ? "S" : x === "S" ? "R" : x);
const C: Group = { el: "C", turns: [] };
const O: Group = { el: "O", turns: [] };
// (chains of two and three carbons drawn flat at the bond tool's angles, straight out and folded back under the ring)
const CHAINS: Group[] = [30, 150, 210, 330].flatMap((p) => [{ el: "C", turns: [p] }, ...[30, 150, 210, 330].map((q) => ({ el: "C", turns: [p, q] }))]);

describe("a chair's centres read alike by the page's marks and by the step to 3D", () => {
  it("(1S,2R)-1,2-dimethylcyclohexan-1-ol on the middle atom of the lower line: OH axial, read S by both, R once its methyl and OH are exchanged", () => {
    // (form 1: ring atom 3 the high point of the lower line, 4 the right end. Worked by hand in the drawing's own frame - x right, y up the
    //  page, z toward the eye, the chair's atoms at their depth and each group along its place's direction: at C1 (atom 3) OH > C2 (C,C,H) >
    //  C6 (C,H,H) > CH3, the triple product of OH, C2 and C6 from C1 positive - counterclockwise with the methyl away - S; at C2 (atom 4)
    //  C1 > C3 > CH3 > H, the product negative - R. Exchanged, OH and methyl change places at C1: R.)
    const d = pictured({ form: FIRST_FORM, flip: false });
    const me = must(withGroup(plain(d), 3, "equatorial", C));
    const oh = must(withGroup(me.m, 3, "axial", O));
    const m = must(withGroup(oh.m, 4, "equatorial", C)).m;
    const before = readings(m);
    expect(before.page.get(3)).toBe("S");
    expect(before.page.get(4)).toBe("R");
    expect(parted(m)).toEqual([]);
    const after = dropped(m, me.id, 3, "axial");
    expect(after.how).toBe("swap");
    const now = readings(after.m);
    expect(now.page.get(3)).toBe("R");
    expect(now.page.get(4)).toBe("R");
    expect(parted(after.m)).toEqual([]);
  });

  it("(1S,2S)-2-methylcyclohexan-1-ol on the middle atom of the upper line, both groups equatorial; its OH moved alone to the axial place, (1R,2S)", () => {
    // (form 1: ring atom 6 the low point of the upper line, 1 the left end. By hand as above: at C1 (atom 6) OH > C2 (atom 1: C,C,H) > C6
    //  (atom 5: C,H,H) > H, the product positive - S; at C2 (atom 1) C1 > C3 (atom 2) > CH3 > H, positive - S: trans, as diequatorial
    //  neighbours are. The OH moved to the axial place, the other face: C1 R, C2 S - cis.)
    const d = pictured({ form: FIRST_FORM, flip: false });
    const oh = must(withGroup(plain(d), 6, "equatorial", O));
    const m = must(withGroup(oh.m, 1, "equatorial", C)).m;
    expect(readings(m).page.get(6)).toBe("S");
    expect(readings(m).page.get(1)).toBe("S");
    expect(parted(m)).toEqual([]);
    const after = dropped(m, oh.id, 6, "axial");
    expect(after.how).toBe("move");
    expect(readings(after.m).page.get(6)).toBe("R");
    expect(readings(after.m).page.get(1)).toBe("S");
    expect(parted(after.m)).toEqual([]);
  });

  it("at every ring atom of both forms and their flips, a one-atom group with any group, before and after the exchange, and a lone group moved", () => {
    let exchanged = 0;
    let moved = 0;
    for (const p of PICTURES) {
      const d = pictured(p);
      for (let k = 0; k < 6; k++) {
        const at = d.ring[k];
        // (a methyl on the next atom, so that the atom is a centre)
        const m0 = must(withGroup(plain(d), d.ring[(k + 1) % 6], "equatorial", C)).m;
        for (const one of [C, O]) {
          for (const g of [C, O, ...CHAINS]) {
            for (const oneAt of ["equatorial", "axial"] as const) {
              const gAt = oneAt === "equatorial" ? "axial" : "equatorial";
              const a = must(withGroup(m0, at, oneAt, one));
              const b = withGroup(a.m, at, gAt, g);
              if (!b) continue;
              const said = `form ${p.form}${p.flip ? " flipped" : ""}, atom ${k}, ${one.el} ${oneAt}, ${g.el}${g.turns.join("/")} ${gAt}`;
              const was = readings(b.m);
              expect(parted(b.m), said).toEqual([]);
              const after = dropped(b.m, a.id, at, gAt);
              expect(after.how, said).toBe("swap");
              exchanged++;
              const now = readings(after.m);
              expect(parted(after.m), said).toEqual([]);
              for (const [id, x] of was.page) expect(now.page.get(id), `${said}: atom ${id}`).toBe(id === at ? other(x) : x);
            }
          }
        }
        for (const one of [C, O]) {
          for (const from of ["equatorial", "axial"] as const) {
            const a = must(withGroup(m0, at, from, one));
            const said = `form ${p.form}${p.flip ? " flipped" : ""}, atom ${k}, ${one.el} alone, ${from}`;
            const was = readings(a.m);
            expect(was.page.get(at), said).toMatch(/^[RS]$/);
            expect(parted(a.m), said).toEqual([]);
            const after = dropped(a.m, a.id, at, from === "axial" ? "equatorial" : "axial");
            expect(after.how, said).toBe("move");
            moved++;
            expect(parted(after.m), said).toEqual([]);
            for (const [id, x] of was.page) expect(readings(after.m).page.get(id), `${said}: atom ${id}`).toBe(id === at ? other(x) : x);
          }
        }
      }
    }
    expect(exchanged).toBeGreaterThan(1000);
    expect(moved).toBe(96);
  }, measured(72_000));

  it("a chair with groups on five atoms, a three-carbon chain folded back under the ring on a middle atom: every centre read alike, before and after its exchange", () => {
    for (const flip of [false, true]) {
      // (form 1, its picture up the page or turned over: the upper line's left end, its low point, its right; the lower line's right end,
      //  its high point, its left - as the eye meets them, whichever way the page is turned)
      const d = pictured({ form: FIRST_FORM, flip });
      const [ul, um, lm, ll] = flip ? [1, 2, 5, 6] : [1, 6, 3, 2];
      const up = flip ? -1 : 1;
      let m = plain(d);
      m = must(withGroup(m, ul, "equatorial", C)).m;
      m = must(withGroup(m, ll, "equatorial", O)).m;
      m = must(withGroup(m, ll, "axial", C)).m;
      m = must(withGroup(m, um, "equatorial", C)).m;
      m = must(withGroup(m, um, "axial", C)).m;
      // (the chain at the equatorial place of the lower line's high point: its next bonds up and to the left, then down and to the left,
      //  crossing the axial bonds of its neighbours)
      const methyl = must(withGroup(m, lm, "axial", C));
      m = must(withGroup(methyl.m, lm, "equatorial", { el: "C", turns: [up > 0 ? 150 : 210, up > 0 ? 210 : 150] })).m;
      const said = flip ? "turned over" : "up the page";
      const was = readings(m);
      expect(was.page.get(lm), said).toMatch(/^[RS]$/);
      expect([ul, ll].map((id) => was.page.get(id)), said).toEqual([expect.stringMatching(/^[RS]$/), expect.stringMatching(/^[RS]$/)]);
      expect(parted(m), said).toEqual([]);
      // (its methyl dragged to the equatorial place: the chain goes to the axial one; and back)
      const after = dropped(m, methyl.id, lm, "equatorial");
      expect(after.how, said).toBe("swap");
      const now = readings(after.m);
      expect(parted(after.m), said).toEqual([]);
      for (const [id, x] of was.page) expect(now.page.get(id), `${said}: atom ${id}`).toBe(id === lm ? other(x) : x);
      const back = dropped(after.m, methyl.id, lm, "axial");
      expect(back.how, said).toBe("swap");
      expect(parted(back.m), said).toEqual([]);
      expect(readings(back.m).page).toEqual(was.page);
    }
  });
});
