import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { WRITERS } from "../../../lib/io/writers";
import type { OptionValues } from "../../../lib/options";
import { exportCardStyle } from "./components/cardBeside";
import type { CardNote } from "./utils/leftOutOfFile";
import ExportCard from "./ExportCard";

// Vitest runs in Node, with no page to mount on: the card as the server's
// renderer writes it, as it first shows.
const card = (from: string, said: (id: string, values: OptionValues) => readonly CardNote[]) =>
  renderToString(<ExportCard writers={Object.values(WRITERS)} from={from} what={{ solid: true, reaction: false, drawn: false }} selected={[1]} known={() => ({})} skeletons={() => 0} bare={() => null} said={said} onExport={() => {}} onCancel={() => {}} />);

describe("the card that asks what a file is written as", () => {
  it("says what the kind of file does not say of what is written, each thing a line of its own in the one place", () => {
    const lines = ["1A8O's chain A is written as chain B.", "TIP3 is written with four letters."];
    const html = card("pdb", (id) => (id === "pdb" ? lines : []));
    const note = html.match(/<div role="note"[^>]*>(.*?)<\/div>/)![1].replace(/&#x27;/g, "'");
    expect([...note.matchAll(/<p>(.*?)<\/p>/g)].map((x) => x[1])).toEqual(lines);
    expect(html.match(/role="note"/g)).toHaveLength(1);
  });
  it("of a writer given a molecule: says the hydrogens it is written with, where they can go on in one way only, and refuses as before where they cannot", () => {
    const writer = { id: "input", name: "Input", extensions: [".inp"], takes: "molecule" as const, options: [], by: "somebody" };
    const html = (count: number) =>
      renderToString(<ExportCard writers={[writer]} what={{ solid: true, reaction: false, drawn: false }} selected={[1]} known={() => ({})} skeletons={() => 1} hydrogensAdded={() => ({ count, ...(count ? { said: "Hydrogens added: C7H8" } : {}) })} bare={() => null} said={() => []} onExport={() => {}} onCancel={() => {}} />);
    const [given, not] = [html(1), html(0)].map((h) => h.match(/<p role="note"[^>]*>(.*?)<\/p>/)![1]);
    expect(given).toBe("Hydrogens added: C7H8");
    expect(not).toMatch(/^This molecule has no hydrogens, or lacks some/);
    expect([html(1), html(0)].map((h) => /disabled=""[^>]*>Export/.test(h))).toEqual([false, true]);
  });
  it("says it of the kind as its options are set: an SD file's records, of the frame shown until every frame is chosen", () => {
    expect(card("sdf", (id, values) => [`${id}: ${values.frames}`])).toContain("<p>sdf: shown</p>");
  });
  it("stands where it is kept in the window and clear of the column, as either changes, its buttons in view", () => {
    const beside = { left: 506, top: 200, maxHeight: 492 };
    const html = (cover?: number, at?: typeof beside) =>
      renderToString(<ExportCard writers={Object.values(WRITERS)} what={{ solid: true, reaction: false, drawn: false }} selected={[1]} known={() => ({})} skeletons={() => 0} bare={() => null} beside={at} cover={cover} onExport={() => {}} onCancel={() => {}} />);
    for (const [cover, at] of [[undefined, beside], [300, beside], [300, undefined]] as const) {
      const style = html(cover, at).match(/role="dialog"[^>]*style="([^"]*)"/)![1];
      const s = exportCardStyle(at, cover ?? 0);
      for (const said of [`width:${s.width}`, `left:${s.left}`, `top:${s.top}`, `max-height:${s.maxHeight}`]) expect(style).toContain(said);
    }
    expect(html()).toMatch(/role="dialog"[^>]*class="absolute [^"]*overflow-y-auto/);
    expect(html()).toMatch(/class="sticky -bottom-3 [^"]*"><button[^>]*>Cancel/);
    // (a button of a table in the column opens it over the column)
    const page = readFileSync(new URL("./Workspace.tsx", import.meta.url), "utf8");
    expect(page).toContain("cover={exporting.overWords ? 0 : cover}");
  });
  it("sets the formulas a sentence begins with as formulas, and no other of its numbers", () => {
    const note = card("sdf", () => [{ named: "C4H8O2", then: " stands apart, 2 of 3." }, "Not in the V2000 file."]);
    expect([...note.slice(note.indexOf('role="note"')).matchAll(/top:[^-][^>]*>([^<]*)</g)].map((m) => m[1])).toEqual(["4", "8", "2"]);
  });
  it("has no such place where there is nothing to say", () => {
    expect(card("sdf", (id) => (id === "pdb" ? ["said of a PDB file"] : []))).not.toContain('role="note"');
  });
});
