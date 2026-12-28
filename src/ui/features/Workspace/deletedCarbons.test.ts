import { describe, expect, it } from "vitest";
import { createWorkspaceDocument, deleteParts } from "./document";
import type { Atom, Bond } from "./store/types";

// Atoms and bonds deleted, and a carbon that is left with no bond by it: a bare one goes along, being only the meeting of its bonds;
// one that says anything of its own stays - what a whole structure is given at once, a colour or an atom map, is not that
// (docs/EDITOR-2D.md, *Selecting*).

/** A carbon bonded to an N alone, the N or the bond then deleted: the atoms left. */
const left = (carbon: Partial<Atom>, what: "atom" | "bond") => {
  const doc = createWorkspaceDocument().getState();
  const model = { atoms: [{ id: 1, el: "C", r: 0.9, x: 0, y: 0, ...carbon }, { id: 2, el: "N", r: 0.9, x: 1.5, y: 0 }] as Atom[], bonds: [{ id: 3, a: 1, b: 2, order: 1 }] as Bond[] };
  const after = deleteParts({ ...doc, model }, what === "atom" ? [2] : [], what === "bond" ? [3] : []);
  return after.model.atoms.filter((a) => a.id === 1);
};

describe("a carbon left with no bond by a delete", () => {
  it.each<[string, Partial<Atom>]>([
    ["bare", {}],
    ["of a drawing in perspective, its R or S asked for", { z: 1, stereoShown: true }],
    ["said to have no charge", { charge: 0 }],
    ["with a map number", { map: 1 }],
    ["with a number shown", { numberShown: "order" as never }],
    ["coloured", { color: "#c00000" }],
    ["highlighted", { highlight: "#ffd000" }],
  ])("goes along: %s", (_, carbon) => {
    expect([left(carbon, "atom"), left(carbon, "bond")]).toEqual([[], []]);
  });

  it.each<[string, Partial<Atom>]>([
    ["a cation", { charge: 1 }],
    ["an anion", { charge: -1 }],
    ["a radical", { radical: "doublet" }],
    ["carbon-13", { isotope: 13 }],
    ["written out with its H's", { shown: true }],
    ["one whose label was typed", { typed: "Methyl" }],
    ["with a valence of its own", { valence: 0 }],
    ["with its H's counted by hand", { hCount: 0 }],
    ["said to keep its configuration in a reaction", { invRet: "retain" }],
    ["said to change only as drawn", { exactChange: true }],
    ["a label that begins with C", { el: "CO2Me" }],
  ])("stays as it was: %s", (_, carbon) => {
    for (const what of ["atom", "bond"] as const) expect(left(carbon, what)).toEqual([expect.objectContaining({ id: 1, el: "C", ...carbon })]);
  });
});

it.each<[string, Partial<Atom>]>([["coloured", { color: "#c00000" }], ["highlighted", { highlight: "#ffd000" }], ["numbered", { numberShown: "order" as never }], ["mapped", { map: 1 }]])(
  "propan-2-ol %s whole, its middle carbon deleted: the O alone is left, as where nothing is given it",
  (_, look) => {
    const doc = createWorkspaceDocument().getState();
    const atoms = ["C", "C", "C", "O"].map((el, i) => ({ id: i + 1, el, r: 0.9, x: [0, 1.3, 2.6, 1.3][i], y: [0, 0.75, 0, 2.25][i], ...look, ...(look.map ? { map: i + 1 } : {}) })) as Atom[];
    const bonds = [1, 3, 4].map((other, i) => ({ id: 11 + i, a: 2, b: other, order: 1 })) as Bond[];
    expect(deleteParts({ ...doc, model: { atoms, bonds } }, [2], []).model.atoms.map((a) => a.el)).toEqual(["O"]);
  },
);
