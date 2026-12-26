import { describe, expect, it } from "vitest";
import { identity } from "../../../../lib/chem/identity";
import { structureFromSmiles } from "../chem/fromSmiles";
import { MENO } from "../../../../lib/chem/style";
import { identityOfDrawn, structureInputOf } from "../chem/identityOf";
import { shapeOfAtom } from "../chem/shapeOfAtom";
import type { Model } from "../store/types";
import { handsSettled } from "../utils/handsSettled";
import { smilesUnplaced } from "../utils/smilesDrawn";
import { drawingKey, drawnHash, hash, recordNow, type DrawnEntry } from "./entries";
import { enumerated } from "./enumerate";
import { runMenoDrawn } from "./meno";

// The two hands of an octahedron drawn with wedges, and a bipyramid's isomers, through what compares structures.

type Drawn = readonly [el: string, deg: number, kind?: "up" | "down"];
/** `el` with a bond to each of `spokes`, wedges narrow at it, and a chelate's two carbons joining each pair of `rings`. */
function round(el: string, spokes: readonly Drawn[], rings: readonly (readonly [number, number])[] = [], shift = 0): Model {
  const at = (deg: number, r: number) => ({ x: shift + r * Math.cos((deg * Math.PI) / 180), y: r * Math.sin((deg * Math.PI) / 180) });
  const atoms = [{ id: 1, el, x: shift, y: 0, r: 0.9 }, ...spokes.map(([e, deg], k) => ({ id: k + 2, el: e, r: 0.9, ...at(deg, 1.4) }))];
  const bonds: object[] = spokes.map(([, , kind], k) => ({ id: 100 + k, a: 1, b: k + 2, order: 1, ...(kind ? { stereo: kind, narrow: 1 } : {}) }));
  rings.forEach(([p, q], k) => {
    const [c, d] = [20 + 2 * k, 21 + 2 * k];
    const [t, u] = [spokes[p][1], spokes[q][1]];
    const middle = t + ((((u - t) % 360) + 540) % 360) - 180;
    atoms.push({ id: c, el: "C", r: 0.9, ...at(t + (middle - t) * 0.3, 2.6) }, { id: d, el: "C", r: 0.9, ...at(t + (middle - t) * 0.7, 2.6) });
    bonds.push({ id: 200 + 3 * k, a: p + 2, b: c, order: 1 }, { id: 201 + 3 * k, a: c, b: d, order: 1 }, { id: 202 + 3 * k, a: d, b: q + 2, order: 1 });
  });
  return { atoms, bonds } as Model;
}
const WEDGED: Drawn[] = [["N", 90], ["N", 30, "down"], ["N", 330, "up"], ["N", 270], ["N", 210, "up"], ["N", 150, "down"]];
/** [Co(en)3]3+ as the usual octahedron, its three rings on neighbouring bonds: one hand, and - wedges changed round - the other. */
const en3 = (hand: 1 | -1 | 0, shift = 0) =>
  round("Co", WEDGED.map(([el, deg, kind]) => [el, deg, !hand ? undefined : hand === 1 ? kind : kind === "up" ? "down" : kind === "down" ? "up" : undefined] as const), [[0, 1], [2, 3], [4, 5]], shift);
const bipyramid = (els: string) => round("Fe", els.split(" ").map((el, k) => [el, [90, 270, 0, 150, 210][k], ([undefined, undefined, undefined, "down", "up"] as const)[k]] as const));
const ids = (m: Model) => m.atoms.map((a) => a.id);
const entries = (models: readonly Model[], n: readonly number[] = []): DrawnEntry[] =>
  models.map((drawn, place) => ({ place, drawn, ...(n.length ? { record: { properties: { number: { value: n[place], unit: "none", status: "computed" } } } } : {}) }) as DrawnEntry);

describe("the hands of a complex drawn, where structures are compared", () => {
  it("Remove duplicates keeps both hands and takes out a second of one; not stated is a third", () => {
    const out = runMenoDrawn("duplicates", entries([en3(1), en3(-1), en3(1, 20), en3(0), bipyramid("N Cl Cl Cl Cl"), bipyramid("Cl Cl N Cl Cl"), bipyramid("Cl N Cl Cl Cl")]), {});
    if (!out.ok) throw new Error(out.said);
    expect(out.kept.map((e) => e.place)).toEqual([0, 1, 3, 4, 5]);
    expect(out.aside.map((e) => e.place)).toEqual([2, 6]);
  });

  it("Same as in Enumerate: two products that are mirror images only by the metal are two", () => {
    // (F and Cl across, two Br, and R1 and R2 on the two hashed bonds: R1 = Me with R2 = Et is the mirror image of the other way round)
    const drawn = round("Co", [["F", 90], ["Cl", 270], ["R#", 30, "down"], ["R#", 150, "down"], ["Br", 210, "up"], ["Br", 330, "up"]]);
    const template: Model = { ...drawn, atoms: drawn.atoms.map((a) => (a.el === "R#" ? { ...a, rgroups: [a.id - 3] } : a)) };
    const run = (m: Model) => {
      const r = enumerated(m, "R1: Me\nEt\nR2: Me\nEt");
      if (!r.ok) throw new Error(r.problems.join("; "));
      return [r.made.length, r.aside.length];
    };
    expect(run(template)).toEqual([4, 0]);
    expect(run({ ...template, bonds: template.bonds.map(({ stereo: _s, narrow: _n, ...b }) => b) })).toEqual([3, 1]);
  });

  it("each hand is its own compound in one key and one text, and as the SMILES that states it", () => {
    expect(new Set([1, -1, 0].map((h) => drawnHash(en3(h as 0), ids(en3(0))))).size).toBe(3);
    const smiles = (mark: string) => identity(smilesUnplaced(`[Co${mark}]123456.[NH2]1CC[NH2]2.[NH2]3CC[NH2]4.[NH2]5CC[NH2]6`).input).text;
    const drawn = [en3(1), en3(-1)].map((m) => identityOfDrawn(m).text);
    expect(new Set(drawn).size).toBe(2);
    // (its N of three bonds drawn with no charge carry one H, the SMILES's two: compared with those of the drawing)
    expect(new Set(["@OH1", "@OH2"].map((m) => smiles(m))).size).toBe(2);
  });

  it("a record an earlier Meno's file gave such a drawing stays its own; one of another structure, or one kept since, does not", () => {
    const page = en3(1);
    const { input } = structureInputOf(page);
    const { shaped, ...before } = input;
    expect(shaped).toHaveLength(1);
    // (its key as that Meno had it: the same structure, how its donors stand left out, and its wedges, which it did not read, in the drawing's own key)
    expect(identity(before).text).toBe(identityOfDrawn(en3(0)).text);
    const of = hash(`${identity(before).text}|as drawn|${drawingKey(page, ids(page))}`).toString(36);
    const file = (m: Model, key: string) => ({ ...m, sets: [], flow: { sets: [{ members: [{ structure: ids(m), record: { of: key, properties: {} } }] }] } });
    const settled = (m: Model, key: string) => {
      const out = handsSettled(file(m, key) as never, (d) => d as Model) as unknown as ReturnType<typeof file>;
      return out.flow.sets[0].members[0].record;
    };
    expect(settled(page, of).of).toBe(drawnHash(page, ids(page)));
    expect(recordNow(settled(page, of) as never, page, ids(page))?.stale).toBeUndefined();
    expect(recordNow({ of, properties: {} } as never, page, ids(page))?.stale).toBeDefined();
    expect(settled(page, "another").of).toBe("another");
    // (and with a hydrogen bond drawn to its metal, which is no bond of it)
    const metal = page.atoms.find((a) => a.el === "Co")!;
    const held: Model = { atoms: [...page.atoms, { ...metal, id: 990, el: "O", x: metal.x + 9 }], bonds: [...page.bonds, { id: 991, a: metal.id, b: 990, order: 1, hydrogen: true }] };
    const was = hash(`${identity(before).text}|as drawn|${drawingKey(held, ids(page))}`).toString(36);
    const out = handsSettled({ ...file(page, was), ...held } as never, (d) => d as Model) as unknown as ReturnType<typeof file>;
    expect(out.flow.sets[0].members[0].record.of).toBe(drawnHash(held, ids(page)));
    expect(drawnHash(held, ids(page))).not.toBe(was);
    expect(settled(en3(0), of).of).toBe(of);
    const kept: Model = { ...page, atoms: page.atoms.map((a, i) => (i ? a : { ...a, config: { about: { shape: "OC-6", sites: [2, 5, 4, 3, 7, 6] } } })) };
    expect(settled(kept, of).of).toBe(of);
  });
});

describe("a SMILES put down that states how the groups at its metal stand", () => {
  const put = async (smiles: string) => (await structureFromSmiles(smiles, MENO))!;
  it.each([
    ["Lambda", "F[Co@OH1](Cl)(Br)(I)([NH3])[OH2]", "Octahedron"],
    ["trans, whose hand sets nothing", "Cl[Co@OH1+]([NH3])([NH3])([NH3])([NH3])Cl", "Octahedron"],
    ["a bipyramid", "CP(C)(C)[Fe@TB1](C#O)(C#O)(C#O)C#O", "Trigonal bipyramid; C and P on the axis"],
  ])("%s: its menu says so on the page", async (_name, smiles, said) => {
    const m = await put(smiles);
    const metal = m.atoms.find((a) => a.el === "Co" || a.el === "Fe")!;
    expect(shapeOfAtom(m, metal.id)).toBe(said);
    expect(shapeOfAtom(m, m.atoms.find((a) => a.el === "Cl" || a.el === "C")!.id)).toBeUndefined();
  });

  it("a carbon that is a centre only through its two phosphorus atoms' places keeps its mark", () => {
    const text = (turn: string, q: string) => identity(smilesUnplaced(`Cl[C${turn}H](O[P@TB1](F)(F)(F)F)O[P@${q}](F)(F)(F)F`).input).text;
    expect(text("@", "TB9")).not.toBe(text("@@", "TB9"));
    expect(text("@", "TB1")).toBe(text("@@", "TB1"));
  });
});
