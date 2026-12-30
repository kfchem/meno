import { beforeAll, describe, expect, it } from "vitest";
import type { Property } from "../../src/lib/entry";
import { addMolecule3d, type WorkspaceDocument } from "../../src/ui/features/Workspace/document";
import type { Molecule3D } from "../../src/ui/features/Workspace/store/types";
import { byOf } from "../../src/ui/features/Workspace/workflow/doers";
import { setMolecules } from "../../src/ui/features/Workspace/workflow/entries";
import { resultOf, wiresInto } from "../../src/ui/features/Workspace/workflow/flow";
import { addSet, connect, removeWire } from "../../src/ui/features/Workspace/workflow/model";
import { runStep, type RunWith } from "../../src/ui/features/Workspace/workflow/run";
import { measured } from "../../src/testing/timeouts";
import { buildPage } from "./build";
import { xtbRecipe } from "./recipe";
import "../../src/testing/runsThere";

// The xTB template past *Pass the side with fewer*, its own steps and wires, run on made conformers that stand in for what the steps before
// give (no plugin is run). The direction not taken ends at once, step by step, to its end - each saying that nothing came in, a plugin's step
// asking no plugin - and the two directions' saddle points are merged from the direction taken alone; where neither side has anything, the
// step says so and fails, and nothing after it runs as if it had.

// (each step done by whom the template names: a plugin's step that nothing comes into ends at once, as it does in the app)
const W: RunWith = { extentOf: () => ({ x0: -1, x1: 1, y0: -1, y1: 1 }), byOf: (s) => byOf(s), now: 1000 };
const text = (value: string): Property => ({ value, unit: "none", status: "computed" });

/** Water called `title`, a conformer of each energy given (hartrees), each carrying `properties`; `apart`, one hydrogen pulled 3 Å off - bonded otherwise. */
function water(title: string, energies: number[], properties: Record<string, string> = {}, apart = false): Omit<Molecule3D, "id"> {
  const h = apart ? 3 : 0.96;
  return {
    at: { x: 0, y: 0 },
    title,
    atoms: [
      { el: "O", x: 0, y: 0, z: 0 },
      { el: "H", x: h, y: 0, z: 0 },
      { el: "H", x: -0.24, y: 0.93, z: 0 },
    ],
    bonds: [
      { a1: 0, a2: 1, order: 1 },
      { a1: 0, a2: 2, order: 1 },
    ],
    ...(energies.length > 1 ? { frames: energies.slice(1).map((_, k) => [0, 0, 0, h + 0.01 * (k + 1), 0, 0, -0.24, 0.93, 0]), conformerSet: true } : {}),
    energies,
    calc: { readers: ["meno"], program: "prog", method: "GFN2-xTB" },
    properties: energies.map(() => Object.fromEntries(Object.entries(properties).map(([k, v]) => [k, text(v)]))),
  };
}

/** `n` conformers' energies, 0.0001 Eh apart from `-76.4`: all within the template's 5 kcal/mol. */
const energies = (n: number) => Array.from({ length: n }, (_, i) => -76.4 + 0.0001 * i);

/** The xTB template's page, built from its recipe once, before the tests. */
let template: ReturnType<typeof buildPage>;

/**
 * The xTB template's page, the steps before the ones under test given made sets in their place: the species (the reactant and its two
 * products in 3D, the template's own Tag numbering them species-1 to species-3) and, into `into` - the conformers the side Filter splits
 * (`sides`), or those Compare bonding checks first (`bonded`) - the conformer sets given.
 */
function page(into: "sides" | "bonded", conformers: Omit<Molecule3D, "id">[]) {
  // (built once, before the tests: each page goes on from it, the page itself never changed)
  const built = template;
  let doc: WorkspaceDocument = built.doc;
  let x = 600;
  const id = (key: string) => built.steps.get(key)!;
  const set = (molecules: Omit<Molecule3D, "id">[]) => {
    const x0 = x;
    for (const m of molecules) {
      doc = addMolecule3d(doc, { ...m, at: { x, y: 600 } });
      x += 4;
    }
    const made = doc.nextWorkflowId!;
    doc = addSet(doc, { x0: x0 - 2, y0: 598, x1: x - 2, y1: 602 });
    x += 4;
    return made;
  };
  const wire = (key: string, port: string, from: number) => {
    for (const w of wiresInto(doc, id(key), port)) doc = removeWire(doc, w.id);
    doc = connect(doc, { set: from }, id(key), port);
    expect(wiresInto(doc, id(key), port).map((w) => w.from.set)).toEqual([from]);
  };
  wire("species", "in", set([water("reactant", [-76.4]), water("product 1", [-76.41]), water("product 2", [-76.42])]));
  wire(into, into === "sides" ? "in" : "molecules", set(conformers));
  return {
    get doc() {
      return doc;
    },
    /** The steps of the recipe whose keys begin `prefix`, in its order. */
    keys: (prefix: string) => xtbRecipe().map((r) => r.key).filter((k) => k.startsWith(prefix)),
    /** In place of what a step gives, a made set: wired into `key`'s `port`. */
    standIn: (key: string, port: string, molecules: Omit<Molecule3D, "id">[]) => wire(key, port, set(molecules)),
    /** Each step run in turn - what comes before it first, as Run does - and how each ran. */
    run(keys: readonly string[]) {
      for (const k of keys) doc = runStep(doc, id(k), W);
      return Object.fromEntries(keys.map((k) => [k, doc.steps!.find((s) => s.id === id(k))!.ran]));
    },
    /** How many molecules a step's exit holds - on the page, or held off it where its exit is wired on. */
    holding: (key: string, exit = "out") => setMolecules(doc, resultOf(doc, id(key), exit)!).length,
  };
}

/** A saddle point as the paths' steps leave it - a molecule in 3D of one geometry, with its path and ends by role - standing in for a direction's saddle points. */
const saddle = (title: string) => water(title, [-76.37], { path: "path-1", species: "species-1", "reactant end": "species-1", "product end": "species-2" });

/** Each step said nothing came in: ended at once, ok. */
const endedAtOnce = (ran: Record<string, { ok: boolean; said: string } | undefined>, but: readonly string[] = []) => {
  for (const [key, r] of Object.entries(ran)) {
    expect([key, r?.ok]).toEqual([key, true]);
    if (!but.includes(key)) expect([key, r?.said.startsWith("Nothing came in")]).toEqual([key, true]);
  }
};

describe("the xTB template past Pass the side with fewer, on made conformers", () => {
  beforeAll(() => {
    template = buildPage(xtbRecipe());
  }, measured(10_000));

  it(
    "a flexible reactant against two compact products: only the products pass, the way from the reactant ends at once to its end, and the saddle points of the two ways are the products' way's alone",
    () => {
      // (the reactant's 29 conformers against the products' 2 and 3: 29 and 2.5 per compound - the products only, ConfoTS's rule)
      const p = page("sides", [water("reactant", energies(29), { species: "species-1" }), water("product 1", energies(2), { species: "species-2" }), water("product 2", energies(3), { species: "species-3" })]);
      const before = p.run(["sides", "which-way", "most-64", "most-64-products"]);
      expect(before["which-way"]).toMatchObject({ ok: true, said: "First 29, Second 2.5 per compound: only Second passed" });
      expect([p.holding("which-way"), p.holding("which-way", "rest"), p.holding("most-64-products")]).toEqual([0, 2, 2]);
      expect(before["most-64"]).toMatchObject({ ok: true, said: "Nothing came in" });
      // (the way from the reactant: every step done, ending at once - but the restraints on the products' bonding, which has entries -
      //  its Merges of the rounds too, which once refused two empty sets as two kinds)
      const forward = p.run(p.keys("forward/"));
      endedAtOnce(forward, ["forward/held"]);
      for (const k of ["forward/merged1", "forward/merged2", "forward/merged3", "forward/valid"]) expect([k, forward[k]?.said]).toEqual([k, "Nothing came into First and Second"]);
      // (the products' way's saddle points standing in for what its plugins' steps give: the two ways merged are those alone)
      p.standIn("saddles", "second", [saddle("TS a"), saddle("TS b")]);
      const merged = p.run(["saddles"]).saddles!;
      expect(merged.ok).toBe(true);
      expect(merged.said).toContain("nothing came from First");
      expect(p.holding("saddles")).toBe(2);
    },
    measured(450),
  );

  it(
    "where nothing came into one side - the products' conformers all gone before it: the reactant's pass, the way from the products ends at once to its end",
    () => {
      const p = page("sides", [water("reactant", energies(29), { species: "species-1" })]);
      const before = p.run(["sides", "which-way", "most-64", "most-64-products"]);
      expect(before.sides).toMatchObject({ ok: true });
      expect(p.holding("sides", "rest")).toBe(0);
      expect(before["which-way"]).toMatchObject({ ok: true, said: "Nothing came into Second: only First passed" });
      expect([p.holding("which-way"), p.holding("which-way", "rest"), p.holding("most-64")]).toEqual([1, 0, 1]);
      expect(before["most-64-products"]).toMatchObject({ ok: true, said: "Nothing came in" });
      const backward = p.run(p.keys("backward/"));
      endedAtOnce(backward, ["backward/bonding", "backward/held"]);
      p.standIn("saddles", "first", [saddle("TS a")]);
      const merged = p.run(["saddles"]).saddles!;
      expect(merged.ok).toBe(true);
      expect(merged.said).toContain("nothing came from Second");
      expect(p.holding("saddles")).toBe(1);
    },
    measured(450),
  );

  it(
    "where nothing comes into either side - every conformer bonded otherwise than its species: Pass the side with fewer fails, saying so, and no step after it runs as if it had passed anything",
    () => {
      const p = page("bonded", [
        water("reactant", energies(3), { species: "species-1" }, true),
        water("product 1", energies(2), { species: "species-2" }, true),
        water("product 2", energies(2), { species: "species-3" }, true),
      ]);
      const ran = p.run(["bonded", "within-5", "sides", "which-way", "most-64", "most-64-products"]);
      expect(ran.bonded?.ok).toBe(true);
      expect([p.holding("bonded"), p.holding("bonded", "rest")]).toEqual([0, 3]);
      expect(ran["within-5"]).toMatchObject({ ok: true, said: "Nothing came in" });
      expect(ran.sides).toMatchObject({ ok: true, said: "Nothing came in" });
      expect(ran["which-way"]).toMatchObject({ ok: false, said: "Nothing came into First or Second: nothing passed" });
      for (const k of ["most-64", "most-64-products"]) expect([k, ran[k]]).toMatchObject([k, { ok: false, said: "The step before it failed" }]);
    },
    measured(450),
  );
});
