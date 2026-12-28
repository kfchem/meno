/**
 * Footnotes of a Markdown text (docs/PDF.md, *Markdown*): a small raised
 * number that leads to its note and back, from its right-click menu, as
 * every link in the column is followed.
 */
import { describe, expect, it } from "vitest";
import { BACK, NOTE, readMarkdown, type Block, type Run } from "../../../lib/text/markdown";
import { layOut, type Measure } from "./markdownLayout";
import { MarkdownReader } from "./markdownReader";
import { followMarkdownLink, markdownLinkHint, markdownLinkRow } from "./markdownLinks";

/** A text of our own: two notes referred to out of the order they are written, one nobody refers to, one reference with no note. */
const TEXT = [
  "# Workup[^w]",
  "",
  "Quenched cold[^cold], then washed[^w] and dried[^none].",
  "",
  "[^w]: Twice with brine.",
  "[^cold]: In an ice bath,",
  "for ten minutes[^w].",
  "",
  "    And stirred.",
  "[^spare]: Nobody refers to this.",
  "",
  "After the notes.",
].join("\n");

const words = (runs: Run[]) => runs.map((r) => r.text).join("");
const said = (b: Block) => (b.kind === "paragraph" || b.kind === "heading" ? words(b.runs) : b.kind);
const notesOf = (md: string) => {
  const b = readMarkdown(md).blocks.find((x) => x.kind === "notes");
  return b?.kind === "notes" ? b.notes.map((n) => [n.n, n.cited, n.blocks.map(said)]) : [];
};
const measure: Measure = (text, font) => Array.from(text).length * font.px * 0.5;

describe("footnotes read", () => {
  it("are numbered as they are first referred to, one nobody refers to after them, all at the text's foot", () => {
    const blocks = readMarkdown(TEXT).blocks;
    expect(blocks.map(said)).toEqual(["Workup1", "Quenched cold2, then washed1 and dried[^none].", "After the notes.", "notes"]);
    expect(notesOf(TEXT)).toEqual([
      [1, true, ["Twice with brine."]],
      [2, true, ["In an ice bath, for ten minutes1.", "And stirred."]],
      [3, false, ["Nobody refers to this."]],
    ]);
  });

  it("leave a heading's name as it was, and a reference with no note as typed", () => {
    const first = readMarkdown(TEXT).blocks[0];
    expect(first.kind === "heading" && first.slug).toBe("workup");
    expect(readMarkdown("A[^1] b.").blocks.map(said)).toEqual(["A[^1] b."]);
    // (a link's words are a link's, though they begin with ^)
    const link = readMarkdown("[^a](https://example.com)\n\n[^a]: x").blocks[0];
    expect(link.kind === "paragraph" && link.runs[0].style.link).toBe("https://example.com");
  });

  it("are found by their names in any case, inside a list and a quote, one beside another", () => {
    const md = "- a[^A][^b]\n\n> [^a]: one\n\n[^B]: two";
    expect(notesOf(md)).toEqual([
      [1, true, ["one"]],
      [2, true, ["two"]],
    ]);
  });
});

describe("a footnote drawn and followed", () => {
  const laid = layOut(readMarkdown(TEXT).blocks, 400, measure);
  const pieces = laid.rows.flatMap((r) => r.pieces.map((p) => ({ ...p, row: r })));

  it("is a small raised number in a link's colour", () => {
    const mark = pieces.find((p) => p.link === NOTE + "cold")!;
    const word = pieces.find((p) => p.text === "Quenched cold")!;
    expect(mark.text).toBe("2");
    expect(mark.font.px).toBe(10.75);
    expect(mark.lift).toBe(5);
    expect(mark.y).toBe(word.y);
    expect(mark.colour).not.toBe(word.colour);
  });

  it("goes to its note, and its note's arrow back to where it is first referred to", () => {
    const mark = pieces.find((p) => p.link === NOTE + "cold")!;
    expect(laid.anchors.get(BACK + "cold")).toBe(mark.row.y);
    const noteRow = laid.rows.find((r) => r.pieces.some((p) => p.text === "2."))!;
    expect(laid.anchors.get(NOTE + "cold")).toBe(noteRow.y);
    // (the arrow after its last words; none after one nobody refers to)
    const arrows = pieces.filter((p) => p.link?.startsWith(BACK));
    expect(arrows.map((p) => p.link)).toEqual([BACK + "w", BACK + "cold"]);
    expect(arrows[1].row.pieces.map((p) => p.text)).toContain("And stirred.");
    // (neither a number nor the arrow is among the words copied)
    expect(laid.plain).not.toContain("\u21a9");
  });

  it("is followed there and back in the column, by the row its right-click menu offers", () => {
    const long = `Seen[^s].\n\n${"More words.\n\n".repeat(40)}[^s]: The note.\n\n${"Below.\n\n".repeat(3)}`;
    const reader = new MarkdownReader(long);
    reader.setView(400, 120);
    const mark = reader.layout.rows.flatMap((r) => r.pieces.map((p) => ({ p, r }))).find(({ p }) => p.link === NOTE + "s")!;
    const href = reader.linkAt(mark.p.x + 1, mark.r.y + mark.p.y - mark.p.lift! - 3)!;
    expect(href).toBe(NOTE + "s");
    expect(markdownLinkRow(href, () => null)).toEqual({ name: "Go to note" });
    expect(markdownLinkHint(href, () => null)).toBe("Right-click to go to note");
    followMarkdownLink(href, reader);
    const note = reader.layout.anchors.get(href)!;
    expect(reader.scrollTop).toBe(Math.min(note - 8, reader.mostTop));
    expect(reader.scrollTop).toBeGreaterThan(500);
    const arrow = reader.layout.rows.flatMap((r) => r.pieces.map((p) => ({ p, r }))).find(({ p }) => p.link === BACK + "s")!;
    const back = reader.linkAt(arrow.p.x + 1, arrow.r.y + arrow.p.y - 3 - reader.scrollTop)!;
    expect(markdownLinkRow(back, () => null)).toEqual({ name: "Back to the text" });
    followMarkdownLink(back, reader);
    expect(reader.scrollTop).toBe(Math.max(0, mark.r.y - 8));
  });
});
