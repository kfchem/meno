// An atom of four bonds read from a figure keeps the form the figure draws it in - the cross, a tert-butyl's fan, a CMe2's pair - at the
// style's angles, however wide the fan is drawn and however the drawing is turned. Each figure made for the test, of a common molecule.
import { describe, expect, it } from "vitest";
import { formDrawn, inFormsDrawn } from "../../../../lib/figure/fourBonds";
import type { FigureRead, ReadAtom, ReadBond } from "../../../../lib/figure/read";
import { modelOf } from "./figures";

const L = 20;
const DEG = Math.PI / 180;
type Pen = { atoms: { x: number; y: number; label?: string }[]; bonds: ReadBond[] };
const pen = (): Pen => ({ atoms: [{ x: 0, y: 0 }], bonds: [] });
/** An atom a bond away from atom `from`, `deg` degrees round from level: its number. */
function go(p: Pen, from: number, deg: number, label?: string, order: 1 | 2 | 3 = 1, more: Partial<ReadBond> = {}): number {
  p.atoms.push({ x: p.atoms[from].x + Math.cos(deg * DEG), y: p.atoms[from].y + Math.sin(deg * DEG), ...(label ? { label } : {}) });
  p.bonds.push({ a: from, b: p.atoms.length - 1, order, ...more });
  return p.atoms.length - 1;
}
/** A phenyl's six carbons on atom `from`, the way `deg`. */
function phenyl(p: Pen, from: number, deg: number): void {
  const first = go(p, from, deg);
  let last = first;
  [60, 0, -60, -120, 180].forEach((turn, k) => (last = go(p, last, deg + turn, undefined, k % 2 ? 2 : 1)));
  p.bonds.push({ a: last, b: first, order: 2 });
}
/** Three groups on atom `at`, a bond into it going the way `deg`: `wide` degrees apart. */
const fan = (p: Pen, at: number, deg: number, wide: number, label?: string) => [-wide, 0, wide].map((d) => go(p, at, deg + d, label));

/** The figure read, the whole of it turned by `turn` degrees, as it is put on the page. */
function put(p: Pen, turn = 0) {
  const [c, s] = [Math.cos(turn * DEG), Math.sin(turn * DEG)];
  const atoms: ReadAtom[] = p.atoms.map(({ x, y, ...a }) => ({ ...a, x: 100 + (x * c - y * s) * L, y: 100 - (x * s + y * c) * L }));
  const read: FigureRead = { atoms, bonds: p.bonds, bond: L, left: { letters: [] } };
  return modelOf(read, (x, y) => ({ sha256: "0", page: 0, x, y, bond: L }));
}
/** The gaps between the bonds of atom `i` (as drawn, from naught), going round from the widest, in whole degrees. */
function gaps(m: ReturnType<typeof put>, i: number): number[] {
  const u = m.atoms[i];
  const ways = m.bonds
    .flatMap((b) => (b.a === u.id ? [b.b] : b.b === u.id ? [b.a] : []))
    .map((id) => m.atoms.find((a) => a.id === id)!)
    .map((a) => Math.atan2(a.y - u.y, a.x - u.x) / DEG)
    .sort((p, q) => p - q);
  const out = ways.map((w, k) => Math.round((k + 1 < ways.length ? ways[k + 1] : ways[0] + 360) - w));
  const turned = out.map((_, k) => out.map((__, j) => out[(j + k) % out.length]));
  return turned.sort((p, q) => q.reduce((s, v, k) => s || v - p[k], 0))[0];
}
const TURNS = [0, 7, 15, 40, 90, 133, 180, 251, 300];
const CROSS = [90, 90, 90, 90];
const FAN = [120, 120, 60, 60];
const PAIR = [120, 90, 60, 90];

describe("an atom of four bonds read from a figure", () => {
  it("is in the form nearest to how all four of its bonds are drawn", () => {
    expect(formDrawn([90, 90, 90, 90])).toEqual(CROSS);
    expect(formDrawn([110, 70, 70, 110])).toEqual([120, 60, 60, 120]);
    expect(formDrawn([70, 110, 110, 70])).toEqual([60, 120, 120, 60]);
    expect(formDrawn([84, 70, 84, 122])).toEqual([90, 60, 90, 120]);
    expect(formDrawn([101, 99, 80, 80])).toEqual(CROSS);
    // (half way between two, the cross; near none of the three, none)
    expect(formDrawn([105, 75, 75, 105])).toEqual(CROSS);
    expect(formDrawn([180, 60, 60, 60])).toBeNull();
  });

  it("tert-butylbenzene: a fan drawn 50 to 74 degrees wide is a fan at 60, never a cross; a cross stays one", () => {
    for (const turn of TURNS) {
      for (const [wide, want] of [[50, FAN], [60, FAN], [65, FAN], [70, FAN], [74, FAN], [85, CROSS], [90, CROSS]] as const) {
        const p = pen();
        phenyl(p, 0, 180);
        fan(p, 0, 0, wide);
        expect([turn, wide, ...gaps(put(p, turn), 0)]).toEqual([turn, wide, ...want]);
      }
    }
  });

  it("a CMe2 in a chain, drawn with its two methyls 50 to 74 degrees apart, is the pair, and drawn as a cross a cross", () => {
    for (const turn of TURNS)
      for (const wide of [50, 60, 70, 74, 90]) {
        const p = pen();
        const chain = wide === 90 ? 180 : 120;
        phenyl(p, 0, 180);
        const on = go(p, 0, 180 - chain);
        go(p, on, 60 - (wide === 90 ? 60 : 0));
        const out = wide === 90 ? 90 : (180 + 180 - chain) / 2 + 180;
        if (wide === 90) [90, -90].forEach((d) => go(p, 0, d));
        else [-wide / 2, wide / 2].forEach((d) => go(p, 0, out + d));
        expect([turn, wide, ...gaps(put(p, turn), 0)]).toEqual([turn, wide, ...(wide === 90 ? CROSS : PAIR)]);
      }
  });

  it("a silyl ether's Si and its tert-butyl, each beside the other, are each in their own form: none comes out with four gaps of no form", () => {
    for (const turn of TURNS)
      for (const wide of [60, 66, 70, 74]) {
        // (phenyl-O-Si(CH3)2-C(CH3)3: the O at 180 and the tert-butyl at 60 from the Si, its methyls on the other side)
        const p = pen();
        p.atoms[0].label = "Si";
        const o = go(p, 0, 180, "O");
        phenyl(p, o, 120);
        const c = go(p, 0, 60);
        [-60 - wide / 2, -60 + wide / 2].forEach((d) => go(p, 0, d));
        fan(p, c, 60, wide);
        const m = put(p, turn);
        expect([turn, wide, gaps(m, 0), gaps(m, c)]).toEqual([turn, wide, PAIR, FAN]);
      }
  });

  it("moves nothing where a wedge says a configuration: its bonds are read by where they lie", () => {
    // (2-phenylbutan-2-ol, its OH wedged and its methyl hashed)
    const p = pen();
    phenyl(p, 0, 180);
    const on = go(p, 0, 60);
    go(p, on, 0);
    go(p, 0, -25, "OH", 1, { stereo: "up" });
    go(p, 0, -95, undefined, 1, { stereo: "down" });
    const m = put(p);
    expect(gaps(m, 0)).toEqual(PAIR);
    expect(m.bonds.filter((b) => b.stereo).map((b) => [b.stereo, b.narrow])).toEqual([["up", 1], ["down", 1]]);
  });

  it("keeps a tert-butyl's fan beside a stereocentre that its own wedge holds as it is drawn", () => {
    // (a stereocentre drawn as a cross, its wedge and hash side by side - at right angles exactly its wedge would lie straight across from a
    // plain bond and say nothing)
    const p = pen();
    phenyl(p, 0, 180);
    fan(p, 0, 0, 70);
    p.atoms.push({ x: 0, y: 8 });
    const c = p.atoms.length - 1;
    phenyl(p, c, 182);
    go(p, c, 88);
    go(p, c, 0, "OH", 1, { stereo: "up" });
    go(p, go(p, c, -90, undefined, 1, { stereo: "down" }), -30);
    const m = put(p);
    expect(gaps(m, 0)).toEqual(FAN);
    expect(gaps(m, c)).not.toEqual(CROSS);
  });

  it("a spiro centre goes by its rings, and a ring atom's two groups by its ring; a metal's neighbours stay as drawn; not one ring is bent", () => {
    // (spiro[3.4]octane, a ring of four and one of five drawn regular, each on its side: 90, 81, 108 and 81 degrees, near a cross)
    const spiro = pen();
    for (const [n, way] of [[4, 0], [5, 180]]) {
      let last = 0;
      for (let k = 0; k < n - 1; k++) last = go(spiro, last, way - 90 + 180 / n + (k * 360) / n);
      spiro.bonds.push({ a: last, b: 0, order: 1 });
    }
    const two = put(spiro);
    expect(two.bonds.map((b) => [b.a, b.b].map((id) => two.atoms.find((a) => a.id === id)!)).map(([a, b]) => Math.hypot(a.x - b.x, a.y - b.y).toFixed(3)).filter((l, _, all) => l !== all[0])).toEqual([]);
    expect(two.atoms.map((_, i) => gaps(two, i))).toEqual([[108, 81, 90, 81], ...[1, 2, 3].map(() => [270, 90]), ...[4, 5, 6, 7].map(() => [252, 108])]);
    const ring = pen();
    let last = 0;
    [0, 60, 120, 180, 240].forEach((d) => (last = go(ring, last, d)));
    ring.bonds.push({ a: last, b: 0, order: 1 });
    [205, 275].forEach((d) => go(ring, 0, d));
    const m = put(ring);
    expect(gaps(m, 0)).toEqual(PAIR);
    for (const i of [1, 2, 3, 4, 5]) expect(gaps(m, i)).toEqual([240, 120]);
    const metal = pen();
    metal.atoms[0].label = "Pd";
    [0, 100, 180, 280].forEach((d) => go(metal, 0, d, "Cl"));
    expect(gaps(put(metal), 0)).toEqual([100, 80, 100, 80]);
  });

  it("keeps the angles it has where a group turned to its form would lie on another atom or cross another bond", () => {
    // (a tert-butyl drawn as a fan and made a cross; beside it a second molecule, where its group would go)
    const at = (deg: number, r = 1) => ({ x: r * Math.cos(deg * DEG), y: r * Math.sin(deg * DEG) });
    const drawn = [{ x: 0, y: 0 }, at(180), at(70), at(0), at(-70)].map((q) => ({ ...q, el: "C" }));
    const made = [{ x: 0, y: 0 }, at(180), at(90), at(0), at(-90)];
    const own = [1, 2, 3, 4].map((b) => ({ a: 0, b, order: 1 }));
    const angle = (p: { x: number; y: number }[], i: number) => Math.round(Math.atan2(p[i].y - p[0].y, p[i].x - p[0].x) / DEG);
    expect([2, 3, 4].map((i) => angle(inFormsDrawn(made, drawn, own, 1), i))).toEqual([60, 0, -60]);
    for (const beside of [[at(60, 1.3), at(60, 2.3)], [at(86.6, 0.559), at(33.4, 0.559)]]) {
      const got = inFormsDrawn([...made, ...beside], [...drawn, ...beside.map((q) => ({ x: q.x + 9, y: q.y + 9, el: "C" }))], [...own, { a: 5, b: 6, order: 1 }], 1);
      expect([2, 3, 4].map((i) => angle(got, i))).toEqual([90, 0, -90]);
    }
  });
});
