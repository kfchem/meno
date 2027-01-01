/**
 * A group typed on the end of a chain goes on in the chain's zigzag (./zigzag): OMe, OEt, NHMe, CO2Me at either end of it, up or down, whichever
 * way the chain lies. Known answer: in a zigzag each atom's bond on lies on the other side of the bond before it from the one that came to it.
 */
import { describe, expect, it } from "vitest";
import { createWorkspaceDocument, emptyWorkspaceDocument, joinGroup, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { abbreviationStructure, smilesGroup } from "../../../../lib/chem/abbreviations";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { identityOfDrawn } from "../chem/identityOf";
import { drawnFromSmiles } from "./smilesDrawn";
import type { Atom, Bond, Model } from "../store/types";

type Group = NonNullable<ReturnType<typeof abbreviationStructure>>;
const docOf = (model: Model): WorkspaceDocument => ({ ...emptyWorkspaceDocument(), model, nextId: 100 });
/** The group a text typed in the field is. */
const groupOf = (text: string): Group => abbreviationStructure(text) as Group;
/** A chain of `n` carbons in a zigzag, its first bond going up (or down), turned by `turn` degrees; the ids 1 to n from its left. */
function chain(n: number, up: boolean, turn = 0): Model {
  const c = Math.cos((turn * Math.PI) / 180);
  const s = Math.sin((turn * Math.PI) / 180);
  const at = Array.from({ length: n }, (_, i) => ({ x: i * L * Math.cos(Math.PI / 6), y: (i % 2 === (up ? 1 : 0) ? 0.5 : 0) * L }));
  return {
    atoms: at.map((p, i): Atom => ({ id: i + 1, x: p.x * c - p.y * s, y: p.x * s + p.y * c, r: 0.9, el: "C" })),
    bonds: Array.from({ length: n - 1 }, (_, i): Bond => ({ id: 20 + i, a: i + 1, b: i + 2, order: 1, stereo: "none" })),
  };
}
const nextTo = (m: Model, id: number) => m.bonds.flatMap((b) => (b.a === id ? [b.b] : b.b === id ? [b.a] : []));
/** On which side of the bond from `p` to `q` the atom `x` lies, as a share of a bond: 0.87 at 120 degrees. */
function side(m: Model, p: number, q: number, x: number): number {
  const [P, Q, X] = [p, q, x].map((id) => m.atoms.find((a) => a.id === id)!);
  return ((Q.x - P.x) * (X.y - P.y) - (Q.y - P.y) * (X.x - P.x)) / (L * L);
}

const ENDS = [1, 4].flatMap((end) => [true, false].flatMap((up) => [0, 30, 90, 180, 250].map((turn) => ({ end, up, turn }))));

describe("a group typed on the end of a chain", () => {
  it.each([["OMe", "C"], ["OEt", "C"], ["NHMe", "C"], ["CO2Me", "O"], ["CO2Et", "O"], ["SMe", "C"], ["OTBS", "Si"], ["NHBoc", "C"], ["Ac", "C"]])("%s goes on in its zigzag at both ends, up and down, each way round", (text, on) => {
    for (const { end, up, turn } of ENDS) {
      const m = chain(4, up, turn);
      const joined = joinGroup(docOf(m), end, groupOf(text)).model;
      const head = nextTo(joined, end).find((x) => x > 4)!;
      const beyond = nextTo(joined, head).filter((x) => x !== end && joined.atoms.find((a) => a.id === x)!.el === on);
      // (of a CO2Me's two O the one that goes on: with its methyl)
      const next = beyond.find((x) => nextTo(joined, x).length > 1) ?? beyond[0];
      const [before, after] = [side(joined, end, head, end === 1 ? 2 : 3), side(joined, end, head, next)];
      expect(Math.abs(after), `${text} at ${end}, ${up ? "up" : "down"}, ${turn}`).toBeGreaterThan(0.7);
      expect(Math.sign(after), `${text} at ${end}, ${up ? "up" : "down"}, ${turn}`).toBe(-Math.sign(before));
    }
  });

  it("is as it was laid out where no chain of its own leads on, CF3 and phenyl, and on a ring's atom or a methane", () => {
    for (const text of ["CF3", "Ph", "NMe2"]) {
      const joined = joinGroup(docOf(chain(4, true)), 4, groupOf(text)).model;
      const head = nextTo(joined, 4).find((x) => x > 4)!;
      expect(nextTo(joined, head).length).toBe(text === "CF3" ? 4 : 3);
    }
    const one = joinGroup(docOf({ atoms: [{ id: 1, x: 0, y: 0, r: 0.9, el: "C" }], bonds: [] }), 1, groupOf("OMe")).model;
    expect(one.atoms.map((a) => a.el)).toEqual(["C", "O", "C"]);
  });

  it("keeps its configuration, turned over or not: alanine on either end of a butane", () => {
    const key = (m: Model) => identityOfDrawn(m)?.text;
    const known = key(drawnFromSmiles("CCCCN[C@@H](C)C(=O)O") as Model);
    const other = key(drawnFromSmiles("CCCCN[C@H](C)C(=O)O") as Model);
    expect(known).not.toBe(other);
    for (const { end, up, turn } of ENDS) expect(key(joinGroup(docOf(chain(4, up, turn)), end, smilesGroup("*N[C@@H](C)C(=O)O") as Group).model), `${end} ${up} ${turn}`).toBe(known);
  });
});

/** `m` with the label `text` on a bond going on from its end atom `end` in the zigzag, drawn out by *Expand abbreviation*: the label's atom is 9. */
function drawnOut(m: Model, end: number, text: string): Model {
  const [from, before] = [end, end === 1 ? 2 : 3].map((id) => m.atoms.find((a) => a.id === id)!);
  const far = m.atoms.find((a) => a.id === (end === 1 ? 3 : 2))!;
  // (as far on as the bond before the end's is: the zigzag's own next corner)
  const at = { x: from.x + before.x - far.x, y: from.y + before.y - far.y };
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.getState().replaceModel({ atoms: [...m.atoms, { id: 9, ...at, r: 0.9, el: text }], bonds: [...m.bonds, { id: 30, a: end, b: 9, order: 1, stereo: "none" }] });
  store.getState().expandAbbreviation(9);
  return store.getState().model;
}

describe("a label on the end of a chain, drawn out by its menu", () => {
  it.each([["OMe", "C"], ["OEt", "C"], ["NHMe", "C"], ["SMe", "C"], ["CO2Me", "O"], ["CO2Et", "O"], ["OTBS", "Si"], ["Ac", "C"]])("%s goes on in its zigzag as it does typed there, at both ends, up and down, each way round", (text, on) => {
    for (const { end, up, turn } of ENDS) {
      const out = drawnOut(chain(4, up, turn), end, text);
      const said = `${text} at ${end}, ${up ? "up" : "down"}, ${turn}`;
      const beyond = nextTo(out, 9).filter((x) => x !== end && out.atoms.find((a) => a.id === x)!.el === on);
      const next = beyond.find((x) => nextTo(out, x).length > 1) ?? beyond[0];
      const [before, after] = [side(out, end, 9, end === 1 ? 2 : 3), side(out, end, 9, next)];
      expect(Math.abs(after), said).toBeGreaterThan(0.7);
      expect(Math.sign(after), said).toBe(-Math.sign(before));
    }
  });

  it("is as it was laid out where no chain of its own leads on: CF3, NMe2, phenyl", () => {
    for (const [text, bonds] of [["CF3", 4], ["NMe2", 3], ["Ph", 3]] as const) expect(nextTo(drawnOut(chain(4, true), 4, text), 9).length, text).toBe(bonds);
  });
});
