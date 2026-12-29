/**
 * *As conformers* asks about an entry whose stereoisomer is not known
 * (workflow/asked, workflow/entryRows): that one waits, in none of the
 * step's exits, and the rest are made conformers. The plugin that tells
 * stereoisomers apart is stood in for here: it leaves the centre of a
 * bromine compound unspecified, and gives every other molecule one key.
 */
import "../parts/all";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("../../../../lib/roles/worker", async (actual) => ({
  ...(await actual<typeof import("../../../../lib/roles/worker")>()),
  rolePlugin: (role: string) => (role === "configurations" ? { id: "invented", version: "1.0.0", name: "Invented" } : undefined),
  pluginWorker: async () => ({
    request: async (_op: string, args: { molblocks: string[] }) => ({
      molecules: args.molblocks.map((b) => (/ Br /.test(b) ? { elements: [{ kind: "centre", atoms: [0], specified: false }], key: "?" } : { elements: [], key: "A" })),
    }),
  }),
}));

import { PLUGINS } from "../../../../lib/calc/catalog";
import { useReaders } from "../../../../lib/calc/workers";
import { connectStoreToDocument, createEditorStore } from ".";
import { setConnectionMaker } from "../conversation/connections";
import { NO_SUCH_CHOICE } from "../conversation/questions";
import { scriptedModel } from "../conversation/scripted";
import { createWorkspaceDocument } from "../document";
import type { Molecule3D, WorkflowStep } from "./types";
import { waitingAt } from "../workflow/asked";
import { entryDrawn, entryRow } from "../workflow/entryRows";
import { setEntries, setMolecules } from "../workflow/entries";
import { resultOf, stateOf } from "../workflow/flow";
import { readWorkflow } from "../workflow/saved";

/** A methane with a fluorine, a chlorine, a hydrogen and `x` on it, its hydrogen moved by `off`. */
const methane = (id: number, x: string, off = 0): Molecule3D => ({
  id,
  atoms: [["C", 0, 0, 0], ["F", 1.35, 0, 0], ["Cl", -0.6, 1.66, 0], [x, -0.6, -0.9, 1.6], ["H", -0.36 + off, -0.51, -0.9]].map(([el, a, b, c]) => ({ el: el as string, x: a as number, y: b as number, z: c as number })),
  bonds: [1, 2, 3, 4].map((a2) => ({ a1: 0, a2, order: 1 as const })),
  at: { x: 6 * id, y: 0 },
});

function page(ms: readonly Molecule3D[]) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  doc.edit("add", (d) => ({ ...d, molecules3d: [...ms], nextMolecule3dId: 100 }));
  const set = st().addSet({ x0: -10, y0: -10, x1: 60, y1: 10 });
  const step = st().addStep("as-conformers", "meno", 80, 0);
  st().connect({ set }, step);
  const at = (): WorkflowStep => doc.getState().steps!.find((s) => s.id === step)!;
  const given = (exit: string) => {
    const b = resultOf(doc.getState(), step, exit);
    return b ? setMolecules(doc.getState(), b).map((m) => ({ el: m.atoms[3].el, frames: 1 + (m.frames?.length ?? 0) })) : [];
  };
  return { doc, st, step, at, given, wait: () => waitingAt(doc.getState(), at()), run: () => st().runStep(step), state: () => stateOf(doc.getState(), at(), "meno") };
}
beforeAll(() => useReaders.setState({ state: Object.fromEntries(PLUGINS.map((p) => [p.id, "added" as const])), problem: {} }));
afterEach(() => setConnectionMaker(() => null));

const THREE = () => [methane(1, "I"), methane(2, "Br"), methane(3, "I", 0.05)];

describe("As conformers, an entry's stereoisomer not known", () => {
  it("asks about that entry and makes the others conformers; its answer sets it aside or leaves it out at the next run, and is undone", async () => {
    const p = page(THREE());
    await p.run();
    expect(p.at().ran).toMatchObject({ ok: true, said: "1 compound \u00b7 2 \u00b7 1 to answer" });
    expect([p.given("out"), p.given("rest")]).toEqual([[{ el: "I", frames: 2 }], []]);
    const { waiting, of } = p.wait();
    expect(of).toBe(3);
    expect(waiting).toMatchObject([{ place: 1, question: { kind: "isomer", said: "a centre or double bond of it is left unspecified", atoms: [0], choices: [], every: 0 } }]);
    // (drawn as it is, its hydrogen on carbon left off)
    expect(waiting[0].held!.atoms.map((a) => (a as { el: string }).el)).toEqual(["C", "F", "Cl", "Br"]);

    const key = waiting[0].question.key;
    p.st().answerQuestions(p.step, [{ key, choice: "every" }]);
    expect(p.wait().waiting).toHaveLength(1);
    p.st().answerQuestions(p.step, [{ key, choice: "aside" }]);
    expect([p.wait().waiting.length, p.state()]).toEqual([0, "changed"]);
    p.doc.undo();
    expect([p.wait().waiting.length, p.state()]).toEqual([1, "done"]);
    p.doc.redo();
    await p.run();
    expect(p.at().ran!.said).toBe("1 compound \u00b7 2 \u00b7 1 set aside");
    expect([p.given("out"), p.given("rest"), p.state()]).toEqual([[{ el: "I", frames: 2 }], [{ el: "Br", frames: 1 }], "done"]);

    // (answered otherwise, though carried out)
    p.st().answerQuestions(p.step, [{ key, choice: "leave" }]);
    expect([p.at().answers![key].choice, p.state()]).toEqual(["leave", "changed"]);
    await p.run();
    expect([p.given("out"), p.given("rest"), p.state()]).toEqual([[{ el: "I", frames: 2 }], [], "done"]);
  });

  it("leaves it out of every exit where that is the answer", async () => {
    const p = page(THREE());
    await p.run();
    p.st().answerQuestions(p.step, [{ key: p.wait().waiting[0].question.key, choice: "leave" }]);
    await p.run();
    expect(p.at().ran!.said).toBe("1 compound \u00b7 2 \u00b7 1 left out");
    expect([p.given("out"), p.given("rest")]).toEqual([[{ el: "I", frames: 2 }], []]);
  });

  it("sets it aside in a page saved before the step had an exit for it", async () => {
    const p = page(THREE());
    p.doc.edit("as saved before", (d) => ({ ...d, sets: d.sets!.filter((b) => b.made?.exit !== "rest") }));
    await p.run();
    expect(p.at().ran!.said).toBe("1 compound \u00b7 2 \u00b7 1 to answer");
    p.st().answerQuestions(p.step, [{ key: p.wait().waiting[0].question.key, choice: "aside" }]);
    await p.run();
    expect([p.given("out"), p.given("rest")]).toEqual([[{ el: "I", frames: 2 }], [{ el: "Br", frames: 1 }]]);
  });

  it("asks nothing where every one is known, and does nothing where none is, saying why as before", async () => {
    const known = page([methane(1, "I"), methane(3, "I", 0.05)]);
    await known.run();
    expect(known.at().ran).toMatchObject({ ok: true, said: "1 compound \u00b7 2" });
    expect(known.at().ran!.asked).toBeUndefined();
    const none = page([methane(1, "Br"), methane(2, "Br", 0.05)]);
    await none.run();
    expect(none.at().ran).toMatchObject({ ok: false, said: "Which stereoisomer entry 1 is is not known: a centre or double bond of it is left unspecified" });
    expect(none.wait().waiting).toEqual([]);
  });

  it("does nothing, saying why as before, where the rest are not alike, and asks nothing then", async () => {
    // (the two that are known were not made alike: one from an output, one drawn)
    const p = page([methane(1, "Br"), methane(2, "I"), { ...methane(3, "I", 0.05), energies: [-1], calc: { program: "Invented", method: "M1" } } as Molecule3D]);
    await p.run();
    expect(p.at().ran!.ok).toBe(false);
    expect(p.at().ran!.said).toMatch(/^Compound a: its entries come from different calculations/);
    expect(p.at().ran!.asked).toBeUndefined();
  });

  it("asks nothing inside a Repeat, whose passes would each ask anew, and says why it did nothing", async () => {
    const p = page(THREE());
    p.doc.edit("put in a Repeat", (d) => ({ ...d, steps: [...d.steps!, { id: 900, kind: "repeat", by: "meno", x: -20, y: 20, holds: [p.step] } as WorkflowStep] }));
    await p.run();
    expect(p.at().ran).toMatchObject({ ok: false, said: "Which stereoisomer entry 2 is is not known: a centre or double bond of it is left unspecified" });
    expect([p.at().ran!.asked, p.wait().waiting]).toEqual([undefined, []]);
  });

  it("is answered by the conversation it is handed to with the answers in words it has, and no other; kept, it is carried out", async () => {
    const p = page(THREE());
    await p.run();
    const frame = { x0: -20, y0: -30, x1: 120, y1: 40 };
    const id = p.st().addConversation(frame)!;
    p.st().updateConversation(id, { frame, rights: { read: true, propose: true } });
    p.st().handQuestions(p.step, id);
    const { key } = p.wait().waiting[0].question;
    const answer = (choice: string) => ({ tool: "change", args: { command: "answer", id: `step:${p.step}`, answers: [{ question: key, choice }] } });
    setConnectionMaker(() => scriptedModel([{ text: "", calls: [{ tool: "read", args: { id: `step:${p.step}` } }, answer("every"), answer("leave")] }, { text: "Done." }]));
    await p.st().sendToConversation(id, "Go.");
    const given = p.doc.getState().conversations![0].said.flatMap((x) => (x.by === "tool" ? [x.answer as { questions?: unknown }] : []));
    expect(given[0].questions).toEqual([{ question: key, row: 2, open: "a centre or double bond of it is left unspecified", choices: [{ choice: "leave" }, { choice: "aside" }] }]);
    expect(JSON.stringify(given[1])).toContain(NO_SUCH_CHOICE);
    expect(p.at().proposed).toMatchObject({ [key]: { choice: "leave", by: id } });
    expect(p.wait().waiting).toHaveLength(1);
    p.st().keepProposed(p.step, [key]);
    await p.run();
    expect(p.at().ran!.said).toBe("1 compound \u00b7 2 \u00b7 1 left out");
    expect([p.given("out"), p.given("rest")]).toEqual([[{ el: "I", frames: 2 }], []]);
  });

  it("keeps the question, and its answer, through a file, and asks anew of another geometry", async () => {
    const p = page(THREE());
    await p.run();
    const asked = p.at().ran!.asked!;
    expect(readWorkflow(JSON.parse(JSON.stringify({ steps: p.doc.getState().steps })))!.steps![0].ran!.asked).toEqual(asked);
    p.st().answerQuestions(p.step, [{ key: asked[0].key, choice: "leave" }]);
    p.doc.edit("move", (d) => ({ ...d, molecules3d: d.molecules3d!.map((m) => (m.id === 2 ? methane(2, "Br", 0.3) : m)) }));
    await p.run();
    expect(p.at().ran!.said).toBe("1 compound \u00b7 2 \u00b7 1 to answer");
    expect(p.wait().waiting[0].question.key).not.toBe(asked[0].key);
  });
});

describe("an entry in 3D as a row", () => {
  it("is known by its geometry, not by the molecule on the page it is of", () => {
    const [a, b, c] = setEntries([methane(1, "Br"), methane(7, "Br"), methane(8, "Br", 0.3)], "molecules");
    expect(entryRow(a)).toBe(entryRow(b));
    expect(entryRow(a)).not.toBe(entryRow(c));
  });

  it("is drawn from its broad side, its bonds as long as a drawing's on average", () => {
    // (a zigzag of four carbons in a plane tilted out of the page: seen face on, each bond at its own length)
    const zig = [[0, 0, 0], [1.25, 0.6, 0.6], [2.5, 0, 0], [3.75, 0.6, 0.6]];
    const [e] = setEntries([{ id: 1, atoms: zig.map(([x, y, z]) => ({ el: "C", x, y, z })), bonds: [0, 1, 2].map((a1) => ({ a1, a2: a1 + 1, order: 1 as const })), at: { x: 0, y: 0 } }], "molecules");
    const m = entryDrawn(e);
    const long = m.bonds.map((b) => Math.hypot(m.atoms[b.a - 1].x - m.atoms[b.b - 1].x, m.atoms[b.a - 1].y - m.atoms[b.b - 1].y));
    for (const l of long) expect(l).toBeCloseTo(1.8, 3);
  });
});
