import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { addCaption, createWorkspaceDocument } from "./document";
import { ChoicesOpen } from "./MenuChoice";
import { EditorProvider } from "./store";
import WordsFont from "./WordsFont";

// Vitest runs in Node, with no page to mount on: the rows as the server's
// renderer writes them, as the menu first shows them - or with one open.

const none = () => {};

/** The rows for words set as `set` says, the labels at 10 points in Arial - the row named `open` open. */
function rows(set: { size?: number; lines?: number; font?: string }, open: string | null = null): string {
  const doc = createWorkspaceDocument();
  doc.reset(addCaption(doc.getState(), { x: 0, y: 0, text: "Three\nlines\nhere", ...set }));
  return renderToString(
    <EditorProvider tabId="words-font" document={doc}>
      <ChoicesOpen value={{ open, setOpen: none }}>
        <WordsFont id={1} label={10} drawing="Arial" onSize={none} onLines={none} onFont={none} />
      </ChoicesOpen>
    </EditorProvider>,
  );
}

/** Each row: its name, and what it says the words have. */
const said = (html: string) => [...html.matchAll(/aria-label="([^"]*)" data-choice="([^"]*)"/g)].map((m) => [m[2], m[1].slice(m[2].length + 2)]);

describe("a text box's size, line spacing and typeface, in its menu", () => {
  it("are three rows, each saying what the words have: their own size and spacing, or the labels' size and single spacing", () => {
    expect(said(rows({ size: 14, lines: 1.5 }))).toEqual([
      ["Size", "14 pt"],
      ["Line spacing", "1.5"],
      ["Typeface", "Arial"],
    ]);
    expect(said(rows({}))).toEqual([
      ["Size", "10 pt"],
      ["Line spacing", "1"],
      ["Typeface", "Arial"],
    ]);
    // (an odd size typed, and a typeface of their own: said as they are)
    expect(said(rows({ size: 11, font: "IBM Plex Sans" }))).toEqual([
      ["Size", "11 pt"],
      ["Line spacing", "1"],
      ["Typeface", "IBM Plex Sans"],
    ]);
  });

  it("open, offer their choices and a size or spacing typed - the field holding the words' own - or a typeface found by name", () => {
    const size = rows({ size: 11 }, "Size");
    expect([...size.matchAll(/role="menuitemradio"[^>]*><span[^>]*>([^<]+)<\/span>/g)].map((m) => m[1])).toEqual(["8 pt", "10 pt", "12 pt", "14 pt", "18 pt", "24 pt"]);
    expect(size).toMatch(/aria-label="Other size in points"[^>]*value="11"/);
    const spacing = rows({ lines: 1.15 }, "Line spacing");
    expect(spacing).toMatch(/aria-checked="true"[^>]*><span[^>]*>1.15<\/span>/);
    expect(spacing).toMatch(/aria-label="Other line spacing"[^>]*value="1.15"/);
    const face = rows({}, "Typeface");
    expect(face).toMatch(/aria-checked="true"[^>]*><span[^>]*style="font-family:&#x27;Arial&#x27;">Arial<\/span>/);
    expect(face).toContain('aria-label="Find a typeface"');
  });
});
