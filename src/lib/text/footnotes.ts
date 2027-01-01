/**
 * Footnotes of a Markdown text (docs/PDF.md, *Markdown*): neither CommonMark
 * nor GFM 0.29 sets them out, so read as they are widely written - a note
 * as `[^name]: its words`, its further lines and paragraphs indented by four
 * columns, and `[^name]` where it is referred to. An extension of Lezer's
 * Markdown parser.
 */
import type { MarkdownConfig } from "@lezer/markdown";

/** A note's first line, from its `[`: its name. */
const DEFINITION = /^\[\^([^\]\s]+)\]:[ \t]*/;
/** A reference, from its `[` - not where it is a link's words (`[^a](…)`, `[^a][label]`). */
const REFERENCE = /^\[\^[^\]\s]+\](?!\(|\[(?!\^))/;

export const Footnotes: MarkdownConfig = {
  defineNodes: [
    {
      name: "FootnoteDefinition",
      block: true,
      composite: (_cx, line) => {
        // (it goes on over blank lines, and lines indented)
        if (line.next < 0) return true;
        if (line.indent < line.baseIndent + 4) return false;
        line.moveBaseColumn(line.baseIndent + 4);
        return true;
      },
    },
    "FootnoteLabel",
    "FootnoteReference",
  ],
  parseBlock: [
    {
      name: "FootnoteDefinition",
      parse(cx, line) {
        const m = DEFINITION.exec(line.text.slice(line.pos));
        if (!m) return false;
        const from = cx.lineStart + line.pos;
        cx.startComposite("FootnoteDefinition", line.pos);
        cx.addElement(cx.elt("FootnoteLabel", from, from + m[1].length + 4));
        line.moveBase(line.pos + m[0].length);
        return null;
      },
      // (the next note begins, though no blank line lies before it)
      endLeaf: (_cx, line) => DEFINITION.test(line.text.slice(line.pos)),
    },
  ],
  parseInline: [
    {
      name: "FootnoteReference",
      before: "Link",
      parse(cx, next, pos) {
        if (next !== 91 /* [ */ || cx.char(pos + 1) !== 94 /* ^ */) return -1;
        const m = REFERENCE.exec(cx.slice(pos, cx.end));
        return m ? cx.addElement(cx.elt("FootnoteReference", pos, pos + m[0].length)) : -1;
      },
    },
  ],
};
