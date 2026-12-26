/** Every kind of thing a page holds is on a slide's PDF and in the presenter's picture of it, or said not to be (docs/PRESENTING.md, *Slides as a PDF*; ./notDrawn). */
import { readFileSync } from "node:fs";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { styleOf } from "../../../../lib/chem/style";
import { readTable, type Table } from "../../../../lib/table";
import { createWorkspaceDocument, type WorkspaceDocument } from "../document";
import { drawingSvg } from "../fileActions";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { EditorState, WorkflowSet } from "../store/types";
import { addStep, addStepFrom, addTableSet } from "../workflow/model";
import { notDrawnOn, ON_A_SLIDE, type PageKind } from "./notDrawn";
import { frameContents, printPage, type PageDeps } from "./printPage";
import { sceneAt, scenePicture } from "./talkPictures";

const SLIDE = { x: 0, y: 0, w: 48, h: 27 };
const TABLE: Table = readTable("name,shift\na,7.26\nb,2.05\n");

/** A page with a slide on it and `has`; the slide's page as the PDF has it, and what is said of it. */
function page(has: (d: WorkspaceDocument) => WorkspaceDocument) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.getState().addSlide(SLIDE);
  doc.edit("page", has);
  const st = store.getState();
  const style = styleOf(st.docStyle);
  const deps: PageDeps = {
    // (molecules in 3D by their atoms: a test has no WebGL)
    drawing: async (part) => [{ level: 0, svg: drawingSvg({ ...part, molecules3d: undefined }, st, style) + (part.molecules3d ?? []).map((m) => `<!-- ${m.atoms.length} atoms in 3D -->`).join("") }],
    allowed: async (sha) => (sha.startsWith("n") ? "no" : "full"),
    pdfPage: async () => new Uint8Array(1),
    picture: async (p) => (p.sha256.startsWith("n") ? null : { bytes: new Uint8Array(1), media: "image/png" }),
    hold: () => "held",
  };
  return { st, style, deps, said: notDrawnOn(st, SLIDE), drawn: async () => (await printPage(frameContents(st, SLIDE, style), SLIDE, deps)).svg };
}

const set = (s: Partial<WorkflowSet>): WorkflowSet => ({ id: 90, x0: -8, y0: -6, x1: 8, y1: 6, ...s });
const axis = { name: "shift", unit: "none" as const };
/** One thing of each kind, on the slide. */
const ONE: Record<PageKind, (d: WorkspaceDocument) => WorkspaceDocument> = {
  model: (d) => ({ ...d, model: { atoms: [{ id: 1, el: "O", x: 0, y: 0, r: 0.3 }], bonds: [] } }) as never,
  arrows: (d) => ({ ...d, arrows: [{ id: 1, x: 0, y: 0, angle: 0, length: 5 }] }),
  pluses: (d) => ({ ...d, pluses: [{ id: 1, x: 0, y: 0 }] }),
  captions: (d) => ({ ...d, captions: [{ id: 1, x: 0, y: 0, text: "\u2603" }] }),
  relations: (d) => ({ ...d, relations: [{ id: 1, kind: "orbital", ends: [], at: { x: 0, y: 0 }, shape: { form: "p" } }] }) as never,
  molecules3d: (d) => ({ ...d, molecules3d: [{ id: 1, atoms: [{ el: "O", x: 0, y: 0, z: 0 }], bonds: [], at: { x: 0, y: 0 } }] }),
  pictures: (d) => ({ ...d, pictures: [{ id: 1, name: "p", sha256: "a".repeat(64), media: "image/png", px: [1, 1], x: 0, y: 0, w: 4, h: 4 }] }),
  pdfs: (d) => ({ ...d, pdfs: [{ id: 1, name: "a.pdf", sha256: "a".repeat(64), pages: [[200, 300]], page: 0, x: 0, y: 0 }] }) as never,
  shapes: (d) => ({ ...d, shapes: [{ id: 1, kind: "rect", x0: -2, y0: -2, x1: 2, y1: 2 }] }),
  inks: (d) => ({ ...d, inks: [{ id: 1, pen: "pen", width: 1, strokes: [{ points: [0, 0, 0.5, 2, 1, 0.5, 3, 0, 0.5] }] }] }) as never,
  cycles: (d) => ({ ...d, cycles: [{ id: 1, x: 0, y: 0, r: 5, arrows: [{ from: 0, to: 2 }] }] }) as never,
  structureMaps: (d) => d,
  slides: (d) => d,
  textsLost: (d) => d,
  expanded: (d) => ({ ...d, expanded: [1] }),
  texts: (d) => ({ ...d, texts: [{ id: 5, name: "a.md", text: "words", at: { x: -4, y: 4 } }] }),
  conversations: (d) => ({ ...d, conversations: [{ id: 1, x0: -10, y0: -10, x1: 20, y1: 10, turns: [] }] }) as never,
  sets: (d) => addTableSet(d, { x: 0, y: 5 }, TABLE),
  steps: (d) => addStep(d, "conformers", 0, 5),
  wires: (d) => addStepFrom({ ...d, sets: [set({ x0: -80, x1: -60, table: TABLE })] }, "conformers", { set: 90 }, 60, 0),
};
const SAID: Partial<Record<PageKind, string>> = { texts: "a text", conversations: "a conversation", sets: "a table", steps: "a workflow", wires: "a wire" };

describe("what lies on a slide", () => {
  it("is answered for by its kind, every kind of thing the document holds", () => {
    const text = readFileSync(new URL("../document.ts", import.meta.url), "utf8");
    const source = ts.createSourceFile("document.ts", text, ts.ScriptTarget.Latest, true);
    const type = source.statements.find((s): s is ts.TypeAliasDeclaration => ts.isTypeAliasDeclaration(s) && s.name.text === "WorkspaceDocument")!.type as ts.TypeLiteralNode;
    // (its lists - "Thing[]", "readonly Thing[]" - and the drawing)
    const kinds = type.members.filter(ts.isPropertySignature).filter((m) => /\[\]$|^Model$|Array</.test(m.type!.getText())).map((m) => m.name.getText());
    expect(kinds.length).toBeGreaterThan(15);
    expect(Object.keys(ON_A_SLIDE).sort()).toEqual(kinds.sort());
  });

  it("is drawn on its page, or named: each kind by itself", async () => {
    const empty = await page((d) => d).drawn();
    expect(page((d) => d).said).toEqual([]);
    for (const [kind, one] of Object.entries(ONE) as [PageKind, (typeof ONE)[PageKind]][]) {
      const { said, drawn } = page(one);
      const answer = ON_A_SLIDE[kind];
      expect([kind, said, (await drawn()) !== empty]).toEqual([kind, SAID[kind] ? [SAID[kind]] : [], answer === "drawn"]);
      expect([kind, typeof answer === "function"]).toEqual([kind, !!SAID[kind]]);
    }
  });

  it("in a set's frame is called what it is, and not at all where the set's members lie on the page", () => {
    const of = (s: Partial<WorkflowSet>, d2: (d: WorkspaceDocument) => WorkspaceDocument = (d) => d) => page((d) => d2({ ...d, sets: [set(s)] })).said;
    expect(of({ chart: { kind: "points", x: axis, y: axis, points: [], left: [] } })).toEqual(["a chart"]);
    expect(of({ chart: { kind: "diagram" } as never })).toEqual(["an energy diagram"]);
    expect(of({ number: { value: 3, unit: "none" } as never })).toEqual(["a number"]);
    const molecule = { atoms: [{ el: "O", x: 0, y: 0, z: 0 }], bonds: [] };
    expect(of({ members: [], collection: [molecule] })).toEqual(["a set"]);
    expect(of({ members: [{ molecule: 1 }] as never }, ONE.molecules3d)).toEqual([]);
    expect(of({}, ONE.model)).toEqual([]);
    expect(of({})).toEqual(["a set"]);
    // (beside the slide, or two on it; one partly on it is on it)
    expect(of({ table: TABLE, x0: 30, x1: 50 })).toEqual([]);
    expect(of({ table: TABLE, x0: 20, x1: 50 })).toEqual(["a table"]);
    expect(page((d) => ({ ...d, sets: [set({ table: TABLE }), set({ id: 91, table: TABLE })] })).said).toEqual(["2 tables"]);
  });

  it("of a workflow is one, its wires with it; a wire is named where it alone passes, and not beside the slide", () => {
    expect(page((d) => addStepFrom({ ...d, sets: [set({ x0: -80, x1: -60, table: TABLE })] }, "conformers", { set: 90 }, 0, 0)).said).toEqual(["a workflow"]);
    expect(page((d) => addStepFrom({ ...d, sets: [set({ x0: -80, x1: -60, y0: 60, y1: 70, table: TABLE })] }, "conformers", { set: 90 }, 60, 65)).said).toEqual([]);
    // (the frame of what a step is to give, not run yet: the workflow's)
    expect(page((d) => ({ ...addStep(d, "conformers", 60, 5), sets: [set({ made: { step: 1, exit: "out" }, members: [] })] })).said).toEqual(["a workflow"]);
  });

  it("is said by the presenter's picture too: a table, a picture that cannot be had, a PDF that may not be printed", async () => {
    const { st, style, deps } = page((d) => {
      const has = ONE.pdfs(ONE.pictures(addTableSet(d, { x: 0, y: 5 }, TABLE)));
      const none = "n".repeat(64);
      return { ...has, pictures: has.pictures!.map((p) => ({ ...p, sha256: none })), pdfs: has.pdfs!.map((p) => ({ ...p, sha256: none })) };
    });
    const { lacks } = await scenePicture(st as EditorState, sceneAt(st, { at: 0 })!, style, deps);
    expect(lacks).toEqual(["a table", "a picture", "a.pdf"]);
  });
});
