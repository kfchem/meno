import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { crossedBehind, crossingsDrawn, type DrawnWedge } from "./crossed";
import { layout2D } from "../../../layout/engine";
import { perceive, type LayoutInput } from "../../../layout/perceive";
import { byStructure } from "../../../layout/ranks";
import { fromSmiles } from "../../../layout/testdata/fromSmiles";

// Known answers for which of two crossing bonds passes behind. The front and back of ginkgolide B's and halichondrin B's crossings were read off
// embedded solids of the given configuration, twenty of each, every one the same: the bonds 2.3 A apart at the least in ginkgolide B, 1.6 A in
// halichondrin B. Atoms are named by their places in the SMILES.

const root = fileURLToPath(new URL("../../../../../", import.meta.url));
const bench = ["molecules.json", "heldout.json"].flatMap((f) => JSON.parse(readFileSync(resolve(root, "scripts/layout", f), "utf8")).molecules as { name: string; smiles?: string }[]);
const smilesOf = (name: string) => bench.find((m) => m.name === name)!.smiles!;
const mirrored = (smiles: string) => smiles.replace(/@@?/g, (c) => (c === "@" ? "@@" : "@"));

type Pt = { x: number; y: number };
type Drawing = { input: LayoutInput; at: Pt[]; depth: (number | undefined)[]; wedges: DrawnWedge[] };

function drawing(input: LayoutInput): Drawing {
  const laid = layout2D(input);
  return { input, at: input.atoms.map((_, i) => ({ x: laid.x[i], y: laid.y[i] })), depth: input.atoms.map((_, i) => laid.depth[i] ?? undefined), wedges: laid.wedges.filter((w) => w.to >= 0) };
}

/** What is said of a drawing's crossings, each "back a-b, front c-d" by the atoms' places, in order; every depth the drawing has left out of the question. */
function said({ input, at, wedges }: Drawing, name = (a: number) => a): string[] {
  const mol = perceive(input);
  const ends = (k: number) => [name(input.bonds[k].a), name(input.bonds[k].b)].sort((p, q) => p - q).join("-");
  return crossedBehind(mol, at, wedges, byStructure(mol), crossingsDrawn(input.bonds, at)).map(({ back, front }) => `${ends(back)} behind ${ends(front)}`).sort();
}

const GINKGOLIDE = ["12-15 behind 8-10", "15-26 behind 8-9"];
// (ginkgolide B as it is laid out: once for all that is asked of it)
let ginkgolide: Drawing;
beforeAll(() => {
  ginkgolide = drawing(fromSmiles(smilesOf("Ginkgolide B")));
}, 60000);

describe("which of two crossing bonds passes behind, from the configuration", () => {
  it("ginkgolide B: the lactone's two bonds that cross a ring's in front, the ring's bonds behind", () => {
    const d = ginkgolide;
    expect(crossingsDrawn(d.input.bonds, d.at)).toHaveLength(2);
    expect(said(d)).toEqual(GINKGOLIDE);
  });

  it("its mirror image in the same places: front and back exchanged; laid out by itself, as its own solid is", () => {
    const d = ginkgolide;
    const other = fromSmiles(mirrored(smilesOf("Ginkgolide B")));
    const exchanged = d.wedges.map((w): DrawnWedge => ({ ...w, stereo: w.stereo === "up" ? "down" : "up" }));
    expect(said({ ...d, input: other, wedges: exchanged })).toEqual(["8-10 behind 12-15", "8-9 behind 15-26"]);
    // (reflected on the page as well, the wedges as they were: seen from the same side, the lactone in front again)
    expect(said({ ...d, input: other, at: d.at.map((p) => ({ x: -p.x, y: p.y })) })).toEqual(GINKGOLIDE);
    const own = drawing(other);
    const turned = own.at.reduce((s, p, i) => s + Math.sign((p.x - own.at[8].x) * (d.at[i].x - d.at[8].x)), 0);
    expect(said(own)).toHaveLength(2);
    expect(turned).not.toBe(0);
  });

  it("halichondrin B: the crossing where its caged ketal meets the ring beside it", () => {
    expect(said(drawing(fromSmiles(smilesOf("Halichondrin B"))))).toEqual(["15-16 behind 14-23"]);
  });

  it("the same with the atoms in another order", () => {
    const d = ginkgolide;
    const { input } = d;
    const n = input.atoms.length;
    // (atom i goes to place to(i): a stride through the list; its bonds in reverse)
    const to = (i: number) => (i * 7 + 3) % n;
    const from = new Map(input.atoms.map((_, i) => [to(i), i]));
    const place = <T,>(list: readonly T[]) => list.map((_, k) => list[from.get(k)!]);
    const moved = (nb: number) => (nb < 0 ? nb : to(nb));
    const mixed: LayoutInput = {
      ...input,
      atoms: place(input.atoms).map((a) => (a.tetra ? { ...a, tetra: { ...a.tetra, neighbours: a.tetra.neighbours.map(moved) as typeof a.tetra.neighbours } } : a)),
      bonds: [...input.bonds].reverse().map((b) => ({ ...b, a: to(b.a), b: to(b.b) })),
    };
    const wedges = d.wedges.map((w) => ({ ...w, from: to(w.from), to: to(w.to) }));
    expect(said({ input: mixed, at: place(d.at), depth: [], wedges }, (a) => from.get(a)!)).toEqual(GINKGOLIDE);
  });

  it("cages drawn with depth: where the solid says it, it says what the drawing's own depth does", () => {
    let says = 0;
    for (const name of ["Morphine", "Cocaine", "Strychnine", "Camphor", "Quinine", "Artemisinin", "Gibberellic acid"]) {
      const row = bench.find((m) => m.name === name);
      if (!row?.smiles) continue;
      const d = drawing(fromSmiles(row.smiles));
      const mol = perceive(d.input);
      const crossings = crossingsDrawn(d.input.bonds, d.at);
      for (const { back, front } of crossedBehind(mol, d.at, d.wedges, byStructure(mol), crossings)) {
        const x = crossings.find((c) => (c.p === back && c.q === front) || (c.p === front && c.q === back))!;
        const z = (k: number, t: number) => d.depth[d.input.bonds[k].a]! + (d.depth[d.input.bonds[k].b]! - d.depth[d.input.bonds[k].a]!) * t;
        const [zp, zq] = [z(x.p, x.t), z(x.q, x.u)];
        if (Number.isNaN(zp) || Number.isNaN(zq)) continue;
        expect(back === x.p ? zp < zq : zq < zp, `${name}: bond ${back} behind ${front}`).toBe(true);
        says++;
      }
    }
    expect(says).toBeGreaterThanOrEqual(2);
  });
});

describe("where nothing says the depth, no bond is said to be behind", () => {
  it("ginkgolide B typed without its configuration", () => {
    const d = drawing(fromSmiles(smilesOf("Ginkgolide B").replace(/\[C@@?H?\]/g, "C")));
    expect(d.wedges).toEqual([]);
    expect(crossingsDrawn(d.input.bonds, d.at).length).toBeGreaterThan(0);
    expect(said(d)).toEqual([]);
  });

  it("ginkgolide B with one ring junction beside the crossing left open, and no wedge at the four atoms", () => {
    const d = ginkgolide;
    const open = (centre: number) => ({ ...d, input: { ...d.input, atoms: d.input.atoms.map((a, i) => (i === centre ? { ...a, tetra: undefined } : a)) }, wedges: [] });
    expect(said({ ...d, wedges: [] })).toEqual(GINKGOLIDE);
    // (7 and 12: where three rings meet, and where the crossing's own bond starts)
    expect(said(open(7))).toEqual([]);
    expect(said(open(12))).toEqual([]);
  });

  it("a wedge that says the other way: neither is taken", () => {
    const d = ginkgolide;
    // (a hash whose wide end is atom 9: that end of 8-9 behind the page, where the solid has 8-9 in front)
    expect(said({ ...d, wedges: [{ from: 13, to: 9, stereo: "down" }] })).toEqual(["12-15 behind 8-10"]);
  });

  it("rings that lie flat, drawn across each other: no depth between their bonds", () => {
    // (naphthalene with one ring's far atom pulled through the other ring)
    const input = fromSmiles("c1ccc2ccccc2c1");
    const d = drawing(input);
    const at = d.at.map((p, i) => (i === 1 ? { x: 2 * d.at[3].x - p.x + 0.3, y: 2 * d.at[3].y - p.y + 0.2 } : p));
    expect(crossingsDrawn(input.bonds, at).length).toBeGreaterThan(0);
    expect(said({ ...d, at })).toEqual([]);
  });

  it("a ring bound to another by a plain bond, drawn over it: how the two stand is not the configuration's to say", () => {
    // (the aryl ring on a bicyclic amine's N laid back over the amine's rings)
    const input = fromSmiles("C1C[C@H]2CCC[C@@H](C1)N2c1ccccc1");
    const d = drawing(input);
    const aryl = [10, 11, 12, 13, 14, 15].filter((i) => i < input.atoms.length);
    const at = d.at.map((p, i) => (aryl.includes(i) ? { x: 2 * d.at[9].x - p.x + 0.17, y: 2 * d.at[9].y - p.y + 0.11 } : p));
    const over = (k: number) => aryl.includes(input.bonds[k].a) || aryl.includes(input.bonds[k].b);
    const mol = perceive(input);
    const crossings = crossingsDrawn(input.bonds, at).filter(({ p, q }) => over(p) !== over(q));
    expect(crossings.length).toBeGreaterThan(0);
    expect(crossedBehind(mol, at, [], byStructure(mol), crossings)).toEqual([]);
  });
});

describe("the wedges and hashes at the atoms, where no solid says", () => {
  // (two chains bound end to end, bonds 0-1 and 3-4 crossing at the middle)
  const input = fromSmiles("CCCCC");
  const at = [{ x: 0, y: 0 }, { x: 2, y: 2 }, { x: 3, y: 1 }, { x: 2, y: 0 }, { x: 0, y: 2 }];
  const by = (...wedges: DrawnWedge[]) => said({ input, at, depth: [], wedges });

  it("a wedge's broad end is in front, a hash's behind; none, both ways at one atom, or the two bonds alike: nothing", () => {
    expect(by()).toEqual([]);
    expect(by({ from: 2, to: 1, stereo: "up" })).toEqual(["3-4 behind 0-1"]);
    expect(by({ from: 2, to: 1, stereo: "down" })).toEqual(["0-1 behind 3-4"]);
    expect(by({ from: 2, to: 1, stereo: "up" }, { from: 2, to: 3, stereo: "up" })).toEqual([]);
    expect(by({ from: 2, to: 1, stereo: "up" }, { from: 0, to: 1, stereo: "down" })).toEqual([]);
    // (the narrow end is in the page: it says nothing of its own atom)
    expect(by({ from: 1, to: 2, stereo: "up" })).toEqual([]);
  });
});
