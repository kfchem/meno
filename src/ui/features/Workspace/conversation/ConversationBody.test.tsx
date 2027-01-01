/**
 * A call's line in the column (conversation/ConversationBody; docs/CONVERSATIONS.md, *Seven tools, one table of commands*): made, what
 * it did and what came of it; refused, that it was not done and why, in the attention colour - never what it would have done. Vitest
 * runs in Node, with no page to mount on: the column as the server's renderer writes it.
 */
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToString } from "react-dom/server";
import { createWorkspaceDocument } from "../document";
import { EditorProvider, madeStoreOf } from "../store";
import ConversationBody, { Reply } from "./ConversationBody";
import { setUnsent, unsentOf } from "./unsent";
import type { Conversation, Said } from "./types";

// (every fold open: what is below its line is written too)
vi.mock("./Fold", () => ({
  default: ({ head, children }: { head: ReactNode; children: ReactNode }) => (
    <div>
      {head}
      {children}
    </div>
  ),
}));

const said: Said[] = [
  { by: "person", text: "Charge the phenyl, then put a plus", at: 1 },
  { by: "model", text: "", calls: [{ tool: "change", args: { command: "set", id: "atom:1", charge: 1 } }, { tool: "put", args: { what: "plus" } }], at: 2 },
  { by: "tool", tool: "change", ok: false, answer: 'Ph is a group: its H\'s and charge are written in its label. Write the label anew: {"command": "set", "id": "atom:1", "label": "..."}', at: 3 },
  { by: "tool", tool: "put", ok: true, answer: { id: "plus:4" }, at: 4 },
];

const conversation: Conversation = { id: 1, x0: 0, y0: 0, x1: 100, y1: 50, rights: { read: true, propose: true }, said, sent: [] };

const column = (c = conversation) =>
  renderToString(
    <EditorProvider tabId="body-tab" document={createWorkspaceDocument()}>
      <ConversationBody conversation={c} />
    </EditorProvider>,
  );

describe("a call's line in the column", () => {
  it("says a refused call was not done, and why, in the attention colour - never what it would have done; a call made, what it did", () => {
    const html = column();
    expect(html).toMatch(/<span class="text-accel-accent">Not done: Ph is a group: its H&#x27;s and charge are written in its label<\/span>/);
    expect(html).not.toContain("Gave an atom a charge of +1");
    expect(html).toMatch(/<span class="">Put down a &quot;\+&quot; · Done<\/span>|<span>Put down a &quot;\+&quot; · Done<\/span>/);
  });
});

describe("the column of a conversation of the whole page", () => {
  const looked: Said[] = [
    { by: "model", text: "", calls: [{ tool: "list" }, { tool: "look" }, { tool: "read", args: { id: "set:3" } }], at: 1 },
    { by: "tool", tool: "list", ok: true, answer: { things: [{ id: "structure:1" }, { id: "set:3" }] }, at: 2 },
    { by: "tool", tool: "look", ok: true, answer: { shows: ["structure:1"] }, at: 3 },
    { by: "tool", tool: "read", ok: true, answer: { ref: "set:3", rows: ["structure:1"] }, at: 4 },
  ];
  const words = (c: Conversation) => column(c).replace(/<!-- -->/g, "").replace(/<[^>]*>/g, "\n");

  it("says the page wherever a frame's says its frame", () => {
    const [framed, whole] = [words({ ...conversation, said: looked }), words({ ...conversation, said: looked, wholePage: true })];
    const said = [
      ["Listed what lies in the frame · 2 things in the frame", "Listed what lies on the page · 2 things on the page"],
      ["Looked at the frame · Done", "Looked at the page · Done"],
      ["Read a set in the frame · Done", "Read a set on the page · Done"],
      ["In the frame: one structure", "On the page: one structure"],
      ["A thing moved out of the frame is not sent again, but what went is gone.", "A thing taken off the page is not sent again, but what went is gone."],
    ];
    for (const [ofFrame, ofPage] of said) {
      expect(framed).toContain(ofFrame);
      expect(whole).toContain(ofPage);
    }
    expect(whole).not.toMatch(/\bframe/);
    // (and with nothing said yet)
    expect(words({ ...conversation, said: [], wholePage: true })).not.toMatch(/\bframe/);
  });
});

describe("a reply in the column", () => {
  const written = (text: string) => column({ ...conversation, said: [{ by: "model", text, at: 1 }] });

  it("sets a file's lines in the face whose letters are all as wide, their spaces kept, without the backticks that held them - and its prose as ever", () => {
    const rows = "C   0.000   1.234\n  H  10.000  -1.234\n";
    const block = `<div class="overflow-x-auto whitespace-pre font-mono text-xs leading-5">${rows}</div>`;
    for (const t of [`Here it is:\n\n\`\`\`\n${rows}\`\`\`\nThat is all.`, `Here it is:\n\n${rows}That is all.`]) {
      const html = written(t);
      expect(html).toContain(`<span>Here it is:\n\n</span>${block}<span>That is all.</span>`);
      expect(html).not.toContain("```");
    }
    // (a line that holds more backticks after its three is words in code, and what follows it is prose)
    expect(written("```CCO``` is ethanol.\nIt is polar.")).toContain('<span><span class="font-mono text-xs">CCO</span> is ethanol.\nIt is polar.</span></div>');
    expect(written("One line.  And another.\nA third.")).toMatch(/<div class="[^"]*whitespace-pre-wrap[^"]*"><span>One line\. {2}And another\.\nA third\.<\/span><\/div>/);
  });

  it("sets words in code in their face, their backticks not shown, as the card does; one alone is a letter like any", () => {
    const written = (text: string) => renderToString(<Reply text={text} />).replace(/^<div[^>]*>|<\/div>$/g, "");
    expect(written("Read `CCO` as ethanol, ``C`` as methane.")).toBe('<span>Read <span class="font-mono text-xs">CCO</span> as ethanol, <span class="font-mono text-xs">C</span> as methane.</span>');
    expect(written("A ` alone.\nOne `a\nb` over two lines.")).toBe("<span>A ` alone.\nOne `a\nb` over two lines.</span>");
    // (a line whose columns matter is as it was written)
    expect(written("`a`  1\n`b`  2")).toContain("`a`  1\n`b`  2");
  });

  it("sets a table's row, as it comes, as a row from its first letters", () => {
    const table = (coming: boolean) => renderToString(<Reply text={"| A  | 10 |\n| B"} coming={coming} />);
    expect(table(true)).toContain('<div class="overflow-x-auto whitespace-pre font-mono text-xs leading-5">| A  | 10 |\n| B</div>');
    expect(table(false)).not.toContain("font-mono");
  });
});

describe("the column's box", () => {
  it("has the words typed in it and not sent, kept by the page's store: there again as the column comes back, and asked about as the page closes", () => {
    const doc = createWorkspaceDocument();
    const html = () =>
      renderToString(
        <EditorProvider tabId="body-tab" document={doc}>
          <ConversationBody conversation={conversation} />
        </EditorProvider>,
      );
    expect(html()).toMatch(/<textarea[^>]*><\/textarea>/);
    const store = madeStoreOf(doc)!;
    setUnsent(store, 1, "column", "Which is the ylide?");
    setUnsent(store, 1, "card", "another");
    expect(html()).toMatch(/<textarea[^>]*>Which is the ylide\?<\/textarea>/);
    expect(unsentOf(store, [conversation])).toEqual(["another", "Which is the ylide?"]);
    expect(unsentOf(store, [])).toEqual([]);
  });
});
