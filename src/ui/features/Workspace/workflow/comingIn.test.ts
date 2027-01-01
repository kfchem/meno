/** What a step says it lacks before it runs: a property nothing before it gives (./comingIn, ./filterAsks). */
import { describe, expect, it } from "vitest";
import type { Property } from "../../../../lib/entry";
import { addMolecule3d, emptyWorkspaceDocument, type WorkspaceDocument } from "../document";
import type { Molecule3D } from "../store/types";
import { HANDS_ON, propertyNeeds } from "./comingIn";
import { entryOfSet, setEntries } from "./entries";
import { filterAsks } from "./filterAsks";
import { resultOf } from "./flow";
import type { StepKind } from "./kinds";
import { runMeno } from "./meno";
import { addSet, addStep, connect, holdMembers } from "./model";
import { runStep, type RunWith } from "./run";
import "../../../../testing/runsThere";

const W: RunWith = { extentOf: () => ({ x0: -1, x1: 1, y0: -1, y1: 1 }), byOf: () => "meno", now: 1000 };

/** Water in 3D about `x`, with `properties` of its own. */
const water = (x: number, properties?: Record<string, Property>): Omit<Molecule3D, "id"> => ({
  at: { x, y: 0 },
  title: "water",
  atoms: [
    { el: "O", x: 0, y: 0, z: 0 },
    { el: "H", x: 0.96, y: 0, z: 0 },
    { el: "H", x: -0.24, y: 0.93, z: 0 },
  ],
  bonds: [
    { a1: 0, a2: 1, order: 1 },
    { a1: 0, a2: 2, order: 1 },
  ],
  ...(properties ? { properties: [properties] } : {}),
});

const id = (value: string): Property => ({ value, unit: "none", label: true, status: "computed" });

/** A page with two sets, a molecule in each - the second's with `given` -, and `kinds` one after another from the first. */
function page(kinds: readonly [StepKind, Record<string, string>?][], given?: Record<string, Property>): WorkspaceDocument {
  let doc = addMolecule3d(emptyWorkspaceDocument(), water(0));
  doc = addMolecule3d(doc, water(20, given));
  doc = addSet(doc, { x0: -3, y0: -3, x1: 3, y1: 3 });
  doc = addSet(doc, { x0: 17, y0: -3, x1: 23, y1: 3 });
  let from = doc.sets![0].id;
  kinds.forEach(([kind, options], k) => {
    doc = addStep(doc, kind, 40 * (k + 1), 0, options ?? {});
    const step = doc.steps![doc.steps!.length - 1].id;
    doc = connect(doc, { set: from }, step);
    from = resultOf(doc, step)?.id ?? from;
  });
  return doc;
}
const last = (doc: WorkspaceDocument) => doc.steps![doc.steps!.length - 1];
const asks = (doc: WorkspaceDocument) => filterAsks(doc, last(doc), W.byOf).needs;

describe("a Filter behind steps that have not run", () => {
  const MW = { conditions: "MW < 500 and logP < 5" };
  it("says before the run that no entry has the MW it asks for, and that the Descriptors step gives it", () => {
    expect(asks(page([["optimise"], ["rank", { keep: "1" }], ["filter", MW]]))).toBe('No entry has "MW": the Descriptors step gives it');
    expect(asks(page([["conformers"], ["filter", { conditions: "energy < 3; h-bond donors < 5" }]]))).toBe('No entry has "h-bond donors": the Descriptors step gives it');
  });
  it("says nothing where a step before it gives it: Descriptors, a model, a step that writes a value of that name", () => {
    expect(asks(page([["optimise"], ["descriptors"], ["filter", MW]]))).toBeUndefined();
    expect(asks(page([["descriptors"], ["optimise"], ["rank", { keep: "1" }], ["filter", MW]]))).toBeUndefined();
    expect(asks(page([["add", { as: "mw" }], ["filter", { conditions: "MW < 500" }]]))).toBeUndefined();
  });
  it("says nothing of any other name a step to be run may give, nor where nothing is wired in yet", () => {
    expect(asks(page([["optimise"], ["filter", { conditions: "energy < 3 and nll < 30" }]]))).toBeUndefined();
    let doc = page([]);
    doc = addStep(doc, "optimise", 40, 0);
    doc = addStep(doc, "filter", 80, 0, MW);
    doc = connect(doc, { set: resultOf(doc, doc.steps![0].id)!.id }, last(doc).id);
    expect(asks(doc)).toBeUndefined();
  });
  it("says so of structures drawn, and nothing where one of them has the number already", () => {
    const from = (record?: Record<string, Property>) => {
      let doc: WorkspaceDocument = { ...emptyWorkspaceDocument(), model: { atoms: [{ id: 1, el: "O", x: 0, y: 0 }] as never, bonds: [] }, nextId: 2 };
      doc = holdMembers(addSet(doc, { x0: -2, y0: -2, x1: 2, y1: 2 }), 1, [{ structure: [1], ...(record ? { record: { properties: record, status: "done" as const } } : {}) }]);
      const chain: [StepKind, Record<string, string>?][] = [["conformers"], ["rank", { keep: "1" }], ["filter", MW]];
      for (const [kind, options] of chain) {
        const before = doc.steps?.length ? resultOf(doc, last(doc).id)!.id : 1;
        doc = addStep(doc, kind, 40 * ((doc.steps?.length ?? 0) + 1), 0, options);
        doc = connect(doc, { set: before }, last(doc).id);
      }
      return doc;
    };
    expect(asks(from())).toBe('No entry has "MW": the Descriptors step gives it');
    expect(asks(from({ mw: { value: 18.02, unit: "g/mol", status: "computed" } }))).toBe('No entry has "logP": the Descriptors step gives it');
  });
  it("reads the names through steps that hand their entries on, a Tag's own among them", () => {
    expect(asks(page([["tag", { name: "start" }], ["rank", { keep: "1" }], ["filter", { conditions: "nll < 30" }]]))).toMatch(/^No entry has "nll"\. They have .*\bstart\b/);
    expect(asks(page([["tag", { name: "start" }], ["filter", { conditions: "start = start-1" }]]))).toBeUndefined();
  });
});

describe("a step that reads a property of each entry", () => {
  const needs = (doc: WorkspaceDocument) => propertyNeeds(doc, last(doc), W.byOf);
  const said = (doc: WorkspaceDocument) => last(runStep(doc, last(doc).id, W)).ran!.said;
  const LACKS = /^No entry has "species"\. They have .*\bgroup, number\b/;
  /** `kind` told to read species, and what its run keeps where none has it. */
  const KINDS: [StepKind, Record<string, string>, RegExp][] = [
    ["rank", { property: "species", within: "all" }, /^0 of 1 entry kept/],
    ["rank", { property: "number", within: "each value", groupBy: "species" }, /^0 of 1 entry kept/],
    ["ensemble", { property: "species", as: "G-ens", within: "all" }, /^0 ensembles from 1 entry/],
    ["ensemble", { property: "number", as: "G-ens", within: "each value", groupBy: "species" }, /^0 ensembles from 1 entry/],
    ["energy-window", { window: "3", within: "each value", groupBy: "species" }, /^0 of 1 entry kept/],
    ["duplicates", { within: "each value", groupBy: "species" }, /^0 of 1 entry kept/],
    ["restraints", { on: "species", factor: "0.8", fixed: "1" }, /^0 rows for 0 entries .*1 failed/],
  ];
  it("says before the run that no entry has it, where its run keeps none", () => {
    for (const [kind, options, none] of KINDS) {
      const doc = page([[kind, options]]);
      expect(needs(doc), kind).toMatch(LACKS);
      expect(said(doc), kind).toMatch(none);
      expect(needs(page([["tag", { name: "species" }], [kind, options]])), kind).toBeUndefined();
      expect(needs(page([["optimise"], [kind, options]])), kind).toBeUndefined();
    }
  });
  it("names Descriptors behind a program not yet run, and says nothing where the property is not read, or is there under its key", () => {
    expect(needs(page([["optimise"], ["rank", { property: "logP" }]]))).toBe('No entry has "logP": the Descriptors step gives it');
    expect(needs(page([["optimise"], ["descriptors"], ["rank", { property: "logP" }]]))).toBeUndefined();
    expect(needs(page([["rank", { property: "number", within: "all", groupBy: "species" }]]))).toBeUndefined();
  });
  it("says it of a Merge that keeps one of each where neither input has the property, not where one has", () => {
    const merged = (keep: string, given?: Record<string, Property>) => {
      let doc = addStep(page([], given), "merge", 200, 0, { keep, property: "species" });
      const step = last(doc).id;
      doc = connect(doc, { set: doc.sets![0].id }, step, "first");
      return connect(doc, { set: doc.sets![1].id }, step, "second");
    };
    expect(needs(merged("one"))).toMatch(LACKS);
    expect(said(merged("one"))).toMatch(/^0 of 2 entries/);
    expect(needs(merged("one", { species: id("a") }))).toBeUndefined();
    expect(said(merged("one", { species: id("a") }))).toMatch(/^1 of 2 entries/);
    expect(needs(merged("all"))).toBeUndefined();
  });
  it("says it of an option taken from a property none has, as its run refuses every entry", () => {
    // (hydrogen peroxide: a torsion to hold)
    const peroxide = { atoms: [["O", 0, 0, 0], ["O", 1.45, 0, 0], ["H", -0.17, 0.95, 0], ["H", 1.62, -0.4, 0.86]].map(([el, x, y, z]) => ({ el, x, y, z })), bonds: [[0, 1], [0, 2], [1, 3]].map(([a1, a2]) => ({ a1, a2, order: 1 })) } as Pick<Molecule3D, "atoms" | "bonds">;
    const of = page([["torsion-restraints", { torsions: "typed", atoms: "3-1-2-4", target: "60", on: "number" }]]);
    const doc = { ...of, molecules3d: of.molecules3d!.map((m, i) => (i ? m : { ...m, ...peroxide })) };
    const bound = (name: string): WorkspaceDocument => ({ ...doc, steps: [{ ...last(doc), bound: { target: name } }] });
    expect(needs(doc)).toBeUndefined();
    expect(needs(bound("species"))).toMatch(LACKS);
    expect(needs(bound("number"))).toBeUndefined();
    expect(said(bound("species"))).toBe("0 rows for 0 entries \u00b7 1 failed");
  });
});

describe("the steps said to hand their entries on as they came", () => {
  it("give those they keep no property more, a Tag its own alone", () => {
    const m: Molecule3D = { ...water(0), id: 1, frames: [[0, 0, 0, 0.97, 0, 0, -0.24, 0.93, 0]], energies: [-76.4, -76.399] };
    const entries = setEntries([m], "conformers");
    const names = (e: (typeof entries)[number]) => Object.keys(entryOfSet(e, "0").properties).sort();
    const options: Record<string, Record<string, string | number>> = { tag: { name: "start" }, filter: { conditions: "energy < 0" }, rank: { property: "energy", order: "lowest first", keep: 2, within: "all" }, "energy-window": { window: 3 } };
    for (const kind of HANDS_ON) {
      const out = runMeno(kind, entries, "conformers", options[kind]);
      if (!out.ok) throw new Error(`${kind}: ${out.said}`);
      expect(out.kept.map(names), kind).toEqual(entries.map((e) => [...names(e), ...(kind === "tag" ? ["start"] : [])].sort()));
    }
  });
});

describe("a step that matches its two inputs on a property", () => {
  /** Re-bond (or `kind`) with the first set - through `before` - and the second set wired in. */
  const matched = (kind: StepKind, ports: [string, string], options: Record<string, string>, before: readonly [StepKind, Record<string, string>?][] = [], given?: Record<string, Property>) => {
    let doc = page(before, given);
    const from = before.length ? resultOf(doc, last(doc).id)!.id : doc.sets![0].id;
    doc = addStep(doc, kind, 200, 0, options);
    const step = last(doc).id;
    doc = connect(doc, { set: from }, step, ports[0]);
    return connect(doc, { set: doc.sets![1].id }, step, ports[1]);
  };
  const REBOND = ["rebond", ["geometry", "bonding"], { pairs: "property", property: "species" }] as const;
  const needs = (doc: WorkspaceDocument) => propertyNeeds(doc, last(doc), W.byOf);
  const SAID = "Put a Tag before each and match on its ID; of an SD file's data items only energy, charge and multiplicity are read";

  it("says before the run which input has none with it, in the words its run says", () => {
    const doc = matched("rebond", ["geometry", "bonding"], REBOND[2]);
    expect(needs(doc)).toBe(`No entry of Geometry or Bonding has species. ${SAID}`);
    const said = last(runStep(doc, last(doc).id, W)).ran!.said;
    expect(said).toContain(needs(doc)!.slice(1));
    // (one side has it: the other alone is named)
    expect(needs(matched("rebond", ["geometry", "bonding"], REBOND[2], [], { species: id("a") }))).toBe(`No entry of Geometry has species. ${SAID.replace("each", "it")}`);
  });
  it("says so of each kind that matches so, by its inputs' names - and nothing where it matches otherwise", () => {
    const on = { property: "species" };
    expect(needs(matched("compare-bonding", ["molecules", "reference"], { reference: "property", ...on }))).toMatch(/^No entry of Molecules or Reference has species\./);
    expect(needs(matched("atom-map", ["molecules", "reference"], { reference: "property", ...on }))).toMatch(/^No entry of .* or Reference has species\./);
    expect(needs(matched("path-search", ["start", "end"], { pairs: "property", ...on }))).toMatch(/^No entry of Start or End has species\./);
    expect(needs(matched("barrier", ["saddles", "starts"], { pairs: "property", ...on }))).toMatch(/^No entry of Saddle points or Starts has species\./);
    expect(needs(matched("join", ["onto", "from"], { on: "species", carry: "energy" }))).toMatch(/^No entry of Onto or From has species\./);
    expect(needs(matched("path-search", ["start", "end"], { pairs: "order", ...on }))).toBeUndefined();
    expect(needs(matched("rebond", ["geometry", "bonding"], { pairs: "each", ...on }))).toBeUndefined();
  });
  it("is ready behind a Tag of that name that has not run, and says nothing of a name a program may give", () => {
    const both = { species: id("species-1") };
    expect(needs(matched("rebond", ["geometry", "bonding"], REBOND[2], [["tag", { name: "species" }]], both))).toBeUndefined();
    expect(needs(matched("rebond", ["geometry", "bonding"], REBOND[2], [["tag", { name: "start" }]], both))).toMatch(/^No entry of Geometry has species\./);
    expect(needs(matched("rebond", ["geometry", "bonding"], REBOND[2], [["optimise"]], both))).toBeUndefined();
  });
});

describe("a name fitted by what comes in, as the steps read it", () => {
  const num = (value: number): Property => ({ value, unit: "none", status: "computed" });
  /** A molecule that carries `given`, wired into a step of `kind`. */
  const with_ = (kind: StepKind, options: Record<string, string>, given: Record<string, Property>) => {
    let doc = addMolecule3d(emptyWorkspaceDocument(), water(0, given));
    doc = addSet(doc, { x0: -3, y0: -3, x1: 3, y1: 3 });
    doc = addStep(doc, kind, 40, 0, options);
    return connect(doc, { set: doc.sets![0].id }, last(doc).id);
  };
  it("a Rank by MW of entries that hold mw is ready, and runs", () => {
    const doc = with_("rank", { property: "MW" }, { mw: num(18) });
    expect(propertyNeeds(doc, last(doc), W.byOf)).toBeUndefined();
    expect(last(runStep(doc, last(doc).id, W)).ran).toMatchObject({ ok: true, said: "1 of 1 entry kept \u00b7 MW read as mw" });
  });
  it("one that fits two is asked for on the card, in the run's words", () => {
    const doc = with_("rank", { property: "Mw" }, { mw: num(18), MW: num(18) });
    const why = '"Mw" may be mw or MW: write it as one of them is';
    expect(propertyNeeds(doc, last(doc), W.byOf)).toBe(why);
    expect(last(runStep(doc, last(doc).id, W)).ran).toMatchObject({ ok: false, said: why });
  });
});
