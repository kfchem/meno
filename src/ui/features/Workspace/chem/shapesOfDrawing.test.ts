import { describe, expect, it } from "vitest";
import { arrangementKey } from "../../../../lib/chem/arrangement";
import { identityKey, identityText } from "../../../../lib/chem/identity";
import { FORM_WITHIN, shapeDrawn, type Spoke } from "../../../../lib/chem/perception/shapeDrawn";
import { keptCentreMoved, keptCentreRead, keptFrom, marksOnly, withKept } from "../configuration/kept";
import { changesAgainstKept, changeWords, readingOf } from "../configuration/changes";
import type { Model } from "../store/types";
import { ARRANGEMENT_SAID, arrangementAs } from "../utils/arrangement";
import { smilesUnplaced } from "../utils/smilesDrawn";
import { drawingOf } from "./drawing";
import { identityInputOf, identityOfDrawn } from "./identityOf";
import { shapeSaid, shapesOfDrawing } from "./shapesOfDrawing";

// A centre drawn as IUPAC's recommendations on drawing stereochemistry have it (Brecher 2006, ST-2.9 to ST-2.11), against the same
// arrangement in space and the same written in a SMILES: both from the geometry, neither read back from Meno.

type Drawn = readonly [el: string, deg: number, kind?: "up" | "down"];
/** `el` with a bond to each of `spokes`, the page's y up, every wedge narrow at it - or at the donor, for those `wide`. */
function drawnRound(el: string, spokes: readonly Drawn[], wide: readonly number[] = []): Model {
  const at = (deg: number) => ({ x: 1.4 * Math.cos((deg * Math.PI) / 180), y: 1.4 * Math.sin((deg * Math.PI) / 180) });
  return {
    atoms: [{ id: 1, el, x: 0, y: 0, r: 0.9 }, ...spokes.map(([e, deg], k) => ({ id: k + 2, el: e, r: 0.9, ...at(deg) }))],
    bonds: spokes.map(([, , kind], k) => ({ id: 20 + k, a: 1, b: k + 2, order: 1 as const, ...(kind ? { stereo: kind, narrow: wide.includes(k) ? k + 2 : 1 } : {}) })),
  } as Model;
}
const text = (m: Model) => identityOfDrawn(m).text;
const typed = (smiles: string) => identityText(smilesUnplaced(smiles).input);

/** Each form: its bonds' angles and kinds, and where each of them points in space - x to the right, y up the page, z towards the reader. */
const [s, c] = [Math.sin(Math.PI / 3), 0.5];
const SPACE: [string, number, (readonly ["plain" | "up" | "down", number, readonly [number, number, number]])[]][] = [
  ["the usual octahedron", 25, [["plain", 90, [0, 1, 0]], ["plain", 270, [0, -1, 0]], ["down", 30, [1, 0, -1]], ["down", 150, [-1, 0, -1]], ["up", 210, [-1, 0, 1]], ["up", 330, [1, 0, 1]]]],
  ["the propeller", 25, [["up", 90, [0, 1.4, 1]], ["down", 270, [0, -1.4, -1]], ["up", 210, [-1.21, -0.7, 1]], ["down", 30, [1.21, 0.7, -1]], ["up", 330, [1.21, -0.7, 1]], ["down", 150, [-1.21, 0.7, -1]]]],
  ["four in the page", 25, [["plain", 0, [1, 0, 0]], ["plain", 90, [0, 1, 0]], ["plain", 180, [-1, 0, 0]], ["plain", 270, [0, -1, 0]], ["up", 45, [0, 0, 1]], ["down", 225, [0, 0, -1]]]],
  ["the usual bipyramid", 25, [["plain", 90, [0, 1, 0]], ["plain", 270, [0, -1, 0]], ["plain", 0, [1, 0, 0]], ["down", 150, [-c, 0, -s]], ["up", 210, [-c, 0, s]]]],
  ["the usual bipyramid from below", 25, [["plain", 90, [0, 1, 0]], ["plain", 270, [0, -1, 0]], ["plain", 0, [1, 0, 0]], ["up", 150, [-c, 0, s]], ["down", 210, [-c, 0, -s]]]],
  ["a bipyramid down its axis", 8, [["plain", 90, [0, 1, 0]], ["plain", 210, [-s, -c, 0]], ["plain", 330, [s, -c, 0]], ["up", 0, [0, 0, 1]], ["down", 180, [0, 0, -1]]]],
  ["a square pyramid", 25, [["plain", 90, [0, 1, 0]], ["down", 30, [1, -0.2, -1]], ["down", 150, [-1, -0.2, -1]], ["up", 210, [-1, -0.2, 1]], ["up", 330, [1, -0.2, 1]]]],
  ["a square pyramid from below", 25, [["plain", 90, [0, 1, 0]], ["up", 30, [1, -0.2, 1]], ["up", 150, [-1, -0.2, 1]], ["down", 210, [-1, -0.2, -1]], ["down", 330, [1, -0.2, -1]]]],
  ["a square pyramid, its base low", 25, [["plain", 90, [0, 1, 0]], ["down", 345, [1, -0.3, -1]], ["down", 195, [-1, -0.3, -1]], ["up", 240, [-1, -0.3, 1]], ["up", 300, [1, -0.3, 1]]]],
  ["a square pyramid from its apex", 25, [["plain", 0, [1, 0, -0.2]], ["plain", 90, [0, 1, -0.2]], ["plain", 180, [-1, 0, -0.2]], ["plain", 270, [0, -1, -0.2]], ["up", 45, [0, 0, 1]]]],
  ["a square pyramid, two of its base in the page", 8, [["plain", 90, [0, 1, 0]], ["plain", 0, [1, -0.2, 0]], ["plain", 180, [-1, -0.2, 0]], ["down", 45, [0, -0.2, -1]], ["up", 225, [0, -0.2, 1]]]],
];
const ELS = ["F", "Cl", "Br", "I", "N", "O"];
const flat = (x: "plain" | "up" | "down") => (x === "plain" ? undefined : x);

describe("how the donors of a centre of five or six stand, read from its wedges", () => {
  it.each(SPACE)("%s says what its places in space do, turned and bent", (_name, bend, spokes) => {
    // (each corner by its element: the drawing's donors in the drawn arrangement, against the key of the same places in 3D and of their mirror image)
    const els = ELS.slice(0, spokes.length);
    const key3d = (z: 1 | -1) =>
      arrangementKey(
        ["Co", ...els].map((el) => ({ el })),
        els.map((_, k) => ({ a1: 0, a2: k + 1, order: 1 })),
        [0, 0, 0, ...spokes.flatMap(([, , v]) => v.map((x, i) => (2 * x * (i === 2 ? z : 1)) / Math.hypot(...v)))],
      )!;
    expect(key3d(1)).not.toBe(key3d(-1));
    const drawn = (turn: number, bent = -1, by = 0) => drawnRound("Co", spokes.map(([kind, deg], k) => [els[k], deg + turn + (k === bent ? by : 0), flat(kind)] as const));
    // (the identity of the drawing as that key has it, no hydrogens counted on its donors)
    const as = (m: Model) => {
      const { input } = identityInputOf(m);
      return identityKey({ ...input, atoms: input.atoms.map((a) => ({ ...a, hs: 0 })) });
    };
    for (const turn of [0, 45, 90, 200]) expect(as(drawn(turn))).toBe(key3d(1));
    for (let k = 0; k < spokes.length; k++) for (const by of [bend, -bend]) expect(as(drawn(45, k, by)), `bond ${k} by ${by}`).toBe(key3d(1));
    // (its wedges changed round, and the page turned over: the mirror image)
    expect(as(drawnRound("Co", spokes.map(([kind, deg], k) => [els[k], deg, kind === "up" ? "down" : kind === "down" ? "up" : undefined] as const)))).not.toBe(key3d(1));
    expect(as(drawnRound("Co", spokes.map(([kind, deg], k) => [els[k], 180 - deg, flat(kind)] as const)))).toBe(key3d(-1));
  });

  it("is the arrangement the same marks of a SMILES state", () => {
    // (@OH1: from the first, the next four anticlockwise, the last across from it; @TB1: from the first, the next three anticlockwise)
    expect(text(drawnRound("Co", [["F", 90], ["O", 270], ["Cl", 30, "down"], ["Br", 150, "down"], ["I", 210, "up"], ["N", 330, "up"]]))).toBe(typed("F[Co@OH1](Cl)(Br)(I)([NH2])O"));
    expect(text(drawnRound("As", [["F", 90], ["O", 270], ["Cl", 0], ["Br", 150, "down"], ["I", 210, "up"]]))).toBe(typed("F[As@TB1](Cl)(Br)(I)O"));
  });

  it("states nothing for wedges in no form, or between two", () => {
    const none = (spokes: readonly Drawn[], wide: readonly number[] = []) => expect(shapesOfDrawing(drawnRound("Co", spokes, wide), drawingOf(drawnRound("Co", spokes, wide)))).toEqual([]);
    const usual: Drawn[] = [["F", 90], ["O", 270], ["Cl", 0], ["Br", 150, "down"], ["I", 210, "up"]];
    none(usual.map(([el, deg]) => [el, deg] as const));
    none(usual, [4]);
    // (three wedges, one of them on the axis; three solid side by side and three hashed, as a trigonal prism's)
    none([["F", 90, "up"], ["O", 270], ["Cl", 0], ["Br", 150, "down"], ["I", 210, "up"]]);
    none([["F", 60, "up"], ["O", 120, "up"], ["Cl", 90, "up"], ["Br", 240, "down"], ["I", 300, "down"], ["N", 270, "down"]]);
    // (a bond further than the form allows)
    none([["F", 90 + 2 * FORM_WITHIN + 5], ["O", 270], ["Cl", 0], ["Br", 165, "down"], ["I", 210, "up"]]);
    // (half-way between a bipyramid down its axis and a square pyramid with two of its base in the page, which name other donors)
    const between: Spoke[] = [[0, "up"], [112.5, "plain"], [180, "down"], [217.5, "plain"], [322.5, "plain"]].map(([angle, kind]) => ({ angle, kind }) as Spoke);
    expect(shapeDrawn(between)).toBeNull();
    // (a double bond in the page is a plain one: a vanadyl's O at the apex)
    const vanadyl = drawnRound("V", [["O", 90], ["Cl", 30, "down"], ["Cl", 150, "down"], ["Cl", 210, "up"], ["Cl", 330, "up"]]);
    const double: Model = { ...vanadyl, bonds: vanadyl.bonds.map((b, k) => (k ? b : { ...b, order: 2 })) };
    expect(shapesOfDrawing(double, drawingOf(double)).map((x) => x.shape)).toEqual(["SPY-5"]);
  });

  const LAMBDA: Drawn[] = [["F", 90], ["O", 270], ["Cl", 30, "down"], ["Br", 150, "down"], ["I", 210, "up"], ["N", 330, "up"]];
  const keep = (m: Model) => withKept(m, new Set(m.atoms.map((a) => a.id)), keptFrom(m, readingOf(m)));

  it("is kept on the centre by its donors, and read from what is kept while they are its donors", () => {
    const kept = keep(drawnRound("Co", LAMBDA));
    expect(kept.atoms[0].config).toEqual({ about: { shape: "OC-6", sites: expect.arrayContaining([2, 3, 4, 5, 6, 7]) } });
    expect(text(kept)).toBe(text(marksOnly(kept)));
    // (still marked as laid out with nothing given: the wedges are the chemist's, and say it)
    const m = drawnRound("Co", LAMBDA);
    const marked: Model = { ...m, atoms: m.atoms.map((a, i) => (i ? a : { ...a, unsure: { said: [ARRANGEMENT_SAID], as: arrangementAs(a, m.atoms, m.bonds) } })) };
    expect(text(marked)).toBe(text(m));
    // (its marks taken away, as in the middle of a layout: what is kept says it still; another donor, and it says nothing)
    const bare: Model = { ...kept, bonds: kept.bonds.map(({ stereo: _s, narrow: _n, ...b }) => b) };
    expect(text(bare)).toBe(text(kept));
    const less: Model = { atoms: kept.atoms.slice(0, 6), bonds: bare.bonds.slice(0, 5) };
    expect(shapesOfDrawing(less, drawingOf(less))).toEqual([]);
  });

  it("is saved with its drawing, and copied with its donors", () => {
    const kept = keep(drawnRound("Co", LAMBDA));
    const { config } = kept.atoms[0];
    const ids = new Set(kept.atoms.map((a) => a.id));
    expect(keptCentreRead(JSON.parse(JSON.stringify(config)), ids)).toEqual(config);
    // (a file's that is not whole, or not of this drawing: none)
    const about = { shape: "OC-6", sites: [2, 3, 4, 5, 6, 7] };
    for (const wrong of [{ ...about, shape: "OC-7" }, { ...about, sites: [2, 3, 4, 5, 6] }, { ...about, sites: [2, 3, 4, 5, 6, 6] }, { ...about, sites: [2, 3, 4, 5, 6, 70] }]) expect(keptCentreRead({ about: wrong }, ids)).toBeUndefined();
    // (pasted, its atoms by other numbers in another order: the same compound, by what is kept alone)
    const to = new Map([1, 2, 3, 4, 5, 6, 7].map((id) => [id, 50 - 3 * id]));
    const pasted: Model = {
      atoms: kept.atoms.map((a) => ({ ...a, id: to.get(a.id)!, ...(a.config ? { config: keptCentreMoved(a.config, to)! } : {}) })).reverse(),
      bonds: kept.bonds.map(({ stereo: _s, narrow: _n, ...b }) => ({ ...b, a: to.get(b.a)!, b: to.get(b.b)! })),
    };
    expect(text(pasted)).toBe(text(kept));
    expect(keptCentreMoved(config!, new Map([...to].slice(0, 6)))).toBeUndefined();
  });

  it("an edit that turns it over, moves a donor past another or leaves it unstated says so; the chemist's own wedge does not", () => {
    const was = keep(drawnRound("Co", LAMBDA));
    const said = (now: Model, byHand = true) => (changesAgainstKept(was, now, { byHand })?.changes ?? []).map((c) => changeWords(now, c));
    const at = (spokes: Drawn[]) => ({ ...drawnRound("Co", spokes), atoms: drawnRound("Co", spokes).atoms.map((a, i) => (i ? a : was.atoms[0])) });
    const swap = (i: number, j: number) => LAMBDA.map(([el, deg, kind], k): Drawn => (k === i ? [el, LAMBDA[j][1], kind] : k === j ? [el, LAMBDA[i][1], kind] : [el, deg, kind]));
    expect(said(at(swap(0, 1)))).toEqual(["Co1: inverted"]);
    expect(said(at(swap(2, 3)))).toEqual(["Co1: the atoms round it arranged otherwise"]);
    expect(said({ ...was, atoms: was.atoms.map((a) => ({ ...a, x: a.x + 1 })) })).toEqual([]);
    const plain: Model = { ...was, bonds: was.bonds.map(({ stereo: _s, narrow: _n, ...b }) => b) };
    expect(said(plain, false)).toEqual(["Co1: now unspecified"]);
    expect(said(plain)).toEqual([]);
    // (one that sets nothing - fac, with two kinds of donor: the page turned over says nothing)
    const fac = LAMBDA.map(([, deg, kind], k): Drawn => [k % 2 ? "Cl" : "N", deg, kind]);
    const over = drawnRound("Co", fac.map(([el, deg, kind]) => [el, 180 - deg, kind]));
    expect(changesAgainstKept(keep(drawnRound("Co", fac)), over)?.changes).toEqual([]);
  });

  it("says in its menu's words what is stated, and what is not", () => {
    const said = (m: Model, across = true, matters = true) => shapeSaid(m, 1, across, () => matters);
    expect(said(drawnRound("Co", LAMBDA))).toBe("Octahedron");
    const plain = drawnRound("Co", LAMBDA.map(([el, deg]) => [el, deg] as const));
    expect([said(plain), said(plain, true, false), said(plain, false)]).toEqual(["Octahedron; mirror image not stated", "Octahedron", "No arrangement stated"]);
    expect(said(drawnRound("P", [["N", 90], ["Cl", 270], ["F", 0], ["F", 150, "down"], ["F", 210, "up"]]))).toBe("Trigonal bipyramid; N and Cl on the axis");
    expect(said(drawnRound("V", [["O", 90], ["F", 30, "down"], ["F", 150, "down"], ["F", 210, "up"], ["F", 330, "up"]]))).toBe("Square pyramid; O at the apex");
    expect(said(drawnRound("Fe", [["N", 90], ["Cl", 162], ["F", 234], ["F", 306], ["F", 18]]))).toBe("No arrangement stated");
    expect(shapeSaid(plain, 2, true, () => true)).toBeNull();
  });
});
