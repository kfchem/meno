/**
 * What a conversation draws and changes besides structures (docs/CONVERSATIONS.md, *Arrows, words, numbers and colours*): an arrow
 * between atoms, an electron arrow, words, a reaction arrow's form, a scheme's numbers and colours - each through the person's own
 * call, each waiting to be kept or discarded as one undo step, the scripted model driving it. Known answers for each.
 */
import "../parts/all";
import { afterEach, describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { arrowLines, headLines, headsOf, wordsHead } from "../../../../lib/chem/arrowBranches";
import { addArrowHead, addCaption, createWorkspaceDocument, type WorkspaceDocument } from "../document";
import { styleOf } from "../../../../lib/chem/style";
import { editorLayoutOptions } from "../layoutOptions";
import { captionBox } from "../utils/extent";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { NO_ROOM } from "./change";
import { changesCounted } from "./changesSaid";
import { setConnectionMaker } from "./connections";
import { OUTSIDE_TOO } from "./reach";
import { callSaid, refusalSaid } from "./said";
import { scriptedModel } from "./scripted";
import { changeTool, toolsFor } from "./table";
import { inScope, selectedIn } from "./scope";
import { callTool, readOne } from "./tools";
import { saidToSend, scopeOf, WITHHELD } from "./turn";

const c = L * Math.cos(Math.PI / 6);

/**
 * A + B -> C, y up, in one row of zigzags: ethanol (atoms 1-3, its O atom 3, bonds 4-5); a "+" between; acetaldehyde (its methyl
 * atom 6, its carbonyl C 7 and O 8; bonds 10-11, 11 the C=O); a reaction arrow; and 1-ethoxyethan-1-ol (atoms 13-18, its OH's O
 * atom 18; bonds 19-23) - and pyridine (atoms 31-36, its N atom 31) below the row, apart from the scheme.
 */
function scheme(): Model {
  const ring = [0, 1, 2, 3, 4, 5].map((k) => ({ id: 31 + k, el: k === 0 ? "N" : "C", x: 12 + L * Math.cos((k * Math.PI) / 3), y: -14 + L * Math.sin((k * Math.PI) / 3), r: 0.3 }));
  return {
    atoms: [
      { id: 1, el: "C", x: 0, y: 0, r: 0.3 },
      { id: 2, el: "C", x: c, y: L / 2, r: 0.3 },
      { id: 3, el: "O", x: 2 * c, y: 0, r: 0.3 },
      { id: 6, el: "C", x: 8, y: 0, r: 0.3 },
      { id: 7, el: "C", x: 8 + c, y: L / 2, r: 0.3 },
      { id: 8, el: "O", x: 8 + 2 * c, y: 0, r: 0.3 },
      { id: 13, el: "C", x: 22, y: 0, r: 0.3 },
      { id: 14, el: "C", x: 22 + c, y: L / 2, r: 0.3 },
      { id: 15, el: "O", x: 22 + 2 * c, y: 0, r: 0.3 },
      { id: 16, el: "C", x: 22 + 3 * c, y: L / 2, r: 0.3 },
      { id: 17, el: "C", x: 22 + 4 * c, y: 0, r: 0.3 },
      { id: 18, el: "O", x: 22 + c, y: L / 2 + L, r: 0.3 },
      ...ring,
    ],
    bonds: [
      { id: 4, a: 1, b: 2, order: 1 },
      { id: 5, a: 2, b: 3, order: 1 },
      { id: 10, a: 6, b: 7, order: 1 },
      { id: 11, a: 7, b: 8, order: 2 },
      { id: 19, a: 13, b: 14, order: 1 },
      { id: 20, a: 14, b: 15, order: 1 },
      { id: 21, a: 15, b: 16, order: 1 },
      { id: 22, a: 16, b: 17, order: 1 },
      { id: 23, a: 14, b: 18, order: 1 },
      ...ring.map((a, i) => ({ id: 41 + i, a: a.id, b: ring[(i + 1) % 6].id, order: (i % 2 === 0 ? 2 : 1) as 1 | 2 })),
    ],
  };
}

const FRAME = { x0: -6, y0: -22, x1: 90, y1: 14 };

/** Above the frame: pyridine outside it. */
const ROW = { x0: -6, y0: -6, x1: 90, y1: 14 };

/**
 * The scheme on a page, its "+" and its arrow, with a conversation over the frame that may read and propose - `further`, a step on
 * from 1-ethoxyethan-1-ol to ethanol again (atoms 51-53) by a second arrow: both under the card of a frame narrow enough.
 */
function page(frame = FRAME, further = false) {
  const doc = createWorkspaceDocument();
  const more: Model = {
    atoms: [
      { id: 51, el: "C", x: 38, y: 0, r: 0.3 },
      { id: 52, el: "C", x: 38 + c, y: L / 2, r: 0.3 },
      { id: 53, el: "O", x: 38 + 2 * c, y: 0, r: 0.3 },
    ],
    bonds: [
      { id: 54, a: 51, b: 52, order: 1 },
      { id: 55, a: 52, b: 53, order: 1 },
    ],
  };
  const model = scheme();
  doc.reset({ ...doc.getState(), model: further ? { atoms: [...model.atoms, ...more.atoms], bonds: [...model.bonds, ...more.bonds] } : model, nextId: 100 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.getState().addPlus(2 * c + (8 - 2 * c) / 2, L / 4);
  const arrow = store.getState().addArrow(8 + 2 * c + (22 - 8 - 2 * c) / 2, L / 4, 0, 22 - 8 - 2 * c - 2 * L);
  if (further) store.getState().addArrow((22 + 4 * c + 38) / 2, L / 4, 0, 38 - 22 - 4 * c - 2 * L);
  const id = store.getState().addConversation(frame)!;
  store.getState().updateConversation(id, { frame, rights: { read: true, propose: true } });
  const conversation = () => doc.getState().conversations!.find((x) => x.id === id)!;
  const scope = () => scopeOf(conversation());
  const change = (tool: "put" | "change", args: Record<string, unknown>) => changeTool(() => doc.getState(), store.getState(), scope(), tool, args);
  const read = (name: string) => callTool(doc.getState(), scope(), { tool: "read", args: { id: name } });
  const answers = () => conversation().said.flatMap((s) => (s.by === "tool" ? [{ ok: s.ok, answer: s.answer }] : []));
  return { doc, store, id, arrow, conversation, scope, change, read, answers };
}

/** A turn of the scripted model's: these calls, then words. */
async function turn(p: ReturnType<typeof page>, calls: { tool: string; args: Record<string, unknown> }[]) {
  setConnectionMaker(() => scriptedModel([{ text: "", calls }, { text: "Done." }]));
  await p.store.getState().sendToConversation(p.id, "Go.");
}

type Answer = { ok: true; value: unknown } | { ok: false; why: string };
const value = (r: Answer) => {
  if (!r.ok) throw new Error(r.why);
  return r.value as Record<string, unknown>;
};
const why = (r: Answer) => (r.ok ? "" : r.why);
const relationOf = (d: WorkspaceDocument, id: number) => d.relations!.find((r) => r.id === id)!;
const idOf = (name: unknown) => Number(String(name).split(":")[1]);

afterEach(() => setConnectionMaker(() => null));

describe("an arrow between atoms, put by a conversation", () => {
  it("ties the two atoms named - and still does once they are moved, by a move and by Clean-up's new layout", () => {
    const p = page();
    const v = value(p.change("put", { what: "arrow between atoms", from: "atom:1", to: "atom:6" }));
    expect(v).toMatchObject({ id: expect.stringMatching(/^relation:\d+$/), kind: "arrow between atoms", ends: ["atom:1", "atom:6"], middle: { x: expect.any(Number), y: expect.any(Number) } });
    const id = idOf(v.id);
    expect(relationOf(p.doc.getState(), id)).toMatchObject({ kind: "link", ends: [{ atom: 1 }, { atom: 6 }] });
    // (its middle where it is laid: between the two atoms across, the arc standing off their line)
    const m = v.middle as { x: number; y: number };
    expect(m.x).toBeGreaterThan(0);
    expect(m.x).toBeLessThan(8);
    // (moved: ethanol a bond down, through the conversation's own move)
    value(p.change("change", { command: "move", ids: ["structure:1"], by: { x: 0, y: -L } }));
    expect(relationOf(p.doc.getState(), id).ends).toEqual([{ atom: 1 }, { atom: 6 }]);
    // (laid anew as Clean-up lays it: acetaldehyde's methyl C moved)
    p.store.getState().relayout({ change: { atoms: [{ id: 6, x: 8, y: 0.4 }], bonds: [] }, labels: [], drawnOut: [] });
    expect(relationOf(p.doc.getState(), id).ends).toEqual([{ atom: 1 }, { atom: 6 }]);
    const read = value(p.read(`relation:${id}`));
    expect(read).toMatchObject({ ref: `relation:${id}`, kind: "arrow between atoms", ends: ["atom:1", "atom:6"] });
    expect((read.middle as { y: number }).y).not.toBe(m.y);
  });

  it("ends on the H's an OH's label writes, as the person ends one there - an H written nowhere is to be drawn first, nothing put", () => {
    const p = page();
    const before = p.doc.getState();
    const no = p.change("put", { what: "arrow between atoms", from: "atom:1/h", to: "atom:7" });
    expect(why(no)).toMatch(/^No H is written there to end on: draw the H first\. /);
    expect(refusalSaid(why(no))).toBe("No H is written there to end on: draw the H first");
    expect(p.doc.getState()).toBe(before);
    const v = value(p.change("put", { what: "arrow between atoms", from: "atom:3/h", to: "atom:8" }));
    expect(relationOf(p.doc.getState(), idOf(v.id)).ends).toEqual([{ atom: 3, h: true }, { atom: 8 }]);
  });

  it("goes with the H it ends on, where what is set leaves none written there: undo brings both back", () => {
    // (ethanol's OH, atom 3: its C-O made double is C=O; Cl or a charge of -1 writes no H)
    for (const set of [{ id: "bond:5", order: "double" }, { id: "atom:3", label: "Cl" }, { id: "atom:3", charge: -1 }]) {
      const p = page();
      const onH = idOf(value(p.change("put", { what: "arrow between atoms", from: "atom:3/h", to: "atom:8" })).id);
      const onO = idOf(value(p.change("put", { what: "arrow between atoms", from: "atom:3", to: "atom:7" })).id);
      const before = p.doc.getState();
      const v = value(p.change("change", { command: "set", ...set }));
      const said = JSON.stringify(set);
      // (the arrow to the O itself stays: the O is there still)
      expect(p.doc.getState().relations!.map((r) => r.id), said).toEqual([onO]);
      expect(v.removed, said).toEqual([{ id: `relation:${onH}`, kind: "arrow between atoms", ends: ["atom:3/h", "atom:8"] }]);
      p.doc.undo();
      expect(p.doc.getState().relations, said).toEqual(before.relations);
      expect(p.doc.getState().model.atoms.find((a) => a.id === 3), said).toEqual(before.model.atoms.find((a) => a.id === 3));
    }
  });

  it("goes with the H a group grown takes the place of, and says of no H it ended on that it reads none", () => {
    const p = page();
    const id = idOf(value(p.change("put", { what: "arrow between atoms", from: "atom:3/h", to: "atom:8" })).id);
    const v = value(p.change("change", { command: "grow", id: "atom:3", group: "Me" }));
    expect(v).toMatchObject({ smiles: "CCOC", removed: [{ id: `relation:${id}`, kind: "arrow between atoms", ends: ["atom:3/h", "atom:8"] }] });
    expect(v.hydrogens).toBeUndefined();
    expect(p.doc.getState().relations).toEqual([]);
  });

  it("does not go where its other end lies outside the frame: what would take its H is refused, the drawing as it was", async () => {
    const p = page(ROW);
    p.store.getState().addLink({ atom: 3, h: true }, { atom: 31 });
    const before = p.doc.getState();
    expect(before.relations).toHaveLength(1);
    await turn(p, [{ tool: "change", args: { command: "set", id: "bond:5", order: "double" } }]);
    expect(p.answers()).toEqual([{ ok: false, answer: OUTSIDE_TOO }]);
    expect(p.doc.getState().model).toBe(before.model);
    expect(p.doc.getState().relations).toBe(before.relations);
    // (what leaves the H written is made)
    await turn(p, [{ tool: "change", args: { command: "set", id: "atom:3", label: "NH2" } }]);
    expect(p.answers()[1]).toMatchObject({ ok: true });
    expect(p.doc.getState().relations).toEqual(before.relations);
  });

  it("stays on the H's a label still writes: OH made NH2, OH2+ or S's SH, or coloured", () => {
    for (const set of [{ id: "atom:3", label: "NH2" }, { id: "atom:3", charge: 1 }, { id: "atom:3", label: "SH" }, { id: "atom:3", colour: "#1f5fbf" }, { id: "atom:1", label: "F" }]) {
      const p = page();
      const id = idOf(value(p.change("put", { what: "arrow between atoms", from: "atom:3/h", to: "atom:8" })).id);
      const v = value(p.change("change", { command: "set", ...set }));
      expect(relationOf(p.doc.getState(), id).ends, JSON.stringify(set)).toEqual([{ atom: 3, h: true }, { atom: 8 }]);
      expect(v.removed, JSON.stringify(set)).toBeUndefined();
    }
  });

  it("refuses ends that are not two atoms in the frame, saying why in plain words - the page untouched", () => {
    const p = page();
    const before = p.doc.getState();
    const refusals = [
      p.change("put", { what: "arrow between atoms", from: "atom:3", to: "atom:3" }),
      p.change("put", { what: "arrow between atoms", from: "bond:5", to: "atom:7" }),
      p.change("put", { what: "arrow between atoms", from: "atom:3", to: "atom:99" }),
    ].map(why);
    expect(refusals.map(refusalSaid)).toEqual(["An arrow between atoms joins two atoms", "An arrow between atoms ends on atoms", "There is no such object"]);
    expect(p.doc.getState()).toBe(before);
    // (outside the frame: there is no such object, as for every name there)
    const q = page(ROW);
    expect(refusalSaid(why(q.change("put", { what: "arrow between atoms", from: "atom:3", to: "atom:31" })))).toBe("There is no such object");
  });

  it("is an arrow and nothing more: deleted alone, the words beside it stay where they are", () => {
    const p = page();
    const link = value(p.change("put", { what: "arrow between atoms", from: "atom:1", to: "atom:6" }));
    const m = link.middle as { x: number; y: number };
    const words = value(p.change("put", { what: "words", text: "compare", at: { x: m.x, y: m.y + 1 } }));
    const kept = p.doc.getState().captions!.find((x) => x.id === idOf(words.id))!;
    value(p.change("change", { command: "delete", ids: [link.id] }));
    expect(p.doc.getState().relations ?? []).toEqual([]);
    expect(p.doc.getState().captions!.find((x) => x.id === idOf(words.id))).toEqual(kept);
  });

  it("is given heads, a filled head and dashes by the words of its menu - and refused where it is so already", () => {
    const p = page();
    const id = idOf(value(p.change("put", { what: "arrow between atoms", from: "atom:1", to: "atom:6" })).id);
    expect(value(p.change("change", { command: "set", id: `relation:${id}`, heads: "at the second end" }))).toMatchObject({ heads: "at the second end" });
    expect(relationOf(p.doc.getState(), id).shape).toMatchObject({ heads: [false, true] });
    expect(value(p.change("change", { command: "set", id: `relation:${id}`, head: "filled" }))).toMatchObject({ head: "filled" });
    expect(value(p.change("change", { command: "set", id: `relation:${id}`, dash: true }))).toMatchObject({ dash: true });
    expect(relationOf(p.doc.getState(), id).shape).toMatchObject({ heads: [false, true], head: "filled", dash: true });
    const before = p.doc.getState();
    expect(refusalSaid(why(p.change("change", { command: "set", id: `relation:${id}`, dash: true })))).toBe("The arrow is so already: nothing was changed");
    expect(refusalSaid(why(p.change("change", { command: "set", id: `relation:${id}`, head: "fishhook" })))).toBe(`An arrow between atoms' head is "open" or "filled"`);
    expect(refusalSaid(why(p.change("change", { command: "set", id: `relation:${id}`, line: "thick" })))).toBe(`"line" is set on a reaction arrow, not on an arrow`);
    expect(p.doc.getState()).toBe(before);
  });
});

describe("an electron arrow, put by a conversation", () => {
  it("goes from a bond to an atom, full as one is first drawn - a fishhook asked for, half; and made full again", () => {
    const p = page();
    const full = value(p.change("put", { what: "electron arrow", from: "bond:11", to: "atom:8" }));
    expect(full).toMatchObject({ kind: "electron arrow", ends: ["bond:11", "atom:8"] });
    expect(full.head).toBeUndefined();
    expect(relationOf(p.doc.getState(), idOf(full.id))).toMatchObject({ kind: "electrons", ends: [{ bond: 11 }, { atom: 8 }] });
    expect(relationOf(p.doc.getState(), idOf(full.id)).shape?.half).toBeUndefined();
    const half = value(p.change("put", { what: "electron arrow", from: "atom:3", to: "gap:3-7", head: "fishhook" }));
    expect(half).toMatchObject({ kind: "electron arrow", head: "fishhook", ends: ["atom:3", "gap:3-7"] });
    expect(relationOf(p.doc.getState(), idOf(half.id)).shape).toMatchObject({ half: true });
    value(p.change("change", { command: "set", id: half.id, head: "full" }));
    expect(relationOf(p.doc.getState(), idOf(half.id)).shape?.half).toBeUndefined();
  });

  it("refuses an H's name for an end, and a thing named twice", () => {
    const p = page();
    expect(refusalSaid(why(p.change("put", { what: "electron arrow", from: "atom:3/h", to: "atom:7" })))).toBe("An electron arrow goes from and to an atom, a bond or the gap between two atoms");
    expect(refusalSaid(why(p.change("put", { what: "electron arrow", from: "bond:11", to: "bond:11" })))).toBe("An electron arrow goes from one thing to another");
  });
});

describe("an orbital the person put on a drawing, to a conversation", () => {
  it("is read by name: what it is on, which it is, the way its first lobe points - with its structure, and alone", () => {
    const p = page();
    const [id] = p.store.getState().addOrbitals("p", [{ atom: 7 }]);
    const said = { ref: `relation:${id}`, kind: "orbital", on: "atom:7", orbital: "p", way: expect.any(Number) };
    expect(value(p.read("structure:7")).relations).toEqual([said]);
    expect(value(p.read(`relation:${id}`))).toMatchObject({ ...said, middle: { x: expect.any(Number), y: expect.any(Number) } });
    p.store.getState().updateOrbitals([id], { swapped: true, size: 0.65, other: "#aa3344" });
    expect(value(p.read(`relation:${id}`))).toMatchObject({ size: 0.65, swapped: true, otherColour: "#aa3344" });
  });

  it("is coloured and deleted as an arrow between atoms is, the molecule as it was; a head it has none of is refused", () => {
    const p = page();
    const [id] = p.store.getState().addOrbitals("p", [{ atom: 7 }]);
    const model = p.doc.getState().model;
    value(p.change("change", { command: "set", id: `relation:${id}`, colour: "#317689" }));
    expect(relationOf(p.doc.getState(), id).color).toBe("#317689");
    expect(refusalSaid(why(p.change("change", { command: "set", id: `relation:${id}`, head: "fishhook" })))).toBe('"head" is set on an arrow between atoms or an electron arrow, not on an orbital');
    value(p.change("change", { command: "delete", ids: [`relation:${id}`] }));
    expect(p.doc.getState().relations).toEqual([]);
    expect(p.doc.getState().model).toEqual(model);
  });

  it("is said as an orbital where its answer tells it is one, not as an arrow", () => {
    const p = page();
    const [id] = p.store.getState().addOrbitals("p", [{ atom: 7 }]);
    const link = p.store.getState().addLink({ atom: 1 }, { atom: 6 });
    const line = (tool: "read" | "change", args: Record<string, unknown>) => {
      const r = tool === "read" ? p.read(args.id as string) : p.change(tool, args);
      return callSaid({ tool, args }, value(r));
    };
    expect(line("read", { id: `relation:${id}` })).toBe("Read an orbital in the frame");
    expect(line("read", { id: `relation:${link}` })).toBe("Read an arrow in the frame");
    expect(line("change", { command: "set", id: `relation:${id}`, colour: "#317689" })).toBe("Coloured an orbital");
    expect(line("change", { command: "delete", ids: [`relation:${id}`, `relation:${link}`] })).toBe("Deleted an orbital and an arrow");
  });

  it("goes with the atom it is on: it is not moved by its own name", () => {
    const p = page();
    const [id] = p.store.getState().addOrbitals("p", [{ atom: 7 }]);
    const before = p.doc.getState();
    expect(refusalSaid(why(p.change("change", { command: "move", ids: [`relation:${id}`], by: { x: 1, y: 0 } })))).toBe(`An orbital goes with the atom or the bond it is on`);
    expect(p.doc.getState()).toBe(before);
  });
});

describe("an orbital, put by a conversation", () => {
  const orbitals = (p: ReturnType<typeof page>) => p.doc.getState().relations?.filter((r) => r.kind === "orbital") ?? [];

  it("goes on the atom or the bond named, turned as Quick Add's is, the molecule as it was", () => {
    const [p, q] = [page(), page()];
    const model = p.doc.getState().model;
    const on = value(p.change("put", { what: "orbital", orbital: "p", on: "atom:7" }));
    expect(on).toMatchObject({ kind: "orbital", on: "atom:7", orbital: "p", way: expect.any(Number), middle: { x: expect.any(Number), y: expect.any(Number) } });
    value(p.change("put", { what: "orbital", orbital: "pi", on: "bond:11", swapped: true, size: 1.35 }));
    q.store.getState().putOrbital("p", { on: { atom: 7 } });
    q.store.getState().putOrbital("pi", { on: { bond: 11 }, swapped: true, size: 1.35 });
    expect(orbitals(p).map(({ kind, ends, shape }) => ({ kind, ends, shape }))).toEqual(orbitals(q).map(({ kind, ends, shape }) => ({ kind, ends, shape })));
    expect(p.doc.getState().model).toEqual(model);
  });

  it("goes by itself at a place of the frame, whole inside it - past the frame it is refused, nothing put", () => {
    const p = page();
    const v = value(p.change("put", { what: "orbital", orbital: "p", at: { x: 40, y: -8 }, way: 45 }));
    expect(v).toMatchObject({ kind: "orbital", at: { x: 40, y: -8 }, orbital: "p", way: 45 });
    expect(v.on).toBeUndefined();
    expect(v.middle).toBeUndefined();
    expect(orbitals(p)[0]).toMatchObject({ ends: [], at: { x: 40, y: -8 } });
    const before = p.doc.getState();
    for (const at of [{ x: 200, y: -8 }, { x: FRAME.x0 + 0.1, y: -8 }, { x: 40, y: FRAME.y1 + 5 }]) expect(why(p.change("put", { what: "orbital", orbital: "p", at }))).toMatch(/^.*frame/);
    expect(p.doc.getState()).toBe(before);
  });

  it("goes where there is room, no place given: clear of the drawing and of the one before", () => {
    const p = page();
    const a = value(p.change("put", { what: "orbital", orbital: "p" })).at as { x: number; y: number };
    const b = value(p.change("put", { what: "orbital", orbital: "p" })).at as { x: number; y: number };
    for (const at of [a, b]) for (const m of p.doc.getState().model.atoms) expect(Math.hypot(at.x - m.x, at.y - m.y)).toBeGreaterThan(L / 2);
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(L);
  });

  it("is refused in plain words: an atom's on a bond, a bond's on an atom, a way for one that points none, two places at once", () => {
    const p = page();
    const refused = (more: Record<string, unknown>) => refusalSaid(why(p.change("put", { what: "orbital", ...more })));
    expect(refused({ orbital: "p", on: "bond:11" })).toBe("A p orbital goes on an atom");
    expect(refused({ orbital: "sp2", on: "bond:11" })).toBe("An sp2 orbital goes on an atom");
    expect(refused({ orbital: "pi", on: "atom:7" })).toBe("A pi orbital goes on a bond");
    expect(refused({ orbital: "s", on: "atom:7", way: 90 })).toBe('An s orbital is round: it points no way');
    expect(refused({ orbital: "p", on: "atom:7", at: { x: 1, y: 1 } })).toMatch(/^Say one place for the orbital/);
    expect(orbitals(p)).toEqual([]);
  });

  it("waits to be kept or discarded in one turn, one undo step - and Discard gives the page back", async () => {
    for (const end of ["keep", "discard"] as const) {
      const p = page();
      const model = p.doc.getState().model;
      await turn(p, [{ tool: "put", args: { what: "orbital", orbital: "p", on: "atom:7" } }, { tool: "put", args: { what: "orbital", orbital: "p", at: { x: 40, y: -8 } } }]);
      expect(p.answers().map((x) => x.ok)).toEqual([true, true]);
      expect(orbitals(p)).toHaveLength(2);
      if (end === "discard") expect(p.store.getState().discardConversationChanges(p.id)).toBe("dropped");
      else {
        p.store.getState().keepConversationChanges(p.id);
        expect(orbitals(p)).toHaveLength(2);
        p.doc.undo();
      }
      expect(orbitals(p)).toEqual([]);
      expect(p.doc.getState().model).toEqual(model);
    }
  });
});

describe("an orbital on no atom or bond, to a conversation", () => {
  /** One in the frame and one below it, where the pyridine lies too. */
  const two = () => {
    const p = page(ROW);
    const s = p.store.getState();
    return { p, near: s.putOrbital("p", { at: { x: 40, y: 0 } })!, far: s.putOrbital("p", { at: { x: 40, y: -14 } })! };
  };

  it("is listed and read by its name, and by its place - one outside the frame is neither", () => {
    const { p, near, far } = two();
    const listed = value(callTool(p.doc.getState(), p.scope(), { tool: "list", args: {} })).things as { id: string; kind: string; line: string }[];
    expect(listed.filter((t) => t.kind === "orbital")).toEqual([{ id: `relation:${near}`, kind: "orbital", line: "an orbital: p · on no atom or bond" }]);
    expect(value(p.read(`relation:${near}`))).toEqual({ ref: `relation:${near}`, kind: "orbital", at: { x: 40, y: 0 }, orbital: "p", way: 90 });
    expect(p.read(`relation:${far}`)).toEqual({ ok: false, why: expect.any(String) });
  });

  it("is given again at the next go as it was read - an arrow between atoms read by its name too - and withheld once it leaves the frame", async () => {
    const { p, near } = two();
    const link = p.store.getState().addLink({ atom: 1 }, { atom: 6 });
    await turn(p, [{ tool: "list", args: {} }, { tool: "read", args: { id: `relation:${near}` } }, { tool: "read", args: { id: `relation:${link}` } }]);
    const given = () => saidToSend(p.doc.getState(), p.conversation()).flatMap((x) => (x.by === "tool" ? [x.answer !== WITHHELD] : []));
    expect(given()).toEqual([true, true, true]);
    p.store.getState().moveAtoms([], "drag", { orbitals: [{ id: near, x: 40, y: 200 }] });
    expect(given()).toEqual([false, false, true]);
  });

  it("is moved, coloured and deleted - one outside the frame is not, nor is one moved past it", () => {
    const { p, near, far } = two();
    value(p.change("change", { command: "move", ids: [`relation:${near}`], by: { x: 3, y: 1 } }));
    expect(relationOf(p.doc.getState(), near)).toMatchObject({ ends: [], at: { x: 43, y: 1 } });
    value(p.change("change", { command: "set", id: `relation:${near}`, colour: "#317689" }));
    expect(relationOf(p.doc.getState(), near).color).toBe("#317689");
    const before = p.doc.getState();
    expect(why(p.change("change", { command: "move", ids: [`relation:${near}`], by: { x: 300, y: 0 } }))).toMatch(/frame/);
    for (const args of [{ command: "move", ids: [`relation:${far}`], by: { x: 1, y: 0 } }, { command: "set", id: `relation:${far}`, colour: "#317689" }, { command: "delete", ids: [`relation:${far}`] }]) expect(p.change("change", args).ok).toBe(false);
    expect(p.doc.getState()).toBe(before);
    value(p.change("change", { command: "delete", ids: [`relation:${near}`] }));
    expect(p.doc.getState().relations!.map((r) => r.id)).toEqual([far]);
  });

  it("goes with a structure moved beside it only where it is named too, by as much", () => {
    const { p, near } = two();
    value(p.change("change", { command: "move", ids: ["structure:13", `relation:${near}`], by: { x: 2, y: -1 } }));
    expect(relationOf(p.doc.getState(), near)).toMatchObject({ at: { x: 42, y: -1 } });
    expect(p.doc.getState().model.atoms.find((a) => a.id === 13)).toMatchObject({ x: 24, y: -1 });
    p.doc.undo();
  });

  it("is named to it where the person has it selected; one on an atom too", () => {
    const { p, near, far } = two();
    const [on] = p.store.getState().addOrbitals("p", [{ atom: 7 }]);
    const s = inScope(p.doc.getState(), p.scope());
    expect(s.orbitals).toEqual([near]);
    expect(selectedIn(p.doc.getState(), s, { atoms: new Set(), bonds: new Set(), relations: new Set([near, far, on]) })).toEqual([`relation:${near}`, `relation:${on}`]);
  });
});

describe("words, put by a conversation", () => {
  it("go over a reaction arrow and under it, as words typed by it go - its own words", () => {
    const p = page();
    const over = value(p.change("put", { what: "words", text: "H+", over: `arrow:${p.arrow}` }));
    const under = value(p.change("put", { what: "words", text: "rt, 2 h", under: `arrow:${p.arrow}` }));
    expect(over).toMatchObject({ over: `arrow:${p.arrow}` });
    expect(under).toMatchObject({ over: `arrow:${p.arrow}` });
    const a = p.doc.getState().arrows.find((x) => x.id === p.arrow)!;
    // (y up: over it higher than its line, under it lower)
    expect(over.y as number).toBeGreaterThan(a.y);
    expect(under.y as number).toBeLessThan(a.y);
    expect(p.doc.getState().captions!.filter((x) => x.arrow === p.arrow).map((x) => x.text)).toEqual(["H+", "rt, 2 h"]);
    // (read back as the arrow's own words)
    expect(value(p.read(`arrow:${p.arrow}`))).toMatchObject({ kind: "reaction arrow", words: [{ text: "H+" }, { text: "rt, 2 h" }] });
  });

  it("go under a structure as its own, as Add text opens them there - and say so where it has its words already", () => {
    const p = page();
    const v = value(p.change("put", { what: "words", text: "crude", of: "structure:31" }));
    expect(v).toMatchObject({ of: "structure:31" });
    const w = p.doc.getState().captions!.find((x) => x.id === idOf(v.id))!;
    expect(w.of).toEqual({ atom: 31 });
    // (under it: lower than its lowest atom)
    expect(w.y).toBeLessThan(Math.min(...p.doc.getState().model.atoms.filter((a) => a.id >= 31).map((a) => a.y)));
    expect(refusalSaid(why(p.change("put", { what: "words", text: "pure", of: "structure:31" })))).toBe("That structure has its words already: nothing was changed");
  });

  it("go at the nearest point to a place given that is clear of what is drawn - never over a bond, an atom or an arrow", () => {
    const p = page();
    // (asked on top of acetone's C=O: put beside it, clear of it)
    const v = value(p.change("put", { what: "words", text: "attack", at: { x: 8 + c, y: L / 2 + L / 2 } }));
    const w = p.doc.getState().captions!.find((x) => x.id === idOf(v.id))!;
    const near = Math.hypot(w.x - (8 + c), w.y - (L / 2 + L / 2));
    expect(near).toBeGreaterThan(0.3);
    expect(near).toBeLessThan(3 * L);
    for (const a of p.doc.getState().model.atoms) expect(Math.abs(a.x - w.x) > 0.5 || Math.abs(a.y - w.y) > 0.3, `atom ${a.id}`).toBe(true);
    expect(refusalSaid(why(p.change("put", { what: "words", text: "far", at: { x: 400, y: 0 } })))).toBe("That place lies outside the frame");
    expect(refusalSaid(why(p.change("put", { what: "words", text: "two", at: { x: 0, y: 0 }, over: `arrow:${p.arrow}` })))).toBe("Say one place for the words");
  });

  it("are written anew and coloured by set - and stay apart from the arrow they stand by: it deleted alone, they stay", () => {
    const p = page();
    const v = value(p.change("put", { what: "words", text: "H+", over: `arrow:${p.arrow}` }));
    expect(value(p.change("change", { command: "set", id: v.id, text: "H2SO4" }))).toMatchObject({ text: "H2SO4" });
    expect(value(p.change("change", { command: "set", id: v.id, colour: "#c0392b" }))).toMatchObject({ colour: "#c0392b" });
    expect(value(p.read(String(v.id)))).toMatchObject({ text: "H2SO4", colour: "#c0392b", over: `arrow:${p.arrow}` });
    const kept = p.doc.getState().captions!.find((x) => x.id === idOf(v.id))!;
    value(p.change("change", { command: "delete", ids: [`arrow:${p.arrow}`] }));
    expect(p.doc.getState().arrows.find((x) => x.id === p.arrow)).toBeUndefined();
    expect(p.doc.getState().captions!.find((x) => x.id === idOf(v.id))).toMatchObject({ text: kept.text, x: kept.x, y: kept.y });
  });
});

describe("a scheme by a PDF", () => {
  /** The scheme with a page of 40 by 5 whose top is at `top` under it, or whose left edge is at `left` beside its arrow. */
  const withPdf = (at: { top: number } | { left: number }) => {
    const p = page();
    const pages = ("top" in at ? [[320, 40]] : [[40, 40]]) as [number, number][];
    p.doc.reset({ ...p.doc.getState(), pdfs: [{ id: 1, name: "made-up.pdf", sha256: "e".repeat(64), pages, page: 0, ...("top" in at ? { x: 14, y: at.top - 2.5 } : { x: at.left + 2.5, y: 0 }) }] });
    return p;
  };

  it("is not numbered where the numbers would lie on the PDF, and is where they lie clear of it", () => {
    const p = withPdf({ top: -1 });
    expect(why(p.change("change", { command: "number", id: `arrow:${p.arrow}` }))).toBe(NO_ROOM);
    expect((p.doc.getState().captions ?? []).filter((x) => x.number)).toEqual([]);
    const q = withPdf({ top: -4 });
    value(q.change("change", { command: "number", id: `arrow:${q.arrow}` }));
  });

  it("takes words over its arrow in lines beside a PDF, the arrow as long as it was - and none where they would lie on the PDF", () => {
    const p = page();
    const words = { what: "words", text: "NaH, THF, 0 C", over: `arrow:${p.arrow}` };
    value(p.change("put", words));
    const opts = editorLayoutOptions(styleOf(p.doc.getState().style));
    const kept = p.doc.getState().captions!.find((x) => x.text === words.text)!;
    // (a PDF just past where they end on one line: nearer than words keep from what stands beside them)
    const left = captionBox(kept, opts).x1 + 0.05;
    const q = withPdf({ left });
    const length = q.doc.getState().arrows.find((a) => a.id === q.arrow)!.length;
    value(q.change("put", words));
    const now = q.doc.getState();
    expect(now.arrows.find((a) => a.id === q.arrow)!.length).toBe(length);
    expect(now.captions!.find((x) => x.text === words.text)).toBeDefined();
    // (one that covers half the arrow: they would lie on it, however they are laid)
    const over = withPdf({ left: kept.x + 0.1 });
    expect(refusalSaid(why(over.change("put", words)))).toBe("There is no room by that arrow for those words");
  });
});

describe("a scheme numbered by a conversation", () => {
  it("numbers A + B, an arrow, C as 1, 2, 3 in reading order - each number its structure's own", () => {
    const p = page();
    const v = value(p.change("change", { command: "number", id: `arrow:${p.arrow}` }));
    expect((v.numbered as { structure: string; number: string }[]).map((n) => [n.structure, n.number])).toEqual([
      ["structure:1", "1"],
      ["structure:6", "2"],
      ["structure:13", "3"],
    ]);
    const numbers = p.doc.getState().captions!.filter((x) => x.number);
    expect(numbers.map((x) => [x.text, (x.of as { atom: number }).atom])).toEqual([
      ["1", 1],
      ["2", 6],
      ["3", 13],
    ]);
    expect(v).not.toHaveProperty("without");
    // (pyridine, apart from the scheme, not numbered)
    expect(numbers.some((x) => (x.of as { atom: number }).atom >= 31)).toBe(false);
    // (asked again: so already; from 5: 5, 6, 7 written anew in place)
    expect(refusalSaid(why(p.change("change", { command: "number", id: `arrow:${p.arrow}` })))).toBe("The compounds are numbered so already: nothing was changed");
    value(p.change("change", { command: "number", id: `arrow:${p.arrow}`, from: 5 }));
    expect(p.doc.getState().captions!.filter((x) => x.number).map((x) => x.text)).toEqual(["5", "6", "7"]);
    expect(p.doc.getState().captions!.filter((x) => x.number).map((x) => x.id)).toEqual(numbers.map((x) => x.id));
    // (the second written over as A: it keeps that, and is told of)
    p.doc.edit("name", (d) => ({ ...d, captions: d.captions!.map((c) => (c.text === "6" ? { ...c, text: "A" } : c)) }));
    expect(value(p.change("change", { command: "number", id: `arrow:${p.arrow}`, from: 1 })).without).toBe("A keeps its own name and has no number.");
  });

  it("tells of the numbers in words that read as its compounds, and ties none unasked; asked to tie, ties them as Tie them does, those in the frame alone", () => {
    const p = page();
    const name = `arrow:${p.arrow}`;
    value(p.change("change", { command: "number", id: name }));
    const words = (text: string, y: number) => {
      p.doc.edit("words", (d) => ({ ...d, captions: [...(d.captions ?? []), { id: d.nextCaptionId ?? 1, x: 14, y, text }], nextCaptionId: (d.nextCaptionId ?? 1) + 1 }));
      return p.doc.getState().captions!.slice(-1)[0].id;
    };
    const [inside, outside] = [words("from 1 to 3 in 2 h", 4), words("the amine 3", 4000)];
    const said = (id: number) => p.doc.getState().captions!.find((c) => c.id === id)!;
    const letters = (v: unknown) => (v as { words: string; letters: string; structure: string }[] | undefined)?.map((m) => [m.words, m.letters, m.structure]);
    const read = value(p.change("change", { command: "number", id: name, from: 4 }));
    expect(letters(read.read)).toEqual([[`caption:${inside}`, "1", "structure:1"], [`caption:${inside}`, "3", "structure:13"]]);
    expect(read).not.toHaveProperty("tied");
    expect(said(inside).text).toBe("from 1 to 3 in 2 h");
    expect(readOne(p.doc.getState(), inScope(p.doc.getState(), { page: true } as never), "caption", inside)).not.toHaveProperty("numbers");
    // (tied alone, the compounds numbered as they are)
    const tied = value(p.change("change", { command: "number", id: name, tie: true }));
    expect(letters(tied.tied)).toEqual([[`caption:${inside}`, "1", "structure:1"], [`caption:${inside}`, "3", "structure:13"]]);
    expect(tied).not.toHaveProperty("read");
    expect(said(inside).text).toBe("from 4 to 6 in 2 h");
    expect(said(outside).marks?.some((m) => m.of != null) ?? false).toBe(false);
    expect((readOne(p.doc.getState(), inScope(p.doc.getState(), { page: true } as never), "caption", inside) as { numbers: unknown }).numbers).toEqual([{ letters: "4", of: "structure:1" }, { letters: "6", of: "structure:13" }]);
    expect(refusalSaid(why(p.change("change", { command: "number", id: name, tie: true })))).toBe("The compounds are numbered so already: nothing was changed");
    value(p.change("change", { command: "number", id: name, from: 1 }));
    expect(said(inside).text).toBe("from 1 to 3 in 2 h");
  });

  it("leaves the numbers when the arrow is deleted alone", () => {
    const p = page();
    value(p.change("change", { command: "number", id: `arrow:${p.arrow}` }));
    const numbers = p.doc.getState().captions!.filter((x) => x.number);
    value(p.change("change", { command: "delete", ids: [`arrow:${p.arrow}`] }));
    expect(p.doc.getState().captions!.filter((x) => x.number)).toEqual(numbers);
  });

  it("refuses a scheme reaching past the frame, and what is not an arrow", () => {
    const p = page();
    // (its second step under the card: not in the scope - so neither is the scheme)
    const q = page({ x0: -6, y0: -22, x1: 47, y1: 14 }, true);
    expect(inScope(q.doc.getState(), q.scope()).arrow).toEqual([q.arrow]);
    expect(refusalSaid(why(q.change("change", { command: "number", id: `arrow:${q.arrow}` })))).toBe("That scheme reaches past the frame: nothing was numbered");
    expect(q.doc.getState().captions ?? []).toEqual([]);
    expect(refusalSaid(why(p.change("change", { command: "number", id: "structure:1" })))).toBe("Compounds are numbered by a scheme's reaction arrow");
    expect(p.doc.getState().captions ?? []).toEqual([]);
  });
});

describe("a reaction arrow's form, set by a conversation", () => {
  it("is made an equilibrium, its heads full, its line thick and dashed - by its menu's words, read back so", () => {
    const p = page();
    const name = `arrow:${p.arrow}`;
    expect(value(p.change("change", { command: "set", id: name, kind: "equilibrium" }))).toMatchObject({ kind: "equilibrium", heads: "half" });
    expect(value(p.change("change", { command: "set", id: name, heads: "full" }))).toMatchObject({ kind: "equilibrium", heads: "full" });
    expect(value(p.change("change", { command: "set", id: name, line: "thick" }))).toMatchObject({ line: "thick" });
    expect(value(p.change("change", { command: "set", id: name, dash: true }))).toMatchObject({ dash: true });
    expect(p.doc.getState().arrows.find((x) => x.id === p.arrow)).toMatchObject({ kind: "equilibrium", full: true, weight: "thick", dash: true });
    expect(value(p.read(name))).toMatchObject({ kind: "equilibrium", heads: "full", line: "thick", dash: true });
    // (a plain arrow again: its heads its own once more)
    expect(value(p.change("change", { command: "set", id: name, kind: "reaction arrow" }))).toMatchObject({ kind: "reaction arrow", heads: "at the end" });
    expect(value(p.change("change", { command: "set", id: name, heads: "at both ends" }))).toMatchObject({ heads: "at both ends" });
  });

  it("is given an equilibrium's longer line, read back so and taken away again, and is made a dipole arrow", () => {
    const p = page();
    const name = `arrow:${p.arrow}`;
    const own = () => p.doc.getState().arrows.find((x) => x.id === p.arrow)!;
    expect(refusalSaid(why(p.change("change", { command: "set", id: name, lengths: "forward longer" })))).toBe("Only an equilibrium's lines have lengths to choose");
    expect(value(p.change("change", { command: "set", id: name, kind: "equilibrium" }))).not.toHaveProperty("lengths");
    expect(value(p.change("change", { command: "set", id: name, lengths: "backward longer" }))).toMatchObject({ kind: "equilibrium", lengths: "backward longer" });
    expect(own().longer).toBe("backward");
    expect(value(p.read(name))).toMatchObject({ lengths: "backward longer" });
    expect(value(p.change("change", { command: "set", id: name, lengths: "even" }))).not.toHaveProperty("lengths");
    expect(own()).not.toHaveProperty("longer");
    expect((value(p.read(name)) as { atTail: string[] }).atTail).not.toEqual([]);
    const dipole = value(p.change("change", { command: "set", id: name, kind: "dipole" }));
    expect(dipole).toMatchObject({ kind: "dipole" });
    expect(dipole).not.toHaveProperty("heads");
    // (it stands by a molecule: nothing at its tail or past its point, where an equilibrium's structures were)
    expect(value(p.read(name))).toMatchObject({ atTail: [], pastPoint: [] });
    expect(refusalSaid(why(p.change("change", { command: "set", id: name, heads: "at both ends" })))).toBe("A dipole arrow has no heads to choose");
  });

  it("reads an arrow with several heads as a reaction to each: its tail's structures once, each head's product and words apart", () => {
    const p = page();
    const name = `arrow:${p.arrow}`;
    const plain = value(p.read(name)) as { atTail: string[]; pastPoint: string[] };
    expect(plain.pastPoint).toHaveLength(1);
    const doc = p.doc;
    doc.edit("add a head", (d) => addArrowHead(d, p.arrow));
    const said = value(p.read(name)) as { atTail: string[]; words: unknown[]; branches: { point: { x: number; y: number }; words: { text: string }[]; pastPoint: string[] }[]; meaning: string };
    expect(said).not.toHaveProperty("point");
    expect(said.atTail).toEqual(plain.atTail);
    expect(said.branches.map((b) => b.pastPoint)).toContainEqual(plain.pastPoint);
    expect(said.branches).toHaveLength(2);
    expect(said.branches.filter((b) => b.pastPoint.length)).toHaveLength(1);
    expect(said.meaning).toMatch(/each a reaction of its own/);
    // (words by one head's line are that head's)
    const own = doc.getState().arrows.find((x) => x.id === p.arrow)!;
    const [, corner, to] = arrowLines(own).branches[0];
    doc.edit("add text", (d) => addCaption(d, { text: "NaBH4", x: (corner.x + to.x) / 2, y: corner.y + 1, arrow: p.arrow }));
    const withWords = value(p.read(name)) as typeof said;
    expect(withWords.branches.map((b) => b.words.map((w) => w.text)).sort()).toEqual([[], ["NaBH4"]]);
    expect(withWords.words).toEqual([]);
  });

  it("changes an arrow with several heads by its line and colour, and refuses its kind, its heads and words over it, saying why", () => {
    const p = page();
    const name = `arrow:${p.arrow}`;
    p.doc.edit("add a head", (d) => addArrowHead(d, p.arrow));
    expect(refusalSaid(why(p.change("change", { command: "set", id: name, kind: "equilibrium" })))).toMatch(/^An arrow with several heads on branches keeps its kind/);
    expect(refusalSaid(why(p.change("change", { command: "set", id: name, heads: "at both ends" })))).toMatch(/^An arrow with several heads on branches keeps its heads/);
    expect(value(p.change("change", { command: "set", id: name, line: "thick" }))).toMatchObject({ line: "thick" });
    const words = p.change("put", { what: "words", text: "NaBH4", over: name });
    expect(refusalSaid(why(words))).toMatch(/several heads/);
    // (at a place by the line to one of them, as that says, they are the arrow's there, over it or under it)
    const own = p.doc.getState().arrows.find((x) => x.id === p.arrow)!;
    for (const [head, side] of [[0, 1], [1, -1]] as const) {
      const { line } = headLines(own).find((l) => l.head === head)!;
      const put = value(p.change("put", { what: "words", text: "rt", at: { x: line.x + 0.2, y: line.y + 0.8 * side } })) as { id: string; x: number; y: number };
      expect(put).toMatchObject({ over: name });
      expect([wordsHead(own, put), Math.sign(put.y - line.y)]).toEqual([head, side]);
    }
    expect(headsOf(p.doc.getState().arrows.find((x) => x.id === p.arrow)!)).toBe(2);
  });

  it("refuses heads an arrow of its kind does not have, and a kind not offered", () => {
    const p = page();
    const name = `arrow:${p.arrow}`;
    expect(refusalSaid(why(p.change("change", { command: "set", id: name, heads: "full" })))).toBe(`This arrow's heads are "at the end" or "at both ends"`);
    value(p.change("change", { command: "set", id: name, kind: "retrosynthetic" }));
    expect(refusalSaid(why(p.change("change", { command: "set", id: name, heads: "at both ends" })))).toBe("A retrosynthetic arrow has no heads to choose");
    expect(why(p.change("change", { command: "set", id: name, kind: "resonance" }))).toMatch(/^"kind" is one of /);
  });
});

describe("colours, set by a conversation", () => {
  it("colours one atom, a whole structure, an arrow of each kind and words - as the colour card colours them - and takes a colour away with none", () => {
    const p = page();
    expect(value(p.change("change", { command: "set", id: "atom:31", colour: "#1F5FBF" }))).toEqual({ id: "atom:31", colour: "#1f5fbf" });
    const d = () => p.doc.getState();
    expect(d().model.atoms.find((a) => a.id === 31)!.color).toBe("#1f5fbf");
    // (no other atom, no bond: one atom alone)
    expect(d().model.atoms.filter((a) => a.color).map((a) => a.id)).toEqual([31]);
    expect(d().model.bonds.filter((b) => b.color)).toEqual([]);
    expect(value(p.read("structure:31"))).toMatchObject({ atoms: expect.arrayContaining([expect.objectContaining({ ref: "atom:31", colour: "#1f5fbf" })]) });
    value(p.change("change", { command: "set", id: "structure:1", colour: "#2e7d32" }));
    expect(d().model.atoms.filter((a) => a.color === "#2e7d32").map((a) => a.id)).toEqual([1, 2, 3]);
    expect(d().model.bonds.filter((b) => b.color === "#2e7d32").map((b) => b.id)).toEqual([4, 5]);
    value(p.change("change", { command: "set", id: `arrow:${p.arrow}`, colour: "#6a1b9a" }));
    expect(d().arrows.find((a) => a.id === p.arrow)!.color).toBe("#6a1b9a");
    const link = value(p.change("put", { what: "arrow between atoms", from: "atom:1", to: "atom:6" }));
    value(p.change("change", { command: "set", id: link.id, colour: "#6a1b9a" }));
    expect(relationOf(d(), idOf(link.id)).color).toBe("#6a1b9a");
    value(p.change("change", { command: "set", id: "atom:31", colour: "none" }));
    expect(d().model.atoms.find((a) => a.id === 31)!.color).toBeUndefined();
    // (the workspace's style never: the page's own colours as they were)
    expect(d().style).toEqual(page().doc.getState().style);
  });

  it("highlights atoms, bonds and structures, never arrows; refuses a colour not #rrggbb, and one already so", () => {
    const p = page();
    value(p.change("change", { command: "set", id: "bond:11", highlight: "#ffe082" }));
    expect(p.doc.getState().model.bonds.find((b) => b.id === 11)!.highlight).toBe("#ffe082");
    expect(refusalSaid(why(p.change("change", { command: "set", id: `arrow:${p.arrow}`, highlight: "#ffe082" })))).toBe('"highlight" is set on an atom, a bond or a structure, not on a reaction arrow');
    expect(refusalSaid(why(p.change("change", { command: "set", id: "atom:8", colour: "blue" })))).toBe('A colour is given as #rrggbb, or "none"');
    expect(refusalSaid(why(p.change("change", { command: "set", id: "bond:11", highlight: "#FFE082" })))).toBe("The C-O bond is so already: nothing was changed");
    expect(refusalSaid(why(p.change("change", { command: "set", id: "atom:8", colour: "#123456", kind: "equilibrium" })))).toBe("Set one thing at a time, one of " + '"drawn", "order", "label", "charge", "radical", "options", "colour", "highlight", "bold", "kind", "heads", "head", "line", "lengths", "dash", "text", "turn", "show", "measure", "forming"');
  });
});

describe("in a turn", () => {
  it("draws an electron arrow and words beside it, lit till kept or discarded, as one undo step - Discard giving the page back", async () => {
    const p = page();
    const before = p.doc.getState();
    const steps = p.doc.steps().back.length;
    await turn(p, [
      { tool: "put", args: { what: "electron arrow", from: "atom:3", to: "atom:7" } },
      { tool: "put", args: { what: "words", text: "attack", at: { x: 6, y: 3 } } },
      { tool: "change", args: { command: "set", id: "atom:8", colour: "#1f5fbf" } },
    ]);
    expect(p.answers().map((a) => a.ok)).toEqual([true, true, true]);
    expect(p.doc.steps().back.length).toBe(steps + 1);
    const talking = p.store.getState().talking[p.id];
    const rel = p.doc.getState().relations![0].id;
    const words = p.doc.getState().captions![0].id;
    expect(talking.lit).toEqual({ atoms: [8], bonds: [], relations: [rel], captions: [words] });
    expect(talking.changes).toBe("Coloured an atom and put down an electron arrow and words, as one undo step.");
    expect(p.store.getState().discardConversationChanges(p.id)).toBe("dropped");
    expect(p.doc.getState().model).toEqual(before.model);
    expect(p.doc.getState().relations ?? []).toEqual([]);
    expect(p.doc.getState().captions ?? []).toEqual([]);
    expect(p.store.getState().talking[p.id].lit).toBeUndefined();
  });

  it("refuses on the card in plain words, never the model's JSON", async () => {
    const p = page();
    await turn(p, [{ tool: "put", args: { what: "arrow between atoms", from: "atom:1/h", to: "atom:7" } }]);
    const [a] = p.answers();
    expect(a.ok).toBe(false);
    expect(String(a.answer)).toContain("{");
    expect(refusalSaid(String(a.answer))).toBe("No H is written there to end on: draw the H first");
    expect(refusalSaid(String(a.answer))).not.toContain("{");
  });

  it("numbers and colours as one step, said on the card as the person would say it", async () => {
    const p = page();
    const calls = [
      { tool: "change", args: { command: "number", id: `arrow:${p.arrow}` } },
      { tool: "change", args: { command: "set", id: "atom:31", colour: "#1f5fbf" } },
    ];
    await turn(p, calls);
    expect(p.answers().map((a) => a.ok)).toEqual([true, true]);
    expect(calls.map(callSaid)).toEqual(["Numbered the compounds", "Coloured an atom"]);
    expect(p.store.getState().talking[p.id].changes).toBe("Coloured an atom and put down 3 compound numbers, as one undo step.");
  });
});

/** The scripted model of the pictures: the person's words answered by the kind of arrow the tools' text tells a model to use for them. */
function byTheirWords(said: string): { tool: string; args: Record<string, unknown> }[] {
  // (an attack, a push, electrons moving: an electron arrow from the O's lone pair to the carbonyl C, a full head)
  if (/attack|push|electrons/i.test(said)) return [{ tool: "put", args: { what: "electron arrow", from: "atom:3", to: "atom:7" } }, { tool: "put", args: { what: "words", text: "attack", at: { x: 6, y: 3.4 } } }];
  // (an arrow between two atoms, asked for as one: an arrow between atoms, its meaning the person's)
  return [{ tool: "put", args: { what: "arrow between atoms", from: "atom:1", to: "atom:6" } }];
}

describe("the arrow a request asks for", () => {
  it("tells the model that electrons moving - an attack, a push - are an electron arrow, and that an arrow between atoms carries no meaning", () => {
    const p = page();
    const put = toolsFor({ rights: { read: true, propose: true } }).find((t) => t.name === "put")!.does;
    expect(put).toContain('"electron arrow": electrons moving in a mechanism step');
    expect(put).toContain("When asked to draw an attack, a push or electrons moving, use this.");
    expect(put).toContain('"arrow between atoms": an arrow that ties two atoms the person wants related');
    expect(put).toContain("It carries no meaning of its own: the person gives it one, in their words. Never for electrons moving: that is an electron arrow.");
    expect(p.doc.getState().relations ?? []).toEqual([]);
  });

  it("draws the attack of the OH oxygen on the carbonyl carbon as an electron arrow from the O to the C, a full head - never an arrow between atoms", async () => {
    const p = page();
    const said = "Draw the attack of the OH oxygen on the carbonyl carbon and write 'attack' beside it";
    setConnectionMaker(() => scriptedModel([{ text: "", calls: byTheirWords(said) }, { text: "Done." }]));
    await p.store.getState().sendToConversation(p.id, said);
    expect(p.answers().map((a) => a.ok)).toEqual([true, true]);
    const [r] = p.doc.getState().relations!;
    expect(r).toMatchObject({ kind: "electrons", ends: [{ atom: 3 }, { atom: 7 }] });
    expect(r.kind).not.toBe("link");
    expect(r.shape?.half).toBeUndefined();
    expect(value(p.read(`relation:${r.id}`))).toMatchObject({ kind: "electron arrow", ends: ["atom:3", "atom:7"] });
    expect(p.doc.getState().captions!.map((x) => x.text)).toEqual(["attack"]);
    expect(p.store.getState().talking[p.id].changes).toBe("Put down an electron arrow and words, as one undo step.");
  });

  it("draws an arrow between the two methyl carbons as an arrow between atoms", async () => {
    const p = page();
    const said = "Draw an arrow between the two methyl carbons";
    setConnectionMaker(() => scriptedModel([{ text: "", calls: byTheirWords(said) }, { text: "Done." }]));
    await p.store.getState().sendToConversation(p.id, said);
    const [r] = p.doc.getState().relations!;
    expect(r).toMatchObject({ kind: "link", ends: [{ atom: 1 }, { atom: 6 }] });
  });
});

describe("what the person has selected, as list gives it", () => {
  it("names what is selected inside the frame - never what is selected outside it", () => {
    const p = page(ROW);
    const selected = { atoms: new Set([1, 2, 3, 31]), bonds: new Set([4, 5]), captions: new Set<number>(), arrows: new Set([p.arrow]) };
    const r = callTool(p.doc.getState(), p.scope(), { tool: "list" }, selected) as { ok: true; value: { selected?: string[] } };
    expect(r.value.selected).toEqual(["structure:1", `arrow:${p.arrow}`]);
    const none = callTool(p.doc.getState(), p.scope(), { tool: "list" }, { atoms: new Set([31]), bonds: new Set() }) as { ok: true; value: { selected?: string[] } };
    expect(none.value.selected).toBeUndefined();
  });
});

describe("a label bold, set by a conversation", () => {
  type Read = { smiles: string; atoms: { ref: string; bold?: boolean }[] };
  const set = (p: ReturnType<typeof page>, id: string, bold: boolean) => p.change("change", { command: "set", id, bold });
  const read = (p: ReturnType<typeof page>) => value(p.read("structure:1")) as unknown as Read;

  it("sets an atom's label or a structure's labels bold, as the menu's Label weight does; reads them back; and makes them regular again", () => {
    const p = page();
    const d = () => p.doc.getState();
    const plain = read(p);
    expect(plain.atoms.some((a) => "bold" in a)).toBe(false);
    expect(value(set(p, "atom:3", true))).toEqual({ id: "atom:3", bold: true });
    expect(d().model.atoms.filter((a) => a.weight).map((a) => a.id)).toEqual([3]);
    expect(read(p).atoms.filter((a) => a.bold).map((a) => a.ref)).toEqual(["atom:3"]);
    // (a look alone: the SMILES as it was)
    expect(read(p).smiles).toBe(plain.smiles);
    expect(value(set(p, "atom:3", false))).toEqual({ id: "atom:3", bold: false });
    expect(d().model).toEqual(page().doc.getState().model);
    expect(value(set(p, "structure:1", true))).toEqual({ id: "structure:1", bold: true });
    // (said of the atoms whose label is drawn, and no other structure's)
    expect(read(p).atoms.filter((a) => a.bold).map((a) => a.ref)).toEqual(["atom:3"]);
    expect(d().model.atoms.find((a) => a.id === 31)!.weight).toBeUndefined();
    value(set(p, "structure:1", false));
    expect(d().model).toEqual(page().doc.getState().model);
  });

  it("refuses what the menu does not offer: a corner with no label, a bond, an arrow, and what is so already", () => {
    const p = page();
    const refused = (id: string, bold: boolean) => refusalSaid(why(set(p, id, bold)));
    expect(refused("atom:1", true)).toBe("atom:1 has no label to make bold");
    expect(refused("atom:3", false)).toBe("The O is so already: nothing was changed");
    expect(refused("bond:4", true)).toBe('"bold" is set on an atom or a structure, not on a bond');
    expect(refused(`arrow:${p.arrow}`, true)).toBe('"bold" is set on an atom or a structure, not on a reaction arrow');
  });
});

describe("the card's count of what a turn changed", () => {
  it("says colours, highlights and arrows' forms as what they are", () => {
    const p = page();
    const was = p.doc.getState();
    value(p.change("change", { command: "set", id: `arrow:${p.arrow}`, kind: "equilibrium" }));
    value(p.change("change", { command: "set", id: "bond:11", highlight: "#ffe082" }));
    expect(changesCounted(was, p.doc.getState())).toBe("Changed an arrow and highlighted a bond, as one undo step.");
  });

  it("counts an atom whose label was set bold as changed", () => {
    const p = page();
    const was = p.doc.getState();
    value(p.change("change", { command: "set", id: "atom:3", bold: true }));
    expect(changesCounted(was, p.doc.getState())).toBe("Changed an atom, as one undo step.");
  });
});
