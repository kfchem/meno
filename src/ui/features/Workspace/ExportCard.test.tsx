import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { WRITERS } from "../../../lib/io/writers";
import ExportCard from "./ExportCard";

// Vitest runs in Node, with no page to mount on: the card as the server's
// renderer writes it, as it first shows.
const card = (from: string, said: (id: string) => readonly string[]) =>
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
  it("has no such place where there is nothing to say", () => {
    expect(card("sdf", (id) => (id === "pdb" ? ["said of a PDB file"] : []))).not.toContain('role="note"');
  });
});
