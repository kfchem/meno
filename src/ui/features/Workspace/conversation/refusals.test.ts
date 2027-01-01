/**
 * What a person reads of a change a conversation was refused (docs/CONVERSATIONS.md, *Seven tools, one table of commands*): a bond by
 * its two atoms, an atom by what is drawn there, any other thing by its kind - never the name the tools give it, which is the model's.
 * Each through a turn, as the card says it.
 */
import "../parts/all";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const invoked = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock("@tauri-apps/api/core", async (actual) => ({ ...(await actual<object>()), invoke: invoked }));
const failing = vi.hoisted(() => ({ layout: false }));
vi.mock("../chem/fromSmiles", async (actual) => {
  const real = await actual<typeof import("../chem/fromSmiles")>();
  return { ...real, ownSmilesPlaced: (...a: Parameters<typeof real.ownSmilesPlaced>) => (failing.layout ? Promise.reject(new Error("no place for the last ring")) : real.ownSmilesPlaced(...a)) };
});

import { addMolecules3d, createWorkspaceDocument } from "../document";
import { chairDrawing, seenPlaces } from "../projections/chair";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { setConnectionMaker } from "./connections";
import { callLine, exchangeRows } from "./said";
import { scriptedModel } from "./scripted";
import type { ToolCall } from "./types";

const L = 1.5;
const zig = (k: number, y: number) => ({ x: k * L * Math.cos(Math.PI / 6), y: y + (k % 2 ? L / 2 : 0) });
const C = (id: number, k: number, y: number, el = "C") => ({ id, el, ...zig(k, y), r: 0.3 });

/** Ethanol (atoms 1-3), (E)-but-2-ene (11-14) and 2,2-dimethylpropan-1-ol (21-26). */
const drawing = (): Model => ({
  atoms: [
    C(1, 0, 0), C(2, 1, 0), C(3, 2, 0, "O"),
    C(11, 0, 8), C(12, 1, 8), C(13, 2, 8), C(14, 3, 8),
    C(21, 0, 16), C(22, 1, 16), C(23, 2, 16), C(24, 3, 16, "O"),
    { id: 25, el: "C", x: zig(1, 16).x - L / 2, y: zig(1, 16).y + L * Math.cos(Math.PI / 6), r: 0.3 },
    { id: 26, el: "C", x: zig(1, 16).x + L / 2, y: zig(1, 16).y + L * Math.cos(Math.PI / 6), r: 0.3 },
  ],
  bonds: [
    { id: 4, a: 1, b: 2, order: 1 as const }, { id: 5, a: 3, b: 2, order: 1 as const },
    { id: 15, a: 11, b: 12, order: 1 as const }, { id: 16, a: 12, b: 13, order: 2 as const }, { id: 17, a: 13, b: 14, order: 1 as const },
    { id: 27, a: 21, b: 22, order: 1 as const }, { id: 28, a: 22, b: 23, order: 1 as const }, { id: 29, a: 23, b: 24, order: 1 as const },
    { id: 30, a: 22, b: 25, order: 1 as const }, { id: 31, a: 22, b: 26, order: 1 as const },
  ],
});

/** A chair's ring with a C (900) at an equatorial place and an N (901) on it, the bond between them (901) single and bent, as a stroke draws it. */
function chairWithCN(): Model {
  const d = chairDrawing({ at: { x: 5, y: 5 }, firstId: 1, firstBondId: 1 });
  const root = d.atoms[3];
  const at = seenPlaces(d, 3).find((f) => f.free.kind === "equatorial")!.place;
  const out = Math.atan2(at.y - root.y, at.x - root.x) + Math.PI / 3;
  const bond = (id: number, a: number, b: number) => ({ id, a, b, order: 1 as const });
  return {
    atoms: [...d.atoms, { ...root, id: 900, x: at.x, y: at.y }, { ...root, id: 901, el: "N", x: at.x + L * Math.cos(out), y: at.y + L * Math.sin(out) }],
    bonds: [...d.bonds, bond(900, root.id, 900), bond(901, 900, 901)],
  };
}

/** A page with `model`, a water in 3D, a set, a step, an arrow with words over it and an arrow between atoms, in a conversation's frame. */
function page(model: Model = drawing()) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model, nextId: 1000 });
  const water = { atoms: [{ el: "O", x: 0, y: 0, z: 0 }, { el: "H", x: 0, y: 0.76, z: 0.59 }, { el: "H", x: 0, y: -0.76, z: 0.59 }], bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 0, a2: 2, order: 1 }], at: { x: 30, y: 10 } };
  doc.edit("a water", (d) => addMolecules3d(d, [water]));
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const s = store.getState();
  const frame = { x0: -10, y0: -10, x1: 90, y1: 50 };
  const id = s.addConversation(frame)!;
  s.updateConversation(id, { frame, rights: { read: true, propose: true } });
  const arrow = s.addArrow(12, 0, 0, 4);
  const ids = { arrow, words: s.addCaption("NaH", 12, 1.4, arrow), set: s.addSet({ x0: 40, y0: 30, x1: 50, y1: 40 }), step: s.addStep("energy-window", "meno", 25, 36), water: doc.getState().molecules3d![0].id, link: s.addLink({ atom: model.atoms[2].id }, { atom: model.atoms[4].id }) };
  /** The lines the card says of `calls`, made in one turn. */
  const lines = async (...calls: ToolCall[]) => {
    setConnectionMaker(() => scriptedModel([{ text: "", calls }, { text: "Done." }]));
    await store.getState().sendToConversation(id, "Go.");
    const said = doc.getState().conversations!.find((c) => c.id === id)!.said;
    return exchangeRows(said).flatMap((r) => (r.kind === "call" ? [callLine(r.call, r.answer)] : []));
  };
  return { doc, ids, lines };
}

const set = (args: Record<string, unknown>): ToolCall => ({ tool: "change", args: { command: "set", ...args } });

beforeEach(() => invoked.mockClear());
afterEach(() => {
  failing.layout = false;
  setConnectionMaker(() => null);
});

describe("a change refused, as the card says it", () => {
  it("names a bond by its two atoms, an atom by what is drawn there, any other thing by its kind", async () => {
    const p = page();
    const { arrow, words, step, water, link } = p.ids;
    const cases: [ToolCall, string][] = [
      // an order
      [set({ id: "bond:16", order: "double" }), "The C-C bond is double already: nothing was changed"],
      [set({ id: "bond:5", order: "single" }), "The C-O bond is single already: nothing was changed"],
      [set({ id: "bond:28", order: "double" }), 'The C-C bond was not made double: one of its two C\'s would read "Too many bonds: a valence of 5, where carbon takes at most 4."'],
      [set({ id: "atom:3", order: "double" }), '"order" is set on a bond'],
      // how it is drawn
      [set({ id: "bond:16", drawn: "wedge" }), "The C-C bond is double: only a single bond is drawn as a wedge - make it single first"],
      [set({ id: "bond:5", drawn: "plain" }), "The C-O bond is drawn so already: nothing was changed"],
      [set({ id: "bond:5", drawn: "wedge", narrow: "atom:1" }), '"narrow" is an end of the bond'],
      // an atom
      [set({ id: "atom:3", label: "O" }), "The O is labelled so already: nothing was changed"],
      [set({ id: "atom:3", charge: 0 }), "The O has no charge: nothing was changed"],
      [set({ id: "atom:3", radical: false }), "The O has no unpaired electron: nothing was changed"],
      [set({ id: "atom:3/h", label: "OH" }), "The H's written in a label are set with their atom"],
      [set({ id: "bond:5", charge: 1 }), '"charge" is set on an atom'],
      [set({ id: "structure:1", label: "OH" }), '"label" is set on an atom'],
      [set({ id: "atom:1", options: {} }), '"options" is set on a step'],
      // a colour
      [set({ id: "bond:5", highlight: "none" }), "The C-O bond is so already: nothing was changed"],
      [set({ id: "atom:3", highlight: "none" }), "The O is so already: nothing was changed"],
      [set({ id: "structure:1", highlight: "none" }), "The structure is so already: nothing was changed"],
      [set({ id: `arrow:${arrow}`, colour: "none" }), "The arrow is so already: nothing was changed"],
      [set({ id: `relation:${link}`, dash: false }), "The arrow is so already: nothing was changed"],
      [set({ id: `caption:${words}`, text: "NaH" }), "The words are so already: nothing was changed"],
      // a molecule in 3D
      [set({ id: `molecule:${water}`, turn: { y: 360 } }), "The molecule is turned so already: nothing was changed"],
      [set({ id: `molecule:${water}`, show: 2 }), "The molecule has one frame: there is no other to show"],
      [set({ id: `molecule:${water}`, measure: [1, 9] }), "The molecule has 3 atoms"],
      [set({ id: `step:${step}`, turn: { y: 90 } }), '"turn" is set on a molecule in 3D'],
      // a name that is none, whatever is in it, and one that names a part of a thing
      [set({ id: "bond. 5 {", colour: "none" }), "That is not a name Meno gives"],
      [{ tool: "change", args: { command: "grow", id: "atom 3", group: "Me" } }, "That is not a name Meno gives"],
      [{ tool: "put", args: { what: "wire", from: "atom:3", to: `step:${step}` } }, "That is a part of a thing on the page, not a thing of its own"],
      [set({ id: "bond 5", order: "double" }), "That is not a name Meno gives"],
      [{ tool: "read", args: { id: "structure:01" } }, "That is not a name Meno gives"],
      [{ tool: "read", args: { id: "atom:3" } }, "That is a part of a thing on the page, not a thing of its own"],
      [{ tool: "put", args: { what: "wire", from: "set", to: `step:${step}` } }, "That is not a name Meno gives"],
      // read in a form
      [{ tool: "read", args: { id: "structure:1", as: "xyz" } }, "The structure is drawn: it has no places in 3D, which an XYZ file holds"],
      [{ tool: "read", args: { id: `arrow:${arrow}`, as: "svg" } }, "Only a structure or a molecule in 3D is written as a file: read it as it is"],
      [{ tool: "read", args: { id: `relation:${link}`, as: "molfile" } }, "An arrow between atoms is drawn with its structure"],
    ];
    const before = p.doc.getState().model;
    const lines: string[] = [];
    for (const [call] of cases) lines.push((await p.lines(call)).slice(-1)[0]);
    expect(lines).toEqual(cases.map(([, said]) => `Not done: ${said}`));
    // (nor any name as the tools give it, in what a person reads)
    for (const line of lines) expect(line).not.toMatch(/\b(?:atom|bond|structure|molecule|step|set|arrow|relation|caption|pdf|ring|gap):\d/);
    expect(p.doc.getState().model).toBe(before);
    // (a nitrile's bond made triple on a chair: its N would move)
    expect(await page(chairWithCN()).lines(set({ id: "bond:901", order: "triple" }))).toEqual(["Not done: The C-N bond made triple would draw the group at its end straight, moving an atom: nothing was changed"]);
  });

  it("says of an atom and a bond what is drawn there: a group, an R, an isotope, a hydrogen bond, a bond to a whole ring", async () => {
    const at = (id: number, el: string, x: number, y: number, more = {}) => ({ id, el, x, y, r: 0.3, ...more });
    const ring = [0, 1, 2, 3, 4].map((k) => at(41 + k, "C", 20 + 1.28 * Math.cos((2 * Math.PI * k) / 5), 20 + 1.28 * Math.sin((2 * Math.PI * k) / 5)));
    const p = page({
      atoms: [
        // (acetone; two waters, a hydrogen bond between them; a C with an R1, a D and an OMe; an Fe on a cyclopentadienyl ring)
        at(1, "C", 0, 0), at(2, "C", 1.3, 0.75), at(3, "O", 1.3, 2.25), at(4, "C", 2.6, 0),
        at(11, "O", 0, 8), at(12, "H", 1.5, 8), at(13, "O", 3.5, 8),
        at(21, "C", 0, 14), at(22, "R#", 1.5, 14, { rgroups: [1] }), at(23, "H", 0, 15.5, { isotope: 2 }), at(24, "OMe", -1.5, 14),
        ...ring, at(46, "*", 20, 20), at(47, "Fe", 20, 23),
      ],
      bonds: [
        { id: 5, a: 1, b: 2, order: 1 }, { id: 6, a: 2, b: 3, order: 2 }, { id: 7, a: 2, b: 4, order: 1 },
        { id: 14, a: 11, b: 12, order: 1 }, { id: 15, a: 12, b: 13, order: 1, hydrogen: true },
        { id: 25, a: 21, b: 22, order: 1 }, { id: 26, a: 21, b: 23, order: 1 }, { id: 27, a: 21, b: 24, order: 1 },
        ...ring.map((a, k) => ({ id: 51 + k, a: a.id, b: ring[(k + 1) % 5].id, order: 1 as const })),
        { id: 56, a: 46, b: 47, order: 1, endpoints: ring.map((a) => a.id), attach: "all" },
      ],
    });
    const cases: [ToolCall, string][] = [
      [set({ id: "bond:15", order: "single" }), "The hydrogen bond is not a plain bond between two atoms: its order is not changed here"],
      [set({ id: "bond:15", drawn: "wedge" }), "The hydrogen bond is not a plain single bond: only a single bond is drawn as a wedge here"],
      [set({ id: "bond:26", order: "single" }), "The C-2H bond is single already: nothing was changed"],
      [set({ id: "atom:23", charge: 0 }), "The 2H has no charge: nothing was changed"],
      [set({ id: "atom:22", label: "R1" }), "The R1 is labelled so already: nothing was changed"],
      [set({ id: "atom:22", charge: 1 }), "R1 is a group: its H's and charge are written in its label"],
      [set({ id: "atom:24", highlight: "none" }), "The OMe is so already: nothing was changed"],
      [set({ id: "bond:27", highlight: "none" }), "The C-OMe bond is so already: nothing was changed"],
      [set({ id: "bond:56", highlight: "none" }), "The bond to several atoms together is so already: nothing was changed"],
      // (a ketone's O has no H to be written with: the O it is, not one labelled OH already)
      [set({ id: "atom:3", label: "OH" }), "The O has the H's its bonds leave it: nothing was changed"],
    ];
    const lines: string[] = [];
    for (const [call] of cases) lines.push((await p.lines(call)).slice(-1)[0]);
    expect(lines).toEqual(cases.map(([, said]) => `Not done: ${said}`));
  });

  it("gives the model the name, and a call that works of the kind it asked for", async () => {
    const p = page();
    const answer = async (call: ToolCall) => {
      await p.lines(call);
      const said = p.doc.getState().conversations![0].said.filter((s) => s.by === "tool");
      return String(said[said.length - 1].answer);
    };
    expect(await answer(set({ id: "atom:3/h", charge: 1 }))).toMatch(/Set it on atom:3: \{"command": "set", "id": "atom:3", "charge": 1\}$/);
    expect(await answer(set({ id: "atom 3", colour: "#ff0000" }))).toMatch(/\{"command": "set", "id": "atom:\d+", "colour": "#[0-9a-f]{6}"\}$/);
    expect(await answer(set({ id: "atom 3", charge: 1 }))).toMatch(/\{"command": "set", "id": "atom:3", "charge": -1\}$/);
    expect(await answer(set({ id: "bond:28", order: "double" }))).toMatch(/That is atom:22, whose bonds read gives: \{"id": "structure:22"\}$/);
    expect(await answer({ tool: "change", args: { command: "grow", id: "atom 3", group: "Me" } })).toMatch(/\{"command": "grow", /);
  });

  it("a SMILES Meno reads and cannot lay out: that, not that the SMILES is wrong", async () => {
    const p = page();
    failing.layout = true;
    const warned = vi.spyOn(console, "warn").mockImplementation(() => {});
    const put = (smiles: string): ToolCall => ({ tool: "put", args: { what: "structure", smiles } });
    expect(await p.lines(put("CCO"))).toEqual(["Not done: It could not be laid out"]);
    warned.mockRestore();
    // (one that is wrong: what is wrong with it, and where)
    expect((await p.lines(put("CC(")))[1]).toMatch(/^Not done: .*\(character \d\)$/);
  });
});
