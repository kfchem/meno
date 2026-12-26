import { describe, expect, it } from "vitest";
import { smilesMadeDrawn } from "../chem/fromSmiles";
import type { Model } from "../store/types";
import { answersOn, sameAtoms } from "./answerOn";
import { drawnHash, drawnHashesAsked } from "./entries";

/** The page's drawing of `smiles`, turned by `deg`, as a chemist's own drawing lies any way round. */
async function turned(smiles: string, deg: number): Promise<Model> {
  const m = await smilesMadeDrawn(smiles);
  const [c, s] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
  return { atoms: m.atoms.map((a) => ({ ...a, x: 7 + c * a.x - s * a.y, y: s * a.x + c * a.y - 3 })), bonds: m.bonds };
}
const is = async (m: Model) => {
  const ids = m.atoms.map((a) => a.id);
  await drawnHashesAsked(m, [ids]);
  return drawnHash(m, ids);
};
const laid = (smiles: string) => smilesMadeDrawn(smiles);
/** How many of `m`'s atoms do not lie where `row` has one of their element. */
const moved = (m: Model, row: Model) => m.atoms.filter((a) => !row.atoms.some((b) => b.el === a.el && Math.hypot(a.x - b.x, a.y - b.y) < 1e-6)).length;
const at = (m: Model, el: string) => m.atoms.findIndex((a) => a.el === el);

describe("a question's answers on the question's own drawing", () => {
  it("stereoisomers: every atom where the row has it, each the isomer it stands for, and the two different", async () => {
    const row = await turned("CC(O)C(F)CO", 37);
    const centres = row.atoms.flatMap((a, i) => (row.bonds.filter((b) => b.a === a.id || b.b === a.id).length === 3 ? [i] : []));
    const choices = ["C[C@H](O)[C@H](F)CO", "C[C@@H](O)[C@H](F)CO", "C[C@H](O)[C@@H](F)CO", "C[C@@H](O)[C@@H](F)CO"];
    const on = await answersOn(row, { kind: "stereo", atoms: centres, bonds: [], choices }, laid);
    expect([...on.keys()]).toEqual(choices);
    for (const c of choices) expect([moved(on.get(c)!, row), await is(on.get(c)!)]).toEqual([0, await is(await laid(c))]);
    expect(new Set(await Promise.all(choices.map((c) => is(on.get(c)!)))).size).toBe(4);
  });

  it.each([
    ["drawn cis or trans, not known which", "CC(O)/C=C\\F", 1],
    ["drawn straight on", "CC(O)C=CF", 4],
  ])("a double bond's two sides, %s: the bond where the row has it, one end's groups turned over", async (_how, drawn, away) => {
    const row = await turned(drawn, 20);
    const double = row.bonds.find((b) => b.order === 2)!;
    const place = (id: number) => row.atoms.findIndex((a) => a.id === id);
    const choices = ["CC(O)/C=C/F", "CC(O)/C=C\\F"];
    const on = await answersOn(row, { kind: "stereo", atoms: [], bonds: [[place(double.a), place(double.b)]], choices }, laid);
    expect([...on.keys()]).toEqual(choices);
    for (const c of choices) expect(await is(on.get(c)!)).toBe(await is(await laid(c)));
    // (of the straight one only the bond's own atoms stay)
    expect(choices.map((c) => moved(on.get(c)!, row)).sort()).toEqual([away === 1 ? 0 : away, away]);
    const lies = (m: Model, id: number) => [m.atoms.find((a) => a.id === id)!].map(({ x, y }) => [x.toFixed(6), y.toFixed(6)]);
    for (const c of choices) for (const id of [double.a, double.b]) expect(lies(on.get(c)!, id)).toEqual(lies(row, id));
  });

  it("the forms with their hydrogens: the acid and its anion, the amine and its cation, on the same atoms, the row's wedge kept", async () => {
    const row = await turned("C[C@H](N)C(=O)O", 110);
    const choices = ["CC(N)C(=O)O", "CC([NH3+])C(=O)[O-]"];
    const on = await answersOn(row, { kind: "hydrogens", atoms: [], bonds: [], choices }, laid);
    expect([...on.keys()]).toEqual(choices);
    for (const c of choices) {
      const m = on.get(c)!;
      expect([moved(m, row), m.bonds.filter((b) => b.stereo === "up" || b.stereo === "down").length]).toEqual([0, 1]);
    }
    expect(on.get(choices[1])!.atoms.map((a) => a.charge ?? 0).sort()).toEqual([-1, 0, 0, 0, 0, 1]);
  });

  it("leaves out what is another compound, or not of the row's atoms", async () => {
    const row = await turned("CC(O)CO", 0);
    expect((await answersOn(row, { kind: "stereo", atoms: [1], bonds: [], choices: ["C[C@H](N)CO"] }, laid)).size).toBe(0);
    expect((await answersOn(row, { kind: "hydrogens", atoms: [], bonds: [], choices: ["CCC", "OCCCO"] }, laid)).size).toBe(0);
  });

  it("matches atoms by the way that changes fewest bonds and charges: an acid's C=O on its C=O", async () => {
    const [row, answer] = [await turned("CC(=O)O", 0), await smilesMadeDrawn("OC(C)=O")];
    const to = sameAtoms(answer, row)!;
    const double = (m: Model) => m.bonds.find((b) => b.order === 2)!;
    expect([to.get(double(answer).a), to.get(double(answer).b)].sort()).toEqual([double(row).a, double(row).b].sort());
    expect(at(row, "O")).toBeGreaterThan(0);
  });
});
