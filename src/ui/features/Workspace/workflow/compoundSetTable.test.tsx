import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToString } from "react-dom/server";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, EditorProvider, storeOf } from "../store";
import { regionText, type CompoundRow } from "../utils/compoundSet";
import { compoundSetAdded, compoundsFilled } from "../utils/compoundSetPage";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import CompoundSetTableBody from "./CompoundSetTableBody";
import { findSet } from "./flow";

// The table of a PDF's compounds, as the server's renderer draws it (Vitest
// runs in Node, with no page to mount on): what its head says and offers.
// What its buttons send on is utils/compoundsSent.test.ts's.

const SHA = "c".repeat(64);
const row = (smiles: string, page: number, label: string): CompoundRow => ({ key: label, model: drawnFromSmiles(smiles), sources: [{ at: regionText(SHA, page, [10, 20, 60, 70]), label }] });

function tableOf(rows: readonly CompoundRow[]) {
  const doc = createWorkspaceDocument();
  const id = doc.getState().nextWorkflowId ?? 1;
  doc.edit("compounds as a set", (d) => compoundsFilled(compoundSetAdded(d, { x: 0, y: 0 }, { name: "schemes.pdf", sha256: SHA }), id, rows));
  // (its store made once it holds them: the server's renderer draws a store as it started)
  connectStoreToDocument(storeOf(doc), doc);
  screen();
  const html = renderToString(
    <EditorProvider tabId="t" document={doc}>
      <CompoundSetTableBody set={findSet(doc.getState(), id)!} />
    </EditorProvider>,
  );
  // (its head's: the rows' own come after)
  const buttons = [...html.matchAll(/<button([^>]*)>([^<]*)<\/button>/g)].map((m) => [m[2], !/ disabled=""/.test(m[1])]).slice(0, 3);
  return { html: html.replace(/<!-- -->/g, ""), buttons };
}

// (a number's picture is as sharp as the screen it is on)
const screen = () => vi.stubGlobal("window", { devicePixelRatio: 1 });
afterEach(() => vi.unstubAllGlobals());

describe("the table of a PDF's compounds", () => {
  it("offers its rows on: nothing chosen, all of them as a file or as text, none to put on the page", () => {
    const { html, buttons } = tableOf([row("CCO", 1, "1"), row("CCN", 2, "2")]);
    expect(html).toContain("2 compounds<");
    expect(buttons).toEqual([["Put on the page", false], ["Export all…", true], ["Copy all", true]]);
  });

  it("offers nothing on where it holds nothing", () => {
    expect(tableOf([]).buttons).toEqual([["Put on the page", false], ["Export all…", false], ["Copy all", false]]);
  });
});
