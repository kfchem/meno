import { afterEach, describe, expect, it, vi } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { pdfBounds } from "../../../../lib/pdf/layout";
import { addMolecule3d, createWorkspaceDocument, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { DEFAULT_STYLE_CHOICE, MENO, styleOf } from "../../../../lib/chem/style";
import { ARROW_PAST_WORDS, wordsSet } from "../../../../lib/chem/captions";
import { arrowLines, headLines } from "../../../../lib/chem/arrowBranches";
import { labelSetOf } from "../../../../lib/chem/layout2d";
import { editorLayoutOptions } from "../layoutOptions";
import { arrowsAsLaid, wordsAsLaid } from "../utils/arrowWords";
import { cleanUp } from "../chem/cleanUp";
import { smilesDrawing } from "../chem/fromSmiles";
import { forgetIndex, indexPdf, labelsRead } from "../utils/compoundIndex";
import type { Frame } from "../workflow/entries";
import { CARD_H, CARD_W } from "../workflow/look";
import { CARD } from "../pageGl/conversationCard";
import { pagePx } from "../pageGl/units";
import { sheetMiddle } from "../utils/textSheets";
import { readRef } from "../../../../lib/chem/reference";
import { inScope, nameRead, NOT_A_THING, SEEN_KINDS, type Scope, type SeenKind } from "./scope";
import { ATOMS_MOST, callTool, COMPOUNDS_MOST, LIST_MOST, NO_SUCH, TEXT_MOST, type ToolCall } from "./tools";

const WATER = {
  atoms: [
    { el: "O", x: 0, y: 0, z: 0 },
    { el: "H", x: 0, y: 0.76, z: 0.59 },
    { el: "H", x: 0, y: -0.76, z: 0.59 },
  ],
  bonds: [
    { a1: 0, a2: 1, order: 1 },
    { a1: 0, a2: 2, order: 1 },
  ],
};

/** A frame given the card's room at its right: the frame as it was is what the conversation sees. */
const withCard = (f: Frame): Frame => ({ ...f, x1: f.x1 + pagePx(CARD.w) + pagePx(CARD.pad) });

/** A frame about a point, `r` each way, its card to the right of it. */
const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));
/** How far an arrow drawn out for `text` over it reaches either way of its middle, with nothing beside it. */
const outFor = (text: string) => wordsSet({ text, x: 0, y: 0 }, opts, labelSetOf(opts)).halfW + ARROW_PAST_WORDS * opts.fontPx;
const twoPlaces = (v: number) => Math.round(v * 100) / 100;
const about = (p: { x: number; y: number }, r = 0.5): Frame => withCard({ x0: p.x - r, y0: p.y - r, x1: p.x + r, y1: p.y + r });

/** What a name that is no text is answered. */
const NO_TEXT = 'That is not a name Meno gives. Name a thing as list names it: {"id": "structure:12"}';

/** What a name that is written as no name is answered: the person's sentence, then for the model the reference's own reason and a call that works. */
const notAName = (bad: string) => {
  const { problem } = readRef(bad) as { problem: string };
  return `That is not a name Meno gives. ${problem.charAt(0).toUpperCase()}${problem.slice(1)}: {"id": "structure:12"}`;
};

/**
 * A page of each kind of thing, each well apart: methanol drawn at the
 * left, a water in 3D and a text sheet beside it, and a step's log - a
 * text with no sheet; further right a picture, a PDF, an arrow with its
 * words, words alone, a plus, a set and a step's card; and far to the
 * right, a benzene drawn.
 */
function page() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  doc.edit("draw", (d) => ({
    ...d,
    model: {
      atoms: [
        { id: 1, el: "C", x: 0, y: 0, r: 0.3 },
        { id: 2, el: "O", x: 1.5, y: 0, r: 0.3 },
        ...[0, 1, 2, 3, 4, 5].map((k) => ({ id: 10 + k, el: "C", x: 400 + Math.cos((k * Math.PI) / 3), y: Math.sin((k * Math.PI) / 3), r: 0.3 })),
      ],
      bonds: [
        { id: 3, a: 1, b: 2, order: 1 as const },
        ...[0, 1, 2, 3, 4, 5].map((k) => ({ id: 20 + k, a: 10 + k, b: 10 + ((k + 1) % 6), order: (k % 2 ? 1 : 2) as 1 | 2 })),
      ],
    },
    nextId: 30,
  }));
  doc.edit("water", (d) =>
    addMolecule3d(d, {
      ...WATER,
      at: { x: 4, y: 0 },
      energies: [-76.4],
      calc: { readers: ["meno"], program: "Wavecalc", method: "B3LYP", basis: "def2-SVP", solvation: "none", charge: 0, multiplicity: 1 },
    } as Parameters<typeof addMolecule3d>[1]),
  );
  doc.edit(
    "things",
    (d) =>
      ({
        ...d,
        texts: [
          { id: 1, name: "notes.txt", text: "Protect the alcohol first.", at: { x: 6, y: 2 } },
          // (a step's log: no sheet - and one that had a place once, still none of the page's)
          { id: 2, name: "Optimise 1.log", text: "a whole log", of: { step: 99 } },
          { id: 3, name: "Energy 2.log", text: "another log", at: { x: 6, y: 2 }, of: { step: 98 } },
        ],
        nextTextId: 4,
        pictures: [{ id: 1, name: "scheme.png", sha256: "a".repeat(64), media: "image/png", px: [10, 10], x: 50, y: 0, w: 2, h: 2 }],
        pdfs: [{ id: 1, name: "paper.pdf", sha256: "b".repeat(64), pages: [[612, 792]], x: 100, y: 0, page: 0 }],
        arrows: [
          { id: 1, x: 150, y: 0, angle: 0, length: 3 },
          { id: 2, x: 160, y: 0, angle: 0, length: 3 },
        ],
        captions: [
          { id: 1, x: 150, y: 1, text: "NaH, THF", arrow: 1 },
          { id: 2, x: 160, y: 1, text: "the other arrow's", arrow: 2 },
          { id: 3, x: 170, y: 0, text: "Scheme 1" },
        ],
        pluses: [{ id: 1, x: 180, y: 0 }],
        sets: [{ id: 50, x0: 200, y0: -10, x1: 260, y1: 10, name: "Conformers" }],
        nextWorkflowId: 60,
      }) as WorkspaceDocument,
  );
  const step = store.getState().addStep("energy-window", "meno", 300, 0);
  // (where the step's card ended up - placed clear of others)
  const card = doc.getState().steps!.find((s) => s.id === step)!;
  const scope: Scope = { frame: withCard({ x0: -2, y0: -5, x1: 20, y1: 5 }) };
  return { doc, store, step, card, scope, call: (c: ToolCall, s: Scope = scope) => callTool(doc.getState(), s, c) };
}

type Things = { things: { id: string; line: string }[]; more?: number };
const listOf = (a: ReturnType<typeof callTool>) => (a as { ok: true; value: Things }).value;

describe("what a conversation sees: what lies inside its frame", () => {
  it("lists what lies inside, by kind - nothing outside it, and never a text with no sheet of its own", () => {
    const { call } = page();
    const { things, more } = listOf(call({ tool: "list" }));
    expect(more).toBeUndefined();
    expect(things.map((t) => t.id)).toEqual(["structure:1", "molecule:1", "text:1"]);
    expect(things[0].line).toBe("a structure drawn: CO");
    expect(things[1].line).toBe("a molecule in 3D: H2O · B3LYP/def2-SVP · gas phase");
    expect(things[2].line).toBe("a text: notes.txt");
  });

  it("takes each kind in where its middle is inside the frame, and leaves it out where it is not - never by a corner", () => {
    const { doc, card } = page();
    const d = doc.getState();
    const pdf = pdfBounds(d.pdfs![0]);
    const set = d.sets![0];
    const stepMiddle = { x: card.x + CARD_W / 2, y: card.y - CARD_H / 2 };
    const cases: { kind: SeenKind; id: number; middle: { x: number; y: number }; corner?: { x: number; y: number } }[] = [
      { kind: "structure", id: 1, middle: { x: 0.75, y: 0 } },
      { kind: "molecule", id: 1, middle: { x: 4, y: 0 } },
      { kind: "picture", id: 1, middle: { x: 50, y: 0 } },
      { kind: "text", id: 1, middle: sheetMiddle({ x: 6, y: 2 }, "Protect the alcohol first.", false), corner: { x: 6, y: 2 } },
      { kind: "pdf", id: 1, middle: { x: (pdf.x0 + pdf.x1) / 2, y: (pdf.y0 + pdf.y1) / 2 }, corner: { x: pdf.x0, y: pdf.y1 } },
      { kind: "arrow", id: 1, middle: { x: 150, y: 0 } },
      { kind: "caption", id: 3, middle: { x: 170, y: 0 } },
      { kind: "plus", id: 1, middle: { x: 180, y: 0 } },
      { kind: "set", id: 50, middle: { x: 230, y: 0 }, corner: { x: set.x0, y: set.y1 } },
      // (a step by its card's middle: its top left, where it is kept, outside a frame about the middle - and the other way)
      { kind: "step", id: card.id, middle: stepMiddle, corner: { x: card.x, y: card.y } },
    ];
    for (const c of cases) {
      expect(inScope(d, { frame: about(c.middle) })[c.kind], `${c.kind} by its middle`).toEqual([c.id]);
      expect(inScope(d, { frame: about({ x: c.middle.x, y: c.middle.y + 30 }) })[c.kind], `${c.kind} away`).toEqual([]);
      if (c.corner) expect(inScope(d, { frame: about(c.corner, 0.2) })[c.kind], `${c.kind} by a corner`).toEqual([]);
    }
    // (a frame about one sees that one alone: the arrow, not its words, nor the other arrow)
    const seen = (f: Frame) => SEEN_KINDS.flatMap((k) => inScope(d, { frame: f })[k].map((id) => `${k}:${id}`));
    expect(seen(about({ x: 150, y: 0 }, 2))).toEqual(["arrow:1"]);
  });

  it("never sees a text with no sheet, nor a caption that goes with an arrow alone, at any scope", () => {
    const { doc, call } = page();
    // (a text with no place on the page and no step it is of: still no sheet)
    doc.edit("placeless", (d) => ({ ...d, texts: [...d.texts!, { id: 4, name: "placeless.txt", text: "no sheet" }], nextTextId: 5 }));
    const d = doc.getState();
    for (const scope of [{ page: true as const }, { frame: about({ x: 6, y: 2 }, 50) }, { frame: about({ x: 0, y: 0 }, 1000) }, { frame: about({ x: 150, y: 1 }, 1) }]) {
      const s = inScope(d, scope);
      expect(s.text).not.toContain(2);
      expect(s.text).not.toContain(3);
      expect(s.text).not.toContain(4);
      expect(listOf(call({ tool: "list" }, scope)).things.map((t) => t.id)).not.toContain("text:4");
      expect(call({ tool: "read", args: { id: "text:4" } }, scope)).toEqual({ ok: false, why: NO_SUCH });
      expect(s.caption).not.toContain(1);
      expect(s.caption).not.toContain(2);
    }
  });

  it("names a molecule in 3D by the name given with its compound, as its set's table does", () => {
    const { doc, call } = page();
    doc.edit("named", (d) => ({ ...d, molecules3d: d.molecules3d!.map((m) => ({ ...m, properties: [{ name: { value: "water, as pasted", unit: "none" as const, status: "computed" as const } }] })) }));
    expect(listOf(call({ tool: "list" })).things.find((t) => t.id === "molecule:1")!.line).toContain("H2O \u00b7 water, as pasted");
    expect(call({ tool: "read", args: { id: "molecule:1" } })).toMatchObject({ ok: true, value: { formula: "H2O", name: "water, as pasted" } });
  });

  it("reads a thing in full - and answers one outside, or one with no sheet, as one that is not there, in the same words", () => {
    const { call, step } = page();
    const water = call({ tool: "read", args: { id: "molecule:1" } });
    expect(water).toMatchObject({ ok: true, value: { formula: "H2O", frames: 1, energies: { values: [-76.4], unit: "hartree" }, calculation: { program: "Wavecalc", level: "B3LYP/def2-SVP · gas phase", charge: 0, multiplicity: 1 } } });
    expect(call({ tool: "read", args: { id: "structure:1" } })).toMatchObject({ ok: true, value: { ref: "structure:1", smiles: "CO", smilesOrder: ["atom:1", "atom:2"], bonds: [{ ref: "bond:3", atoms: ["atom:1", "atom:2"], order: 1 }] } });
    expect(call({ tool: "read", args: { id: "text:1" } })).toMatchObject({ ok: true, value: { name: "notes.txt", text: "Protect the alcohol first." } });
    // (the benzene and the step, outside; the logs, nowhere; a molecule that is not there at all - all alike)
    for (const id of ["structure:10", `step:${step}`, "text:2", "text:3", "molecule:77"]) expect(call({ tool: "read", args: { id } })).toEqual({ ok: false, why: NO_SUCH });
    // (a name it cannot read, or a tool there is none of: said so, its name cut)
    expect(call({ tool: "read", args: { id: "../files" } })).toEqual({ ok: false, why: 'That is not a name Meno gives. "../files" names no kind: a reference is written kind:name, as atom:12 or bond:31: {"id": "structure:12"}' });
    expect(call({ tool: "run", args: { id: `step:${step}` } })).toEqual({ ok: false, why: 'There is no tool called "run"' });
    expect((call({ tool: "x".repeat(500) }) as { why: string }).why.length).toBeLessThan(80);
  });

  it("gives an arrow's form, where it lies and its own words alone, and of a step its options and whether it is done - never its run's line", () => {
    const { doc, call, card } = page();
    // (an arrow with nothing at its tail nor past its point: a plain reaction arrow, its one head at its end; it lies where it is seen, drawn out for its words)
    const reach = outFor("NaH, THF");
    expect(reach).toBeGreaterThan(1.5);
    expect(call({ tool: "read", args: { id: "arrow:1" } }, { frame: about({ x: 150, y: 0 }) })).toEqual({
      ok: true,
      value: { ref: "arrow:1", kind: "reaction arrow", heads: "at the end", tail: { x: twoPlaces(150 - reach), y: 0 }, point: { x: twoPlaces(150 + reach), y: 0 }, words: [{ ref: "caption:1", text: "NaH, THF" }], atTail: [], pastPoint: [] },
    });
    // (a step whose run's line holds a folder's path and a program's words: neither given)
    doc.edit("ran", (d) => ({ ...d, steps: d.steps!.map((s) => (s.id === card.id ? { ...s, options: { window: 3 }, ran: { at: 1, ok: false, said: "Could not start /Users/someone/Library/Application Support/meno/jobs/x1/wavecalc", input: "" } } : s)) }));
    const read = call({ tool: "read", args: { id: `step:${card.id}` } }, { page: true });
    // (where its card lies, its one input with no wire into it, and the sets its two exits give, by the names the page gives them)
    expect(read).toEqual({
      ok: true,
      value: {
        ref: `step:${card.id}`,
        kind: "Energy window",
        by: "meno",
        options: { window: 3 },
        ran: "failed",
        box: { x0: 300, y0: -2.85, x1: 307.8, y1: 0 },
        inputs: [{ port: "in", name: "In" }],
        exits: [
          { exit: "out", name: "Within 3 kcal/mol", set: "set:61" },
          { exit: "rest", name: "Outside it", set: "set:62" },
        ],
      },
    });
    expect(JSON.stringify(read)).not.toContain("/Users");
    expect(JSON.stringify(listOf(call({ tool: "list" }, { page: true })))).not.toContain("/Users");
  });

  it("says where an arrow with several heads and words over an arrow lie as they are seen: each point as it is drawn out, words by the middle of their lines", () => {
    const { doc, call } = page();
    const text = "Pd(PPh3)4, K2CO3, dioxane, 100 °C";
    const words = (id: number) => (call({ tool: "read", args: { id: `caption:${id}` } }, { page: true }) as { value: { x: number; y: number } }).value;
    doc.edit("words", (d) => ({ ...d, captions: d.captions!.map((c) => (c.id === 1 ? { ...c, text } : c)) }));
    const laid = wordsAsLaid(doc.getState(), opts).find((c) => c.id === 1)!;
    expect(laid.y).not.toBeCloseTo(1, 1);
    expect(words(1)).toMatchObject({ x: twoPlaces(laid.x), y: twoPlaces(laid.y) });
    expect(words(3)).toMatchObject({ x: 170, y: 0 });
    // (its two heads, words by the lower one's own line)
    const split = { id: 1, x: 150, y: 0, angle: 0, length: 6, branches: [{ leaves: 0.3, corners: [{ along: 0.3, across: -6 }], to: { along: 1, across: -6 } }] };
    const low = headLines(split).map((l) => l.line)[2];
    doc.edit("heads", (d) => ({ ...d, arrows: d.arrows.map((a) => (a.id === 1 ? split : a)), captions: d.captions!.map((c) => (c.id === 1 ? { ...c, text: "HNO3, H2SO4, 0 °C", x: low.x, y: low.y - 1 } : c)) }));
    const drawn = arrowLines(arrowsAsLaid(doc.getState(), opts).find((a) => a.id === 1)!);
    const read = (call({ tool: "read", args: { id: "arrow:1" } }, { page: true }) as { value: { tail: object; branches: { point: { x: number; y: number } }[] } }).value;
    const ends = [drawn.line, ...drawn.branches].map((l) => l[l.length - 1]);
    expect(Math.max(...ends.map((p) => p.x))).toBeGreaterThan(153.1);
    expect(read.branches.map((b) => b.point).sort((p, q) => q.y - p.y)).toEqual(ends.map((p) => ({ x: twoPlaces(p.x), y: twoPlaces(p.y) + 0 })));
    expect(read.tail).toEqual({ x: twoPlaces(drawn.line[0].x), y: twoPlaces(drawn.line[0].y) });
  });

  it("says of a step whose run was stopped that it was, not that it failed - and whose results stand under it, as its card does", () => {
    const { doc, call, card } = page();
    vi.useFakeTimers({ now: new Date(2026, 0, 12, 15, 0) });
    try {
      const at = (h: number, m: number) => new Date(2026, 0, 12, h, m).getTime();
      const before = { at: at(14, 2), ok: true, said: "3 kept", input: "", kind: "energy-window" };
      const own = doc.getState().sets!.filter((b) => b.made?.step === card.id);
      /** What list and read say of the step, its last run as `ran`; its first exit's set holding a structure, or nothing. */
      const saidOf = (ran: object, holding: boolean, frame?: Parameters<typeof call>[1]) => {
        doc.edit("ran", (d) => ({
          ...d,
          steps: d.steps!.map((s) => (s.id === card.id ? { ...s, ran: { at: at(14, 40), ok: false, said: "Stopped after 0:31", input: "", kind: "energy-window", ...ran }, runs: [before] } : s)) as never,
          sets: d.sets!.map((b) => (b.id === own[0].id ? { ...b, members: holding ? [{ structure: [1] }] : [] } : b)) as never,
        }));
        const read = call({ tool: "read", args: { id: `step:${card.id}` } }, frame ?? { page: true }) as { value: { ran: string; results?: string } };
        const line = listOf(call({ tool: "list" }, frame ?? { page: true })).things.find((t) => t.id === `step:${card.id}`)!.line;
        return [read.value.ran, read.value.results, line.split(" · ").slice(2).join(" · ")];
      };
      const stopped = { stopped: true, nothing: true };
      expect(saidOf(stopped, true)).toEqual(["stopped", "results from 14:02", "stopped · results from 14:02"]);
      // (nothing under it, or what it gave itself before it was stopped)
      expect(saidOf(stopped, false)).toEqual(["stopped", undefined, "stopped"]);
      expect(saidOf({ stopped: true }, true)).toEqual(["stopped", undefined, "stopped"]);
      expect(saidOf({ nothing: true }, true)).toEqual(["failed", "results from 14:02", "failed · results from 14:02"]);
      expect(saidOf({ ok: true, said: "3 kept" }, true)).toEqual(["done", undefined, "done"]);
      // (the sets of its exits outside the frame: nothing said of what they hold)
      expect(saidOf(stopped, true, { frame: about({ x: 303.9, y: -1.4 }, 4) })).toEqual(["stopped", undefined, "stopped"]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("gives a set's rows in scope alone, by name - never those its frame reaches past the conversation's", () => {
    const { doc, call } = page();
    // (two of each kind in the set: one in its middle, under the conversation's small frame, one at its far edge)
    doc.edit("in the set", (d) => {
      const drawn = { ...d.model, atoms: [...d.model.atoms, { id: 40, el: "C", x: 230.5, y: 1, r: 0.3 }, { id: 41, el: "O", x: 231.5, y: 1, r: 0.3 }, { id: 42, el: "C", x: 250, y: -6, r: 0.3 }, { id: 43, el: "N", x: 251, y: -6, r: 0.3 }], bonds: [...d.model.bonds, { id: 44, a: 40, b: 41, order: 1 as const }, { id: 45, a: 42, b: 43, order: 1 as const }] };
      const pictures = [...d.pictures!, { ...d.pictures![0], id: 2, x: 229, y: -1 }, { ...d.pictures![0], id: 3, x: 255, y: 6 }];
      return addMolecule3d(addMolecule3d({ ...d, model: drawn, nextId: 50, pictures }, { ...WATER, at: { x: 230, y: 0 } }), { ...WATER, at: { x: 258, y: 8 } });
    });
    const small: Scope = { frame: about({ x: 230, y: 0 }, 2) };
    const [near, far] = doc.getState().molecules3d!.slice(-2).map((m) => m.id);
    expect(call({ tool: "read", args: { id: "set:50" } }, small)).toEqual({ ok: true, value: { ref: "set:50", name: "Conformers", rows: ["structure:40", `molecule:${near}`, "picture:2"], frame: { x0: 200, y0: -10, x1: 260, y1: 10 } } });
    expect(call({ tool: "read", args: { id: "set:50" } }, { page: true })).toEqual({
      ok: true,
      // (in the set's order: by kind, each from the top of the page down)
      value: { ref: "set:50", name: "Conformers", rows: ["structure:40", "structure:42", `molecule:${far}`, `molecule:${near}`, "picture:3", "picture:2"], frame: { x0: 200, y0: -10, x1: 260, y1: 10 } },
    });
  });

  it("works out the frame anew at each call: moved in, a thing is seen; moved out, it is not - the frame moved alone leaves the page as it was", () => {
    const { doc, store, call, step, scope } = page();
    // (the step's card moved in, as a drag moves it)
    expect(call({ tool: "read", args: { id: `step:${step}` } })).toEqual({ ok: false, why: NO_SUCH });
    store.getState().moveStep(step, 5, 0);
    expect(call({ tool: "read", args: { id: `step:${step}` } })).toMatchObject({ ok: true, value: { kind: "Energy window", by: "meno" } });
    // (the frame moved over the benzene: the benzene seen, methanol not - and nothing on the page moved)
    const before = doc.getState();
    const over: Scope = { frame: withCard({ x0: 395, y0: -5, x1: 405, y1: 5 }) };
    expect(call({ tool: "read", args: { id: "structure:10" } }, over)).toMatchObject({ ok: true, value: { smiles: expect.stringMatching(/^C1=CC=CC=C1$|^c1ccccc1$/) } });
    expect(call({ tool: "read", args: { id: "structure:1" } }, over)).toEqual({ ok: false, why: NO_SUCH });
    expect(doc.getState()).toBe(before);
    expect(scope).toEqual({ frame: withCard({ x0: -2, y0: -5, x1: 20, y1: 5 }) });
  });

  it("sees the whole page where it was made a conversation of the whole page - still never a text with no sheet", () => {
    const { call } = page();
    const all = listOf(call({ tool: "list" }, { page: true })).things.map((t) => t.id);
    expect(all).toEqual(expect.arrayContaining(["structure:1", "structure:10", "molecule:1", "text:1", "picture:1", "pdf:1", "arrow:1", "arrow:2", "caption:3", "plus:1", "set:50"]));
    expect(all.some((id) => id.startsWith("step:"))).toBe(true);
    for (const never of ["text:2", "text:3", "caption:1", "caption:2"]) expect(all).not.toContain(never);
  });

  it("cuts a long text, a long list and a large molecule, saying so", () => {
    const { doc, call } = page();
    doc.edit("long", (d: WorkspaceDocument) => ({ ...d, texts: d.texts!.map((t) => (t.id === 1 ? { ...t, text: "x".repeat(TEXT_MOST + 5) } : t)) }));
    // (read where it lies whole in scope: a sheet so long reaches far past the frame, its middle with it)
    expect(call({ tool: "read", args: { id: "text:1" } }, { page: true })).toMatchObject({ ok: true, value: { cut: `the first ${TEXT_MOST} of ${TEXT_MOST + 5} characters` } });
    const before = listOf(call({ tool: "list" }, { page: true })).things.length;
    // (the page's one plus given way to more than a list gives)
    doc.edit("many", (d: WorkspaceDocument) => ({ ...d, pluses: Array.from({ length: LIST_MOST + 7 }, (_, k) => ({ id: 1000 + k, x: 1000 + k, y: 0 })) }));
    const { things, more } = listOf(call({ tool: "list" }, { page: true }));
    expect(things).toHaveLength(LIST_MOST);
    expect(more).toBe(before - 1 + LIST_MOST + 7 - LIST_MOST);
    doc.edit("big", (d) => addMolecule3d(d, { atoms: Array.from({ length: ATOMS_MOST + 1 }, (_, k) => ({ el: "C", x: k, y: 0, z: 0 })), bonds: [], at: { x: 4, y: 3 } }));
    const all3d = doc.getState().molecules3d!;
    const big = all3d[all3d.length - 1].id;
    expect(call({ tool: "read", args: { id: `molecule:${big}` } })).toMatchObject({ ok: true, value: { atoms: `${ATOMS_MOST + 1} atoms, more than are given (${ATOMS_MOST})` } });
  });

  it("names things as references do, and reads a name as a reference: why it names nothing, in the reference's words for the model", () => {
    expect(nameRead("molecule:3")).toEqual({ kind: "molecule", id: 3 });
    expect(nameRead("structure:7")).toEqual({ kind: "structure", id: 7 });
    for (const bad of ["molecule:", "molecule:-1", "molecule:1.5", "molecule:01", "Molecule:1", "molecule:1 "]) expect(nameRead(bad)).toEqual({ why: notAName(bad) });
    // (a part of a drawing, not a thing; a kind the page has none of - said as any thing not there)
    for (const part of ["atom:3", "atom:3/h", "bond:7", "ring:1-2-3", `pdf:${"b".repeat(64)}/1/0,0,10,10`]) expect(nameRead(part)).toEqual({ why: NOT_A_THING });
    for (const none of [3, null, undefined]) expect(nameRead(none)).toEqual({ why: NO_TEXT });
    expect(nameRead("file:1")).toBeNull();
    const { doc, scope } = page();
    expect(inScope(doc.getState(), scope).structure).toEqual([1]);
  });
});

/**
 * (R,E)-pent-3-en-2-ol drawn, bonds 1.8 long, y up: C2 (atom 1) with its O (3) above it wedged toward the viewer (bond 8), narrow at
 * C2, its methyl (2) lower left and C3 (4) lower right - (R); C3=C4 (bond 10) drawn trans - (E). Its methyl first among the page's atoms.
 */
function pentenol() {
  const c = L * Math.cos(Math.PI / 6);
  const doc = createWorkspaceDocument();
  doc.reset({
    ...doc.getState(),
    model: {
      atoms: [
        { id: 2, el: "C", x: -c, y: -L / 2, r: 0.3 },
        { id: 1, el: "C", x: 0, y: 0, r: 0.3 },
        { id: 3, el: "O", x: 0, y: L, r: 0.3 },
        { id: 4, el: "C", x: c, y: -L / 2, r: 0.3 },
        { id: 5, el: "C", x: 2 * c, y: 0, r: 0.3 },
        { id: 6, el: "C", x: 3 * c, y: -L / 2, r: 0.3 },
      ],
      bonds: [
        { id: 7, a: 1, b: 2, order: 1 },
        { id: 8, a: 1, b: 3, order: 1, stereo: "up", narrow: 1 },
        { id: 9, a: 1, b: 4, order: 1 },
        { id: 10, a: 4, b: 5, order: 2 },
        { id: 11, a: 5, b: 6, order: 1 },
      ],
    },
    nextId: 12,
  });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const frame: Scope = { frame: withCard({ x0: -5, y0: -5, x1: 10, y1: 5 }) };
  return { doc, store, read: (id: unknown, scope: Scope = frame) => callTool(doc.getState(), scope, { tool: "read", args: { id } }) };
}

type Read = { atoms: { ref: string; rs?: string; label?: string; stereoGroup?: string }[]; bonds: { ref: string; atoms: string[]; ez?: string; narrow?: string }[]; smilesOrder: string[] };
/** What a read says that its names must keep meaning: the centre's R or S, the double bond's atoms and E or Z, the wedge's narrow end, the labels, the SMILES's order. */
const meaning = (a: ReturnType<typeof callTool>) => {
  const v = (a as { ok: true; value: Read }).value;
  return {
    rs: v.atoms.flatMap((x) => (x.rs ? [`${x.ref} ${x.rs}`] : [])),
    ez: v.bonds.flatMap((b) => (b.ez ? [`${b.ref} ${b.atoms.join("=")} ${b.ez}`] : [])),
    narrow: v.bonds.flatMap((b) => b.narrow ?? []),
    labels: v.atoms.flatMap((x) => (x.label ? [`${x.ref} ${x.label}`] : [])),
    order: v.smilesOrder,
  };
};

describe("a structure read: what is drawn and how Meno reads it, each part by its lasting name", () => {
  afterEach(() => forgetIndex("b".repeat(64)));

  it("gives a repeat unit in brackets with its atoms and count: no SMILES and why for a letter, the whole chain's for a number, each atom mapped once", () => {
    const { store, read } = pentenol();
    type Unit = { smiles: string; noSmiles?: string; mappedSmiles: string; repeatUnits?: { atoms: string[]; count: string }[] };
    const said = () => (read("structure:1") as unknown as { value: Unit }).value;
    const plain = said();
    expect([plain.noSmiles, plain.repeatUnits]).toEqual([undefined, undefined]);
    const unit = store.getState().bracketUnit([4, 5])!;
    expect(said()).toMatchObject({ smiles: "", noSmiles: "how many times its repeat unit comes is not stated", repeatUnits: [{ atoms: ["atom:4", "atom:5"], count: "n" }], mappedSmiles: plain.mappedSmiles });
    store.getState().updateUnit(unit, { count: "2" });
    expect(said()).toMatchObject({ smiles: "C[C@@H](O)/C=C/C=C/C", repeatUnits: [{ atoms: ["atom:4", "atom:5"], count: "2" }], mappedSmiles: plain.mappedSmiles });
    expect(said().noSmiles).toBeUndefined();
  });

  it("gives R at the wedge's centre, E at the double bond, the wedge's narrow end, and the SMILES with its atoms in the order written", () => {
    const { read } = pentenol();
    // (named by any of its atoms: answered by its own name, its lowest atom's)
    expect(read("structure:5")).toEqual({
      ok: true,
      value: {
        ref: "structure:1",
        smiles: "C[C@@H](O)/C=C/C",
        mappedSmiles: "[CH3:2][C@@H:1]([OH:3])/[CH:4]=[CH:5]/[CH3:6]",
        smilesOrder: ["atom:2", "atom:1", "atom:3", "atom:4", "atom:5", "atom:6"],
        atoms: [
          { ref: "atom:2", el: "C", x: -1.56, y: -0.9, h: 3 },
          { ref: "atom:1", el: "C", x: 0, y: 0, h: 1, rs: "R" },
          { ref: "atom:3", el: "O", x: 0, y: 1.8, label: "OH", h: 1, hInLabel: "atom:3/h" },
          { ref: "atom:4", el: "C", x: 1.56, y: -0.9, h: 1 },
          { ref: "atom:5", el: "C", x: 3.12, y: 0, h: 1 },
          { ref: "atom:6", el: "C", x: 4.68, y: -0.9, h: 3 },
        ],
        bonds: [
          { ref: "bond:7", atoms: ["atom:1", "atom:2"], order: 1 },
          { ref: "bond:8", atoms: ["atom:1", "atom:3"], order: 1, drawn: "wedge", narrow: "atom:1" },
          { ref: "bond:9", atoms: ["atom:1", "atom:4"], order: 1 },
          { ref: "bond:10", atoms: ["atom:4", "atom:5"], order: 2, ez: "E" },
          { ref: "bond:11", atoms: ["atom:5", "atom:6"], order: 1 },
        ],
      },
    });
  });

  it("says how the groups at a metal of six stand, in its menu's line, and at no other atom", async () => {
    const said = async (plain: boolean) => {
      const m = await smilesDrawing("[Co@OH1+3]123456.[NH2]1CC[NH2]2.[NH2]3CC[NH2]4.[NH2]5CC[NH2]6", MENO);
      // (as put down, one hand by its wedges; and with them taken off, neither)
      const model = plain ? { atoms: m.atoms.map(({ config: _c, ...x }) => x), bonds: m.bonds.map(({ config: _c, narrow: _n, ...x }) => ({ ...x, stereo: "none" as const })) } : { atoms: m.atoms, bonds: m.bonds };
      const doc = createWorkspaceDocument();
      doc.reset({ ...doc.getState(), model, nextId: 1000 });
      const { x, y } = model.atoms[0];
      const { value } = callTool(doc.getState(), { frame: about({ x, y }, 40) }, { tool: "read", args: { id: `structure:${model.atoms[0].id}` } }) as unknown as { value: { smiles: string; atoms: { arrangement?: string }[] } };
      return [value.smiles.match(/^\[[^\]]*\]/)![0], value.atoms.map((x) => x.arrangement).filter(Boolean)];
    };
    expect(await said(false)).toEqual(["[Co@OH27+3]", ["Octahedron"]]);
    expect(await said(true)).toEqual(["[Co+3]", ["Octahedron; mirror image not stated"]]);
  });

  it("says what the SMILES does not write, by name: a centre drawn in an AND group", () => {
    const { doc, read } = pentenol();
    doc.edit("and", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (a.id === 1 ? { ...a, stereoGroup: { kind: "and" as const, n: 1 } } : a)) } }));
    const { value } = read("structure:1") as { ok: true; value: Read & { smiles: string; notInSmiles?: string[] } };
    expect([value.smiles, value.atoms.find((a) => a.ref === "atom:1"), value.notInSmiles]).toEqual(["CC(O)/C=C/C", expect.objectContaining({ rs: "R", stereoGroup: "and1" }), ["atom:1"]]);
    // (and the list of what the frame holds, its SMILES alone, says that there is some)
    const { things } = listOf(callTool(doc.getState(), { frame: about({ x: 0, y: 0 }, 20) }, { tool: "list" }));
    expect(things.map((t) => t.line)).toEqual(["a structure drawn: CC(O)/C=C/C · stereo drawn, not written here"]);
  });

  it("keeps each name on the same atom and bond after a move, a Clean-up and an undo", async () => {
    const { doc, store, read } = pentenol();
    const meant = { rs: ["atom:1 R"], ez: ["bond:10 atom:4=atom:5 E"], narrow: ["atom:1"], labels: ["atom:3 OH"], order: ["atom:2", "atom:1", "atom:3", "atom:4", "atom:5", "atom:6"] };
    expect(meaning(read("structure:1"))).toEqual(meant);
    store.getState().moveAtoms(doc.getState().model.atoms.map((a) => ({ id: a.id, x: a.x + 1, y: a.y + 0.5 })), "drag-1");
    const moved = read("structure:1");
    const placed = (a: ReturnType<typeof callTool>) => (a as { ok: true; value: { atoms: { ref: string; x: number; y: number }[] } }).value.atoms.slice(0, 2).map((x) => `${x.ref} ${x.x},${x.y}`);
    expect(placed(moved)).toEqual(["atom:2 -0.56,-0.4", "atom:1 1,0.5"]);
    expect(meaning(moved)).toEqual(meant);
    // (Clean-up lays it out anew - its wedge may go to another bond of the centre - and every name still means what it meant)
    await cleanUp(store);
    expect(meaning(read("structure:1"))).toEqual(meant);
    expect(meaning(read("structure:6"))).toEqual(meant);
    doc.undo();
    expect(read("structure:1")).toEqual(moved);
  });

  it("answers a name outside the frame as one not there, and refuses a name that names nothing with the reference's reason", () => {
    const { read } = pentenol();
    const elsewhere: Scope = { frame: withCard({ x0: 100, y0: -5, x1: 110, y1: 5 }) };
    for (const id of ["structure:1", "structure:6"]) expect(read(id, elsewhere)).toEqual({ ok: false, why: NO_SUCH });
    // (an atom on no structure: the same words)
    expect(read("structure:99")).toEqual({ ok: false, why: NO_SUCH });
    for (const bad of ["structure:x", "structure:", "structure 1", "", "Structure:1"]) expect(read(bad)).toEqual({ ok: false, why: notAName(bad) });
    expect(read("atom:1")).toEqual({ ok: false, why: NOT_A_THING });
    expect(read(7)).toEqual({ ok: false, why: NO_TEXT });
  });

  it("gives a PDF's compounds as Meno holds them, each by number with regions of its page by name - and how much of the PDF they are from", async () => {
    const { call } = page();
    const sha = "b".repeat(64);
    const pdf = () => call({ tool: "read", args: { id: "pdf:1" } }, { page: true });
    expect(pdf()).toEqual({ ok: true, value: { ref: "pdf:1", name: "paper.pdf", pages: 1, compounds: [], compoundsFrom: "the figures analyzed so far" } });
    // (its one page gone through: a figure numbering two structures, the second with its caption's line)
    const figure: [number, number, number, number] = [72, 100.25, 300, 400];
    const labels = [
      { label: "12", key: "0:0", box: [80, 380, 90, 390] as [number, number, number, number] },
      { label: "13", key: "0:1", box: [200, 380, 210, 390] as [number, number, number, number], caption: [150, 380, 290.04, 396] as [number, number, number, number] },
    ];
    await indexPdf(sha, 1, async () => [{ figure, labels }], (go) => go(), (go) => go());
    expect(pdf()).toEqual({
      ok: true,
      value: {
        ref: "pdf:1",
        name: "paper.pdf",
        pages: 1,
        compounds: [
          { number: "12", figure: `pdf:${sha}/1/72,100.3,300,400`, caption: `pdf:${sha}/1/80,380,90,390` },
          { number: "13", figure: `pdf:${sha}/1/72,100.3,300,400`, caption: `pdf:${sha}/1/150,380,290,396` },
        ],
        compoundsFrom: "the whole PDF",
      },
    });
    // (each region a reference as it reads back)
    for (const c of (pdf() as { ok: true; value: { compounds: { figure: string }[] } }).value.compounds) expect(readRef(c.figure)).toMatchObject({ ref: { pdf: sha, page: 0 } });
    // (more than a read gives: cut, and how many more said)
    labelsRead(sha, 0, [0, 500, 100, 550], Array.from({ length: COMPOUNDS_MOST }, (_, k) => ({ label: `${100 + k}`, key: `1:${k}`, box: [0, 500, 10, 510] as [number, number, number, number] })));
    const many = pdf() as { ok: true; value: { compounds: unknown[]; moreCompounds?: number } };
    expect([many.value.compounds.length, many.value.moreCompounds]).toEqual([COMPOUNDS_MOST, 2]);
  });
});

describe("a scripted test model", () => {
  it("plays its calls in turn on the page as it is, each answered within its frame", () => {
    const { call } = page();
    // (what a test model's script says to call, and what each answer is checked against)
    const script: { call: ToolCall; ok: boolean }[] = [
      { call: { tool: "list" }, ok: true },
      { call: { tool: "read", args: { id: "molecule:1" } }, ok: true },
      { call: { tool: "read", args: { id: "structure:10" } }, ok: false },
    ];
    expect(script.map((s) => call(s.call).ok)).toEqual(script.map((s) => s.ok));
  });
});
