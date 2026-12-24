import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToString } from "react-dom/server";
import { readTable } from "../../../lib/table";
import { connectStoreToDocument, EditorProvider, storeOf } from "./store";
import { createWorkspaceDocument } from "./document";
import type { Molecule3D } from "./store/types";
import { addStep } from "./workflow/model";
import { placeResults, type RunWith } from "./workflow/run";
import TextColumn from "./TextColumn";

// (what a Markdown text is shown as is read of the window alone: none is shown here)
vi.mock("../TextEditor/columnText", async (its) => ({ ...(await its<object>()), useShowsSource: () => false }));

const W: RunWith = { extentOf: () => ({ x0: -2, x1: 2, y0: -2, y1: 2 }), byOf: () => "meno", now: 1 };
const water = { atoms: [{ el: "O", x: 0, y: 0, z: 0 }, { el: "H", x: 0.96, y: 0, z: 0 }, { el: "H", x: -0.24, y: 0.93, z: 0 }], bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 0, a2: 2, order: 1 }], energies: [-76.4] } as unknown as Molecule3D;
const ethane = { atoms: [{ id: 1, el: "C", x: 0, y: 0 }, { id: 2, el: "C", x: 1.5, y: 0 }], bonds: [{ id: 3, a: 1, b: 2, order: 1 }] };

/** The column of a workspace made so, reading the set that made: its table's name, and its columns'. */
function column(make: (store: ReturnType<typeof storeOf>, doc: ReturnType<typeof createWorkspaceDocument>) => number) {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  store.getState().readSetTable(make(store, doc));
  // (the server's renderer reads a store as it began: as it is now, here)
  Object.assign(store.getInitialState(), store.getState());
  const html = renderToString(
    <EditorProvider tabId="t" document={doc}>
      <TextColumn />
    </EditorProvider>,
  );
  return [...html.matchAll(/role="columnheader"[^>]*><button[^>]*>(?:<svg.*?<\/svg>)?<span[^>]*>([^<]*)</g)].map((m) => m[1]);
}

/** The first set a step of `kind` made, given what it ran to. */
const run = (kind: "filter" | "check-structures", results: object) => (_: unknown, doc: ReturnType<typeof createWorkspaceDocument>) => {
  doc.edit("run", (d) => {
    const s = addStep(d, kind, 0, 0);
    return placeResults(s, s.steps![0], results as Parameters<typeof placeResults>[2], W);
  });
  return doc.getState().sets![0].id;
};

describe("a set read as a table in the column", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("is read as what it holds is: a table it holds, its molecules in 3D, its structures drawn", () => {
    vi.stubGlobal("window", { innerWidth: 1500, addEventListener: () => {}, removeEventListener: () => {} });
    expect(column((store) => store.getState().placeTable(readTable("name,energy (kcal/mol)\na,1.5\n"), { x: 0, y: 0 }, "a.csv")!)).toEqual(["#", "name", "energy (kcal/mol)"]);
    expect(column(run("filter", { molecules: [water], rest: [], holds: "molecules" }))).toEqual(["#", "E (Eh)", "From"]);
    expect(column(run("check-structures", { molecules: [], rest: [], holds: "structures", drawn: { made: [ethane], rest: [] } }))).toEqual(["#", "structure", "SMILES (drawing)", "state"]);
  });
});
