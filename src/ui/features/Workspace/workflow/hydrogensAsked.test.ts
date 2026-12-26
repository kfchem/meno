import { beforeAll, describe, expect, it, vi } from "vitest";
import { ownSmilesPlaced } from "../chem/fromSmiles";
import { protonationOf } from "../chem/protonate";
import type { Molecule3D } from "../store/types";
import { ASIDE, askedAs, asks, asksHydrogens, drawnForAll, wordsForAll, wordsOf } from "./asked";
import { setEntries } from "./entries";
import { formsOf, hydrogensAsked, hydrogensGiven, PROTONATION_CHOSEN, sitesSaid } from "./hydrogensAsked";
import { speciesOf } from "../../../../lib/io/writers";
import { smilesMeaningKey } from "./hydrogensAsked.fixtures";

/** Whether a molecule's sites are given without the forms that are charged: an acid's two oxygens then leave one form, its hydrogen on either. (No molecule was found whose sites leave one alone.) */
const uncharged = vi.hoisted(() => ({ only: false }));
vi.mock("../chem/protonate", async (actual) => {
  const real = await actual<typeof import("../chem/protonate")>();
  return {
    ...real,
    protonationOf: (...args: Parameters<typeof real.protonationOf>) => {
      const p = real.protonationOf(...args);
      return p && uncharged.only ? { ...p, sites: p.sites.map((s) => ({ ...s, forms: s.forms.filter((f) => !f.charge) })) } : p;
    },
  };
});

/** A SMILES's heavy atoms in 3D, flat as Meno lays them out, 1.45 angstroms to a bond, its orders known and no hydrogen there. */
async function bare(id: number, smiles: string): Promise<Molecule3D> {
  const drawn = await ownSmilesPlaced(smiles);
  const at = new Map(drawn.atoms.map((a, i) => [a.id, i]));
  const [a, b] = [drawn.bonds[0].a, drawn.bonds[0].b].map((x) => drawn.atoms[at.get(x)!]);
  const scale = 1.45 / Math.hypot(a.x - b.x, a.y - b.y);
  return {
    id,
    atoms: drawn.atoms.map((x) => ({ el: x.el, x: x.x * scale, y: x.y * scale, z: 0, ...(x.charge ? { charge: x.charge } : {}) })),
    bonds: drawn.bonds.map((x) => ({ a1: at.get(x.a)!, a2: at.get(x.b)!, order: x.order })),
    at: { x: 0, y: 0 },
  } as Molecule3D;
}
const same = (forms: Iterable<string>, known: readonly string[]) => expect([...forms].map(smilesMeaningKey).sort()).toEqual(known.map(smilesMeaningKey).sort());

let glycine: Molecule3D;
let toluene: Molecule3D;
beforeAll(async () => {
  [glycine, toluene] = await Promise.all([bare(1, "NCC(=O)O"), bare(2, "Cc1ccccc1")]);
});

describe("the forms a molecule without its hydrogens can have", () => {
  // (counted by hand: an acid or its anion, an amine or its cation; an imidazole with its H on either N, on both, or on none)
  it.each([
    ["glycine", "NCC(=O)O", ["NCC(=O)O", "NCC(=O)[O-]", "[NH3+]CC(=O)O", "[NH3+]CC(=O)[O-]"]],
    ["succinic acid, its two ends alike", "OC(=O)CCC(=O)O", ["OC(=O)CCC(=O)O", "OC(=O)CCC(=O)[O-]", "[O-]C(=O)CCC(=O)[O-]"]],
    ["4-methylimidazole", "CC1=CNC=N1", ["CC1=CNC=N1", "CC1=CN=CN1", "CC1=CNC=[NH+]1", "CC1=C[N-]C=N1"]],
    [
      "morphine",
      "CN1CCC23C4C1CC5=C2C(=C(C=C5)O)OC3C(C=C4)O",
      ["O", "[O-]"].flatMap((o) => ["CN1", "C[NH+]1"].map((n) => `${n}CCC23C4C1CC5=C2C(=C(C=C5)${o})OC3C(C=C4)O`)),
    ],
  ])("%s", async (_name, smiles, known) => {
    const forms = formsOf(protonationOf(await bare(1, smiles), null)!);
    same((forms as Map<string, number[]>).keys(), known);
  });

  it("histidine: sixteen, two of its acid by two of its amine by four of its ring", async () => {
    const forms = formsOf(protonationOf(await bare(1, "NC(Cc1c[nH]cn1)C(=O)O"), null)!) as Map<string, number[]>;
    expect(forms.size).toBe(16);
  });

  it("are not offered past the most that can be drawn: seven amines, each its own", async () => {
    expect(formsOf(protonationOf(await bare(1, "NCC(N)CCC(N)CCCC(N)CCCCC(N)CCCCCC(N)CCCCCCCN"), null)!)).toBe("too many");
  });
});

describe("the sites asked about, as groups", () => {
  it("each by its name, several of one kind by how many - no atom named or numbered", async () => {
    const said = async (smiles: string) => sitesSaid(protonationOf(await bare(1, smiles), null)!.sites);
    expect(await said("NCCCCC(N)C(=O)O")).toBe("carboxyl, 2 amines");
    expect(await said("OC(=O)CCC(=O)O")).toBe("2 carboxyls");
    expect(await said("NC(Cc1c[nH]cn1)C(=O)O")).toBe("imidazole, carboxyl, amine");
    expect(await said("c1ccncc1-c1ccncc1")).toBe("2 pyridine nitrogens");
    expect(sitesSaid(["Bond to Zn", "Bond to Zn", "1,2,4-Triazole"].map((title) => ({ title })))).toBe("2 bonds to Zn, 1,2,4-triazole");
  });
});

describe("a step that needs whole molecules asks of those without hydrogens", () => {
  const given = (molecules: Molecule3D[], answers?: Parameters<typeof hydrogensAsked>[2]["answers"]) => hydrogensAsked(setEntries(molecules, "molecules"), molecules, { answers });

  it("of the one alone, once, with its sites; one with nothing to choose is left to be refused as before", () => {
    const now = given([glycine, toluene]);
    expect([now.waits, now.entries.map((e) => [e.from, e.skeleton]), now.refused]).toEqual([1, [[2, true]], []]);
    expect(now.left!.asked).toHaveLength(1);
    expect(now.left!.asked[0]).toMatchObject({ kind: "hydrogens", said: "no hydrogens: carboxyl, amine", atoms: [0, 3, 4], bonds: [], every: 0 });
    expect(now.left!.asked[0].choices).toHaveLength(4);
    expect(given([toluene]).left).toBeUndefined();
  });

  it("those that can take their hydrogens in one way only are given them before anything is asked, in their places, and it is said", () => {
    const now = hydrogensGiven(setEntries([glycine, toluene], "molecules"), [glycine, toluene]);
    expect([now.entries.map((e) => [e.from, !!e.skeleton, e.atoms.length]), now.added]).toEqual([[[1, true, 5], [2, false, 15]], "Hydrogens added: C7H8"]);
    // (chosen by nobody, so not said to be)
    expect(now.entries[1].properties?.[PROTONATION_CHOSEN]).toBeUndefined();
    expect(hydrogensAsked(now.entries, [glycine, toluene], { answers: undefined })).toMatchObject({ waits: 1, entries: [{ from: 2 }], refused: [] });
    expect(hydrogensGiven(setEntries([glycine], "molecules"), [glycine])).toEqual({ entries: setEntries([glycine], "molecules") });
  });

  it("a compound's conformers are given them all, each on its own geometry, or none: where one stands as no molecule with them would", () => {
    const chain = (y: number) => [0, 0, 0, 1.5, 0, 0, 2.1, y, 0];
    const ethanol = { id: 4, atoms: ["C", "C", "O"].map((el, i) => ({ el, x: chain(1.3)[3 * i], y: chain(1.3)[3 * i + 1], z: 0 })), bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 1, a2: 2, order: 1 }], at: { x: 0, y: 0 } } as Molecule3D;
    const of = (frame: number[], set: "conformers" | "molecules") => {
      const m = { ...ethanol, frames: [frame] };
      const now = hydrogensGiven(setEntries([m], set), [m]);
      return [now.entries.map((e) => [e.atoms.length, e.xyz[7]]), now.added];
    };
    expect(of(chain(1.25), "conformers")).toEqual([[[9, 1.3], [9, 1.25]], "Hydrogens added: C2H6O"]);
    expect(of(chain(0), "conformers")).toEqual([[[3, 1.3], [3, 0]], undefined]);
    // (two compounds of a set, each by itself)
    expect(of(chain(0), "molecules")).toEqual([[[9, 1.3], [3, 0]], "Hydrogens added: C2H6O"]);
  });

  it("of none whose sites leave one form alone, whichever of two alike has the hydrogen: left to be refused as before", async () => {
    const acid = await bare(3, "CC(=O)O");
    expect(given([acid]).left!.asked[0].choices).toHaveLength(2);
    uncharged.only = true;
    try {
      const now = given([acid]);
      expect([now.waits, now.left, now.refused, now.entries.map((e) => e.skeleton)]).toEqual([undefined, undefined, [], [true]]);
    } finally {
      uncharged.only = false;
    }
  });

  it("answered, goes on with the hydrogens of the form chosen, its charge and spin known; set aside, is so by its answer; one of another molecule's keeps waiting", () => {
    const [q] = given([glycine]).left!.asked;
    for (const [known, hydrogens, charge] of [["NCC(=O)O", 5, 0], ["[NH3+]CC(=O)[O-]", 5, 0], ["NCC(=O)[O-]", 4, -1], ["[NH3+]CC(=O)O", 6, 1]] as const) {
      const choice = q.choices.find((c) => smilesMeaningKey(c) === smilesMeaningKey(known))!;
      const now = given([glycine], { [q.key]: { choice, at: 1 } });
      expect([now.waits, now.entries.length, now.left!.asked, [...now.left!.met]]).toEqual([0, 1, [], [q.key]]);
      const [e] = now.entries;
      expect([e.skeleton, e.atoms.filter((a) => a.el === "H").length, e.xyz.length]).toEqual([undefined, hydrogens, 3 * (5 + hydrogens)]);
      const atoms = e.atoms.map((a, i) => ({ ...a, x: e.xyz[3 * i], y: e.xyz[3 * i + 1], z: e.xyz[3 * i + 2] }));
      expect(speciesOf({ atoms, bonds: [...e.bonds] }, e)).toMatchObject({ charge, multiplicity: 1 });
      expect([e.from, e.compound, e.number, e.properties![PROTONATION_CHOSEN].value]).toEqual([1, 0, 1, `${choice}, chosen by you`]);
    }
    const aside = given([glycine], { [q.key]: { choice: ASIDE, at: 1 } });
    expect([aside.waits, aside.entries.length, aside.refused]).toEqual([0, 1, [{ entry: 0, why: expect.stringMatching(/set aside when asked$/), aside: true }]]);
    const moved = { ...glycine, atoms: glycine.atoms.map((a, i) => (i ? a : { ...a, z: 0.2 })) };
    expect(given([moved], { [q.key]: { choice: q.choices[0], at: 1 } }).waits).toBe(1);
  });

  it("each conformer with its own geometry, all of one molecule's with the same answers to choose from, so that one answers them all", () => {
    const frame = glycine.atoms.flatMap((a, i) => [a.x, a.y, i === 4 ? 0.5 : a.z]);
    const two = { ...glycine, frames: [frame] };
    const entries = setEntries([two], "conformers");
    const { asked } = hydrogensAsked(entries, [two], { answers: undefined }).left!;
    expect([asked.length, new Set(asked.map((q) => q.row)).size, drawnForAll(asked)]).toEqual([2, 2, asked[0].choices]);
    const done = hydrogensAsked(entries, [two], { answers: Object.fromEntries(asked.map((q) => [q.key, { choice: q.choices[0], at: 1 }])) });
    expect(done.entries.map((e) => [e.number, e.frame, e.xyz[14]])).toEqual([[1, entries[0].frame, 0], [2, entries[1].frame, 0.5]]);
    expect(drawnForAll([asked[0], { kind: "hydrogens", choices: ["C"] }])).toEqual([]);
  });

  it("in words: how it is protonated, set aside; by each step that works at one whole molecule at a time, never one that pairs them", () => {
    const [q] = given([glycine]).left!.asked;
    expect([askedAs([q]), wordsOf(q), wordsForAll([q, q])]).toEqual(["How is it protonated?", [[ASIDE, "Set aside"]], [[ASIDE, "Set aside"]]]);
    expect(["optimise", "energy", "frequencies", "conformers"].map((k) => [asksHydrogens(k as "energy"), asks(k as "energy", {})])).toEqual([[true, true], [true, true], [true, true], [true, true]]);
    expect([asksHydrogens("path-search"), asks("path-search", { several: "aside" }), asksHydrogens("render"), asks("energy", {}, "several")]).toEqual([false, false, false, false]);
  });
});
