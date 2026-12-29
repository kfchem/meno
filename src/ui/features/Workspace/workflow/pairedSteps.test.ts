import { describe, expect, it } from "vitest";
import type { SetEntry } from "./entries";
import { wireRefusal } from "./flow";
import { kindInfo } from "./kinds";
import { kindSaid } from "./kindSaid";
import { runMenoPair } from "./meno";
import { addMolecule3d, emptyWorkspaceDocument } from "../document";
import type { Molecule3D } from "../store/types";
import { addSet, addStep, connect } from "./model";
import { runStep, whyNot, type RunWith } from "./run";
import "../../../../testing/runsThere";

/** Water as a step's entry, its second hydrogen `reach` Å from its oxygen. */
const water = (number: number, compound = 0, reach = 0.96): SetEntry =>
  ({
    compound,
    number,
    atoms: [{ el: "O" }, { el: "H" }, { el: "H" }],
    bonds: [
      { a1: 0, a2: 1, order: 1 },
      { a1: 0, a2: 2, order: 1 },
    ],
    xyz: [0, 0, 0, 0.96, 0, 0, reach * Math.cos((104.5 * Math.PI) / 180), reach * Math.sin((104.5 * Math.PI) / 180), 0],
    energy: -76.4,
  }) as unknown as SetEntry;

const ammonia = (compound = 0): SetEntry =>
  ({
    compound,
    number: 1,
    atoms: [{ el: "N" }, { el: "H" }, { el: "H" }, { el: "H" }],
    bonds: [0, 1, 2].map((i) => ({ a1: 0, a2: i + 1, order: 1 })),
    xyz: [0, 0, 0, 1.01, 0, 0, -0.34, 0.95, 0, -0.34, -0.47, 0.82],
  }) as unknown as SetEntry;

/** An entry with a text property, as a Tag gives one. */
const tagged = (e: SetEntry, name: string, value: string): SetEntry => ({ ...e, properties: { ...e.properties, [name]: { value, unit: "none", label: true, status: "computed" } } });

const ok = (o: ReturnType<typeof runMenoPair>) => {
  if (!o.ok) throw new Error(o.said);
  return o;
};
const text = (e: SetEntry, name: string) => e.properties?.[name]?.value;

describe("Merge, as a step", () => {
  it("makes two sets one, First's then Second's, each compound kept apart", () => {
    const o = ok(runMenoPair("merge", { entries: [water(1), water(2)], holds: "conformers" }, { entries: [water(1)], holds: "conformers" }));
    expect(o.kept.map((e) => [e.compound, e.number])).toEqual([
      [0, 1],
      [0, 2],
      [1, 1],
    ]);
    expect(o.aside).toEqual([]);
    expect(o.holds).toBe("conformers");
    // (each as it came: its charge and multiplicity, its energy, all it held)
    const cation = { ...water(1), charge: 1, multiplicity: 2 } as SetEntry;
    expect(ok(runMenoPair("merge", { entries: [cation], holds: "molecules" }, { entries: [water(1)], holds: "molecules" })).kept[0]).toBe(cation);
  });

  it("takes an empty input as nothing to add: the other's entries, its line saying so - both empty, nothing to merge", () => {
    // (a branch that gave none this time - a step's second exit none went out of - merged with one that gave some)
    const o = ok(runMenoPair("merge", { entries: [], holds: "conformers" }, { entries: [water(1), water(2)], holds: "conformers" }));
    expect(o.kept.map((e) => [e.compound, e.number])).toEqual([
      [0, 1],
      [0, 2],
    ]);
    expect(o.holds).toBe("conformers");
    expect(o.said).toMatch(/ · nothing came from First$/);
    expect(ok(runMenoPair("merge", { entries: [water(1)], holds: "molecules" }, { entries: [], holds: "molecules" })).said).toMatch(/ · nothing came from Second$/);
    expect(runMenoPair("merge", { entries: [], holds: "molecules" }, { entries: [], holds: "molecules" })).toEqual({ ok: false, said: "Nothing came into its first input" });
    // (the other steps of two inputs still refuse one: each needs both)
    expect(runMenoPair("rebond", { entries: [], holds: "molecules" }, { entries: [water(1)], holds: "molecules" })).toEqual({ ok: false, said: "Nothing came into its first input" });
    expect(runMenoPair("compare-bonding", { entries: [water(1)], holds: "molecules" }, { entries: [], holds: "molecules" })).toEqual({ ok: false, said: "Nothing came into its second input" });
  });

  it("keeps one of each value of a property, the rest set aside each naming the one kept", () => {
    const first = [tagged(water(1), "start", "start-1")];
    const second = [tagged(water(1), "start", "start-1"), tagged(ammonia(), "start", "start-2")];
    const o = ok(runMenoPair("merge", { entries: first, holds: "molecules" }, { entries: second, holds: "molecules" }, { keep: "one", property: "start" }));
    expect(o.kept.map((e) => text(e, "start"))).toEqual(["start-1", "start-2"]);
    expect(o.aside.map((e) => text(e, "set_aside"))).toEqual(["the same start as a #1, which was kept"]);
    expect(runMenoPair("merge", { entries: first, holds: "molecules" }, { entries: second, holds: "molecules" }, { keep: "one", property: " " })).toEqual({
      ok: false,
      said: "Name the property to keep one of each",
    });
  });
});

describe("Re-bond, as a step", () => {
  it("gives each geometry each bonding entry's bonds, grouped by the two; one of other atoms set aside, saying why and onto what", () => {
    // (a water whose second hydrogen stands off, re-bonded as water)
    const far = water(1, 0, 2.5);
    const o = ok(runMenoPair("rebond", { entries: [far, water(2)], holds: "molecules" }, { entries: [{ ...water(1), bonds: [{ a1: 0, a2: 1, order: 1 }] } as SetEntry, ammonia(1)], holds: "molecules" }));
    expect(o.kept).toHaveLength(2);
    // (the geometry's places, the bonding's bonds; its energy, of the other bonding, not carried)
    expect(o.kept[0].xyz).toEqual(far.xyz);
    expect(o.kept[0].bonds).toEqual([{ a1: 0, a2: 1, order: 1 }]);
    expect(o.kept[0].energy).toBeUndefined();
    // (its charge and multiplicity the bonding entry's, given: a cation's onto a neutral geometry)
    const cation = { ...water(1), charge: 1, multiplicity: 2 } as SetEntry;
    expect(ok(runMenoPair("rebond", { entries: [water(1)], holds: "molecules" }, { entries: [cation], holds: "molecules" })).kept.map((e) => [e.charge, e.multiplicity])).toEqual([[1, 2]]);
    // (each geometry compound onto each bonding entry, a compound of its own)
    expect(o.kept.map((e) => [e.compound, e.number])).toEqual([
      [0, 1],
      [0, 2],
    ]);
    expect(o.aside.map((e) => text(e, "set_aside"))).toEqual([
      "onto b #1: The geometry has 3 atoms and the bonding 4: both must hold the same atoms in one numbering.",
      "onto b #1: The geometry has 3 atoms and the bonding 4: both must hold the same atoms in one numbering.",
    ]);
    expect(o.said).toMatch(/^2 entries re-bonded, each with each · 2 not re-bonded/);
  });

  it("carries a label as it is, marks a value of neither the geometry nor the structure, and keeps no name of the structure before", () => {
    // (the geometry named, tagged, failed, and with a value that says nothing of what it is of; Meno's own number, state and failure
    //  not said as marked)
    const geometry = { ...tagged(water(1, 0, 2.5), "id", "a"), name: "water", failed: { kind: "no-geometry", why: "It found no conformer" } } as SetEntry;
    geometry.properties = { ...geometry.properties, note: { value: "by hand", unit: "none", status: "computed" } };
    const o = ok(runMenoPair("rebond", { entries: [geometry], holds: "molecules" }, { entries: [{ ...water(1), bonds: [{ a1: 0, a2: 1, order: 1 }] } as SetEntry], holds: "molecules" }));
    expect(o.kept).toHaveLength(1);
    expect(o.kept[0].properties?.id).toEqual({ value: "a", unit: "none", label: true, status: "computed" });
    expect(o.kept[0].properties?.note.status).toEqual({ notApplicable: expect.stringMatching(/^not known to be of the structure after Re-bond/) });
    expect(o.kept[0].name).toBeUndefined();
    expect(o.said).toMatch(/note, name are not known to be of the structure after Re-bond, so they are marked not applicable/);
    expect(o.said).not.toMatch(/number|state|failure/);
  });

  it("pairs on a property where asked, one with none to pair with set aside saying so", () => {
    const geometry = [tagged(water(1), "id", "a"), tagged(water(2), "id", "b")];
    const bonding = [tagged(water(1), "id", "a")];
    const o = ok(runMenoPair("rebond", { entries: geometry, holds: "molecules" }, { entries: bonding, holds: "molecules" }, { pairs: "property", property: "id" }));
    expect(o.kept).toHaveLength(1);
    expect(o.aside.map((e) => text(e, "set_aside"))).toEqual(['not paired: no entry of Bonding has its id, b']);
  });
});

describe("Compare bonding, as a step", () => {
  it("against each reference: the same out of the first exit, the match written on it; a different one with what differs; one of other atoms not compared, counted apart", () => {
    const o = ok(runMenoPair("compare-bonding", { entries: [water(1), water(2, 0, 2.5), ammonia()], holds: "molecules" }, { entries: [water(1)], holds: "molecules" }));
    expect(o.kept.map((e) => text(e, "matches"))).toEqual(["reference 1"]);
    expect(o.aside.map((e) => text(e, "matches"))).toEqual(["none", "none"]);
    expect(String(text(o.aside[0], "bonding"))).toMatch(/^different: .*O1-H3/);
    expect(String(text(o.aside[1], "bonding"))).toMatch(/^not compared: The entry has 4 atoms and the reference 3/);
    expect(o.said).toBe("1 same · 1 different · 1 not compared");
  });

  it("names the match by the reference's value of a property, where one is chosen; pairs on a property, where asked", () => {
    const refs = [tagged(ammonia(), "species", "b"), tagged(water(1), "species", "a")];
    const named = ok(runMenoPair("compare-bonding", { entries: [water(1)], holds: "molecules" }, { entries: refs, holds: "molecules" }, { writes: "is", from: "species" }));
    expect(text(named.kept[0], "is")).toBe("a");
    const paired = ok(
      runMenoPair("compare-bonding", { entries: [tagged(water(1), "id", "x"), tagged(water(2), "id", "y")], holds: "molecules" }, { entries: [tagged(water(1), "id", "x")], holds: "molecules" }, { reference: "property", property: "id" }),
    );
    expect(paired.kept).toHaveLength(1);
    expect(text(paired.aside[0], "bonding")).toBe("not compared: no entry of Reference has its id, y");
    // (one reference: its line as ever)
    expect(paired.said).toBe("1 same · 0 different · 1 not compared");
  });

  it("says, paired on a property with more than one reference, how many came out the same for each - one none did, plainly", () => {
    // (ends made for two products: x's two ends both its own; y's one end bonded otherwise; z, a reference none came for)
    const refs = [tagged(water(1), "product", "x"), tagged(water(1), "product", "y"), tagged(water(1), "product", "z")];
    const ends = [tagged(water(1), "product", "x"), tagged(water(2), "product", "x"), tagged(water(1, 0, 2.5), "product", "y")];
    const o = ok(runMenoPair("compare-bonding", { entries: ends, holds: "molecules" }, { entries: refs, holds: "molecules" }, { reference: "property", property: "product" }));
    expect(o.said).toBe("2 same · 1 different · 2 for product x, none for product y, none for product z");
    // (a reference with no value of it is named by its place)
    const unnamed = ok(runMenoPair("compare-bonding", { entries: [tagged(water(1), "product", "x")], holds: "molecules" }, { entries: [tagged(water(1), "product", "x"), water(1)], holds: "molecules" }, { reference: "property", property: "product" }));
    expect(unnamed.said).toBe("1 same · 0 different · 1 for product x, none for reference 2");
  });

  it("passes over atoms counted from 1, and refuses ones that are not", () => {
    const o = ok(runMenoPair("compare-bonding", { entries: [water(1, 0, 2.5)], holds: "molecules" }, { entries: [water(1)], holds: "molecules" }, { atoms: "3" }));
    expect(o.kept).toHaveLength(1);
    expect(runMenoPair("compare-bonding", { entries: [water(1)], holds: "molecules" }, { entries: [water(1)], holds: "molecules" }, { atoms: "0" })).toEqual({
      ok: false,
      said: '"0" is no atom number, from 1, or run of them (7-9)',
    });
  });
});

describe("what the steps of two inputs say on their cards", () => {
  it("names their inputs and exits, and says what they still need", () => {
    for (const [kind, inputs] of [
      ["merge", ["First", "Second"]],
      ["rebond", ["Geometry", "Bonding"]],
      ["compare-bonding", ["Molecules", "Reference"]],
    ] as const)
      expect(kindInfo(kind).inputs?.map((p) => p.name)).toEqual(inputs);
    expect(kindSaid("merge").needs?.({ keep: "one", property: "" })).toBe("Name the property to keep one of each");
    expect(kindSaid("rebond").how?.({ pairs: "property", property: "id" })).toBe("Paired on id");
    // (what was chosen, defaults unsaid)
    expect(kindSaid("compare-bonding").how?.({ reference: "each", writes: "matches", rs: true })).toBe("R or S");
    expect(kindSaid("compare-bonding").how?.({ reference: "each", writes: "matches" })).toBe("against each reference");
    expect(kindSaid("compare-bonding").how?.({ reference: "property", property: "product", rs: true, ez: true, atoms: "3" })).toBe("matched on product; R or S and E or Z; passing over atoms 3");
    expect(kindSaid("compare-bonding").how?.({ reference: "each", writes: "is", elements: "Pd" })).toBe("the match as is; passing over Pd");
    expect(kindSaid("compare-bonding").how?.({ reference: "each", writes: "matches", numbered: true })).toBe("every centre by number");
    expect(kindSaid("compare-bonding").how?.({ reference: "each", writes: "matches", rs: true, ez: true, numbered: true })).toBe("R or S, E or Z and every centre by number");
  });
});

describe("the steps of two inputs, wired on the page", () => {
  const W: RunWith = { extentOf: () => ({ x0: -1, x1: 1, y0: -1, y1: 1 }), byOf: () => "meno", now: 1000 };
  const mol = (title: string, x: number, reach: number): Omit<Molecule3D, "id"> => ({
    at: { x, y: 0 },
    title,
    atoms: [
      { el: "O", x: 0, y: 0, z: 0 },
      { el: "H", x: 0.96, y: 0, z: 0 },
      { el: "H", x: reach * Math.cos((104.5 * Math.PI) / 180), y: reach * Math.sin((104.5 * Math.PI) / 180), z: 0 },
    ],
    bonds: [
      { a1: 0, a2: 1, order: 1 },
      { a1: 0, a2: 2, order: 1 },
    ],
  });
  /** Two sets - a water pulled apart, and water - each in a frame of its own, and a step of `kind`; wired into its first input only, or both. */
  function page(kind: "rebond" | "compare-bonding", both: boolean) {
    let doc = addMolecule3d(emptyWorkspaceDocument(), mol("apart", 0, 2.5));
    doc = addMolecule3d(doc, mol("water", 20, 0.96));
    const a = doc.nextWorkflowId ?? 1;
    doc = addSet(doc, { x0: -3, y0: -3, x1: 3, y1: 3 });
    const b = doc.nextWorkflowId!;
    doc = addSet(doc, { x0: 17, y0: -3, x1: 23, y1: 3 });
    const step = doc.nextWorkflowId!;
    doc = addStep(doc, kind, 40, 0);
    const [first, second] = kindInfo(kind).inputs!.map((p) => p.id);
    doc = connect(doc, { set: a }, step, first);
    if (both) doc = connect(doc, { set: b }, step, second);
    return { doc, step };
  }

  it("will not run with its second input empty, naming it", () => {
    const { doc, step } = page("rebond", false);
    expect(whyNot(doc, doc.steps!.find((s) => s.id === step)!, "meno")).toBe("Nothing comes into Bonding");
  });

  it("re-bonds the one onto the other, and finds the pulled-apart water bonded otherwise than water", () => {
    const r = page("compare-bonding", true);
    const compared = runStep(r.doc, r.step, W).steps!.find((s) => s.id === r.step)!;
    expect([compared.ran?.ok, compared.ran?.said]).toEqual([true, "0 same · 1 different"]);
    const rb = page("rebond", true);
    const rebondedStep = runStep(rb.doc, rb.step, W).steps!.find((s) => s.id === rb.step)!;
    // (its title its name, which is not known to be of the structure re-bonded: said so, as of any name)
    expect([rebondedStep.ran?.ok, rebondedStep.ran?.said]).toEqual([true, "1 entry re-bonded, each with each. name is not known to be of the structure after Re-bond, so it is marked not applicable."]);
  });
});

describe("Compare bonding's R or S and E or Z, against known answers", () => {
  /** A step's entry of `els` at the places given, bonded as `bonds` says ([a1, a2, order]). */
  const entry = (els: string[], xyz: number[], bonds: [number, number, number][]): SetEntry =>
    ({ compound: 0, number: 1, atoms: els.map((el) => ({ el })), bonds: bonds.map(([a1, a2, order]) => ({ a1, a2, order })), xyz }) as unknown as SetEntry;
  const compare = (e: SetEntry, reference: SetEntry, o: Record<string, boolean> = {}) => ok(runMenoPair("compare-bonding", { entries: [e], holds: "molecules" }, { entries: [reference], holds: "molecules" }, o));
  const differs = (o: ReturnType<typeof compare>) => (o.kept.length ? "same" : String(text(o.aside[0], "bonding")));

  // (a tetrahedral carbon: its four neighbours along the cube's alternate corners, each at its own bond length - C-H 1.09, C-F 1.35, C-Cl 1.77, C-Br 1.94 Å)
  const T = [
    [1, 1, 1],
    [1, -1, -1],
    [-1, 1, -1],
    [-1, -1, 1],
  ].map((v) => v.map((x) => x / Math.sqrt(3)));
  const tetrahedral = (els: string[], lengths: number[], mirror = false) =>
    entry(
      ["C", ...els],
      [0, 0, 0, ...T.flatMap((v, i) => [v[0] * lengths[i], v[1] * lengths[i], (mirror ? -1 : 1) * v[2] * lengths[i]])],
      els.map((_, i): [number, number, number] => [0, i + 1, 1]),
    );
  const chfclbr = (mirror = false) => tetrahedral(["H", "F", "Cl", "Br"], [1.09, 1.35, 1.77, 1.94], mirror);

  it("tells one enantiomer of CHFClBr from the other only where R or S is asked - its four neighbours all unlike, it is a stereocentre - and finds each the same as itself", () => {
    expect(differs(compare(chfclbr(true), chfclbr()))).toBe("same");
    expect(differs(compare(chfclbr(true), chfclbr(), { rs: true }))).toBe("different: C1 has the other configuration from the reference's.");
    expect(differs(compare(chfclbr(), chfclbr(), { rs: true }))).toBe("same");
    expect(differs(compare(chfclbr(true), chfclbr(true), { rs: true }))).toBe("same");
  });

  it("finds CH2Cl2 with its two hydrogens swapped the same, R or S asked: two neighbours alike make no stereocentre", () => {
    const ch2cl2 = (swapped = false) => {
      const e = tetrahedral(["H", "H", "Cl", "Cl"], [1.09, 1.09, 1.77, 1.77]);
      if (!swapped) return e;
      const xyz = [...e.xyz];
      [xyz[3], xyz[4], xyz[5], xyz[6], xyz[7], xyz[8]] = [xyz[6], xyz[7], xyz[8], xyz[3], xyz[4], xyz[5]];
      return { ...e, xyz };
    };
    expect(differs(compare(ch2cl2(true), ch2cl2(), { rs: true }))).toBe("same");
    // (by its atoms' numbers, as ConfoTS's check reads every centre of four: the other way round)
    expect(differs(compare(ch2cl2(true), ch2cl2(), { rs: true, numbered: true }))).toBe("different: C1 has its neighbours, by their numbers, the other way round from the reference's.");
    expect(differs(compare(ch2cl2(), ch2cl2(), { numbered: true }))).toBe("same");
  });

  it("tells apart two stereoisomers of CHFCl-CHFBr that differ at one centre of two, naming that centre alone", () => {
    // (C1 at the origin, C2 1.54 Å along x; each carbon's three other neighbours 109.5 degrees from the C-C bond, a third of the way round each)
    const arm = (k: number, side: number, length: number) => {
      const t = (2 * Math.PI * k) / 3;
      return [(-side / 3) * length, 0.9428 * Math.cos(t) * length, 0.9428 * Math.sin(t) * length];
    };
    const pair = (swapC2: boolean) => {
      const [h2, f2] = swapC2 ? [1, 0] : [0, 1];
      return entry(
        ["C", "C", "H", "F", "Cl", "H", "F", "Br"],
        [
          0, 0, 0, 1.54, 0, 0,
          ...arm(0, 1, 1.09), ...arm(1, 1, 1.35), ...arm(2, 1, 1.77),
          ...[h2, f2].flatMap((k, i) => arm(k, -1, [1.09, 1.35][i]).map((v, d) => v + (d === 0 ? 1.54 : 0))),
          ...arm(2, -1, 1.94).map((v, d) => v + (d === 0 ? 1.54 : 0)),
        ],
        [
          [0, 1, 1],
          [0, 2, 1],
          [0, 3, 1],
          [0, 4, 1],
          [1, 5, 1],
          [1, 6, 1],
          [1, 7, 1],
        ],
      );
    };
    expect(differs(compare(pair(true), pair(false)))).toBe("same");
    expect(differs(compare(pair(true), pair(false), { rs: true }))).toBe("different: C2 has the other configuration from the reference's.");
    expect(differs(compare(pair(true), pair(true), { rs: true }))).toBe("same");
  });

  it("tells cis- from trans-1,2-dichloroethene only where E or Z is asked, either way round", () => {
    // (C1=C2 along x, 1.33 Å; each carbon's Cl at 1.73 Å and H at 1.08 Å, 120 degrees from the double bond - the chlorines on one side, or opposite)
    const dce = (cis: boolean) => {
      const s = cis ? 1 : -1;
      return entry(
        ["C", "C", "Cl", "Cl", "H", "H"],
        [0, 0, 0, 1.33, 0, 0, -0.5 * 1.73, 0.866 * 1.73, 0, 1.33 + 0.5 * 1.73, s * 0.866 * 1.73, 0, -0.5 * 1.08, -0.866 * 1.08, 0, 1.33 + 0.5 * 1.08, -s * 0.866 * 1.08, 0],
        [
          [0, 1, 2],
          [0, 2, 1],
          [1, 3, 1],
          [0, 4, 1],
          [1, 5, 1],
        ],
      );
    };
    expect(differs(compare(dce(false), dce(true)))).toBe("same");
    expect(differs(compare(dce(false), dce(true), { ez: true }))).toBe("different: The double bond C1-C2 is trans at Cl3-Cl4 here and cis in the reference.");
    expect(differs(compare(dce(true), dce(false), { ez: true }))).toBe("different: The double bond C1-C2 is cis at Cl3-Cl4 here and trans in the reference.");
    expect(differs(compare(dce(true), dce(true), { ez: true }))).toBe("same");
  });
});

describe("Compare bonding's reach", () => {
  // (H2O2 as NIST's CCCBDB gives it after Redington, Olson and Cross (1962): O-O 1.475 Å, two of Pyykkö's oxygen radii 1.26 Å)
  const h2o2 = {
    compound: 0,
    number: 1,
    atoms: [{ el: "O" }, { el: "O" }, { el: "H" }, { el: "H" }],
    bonds: [
      { a1: 0, a2: 1, order: 1 },
      { a1: 0, a2: 2, order: 1 },
      { a1: 1, a2: 3, order: 1 },
    ],
    xyz: [0, 0, 0, 1.475, 0, 0, -0.3, 0.92, 0, 1.775, 0, 0.92],
  } as unknown as SetEntry;

  it("bonds a peroxide's O-O at the default, 1.2 times their radii together, and not at 1.1 - saying so, at which distance", () => {
    const at = (o: Record<string, number>) => ok(runMenoPair("compare-bonding", { entries: [h2o2], holds: "molecules" }, { entries: [h2o2], holds: "molecules" }, o));
    expect(at({}).kept).toHaveLength(1);
    // (at 1.1, 1.39 Å: under Meno's floor for small radii, 0.15 Å over them, which decides - and is said)
    const short = at({ reach: 1.1 });
    expect(text(short.aside[0], "bonding")).toBe("different: O1-O2 is bonded in the reference, not here: 1.48 Å apart, past 1.41 Å (their covalent radii together and 0.15 Å over, more than 1.1 times them).");
    // (pulled to 1.70 Å: past 1.2 times their radii together, 1.51 Å, which decides)
    const far = { ...h2o2, xyz: [0, 0, 0, 1.7, 0, 0, -0.3, 0.92, 0, 2.0, 0, 0.92] } as SetEntry;
    expect(text(ok(runMenoPair("compare-bonding", { entries: [far], holds: "molecules" }, { entries: [h2o2], holds: "molecules" })).aside[0], "bonding")).toBe(
      "different: O1-O2 is bonded in the reference, not here: 1.70 Å apart, past 1.51 Å (1.2 times their covalent radii together).",
    );
    // (the floor the chemist's too: at none, 1.1 times their radii together decides - 1.39 Å)
    expect(text(at({ reach: 1.1, floor: 0 }).aside[0], "bonding")).toBe("different: O1-O2 is bonded in the reference, not here: 1.48 Å apart, past 1.39 Å (1.1 times their covalent radii together).");
    // (the other way round: bonded here, not in the reference - which decided, said too)
    const unbonded = { ...h2o2, bonds: h2o2.bonds.slice(1) } as SetEntry;
    expect(text(ok(runMenoPair("compare-bonding", { entries: [h2o2], holds: "molecules" }, { entries: [unbonded], holds: "molecules" })).aside[0], "bonding")).toBe(
      "different: O1-O2 is bonded here, not in the reference: 1.48 Å apart, within 1.51 Å (1.2 times their covalent radii together).",
    );
    expect(text(ok(runMenoPair("compare-bonding", { entries: [h2o2], holds: "molecules" }, { entries: [unbonded], holds: "molecules" }, { reach: 1.1, floor: 0.3 })).aside[0], "bonding")).toBe(
      "different: O1-O2 is bonded here, not in the reference: 1.48 Å apart, within 1.56 Å (their covalent radii together and 0.3 Å over, more than 1.1 times them).",
    );
    // (out of range: refused by the step itself, whatever sent it)
    expect(runMenoPair("compare-bonding", { entries: [h2o2], holds: "molecules" }, { entries: [h2o2], holds: "molecules" }, { reach: 2.5 })).toEqual({ ok: false, said: "Bonded within must be from 1 to 2 times the sum of the covalent radii" });
    expect(runMenoPair("compare-bonding", { entries: [h2o2], holds: "molecules" }, { entries: [h2o2], holds: "molecules" }, { floor: -0.1 })).toEqual({ ok: false, said: "At least over the sum must be from 0 to 1 Å" });
    expect(kindSaid("compare-bonding").how?.({ reference: "each", writes: "matches", reach: 1.1, floor: 0 })).toBe("bonded within 1.1 \u00d7 covalent radii, at least +0 \u00c5");
    expect(kindSaid("compare-bonding").how?.({ reference: "each", writes: "matches", floor: 0.3 })).toBe("bonded within 1.2 \u00d7 covalent radii, at least +0.3 \u00c5");
    expect(kindSaid("compare-bonding").how?.({ reference: "each", writes: "matches", reach: 1.1 })).toBe("bonded within 1.1 \u00d7 covalent radii");
    expect(kindSaid("compare-bonding").how?.({ reference: "each", writes: "matches", reach: 1.2 })).toBe("against each reference");
  });
});

describe("Merge of two kinds of set", () => {
  it("is refused, saying what each input holds: a conformer set and molecules are not made one - as the wire is drawn, and before it runs", () => {
    const W: RunWith = { extentOf: () => ({ x0: -1, x1: 1, y0: -1, y1: 1 }), byOf: () => "meno", now: 1000 };
    const water3d = (x: number, conformers: boolean): Omit<Molecule3D, "id"> => ({
      at: { x, y: 0 },
      atoms: [
        { el: "O", x: 0, y: 0, z: 0 },
        { el: "H", x: 0.96, y: 0, z: 0 },
        { el: "H", x: -0.24, y: 0.93, z: 0 },
      ],
      bonds: [
        { a1: 0, a2: 1, order: 1 },
        { a1: 0, a2: 2, order: 1 },
      ],
      ...(conformers ? { conformerSet: true, frames: [[0, 0, 0, 0.97, 0, 0, -0.24, 0.94, 0]], energies: [-76.4, -76.39] } : {}),
    });
    let doc = addMolecule3d(emptyWorkspaceDocument(), water3d(0, true));
    doc = addMolecule3d(doc, water3d(20, false));
    const a = doc.nextWorkflowId ?? 1;
    doc = addSet(doc, { x0: -3, y0: -3, x1: 3, y1: 3 });
    const b = doc.nextWorkflowId!;
    doc = addSet(doc, { x0: 17, y0: -3, x1: 23, y1: 3 });
    const step = doc.nextWorkflowId!;
    doc = addStep(doc, "merge", 40, 0);
    doc = connect(doc, { set: a }, step, "first");
    expect(wireRefusal(doc, { set: b }, step, "second")).toBe("It gives molecules in 3D, and First a conformer set: Merge makes one set of two of one kind");
    expect(connect(doc, { set: b }, step, "second")).toBe(doc);
    // (wired so all the same - as a set may come to hold another kind after it is wired)
    doc = { ...doc, wires: [...doc.wires!, { id: 999, from: { set: b }, to: { step, port: "second" } }] };
    const s = doc.steps!.find((x) => x.id === step)!;
    expect(whyNot(doc, s, "meno")).toBe("First holds conformer sets and Second molecules in 3D: Merge makes one set of two of one kind");
    expect(runStep(doc, step, W).steps!.find((x) => x.id === step)!.ran).toMatchObject({ ok: false, said: "First holds conformer sets and Second molecules in 3D: Merge makes one set of two of one kind" });
  });
});

describe("Pass the side with fewer", () => {
  /** `n` conformers of each of `compounds` compounds. */
  const side = (compounds: number, n: number) => Array.from({ length: compounds * n }, (_, k) => water(k + 1, Math.floor(k / n)));
  const run = (first: SetEntry[], second: SetEntry[], pass?: string) =>
    runMenoPair("fewer-side", { entries: first, holds: "conformers" }, { entries: second, holds: "conformers" }, pass ? { pass } : undefined) as Extract<ReturnType<typeof runMenoPair>, { ok: true }>;

  it("passes only the side with fewer entries per compound, by default, where they are a quarter of their sum apart or more - ConfoTS's rule", () => {
    // (a flexible reactant, 14 conformers, against two compact products of 3 and 4: 14 and 3.5 per compound - the products only, as ConfoTS runs its paths from them)
    const reactant = side(1, 14);
    const products = [...side(1, 3), ...side(1, 4).map((e) => ({ ...e, compound: 1 }))];
    const out = run(reactant, products);
    expect([out.kept.length, out.aside.length]).toEqual([0, 7]);
    expect(out.said).toBe("First 14, Second 3.5 per compound: only Second passed");
    // (the other way round: First is the side with fewer)
    expect([run(products, reactant).kept.length, run(products, reactant).aside.length]).toEqual([7, 0]);
  });

  it("passes both where their entries per compound are within a quarter of their sum", () => {
    // (10 and 7: 3 of 17 apart, under a quarter - both; 10 and 6: 4 of 16, a quarter - the side with fewer)
    const both = run(side(1, 10), side(1, 7));
    expect([both.kept.length, both.aside.length, both.said]).toEqual([10, 7, "First 10, Second 7 per compound: both passed"]);
    const edge = run(side(1, 10), side(1, 6));
    expect([edge.kept.length, edge.aside.length]).toEqual([0, 6]);
  });

  it("passes what it is set to whatever the counts: both, First only, Second only", () => {
    const [a, b] = [side(1, 14), side(2, 2)];
    expect([run(a, b, "both").kept.length, run(a, b, "both").aside.length]).toEqual([14, 4]);
    expect([run(a, b, "first").kept.length, run(a, b, "first").aside.length, run(a, b, "first").said]).toEqual([14, 0, "First 14, Second 2 per compound: only First passed"]);
    expect([run(a, b, "second").kept.length, run(a, b, "second").aside.length]).toEqual([0, 4]);
  });

  it("says the counts as integers where whole, and each outcome in a short sentence", () => {
    const [a, b] = [side(1, 20), side(1, 3)];
    expect(run(a, b).said).toBe("First 20, Second 3 per compound: only Second passed");
    expect(run(b, a).said).toBe("First 3, Second 20 per compound: only First passed");
    expect(run(side(1, 5), side(1, 5)).said).toBe("First 5, Second 5 per compound: both passed");
    expect(run(a, b, "second").said).toBe("First 20, Second 3 per compound: only Second passed");
    expect(run(a, b, "both").said).toBe("First 20, Second 3 per compound: both passed");
    // (not whole: 7 entries over 2 compounds is 3.5; 10 over 3 is 3.3)
    expect(run(side(3, 1).concat(side(1, 7).map((e) => ({ ...e, compound: 9 }))), side(1, 3)).said).toBe("First 2.5, Second 3 per compound: both passed");
  });

  it("passes the other side where nothing came into one - not counted, so neither the fewer nor alike - saying which came in empty", () => {
    const pair = (first: SetEntry[], second: SetEntry[], pass?: string) =>
      runMenoPair("fewer-side", { entries: first, holds: "conformers" }, { entries: second, holds: "conformers" }, pass ? { pass } : undefined);
    // (left to choose: 0 per compound is never the side with fewer)
    const first = pair([], side(1, 3)) as Extract<ReturnType<typeof runMenoPair>, { ok: true }>;
    expect([first.ok, first.kept.length, first.aside.length, first.said]).toEqual([true, 0, 3, "Nothing came into First: only Second passed"]);
    const second = pair(side(2, 5), []) as Extract<ReturnType<typeof runMenoPair>, { ok: true }>;
    expect([second.kept.length, second.aside.length, second.said]).toEqual([10, 0, "Nothing came into Second: only First passed"]);
    // (set to pass both, or the side something came into: that side)
    expect(pair(side(2, 5), [], "both")).toMatchObject({ ok: true, said: "Nothing came into Second: only First passed" });
    expect(pair([], side(1, 3), "second")).toMatchObject({ ok: true, said: "Nothing came into First: only Second passed" });
    expect(kindInfo("fewer-side").name).toBe("Pass the side with fewer");
  });

  it("fails, saying so, where nothing passes: both sides empty, or the side it is set to pass alone", () => {
    const pair = (first: SetEntry[], second: SetEntry[], pass?: string) =>
      runMenoPair("fewer-side", { entries: first, holds: "conformers" }, { entries: second, holds: "conformers" }, pass ? { pass } : undefined);
    expect(pair([], [])).toEqual({ ok: false, said: "Nothing came into First or Second: nothing passed" });
    expect(pair([], [], "both")).toEqual({ ok: false, said: "Nothing came into First or Second: nothing passed" });
    expect(pair([], side(1, 3), "first")).toEqual({ ok: false, said: "Nothing came into First, the side it is set to pass: nothing passed" });
    expect(pair(side(1, 3), [], "second")).toEqual({ ok: false, said: "Nothing came into Second, the side it is set to pass: nothing passed" });
  });
});
