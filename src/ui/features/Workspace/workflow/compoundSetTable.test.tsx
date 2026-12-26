import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactElement, ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { readClipboard } from "../../../../lib/clipboard";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, EditorProvider, storeOf } from "../store";
import { regionText, type CompoundRow } from "../utils/compoundSet";
import { compoundSetAdded, compoundsFilled } from "../utils/compoundSetPage";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import CompoundSetTableBody from "./CompoundSetTableBody";
import { findSet } from "./flow";

// The table of a PDF's compounds, as the server's renderer draws it (Vitest
// runs in Node, with no page to mount on): what its head says and offers.
// What its buttons send on is utils/compoundsSent.test.ts's, but for the
// text copied: its button is pressed by calling what it was given to run.

const SHA = "c".repeat(64);
const row = (smiles: string, page: number, label: string): CompoundRow => ({ key: label, model: drawnFromSmiles(smiles), sources: [{ at: regionText(SHA, page, [10, 20, 60, 70]), label }] });

function tableOf(rows: readonly CompoundRow[]) {
  const doc = createWorkspaceDocument();
  const id = doc.getState().nextWorkflowId ?? 1;
  doc.edit("compounds as a set", (d) => compoundsFilled(compoundSetAdded(d, { x: 0, y: 0 }, { name: "schemes.pdf", sha256: SHA }), id, rows));
  // (its store made once it holds them: the server's renderer draws a store as it started)
  connectStoreToDocument(storeOf(doc), doc);
  screen();
  let drawn: ReactNode = null;
  const Table = () => (drawn = CompoundSetTableBody({ set: findSet(doc.getState(), id)! }));
  const html = renderToString(
    <EditorProvider tabId="t" document={doc}>
      <Table />
    </EditorProvider>,
  );
  // (its head's: the rows' own come after)
  const buttons = [...html.matchAll(/<button([^>]*)>([^<]*)<\/button>/g)].map((m) => [m[2], !/ disabled=""/.test(m[1])]).slice(0, 3);
  return { html: html.replace(/<!-- -->/g, ""), buttons, press: (name: string) => (buttonNamed(drawn, name)!.props as { onClick: () => void }).onClick() };
}

/** The button of `name` among what a component drew. */
function buttonNamed(node: ReactNode, name: string): ReactElement<{ children?: ReactNode }> | undefined {
  if (Array.isArray(node)) return node.map((n) => buttonNamed(n as ReactNode, name)).find(Boolean);
  if (!node || typeof node !== "object" || !("props" in node)) return undefined;
  const el = node as ReactElement<{ children?: ReactNode }>;
  return el.type === "button" && el.props.children === name ? el : buttonNamed(el.props.children, name);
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

  it("says of a row whose drawing states stereo its SMILES does not write that it does: in the SMILES's tip and in the text copied", async () => {
    // (penta-2,3-diene drawn in both hands, a methyl on a wedge at an end in an AND group: Meno's SMILES writes neither. Ethanol states nothing)
    const diene = row("CC=C=CC", 1, "1");
    const [, , , c4, c5] = diene.model.atoms;
    const wedged = { ...diene, model: { ...diene.model, atoms: diene.model.atoms.map((a) => (a.id === c4.id ? { ...a, stereoGroup: { kind: "and" as const, n: 1 } } : a)), bonds: diene.model.bonds.map((b) => (b.a === c4.id && b.b === c5.id ? { ...b, stereo: "up" as const, narrow: c4.id } : b)) } };
    const { html, press } = tableOf([wedged, row("CCO", 2, "2")]);
    expect(html).toContain('title="CC=C=CC\nstereo drawn, not written here"');
    expect(html).toContain('title="CCO"');
    press("Copy all");
    await vi.waitFor(async () => expect((await readClipboard(["text"]))?.text).toBe("Number\tSMILES\tstereo in the drawing\tPage\n1\tCC=C=CC\tstereo drawn, not written here\t2\n2\tCCO\t\t3"));
  });

  it("says of rows from two PDFs which PDF each place is in, its name before its pages, and copies them so; of one PDF's, the pages alone", async () => {
    const SI = "d".repeat(64);
    const of = (sha: string, page: number, label: string) => ({ at: regionText(sha, page, [10, 20, 60, 70]), label });
    const both: CompoundRow = { key: "1", model: drawnFromSmiles("CCO"), sources: [of(SHA, 2, "1"), of(SI, 4, "1"), of(SI, 6, "1")] };
    const { html, press } = tableOf([both, row("CC", 0, "2")]);
    // (neither is on the page here: each said so, its places kept apart)
    expect(html.match(/title="a PDF no longer on the page"/g)).toHaveLength(3);
    expect([...html.matchAll(/title="Show it on (p\. \d+ of [^"]*)"/g)].map((m) => m[1])).toEqual(["p. 3", "p. 5", "p. 7", "p. 1"].map((p) => `${p} of a PDF no longer on the page`));
    press("Copy all");
    await vi.waitFor(async () => expect((await readClipboard(["text"]))?.text).toBe(["Number\tSMILES\tPage\tPDF", "1\tCCO\t3; 5, 7\ta PDF no longer on the page; a PDF no longer on the page", "2\tCC\t1\ta PDF no longer on the page"].join("\n")));
    expect(tableOf([row("CC", 0, "2")]).html).toContain('title="Show it on p. 1 of the PDF"');
  });
});
