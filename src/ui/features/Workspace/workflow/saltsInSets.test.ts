import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { appendModel, emptyWorkspaceDocument, type WorkspaceDocument } from "../document";
import type { Arrow, Atom, Member, Model } from "../store/types";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { checked, readOf } from "./checkStructures";
import { countOf, drawnEntries, setMembers } from "./entries";
import { countSaid } from "./entriesMade";
import { inputOf } from "./flow";
import { addSet, addStep, connect, membersSettled } from "./model";
import { partsOf } from "./parts";
import { saltsSaid } from "./saltsSaid";
import { schemeSaid } from "./schemeRoles";

// Every count here is stated by hand from the chemistry, never read back from Meno.

type At = { x: number; y: number };
/** A SMILES put down on the page as a paste puts it, laid out by Meno's engine, its middle at `at` (in bonds). */
function put(doc: WorkspaceDocument, smiles: string, at: At): WorkspaceDocument {
  const m = drawnFromSmiles(smiles);
  const xs = m.atoms.map((a) => a.x);
  const ys = m.atoms.map((a) => a.y);
  const [cx, cy] = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  return appendModel(doc, { ...m, atoms: m.atoms.map((a) => ({ ...a, x: a.x - cx + at.x * L, y: a.y - cy + at.y * L })) });
}
/** A page with each of these texts under the one before, `apart` bonds from middle to middle. */
const column = (texts: readonly string[], apart = 5) => texts.reduce((doc, s, i) => put(doc, s, { x: 0, y: -apart * i }), emptyWorkspaceDocument());
const ALL = { x0: -200, y0: -200, x1: 200, y1: 200 };
const inSet = (doc: WorkspaceDocument) => addSet(doc, ALL);
const theSet = (doc: WorkspaceDocument) => doc.sets![0];
/** Each entry of the page's set by the elements and labels drawn in it, sorted: "Cl.Na". */
const entriesOf = (doc: WorkspaceDocument) => {
  const byId = new Map(doc.model.atoms.map((a) => [a.id, a]));
  return setMembers(doc, theSet(doc)).structures.map((ids) => ids.map((id) => byId.get(id)!.el).sort().join("."));
};
const said = (doc: WorkspaceDocument) => countSaid(theSet(doc), countOf(doc, theSet(doc)), saltsSaid(doc, theSet(doc)));
/** What *Check structures* says of each entry: kept, or why it is set aside. */
const checkedOf = (doc: WorkspaceDocument) => {
  const { structures, records } = setMembers(doc, theSet(doc));
  return drawnEntries(doc.model, structures, records).map((e) => {
    const a = checked(readOf(e.drawn), new Set());
    return "aside" in a ? a.aside : "kept";
  });
};
const parts = (n: number) => `${n} parts (a salt, an adduct, or a mixture)`;
/** Ions of one atom each, at places in bonds: "Na", 1, 0, 0. */
const ions = (...of: [el: string, charge: number, x: number, y: number][]): WorkspaceDocument => {
  const atoms = of.map(([el, charge, x, y], i) => ({ id: i + 1, el, charge, x: x * L, y: y * L, r: 0.9 }) as Atom);
  return { ...emptyWorkspaceDocument(), model: { atoms, bonds: [] }, nextId: 100 };
};

const CHOLINE_CHLORIDE = "C[N+](C)(C)CCO.[Cl-]";
const SODIUM_ACETATE = "CC(=O)[O-].[Na+]";
const POTASSIUM_CARBONATE = "[K+].[K+].[O-]C(=O)[O-]";
const TEMPO = "CC1(C)CCCC(C)(C)N1[O]";
const BENZYL_ALCOHOL = "OCc1ccccc1";

describe("a salt is one structure of a set", () => {
  /** Each case: what is on the page, how many compounds a chemist counts, and what *Check structures* says of each in the order they lie. */
  const CASES: [string, () => WorkspaceDocument, number, string[]][] = [
    ["choline chloride", () => column([CHOLINE_CHLORIDE]), 1, [parts(2)]],
    ["sodium acetate", () => column([SODIUM_ACETATE]), 1, [parts(2)]],
    ["potassium carbonate, two cations to one anion", () => column([POTASSIUM_CARBONATE]), 1, [parts(3)]],
    ["one ion alone, tetrabutylammonium", () => column(["CCCC[N+](CCCC)(CCCC)CCCC"]), 1, ["kept"]],
    ["a salt and a neutral molecule beside it", () => column([SODIUM_ACETATE, BENZYL_ALCOHOL]), 2, [parts(2), "kept"]],
    ["two salts, one under the other", () => column([CHOLINE_CHLORIDE, SODIUM_ACETATE], 3), 2, [parts(2), parts(2)]],
    ["glycine as its zwitterion", () => column(["[NH3+]CC(=O)[O-]"]), 1, ["kept"]],
    ["two different cations between two different anions", () => ions(["Na", 1, 0, 0], ["K", 1, 1.5, 0], ["Cl", -1, 3, 0], ["Br", -1, 4.5, 0]), 4, ["kept", "kept", "kept", "kept"]],
    ["four compounds, two of them salts", () => column([TEMPO, BENZYL_ALCOHOL, CHOLINE_CHLORIDE, SODIUM_ACETATE]), 4, ["a radical: unpaired electrons on O", "kept", parts(2), parts(2)]],
    ["a salt whose anion is a label", () => column(["CC[N+](CC)(CC)CC.F[P-](F)(F)(F)(F)F"]), 1, [parts(2)]],
    ["an anion of four charges with its four cations in a row", () => column(["N#C[Fe-4](C#N)(C#N)(C#N)(C#N)C#N.[K+].[K+].[K+].[K+]"]), 1, [parts(5)]],
  ];
  it.each(CASES)("%s", (_name, page, count, checks) => {
    const doc = inSet(page());
    expect(countOf(doc, theSet(doc)).entries).toBe(count);
    expect(theSet(doc).members).toHaveLength(count);
    expect(checkedOf(doc)).toEqual(checks);
  });

  it("keeps salts laid out in one row apart, whichever ions face each other", () => {
    const row = (texts: string[], gap: number) => {
      // (each text's leftmost atom `gap` bonds past the last one's rightmost)
      let doc = emptyWorkspaceDocument();
      for (const s of texts) {
        const right = doc.model.atoms.length ? Math.max(...doc.model.atoms.map((a) => a.x)) / L + gap : 0;
        const had = doc.model.atoms.length;
        doc = put(doc, s, { x: 0, y: 0 });
        const left = Math.min(...doc.model.atoms.slice(had).map((a) => a.x)) / L;
        doc = { ...doc, model: { ...doc.model, atoms: doc.model.atoms.map((a, i) => (i < had ? a : { ...a, x: a.x + (right - left) * L })) } };
      }
      return inSet(doc);
    };
    expect(entriesOf(row(["[K+].[Br-]", "[Na+].[Cl-]"], 1.2))).toEqual(["Br.K", "Cl.Na"]);
    expect(entriesOf(row([CHOLINE_CHLORIDE, SODIUM_ACETATE, "[K+].[Br-]"], 1.2))).toEqual(["C.C.C.C.C.Cl.N.O", "C.C.Na.O.O", "Br.K"]);
  });

  it("tells any two of these salts, put down one beside or under the other, for two", () => {
    const salts = [CHOLINE_CHLORIDE, SODIUM_ACETATE, POTASSIUM_CARBONATE, "[Mg+2].[Cl-].[Cl-]", "[Na+].[Na+].[Na+].[O-]P(=O)([O-])[O-]", "[Al+3].[Al+3].[O-]S(=O)(=O)[O-].[O-]S(=O)(=O)[O-].[O-]S(=O)(=O)[O-]", "CCCC[N+](CCCC)(CCCC)CCCC.F[P-](F)(F)(F)(F)F", "[K+].[Br-]"];
    const wrong: string[] = [];
    for (const a of salts) {
      expect(countOf(inSet(column([a])), theSet(inSet(column([a])))).entries).toBe(1);
      for (const b of salts)
        for (const under of [false, true]) {
          if (a === b) continue;
          let doc = put(emptyWorkspaceDocument(), a, { x: 0, y: 0 });
          const first = doc.model.atoms.length;
          const room = (atoms: readonly Atom[], of: "x" | "y") => [Math.min(...atoms.map((p) => p[of])) / L, Math.max(...atoms.map((p) => p[of])) / L];
          const other = drawnFromSmiles(b).atoms;
          const [w, h] = (["x", "y"] as const).map((of) => room(other, of)[1] - room(other, of)[0]);
          // (1.5 bonds of room between the two)
          doc = put(doc, b, under ? { x: 0, y: room(doc.model.atoms, "y")[0] - 1.5 - h / 2 } : { x: room(doc.model.atoms, "x")[1] + 1.5 + w / 2, y: 0 });
          const ids = new Set(doc.model.atoms.slice(0, first).map((p) => p.id));
          const got = setMembers(inSet(doc), theSet(inSet(doc))).structures;
          if (got.length !== 2 || got.some((g) => g.some((id) => ids.has(id)) && g.some((id) => !ids.has(id)))) wrong.push(`${a} ${under ? "over" : "beside"} ${b}`);
        }
    }
    expect(wrong).toEqual([]);
  });

  it("says of ions that could pair in more than one way that each is counted alone, and why; of any others nothing", () => {
    const doc = inSet(ions(["Na", 1, 0, 0], ["K", 1, 1.5, 0], ["Cl", -1, 3, 0], ["Br", -1, 4.5, 0]));
    expect(said(doc)).toBe("4 structures \u00b7 4 ions that could pair in more than one way, each counted alone: move each salt's ions together");
    // (a sodium midway between two different anions)
    expect(said(inSet(ions(["Cl", -1, 0, 0], ["Na", 1, 2, 0], ["Br", -1, 4, 0])))).toBe("3 structures \u00b7 3 ions that could pair in more than one way, each counted alone: move each salt's ions together");
    // (two of one anion: whichever it is, it is sodium chloride)
    expect(said(inSet(ions(["Cl", -1, 0, 0], ["Na", 1, 2, 0], ["Cl", -1, 4, 0])))).toBe("2 structures");
    expect(said(inSet(ions(["Na", 1, 0, 0], ["Na", 1, 1.5, 0], ["Cl", -1, 3, 0], ["Cl", -1, 4.5, 0])))).toBe("2 structures");
    expect(said(inSet(column([CHOLINE_CHLORIDE, SODIUM_ACETATE])))).toBe("2 structures");
  });

  it("takes ions more than five bonds apart, and those a plus or an arrow stands between, for structures of their own", () => {
    expect(entriesOf(inSet(ions(["Na", 1, 0, 0], ["Cl", -1, 4.9, 0])))).toEqual(["Cl.Na"]);
    expect(entriesOf(inSet(ions(["Na", 1, 0, 0], ["Cl", -1, 5.1, 0])))).toEqual(["Na", "Cl"]);
    const near = ions(["Na", 1, 0, 0], ["Cl", -1, 4, 0]);
    expect(entriesOf(inSet({ ...near, pluses: [{ id: 50, x: 2 * L, y: 0 }] }))).toEqual(["Na", "Cl"]);
    expect(entriesOf(inSet({ ...near, arrows: [{ id: 50, x: 2 * L, y: 0, angle: 0, length: 2 * L } as Arrow] }))).toEqual(["Na", "Cl"]);
  });

  it("reaches the last of four cations set in a row beside their anion, another salt drawn between them", () => {
    const doc = inSet(ions(["Fe", -4, 0, 0], ["K", 1, 2, 0], ["Na", 1, 0, -7], ["K", 1, 4, 0], ["Cl", -1, 2, -7], ["K", 1, 6, 0], ["K", 1, 8, 0]));
    expect(entriesOf(doc)).toEqual(["Fe.K.K.K.K", "Cl.Na"]);
  });

  it("reads the charge a label says as an atom's: PF6-, BF4-", () => {
    const labelled = ions(["Na", 1, 0, 0], ["PF6-", 0, 2, 0], ["C", 0, 0, -8]);
    expect(entriesOf(inSet(labelled))).toEqual(["Na.PF6-", "C"]);
  });

  it("takes only what is chosen: an ion whose counter-ion lies outside the frame is one alone", () => {
    const doc = addSet(ions(["Na", 1, 0, 0], ["Cl", -1, 3, 0]), { x0: -L, y0: -L, x1: L, y1: L });
    expect(entriesOf(doc)).toEqual(["Na"]);
  });

  it("goes into a step as one, with its record", () => {
    let doc = inSet(column([CHOLINE_CHLORIDE, SODIUM_ACETATE]));
    const set = theSet(doc).id;
    doc = addStep(doc, "check-structures", 300, 0);
    const step = doc.steps![0].id;
    doc = connect(doc, { set }, step);
    const input = inputOf(doc, step)!;
    expect(input.structures.map((s) => s.length)).toEqual([8, 5]);
    expect(new Set(input.records.map((r) => r?.id)).size).toBe(2);
  });

  it("carries one role in a drawn reaction, and one count", () => {
    const at = (id: number, el: string, x: number, charge?: number) => ({ id, el, x: x * L, y: 0, r: 0.9, ...(charge ? { charge } : {}) }) as Atom;
    const model = { atoms: [at(1, "C", -5), at(2, "C", -4), at(3, "Na", 4, 1), at(4, "Cl", 6, -1)], bonds: [{ id: 9, a: 1, b: 2, order: 1 }] } as Model;
    const doc = inSet({ ...emptyWorkspaceDocument(), model, arrows: [{ id: 20, x: 0, y: 0, angle: 0, length: 3 * L } as Arrow], nextId: 100 });
    expect(countOf(doc, theSet(doc)).entries).toBe(2);
    expect(schemeSaid(doc, theSet(doc))).toEqual(["1 reaction: 1 reactant, 1 product"]);
  });
});

describe("a set's salt through edits", () => {
  const moved = (doc: WorkspaceDocument, el: string, by: At): WorkspaceDocument => ({ ...doc, model: { ...doc.model, atoms: doc.model.atoms.map((a) => (a.el === el ? { ...a, x: a.x + by.x * L, y: a.y + by.y * L } : a)) } });
  const edited = (doc: WorkspaceDocument, next: WorkspaceDocument) => membersSettled(next, doc);

  it("is one still as it is moved, and two once an ion is taken more than five bonds away; brought back, one again", () => {
    const doc = inSet(ions(["Na", 1, 0, 0], ["Cl", -1, 2, 0]));
    const near = edited(doc, moved(doc, "Cl", { x: 2, y: 0 }));
    expect(theSet(near).members).toHaveLength(1);
    const far = edited(near, moved(near, "Cl", { x: 4, y: 0 }));
    expect(entriesOf(far)).toEqual(["Na", "Cl"]);
    expect(theSet(far).members).toHaveLength(2);
    const back = edited(far, moved(far, "Cl", { x: -6, y: 0 }));
    expect(entriesOf(back)).toEqual(["Cl.Na"]);
    expect(theSet(back).members).toHaveLength(1);
  });

  it("is one with a counter-ion drawn beside it, and tells ions apart once those of each salt are moved together", () => {
    const doc = inSet(ions(["Na", 1, 0, 0]));
    const drawn = edited(doc, { ...doc, model: { ...doc.model, atoms: [...doc.model.atoms, { id: 30, el: "Cl", charge: -1, x: 2 * L, y: 0, r: 0.9 } as Atom] } });
    expect(entriesOf(drawn)).toEqual(["Cl.Na"]);
    expect(theSet(drawn).members).toHaveLength(1);
    const open = inSet(ions(["Na", 1, 0, 0], ["K", 1, 1.5, 0], ["Cl", -1, 3, 0], ["Br", -1, 4.5, 0]));
    expect(theSet(open).members).toHaveLength(4);
    const told = edited(open, moved(moved(open, "K", { x: 0, y: -8 }), "Br", { x: 0, y: -8 }));
    expect(entriesOf(told).sort()).toEqual(["Br.K", "Cl.Na"]);
    expect(saltsSaid(told, theSet(told))).toEqual([]);
  });

  it("takes in a salt drawn into its frame as one member", () => {
    const doc = addSet(ions(["Na", 1, 60, 0], ["Cl", -1, 62, 0]), { x0: -10 * L, y0: -10 * L, x1: 10 * L, y1: 10 * L });
    expect(theSet(doc).members).toEqual([]);
    const into = edited(doc, moved(moved(doc, "Na", { x: -60, y: 0 }), "Cl", { x: -60, y: 0 }));
    expect(theSet(into).members).toHaveLength(1);
    expect(entriesOf(into)).toEqual(["Cl.Na"]);
  });

  it("holds the two ions an older set has as two members as two, through edits beside them, and as it is moved, cleaned up or copied", () => {
    const doc = inSet(ions(["Na", 1, 0, 0], ["Cl", -1, 2, 0]));
    const two: Member[] = [{ structure: [1], record: { id: "a", properties: { mw: { value: 22.99, unit: "g/mol", status: "computed" } } } }, { structure: [2], record: { id: "b" } }];
    const old: WorkspaceDocument = { ...doc, sets: doc.sets!.map((b) => ({ ...b, members: two })) };
    expect(countOf(old, theSet(old)).entries).toBe(2);
    const beside = edited(old, { ...old, model: { ...old.model, atoms: [...old.model.atoms, { id: 30, el: "C", x: 20 * L, y: 0, r: 0.9 } as Atom] } });
    expect(entriesOf(beside)).toEqual(["Na", "Cl", "C"]);
    expect(entriesOf(edited(old, moved(moved(old, "Na", { x: 3, y: 1 }), "Cl", { x: 3, y: 1 })))).toEqual(["Na", "Cl"]);
    expect(entriesOf(edited(old, moved(old, "Cl", { x: -0.2, y: 0.1 })))).toEqual(["Na", "Cl"]);
    // (a copy of it, put down: the records it carries are of each ion)
    const copy = partsOf(old, new Set([theSet(old).id]), new Set()).sets[0];
    const pasted = membersSettled({ ...old, sets: [copy] }, { ...old, sets: [] });
    expect(entriesOf(pasted)).toEqual(["Na", "Cl"]);
  });
});

describe("what one record of a file holds, taken into a set", () => {
  it("is one structure, a hydrate's water with it - and two records' ions are never one salt", () => {
    const water = drawnFromSmiles("NCC(=O)O.O");
    const stack = (m: Model, record: number, dx: number): Model => ({ ...m, atoms: m.atoms.map((a) => ({ ...a, x: a.x + dx * L, stack: { id: 1, record, spread: true as const } })) });
    const page = [stack(water, 0, 0), stack(drawnFromSmiles("[Na+]"), 1, 8), stack(drawnFromSmiles("[Cl-]"), 2, 10)].reduce((doc, m) => appendModel(doc, m, true), emptyWorkspaceDocument());
    // (each put with its own stack's number: made one stack again, as a file brings it)
    const byEl = new Map([["Na", 1], ["Cl", 2]]);
    const model = { ...page.model, atoms: page.model.atoms.map((a) => ({ ...a, stack: { id: 1, record: byEl.get(a.el) ?? 0, spread: true as const } })) };
    expect(entriesOf(inSet({ ...page, model }))).toEqual(["C.C.N.O.O.O", "Na", "Cl"]);
  });
});
