import { describe, expect, it } from "vitest";
import { identityText } from "../../../../lib/chem/identity";
import { usualForm } from "../../../../lib/chem/perception/shapeDrawn";
import { MENO } from "../../../../lib/chem/style";
import { GROUPS, porphyrin } from "../../../../lib/layout/testdata/tetrapyrroles";
import type { Model } from "../store/types";
import { smilesUnplaced } from "../utils/smilesDrawn";
import { mappedSmiles } from "../conversation/mapped";
import { drawnWritten } from "./drawnSmiles";
import { smilesDrawing } from "./fromSmiles";

// How the donors of a centre of four, five or six stand, in the SMILES Meno writes from a drawing (OpenSMILES: @SP1-3, @TB1-20, @OH1-30).

const typed = (s: string) => identityText(smilesUnplaced(s).input);
const drawn = (s: string) => smilesDrawing(s, MENO);
const written = async (s: string) => drawnWritten(await drawn(s));
const every = (n: number, of: string) => Array.from({ length: n }, (_, k) => of.replace("*", `${k + 1}`));
/** The drawing with its wedges taken off: plain bonds, which state no mirror image. */
const plain = (m: Model): Model => ({
  atoms: m.atoms.map(({ config: _kept, ...a }) => a),
  bonds: m.bonds.map(({ narrow: _narrow, config: _kept, ...b }) => ({ ...b, stereo: "none" as const })),
});

const en = (n: number, m: number) => `[NH2]${n}CC[NH2]${m}`;
const gly = (n: number, m: number) => `[NH2]${n}CC(=O)O${m}`;
const tris = (mark: number, l: typeof en, charge = "") => `[Co@OH${mark}${charge}]123456.${l(1, 2)}.${l(3, 4)}.${l(5, 6)}`;

describe("each mark, put down and written again", () => {
  // (its donors all unlike, each number of a class is a compound of its own; the text written in the order it was read is then that text)
  it.each([
    ["the 30 of an octahedron", every(30, "F[Co@OH*](Cl)(Br)(I)([NH3])[OH2]")],
    ["the 20 of a trigonal bipyramid", every(20, "S[As@TB*](F)(Cl)(Br)N")],
    ["the 3 of a square", every(3, "F[Pt@SP*-2](Cl)(Br)I")],
    ["those of an octahedron with a hydrogen drawn", every(30, "[H][Co@OH*](Cl)(Br)(I)([NH3])[OH2]")],
  ])("%s: the text it was, nothing left out", async (_name, texts) => {
    const out = await Promise.all(texts.map(written));
    expect(out.map((w) => w.smiles.replace(/<-|->/g, ""))).toEqual(texts);
    expect(out.filter((w) => w.left || w.unwritten.atoms.length)).toEqual([]);
  }, 60_000);
});

describe("complexes with donors alike", () => {
  const two = (a: number, b: number) => `O1[Co@OH${a}+2]23(O[Co@OH${b}+2]145([NH2]CC[NH2]4)[NH2]CC[NH2]5)([NH2]CC[NH2]2)[NH2]CC[NH2]3`;
  it.each([
    ["both hands of [Co(en)3]3+", [tris(1, en, "+3"), tris(2, en, "+3")]],
    // (an N across from another in the one, from an O in the other, each in both hands: mer and fac)
    ["the four Co(gly)3", [1, 2].flatMap((n) => [tris(n, gly), tris(n, gly).replace(gly(3, 4), "O3C(=O)C[NH2]4")])],
    ["the three [Co(en)2Cl2]+", [`[Co@OH1+]1234(Cl)Cl.${en(1, 2)}.${en(3, 4)}`, `[Co@OH2+]1234(Cl)Cl.${en(1, 2)}.${en(3, 4)}`, `Cl[Co@OH1+]1234Cl.${en(1, 2)}.${en(3, 4)}`]],
    ["the two Fe(CO)4(PMe3)", ["CP(C)(C)[Fe@TB1](C#O)(C#O)(C#O)C#O", "O#C[Fe@TB1](P(C)(C)C)(C#O)(C#O)C#O"]],
    ["the three PF3Cl2", ["Cl[P@TB1](F)(F)(F)Cl", "Cl[P@TB1](Cl)(F)(F)F", "F[P@TB1](Cl)(Cl)(F)F"]],
    ["cisplatin and transplatin", ["[NH3][Pt@SP1]([NH3])(Cl)Cl", "[NH3][Pt@SP1](Cl)([NH3])Cl"]],
    ["cis- and trans-Pt(gly)2", [1, 3].map((n) => `O1C(=O)C[NH2][Pt@SP${n}]12[NH2]CC(=O)O2`)],
    ["the three of two cobalts with two bridges", [two(1, 3), two(1, 4), two(2, 3)]],
  ])("%s: each written with its marks, and read back as itself", async (_name, texts) => {
    const out = await Promise.all(texts.map(written));
    expect(out.map((w) => typed(w.smiles))).toEqual(texts.map(typed));
    expect(new Set(texts.map(typed)).size).toBe(texts.length);
    expect(out.map((w) => w.left)).toEqual(texts.map(() => false));
  }, 60_000);

  it("writes the donors across that three plain lines draw, where the mirror image is the same compound", async () => {
    for (const s of ["Cl[Co@OH1+]([NH3])([NH3])([NH3])([NH3])Cl", "Cl[Co@OH1+](Cl)([NH3])([NH3])([NH3])[NH3]", "Cl[Co@OH1](Cl)(Cl)([NH3])([NH3])[NH3]", "Cl[Co@OH1](Cl)([NH3])(Cl)([NH3])[NH3]", "Cl[S@OH1](Cl)(F)(F)(F)F"]) {
      const lines = plain(await drawn(s));
      expect(lines.bonds.some((b) => b.stereo === "up" || b.stereo === "down")).toBe(false);
      expect(drawnWritten(lines)).toMatchObject({ smiles: s, left: false });
    }
  });
});

describe("what is not stated, or no mark says", () => {
  it("is written without a mark: [Co(en)3]3+ in plain bonds, and five plain bonds", async () => {
    for (const s of [tris(1, en, "+3"), "Cl[P@TB1](F)(F)(F)Cl"]) {
      const { smiles, left } = drawnWritten(plain(await drawn(s)));
      expect(smiles).not.toContain("@");
      expect(left).toBe(false);
      expect(typed(smiles)).toBe(typed(s.replace(/@(OH|TB)1/, "")));
    }
  });
  it("is said where its donors across tell something and its mirror image is another compound: Co(gly)3 in plain bonds", async () => {
    const m = plain(await drawn(tris(1, gly)));
    const { smiles, left, unwritten } = drawnWritten(m);
    expect(smiles).not.toContain("@");
    expect([left, unwritten.atoms]).toEqual([true, [m.atoms.find((a) => a.el === "Co")!.id]]);
  });
  it("has no mark where every arrangement is one compound: PtCl4 2-, Fe(CO)5, CoF6 3-", async () => {
    for (const s of ["Cl[Pt@SP1-2](Cl)(Cl)Cl", "O=C=[Fe@TB1](=C=O)(=C=O)(=C=O)=C=O", "F[Co@OH1-3](F)(F)(F)(F)F"]) expect(await written(s)).toMatchObject({ smiles: s.replace(/@(SP|TB|OH)1/, ""), left: false });
  });
  it("has none beside another centre that has: PtCl4 2- with cisplatin", async () => {
    expect((await written("Cl[Pt@SP1-2](Cl)(Cl)Cl.[NH3][Pt@SP1]([NH3])(Cl)Cl")).smiles).toBe("Cl[Pt-2](Cl)(Cl)Cl.[NH3][Pt@SP1]([NH3])(Cl)Cl");
  });
  it("is said of four groups drawn as a plain X at a metal that is not surely square planar, as a tetrahedral one is drawn too: a chromyl, a zinc", () => {
    const x = (el: string, groups: string[], order = 1): Model => ({
      atoms: [{ id: 1, el, x: 0, y: 0, r: 0.9 }, ...groups.map((g, k) => ({ id: k + 2, el: g, x: [1, 1, -1, -1][k], y: [1, -1, -1, 1][k], r: 0.9 }))],
      bonds: groups.map((g, k) => ({ id: 10 + k, a: 1, b: k + 2, order: g === "O" ? order : 1, stereo: "none" })),
    }) as unknown as Model;
    expect(drawnWritten(x("Cr", ["O", "O", "Cl", "Cl"], 2))).toMatchObject({ smiles: "[Cr](=O)(=O)(Cl)Cl", left: true, unwritten: { atoms: [1] } });
    expect(drawnWritten(x("Zn", ["Cl", "Cl", "Br", "Br"]))).toMatchObject({ smiles: "[Zn](Cl)(Cl)(Br)Br", left: true });
    // (a platinum(II) surely is, and so is any metal drawn with two wedges and two hashes)
    const platinum = x("Pt", ["Cl", "Cl", "Br", "Br"]);
    expect(drawnWritten({ ...platinum, atoms: platinum.atoms.map((a) => (a.el === "Pt" ? { ...a, charge: -2 } : a)) })).toMatchObject({ smiles: "[Pt@SP1-2](Cl)(Cl)(Br)Br", left: false });
    const nickel = x("Ni", ["Cl", "Cl", "Br", "Br"]);
    const wedged = { ...nickel, bonds: nickel.bonds.map((b, k) => ({ ...b, stereo: k === 1 || k === 2 ? ("up" as const) : ("down" as const), narrow: 1 })) };
    expect(drawnWritten(wedged)).toMatchObject({ smiles: "[Ni@SP1](Cl)(Cl)(Br)Br", left: false });
  });
  it("is not said where one ring holds all four donors, whose order round it says which lie across: haem b, a porphyrin's zinc, a zinc in a ring of twelve - and is said of the same four on a chain", async () => {
    for (const s of [porphyrin(GROUPS["haem b"], "[Fe]"), porphyrin(["C", "", "", "", "", "", "", ""], "[Zn]")]) {
      const { smiles, left, unwritten } = drawnWritten(plain(await drawn(s)));
      expect(smiles).not.toContain("@");
      expect([left, unwritten]).toEqual([false, { atoms: [], bonds: [] }]);
    }
    // (a zinc in the middle of a plain cross of donors, each two of them side by side joined by two carbons, but the last two where `closed` is false)
    const held = (donors: string[], closed: boolean) => {
      const ends = donors.map((el, k) => ({ id: k + 2, el, x: 1.5 * Math.cos((k * Math.PI) / 2 + 0.785), y: 1.5 * Math.sin((k * Math.PI) / 2 + 0.785) }));
      const links = ends.slice(0, closed ? 4 : 3).flatMap((_, k) => [0.5, 1.07].map((t, n) => ({ id: 10 + 2 * k + n, el: "C", x: 3 * Math.cos((k * Math.PI) / 2 + 0.785 + t), y: 3 * Math.sin((k * Math.PI) / 2 + 0.785 + t) })));
      const pairs = [...ends.map((d) => [1, d.id]), ...ends.slice(0, closed ? 4 : 3).flatMap((d, k) => [[d.id, 10 + 2 * k], [10 + 2 * k, 11 + 2 * k], [11 + 2 * k, ends[(k + 1) % 4].id]])];
      return { atoms: [{ id: 1, el: "Zn", x: 0, y: 0 }, ...ends, ...links], bonds: pairs.map(([a, b], k) => ({ id: 30 + k, a, b, order: 1, stereo: "none" })) } as unknown as Model;
    };
    expect(drawnWritten(held(["O", "N", "N", "S"], true))).toMatchObject({ left: false, unwritten: { atoms: [] } });
    expect(drawnWritten(held(["O", "N", "N", "S"], false))).toMatchObject({ left: true, unwritten: { atoms: [1] } });
  });
  it("is said of a square pyramid, which SMILES has no mark for", () => {
    const spokes = usualForm("SPY-5");
    const m = {
      atoms: [{ id: 1, el: "V", x: 0, y: 0 }, ...["O", "F", "F", "Cl", "Cl"].map((el, k) => ({ id: k + 2, el, x: 1.5 * Math.cos((spokes[k].angle * Math.PI) / 180), y: 1.5 * Math.sin((spokes[k].angle * Math.PI) / 180) }))],
      bonds: spokes.map(({ kind }, k) => ({ id: 10 + k, a: 1, b: k + 2, order: 1, stereo: kind === "plain" ? "none" : kind, ...(kind === "plain" ? {} : { narrow: 1 }) })),
    } as unknown as Model;
    expect(drawnWritten(m)).toMatchObject({ smiles: "[V](O)(F)(F)(Cl)Cl", left: true, unwritten: { atoms: [1] } });
  });
  it("is said of a centre drawn in an AND group: the text states neither hand", async () => {
    const m = await drawn(tris(1, en, "+3"));
    const metal = m.atoms.find((a) => a.el === "Co")!.id;
    const both = { ...m, atoms: m.atoms.map((a) => (a.id === metal ? { ...a, stereoGroup: { kind: "and" as const, n: 1 } } : a)) };
    const { smiles, left, unwritten } = drawnWritten(both);
    expect([smiles.includes("@"), left, unwritten.atoms]).toEqual([false, true, [metal]]);
  });
});

describe("a structure given to a conversation to rewrite", () => {
  it("has its metal's arrangement in the SMILES it is read by, and none in the mapped text a rewrite gives back, which draws none", async () => {
    const m = await drawn("[NH3][Pt@SP1]([NH3])(Cl)Cl");
    expect(drawnWritten(m).smiles).toContain("@SP1");
    expect(mappedSmiles(m)).not.toContain("@");
    expect(drawnWritten(m, "as drawn").unwritten.atoms).toEqual([m.atoms.find((a) => a.el === "Pt")!.id]);
  });
});
