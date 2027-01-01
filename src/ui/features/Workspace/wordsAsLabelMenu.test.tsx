/**
 * *Make atom label* on the menu of words on the page (docs/EDITOR-2D.md, *Text*; chem/wordsAsLabel): one row, last of the words'
 * own group after the alignment, a rule above it only where it begins that group; grey where the words read as no label, why in
 * its tip - named from round the row, as a disabled button is not sent the pointer in every engine; not there for other words.
 */
import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import PartMenu, { type MenuTarget } from "./PartMenu";

const none = () => {};
const words: MenuTarget = { kind: "caption", id: 1, selection: "none", at: { x: 0, y: 0 }, x: 10, y: 10, within: { width: 800, height: 600 } };

/** The words' menu with `extra`: what it lists under its icons, in order, each with a rule above it or not, and the whole of it. */
function menu(extra: Partial<Parameters<typeof PartMenu>[0]>) {
  const html = renderToString(
    <PartMenu
      target={words}
      onDelete={none}
      onCleanUp={none}
      onMake3d={none}
      onTurnOver={none}
      onCharge={none}
      onRadical={none}
      radical={false}
      onArrowStyle={none}
      onEditText={none}
      onRunStep={none}
      onStepOptions={none}
      onSaveAbbreviation={none}
      onSaveTemplate={none}
      clipboard={{ onCut: none, onCopy: none, onCopySmiles: none, onPaste: none, onSelectAll: none }}
      onClose={none}
      captionAlign={{ now: "center", set: none }}
      {...extra}
    />,
  );
  // (its alignment first, one row of choices: utils/menuChoices `alignChoice`)
  const listed = [...html.matchAll(/(<div role="separator"[^>]*><\/div>)?<button[^>]*><span>([^<]+)<\/span>/g)].map((m) => `${m[1] ? "| " : ""}${m[2]}`);
  return { listed, html };
}

describe("Make atom label, on the words' menu", () => {
  it("offered: one row, after the words' other rows of their group, a rule above it only where it begins the group", () => {
    expect(menu({ asLabel: { run: none } }).listed).toEqual(["Align", "| Make atom label"]);
    expect(menu({ asLabel: { run: none }, onFreeText: none, onFitWords: none }).listed).toEqual(["Align", "| Free from its structure", "As wide as its words", "Make atom label"]);
    expect(menu({ asLabel: { run: none }, onShowSource: none }).listed).toEqual(["Align", "| Show in the PDF", "Make atom label"]);
    expect(menu({ asLabel: { run: none } }).html).not.toMatch(/<button[^>]*disabled=""[^>]*><span>Make atom label/);
  });

  it("Draw as structure after it, in the same group; not there for words with nothing to read", () => {
    expect(menu({ asLabel: { run: none }, onDrawWords: none }).listed).toEqual(["Align", "| Make atom label", "Draw as structure"]);
    expect(menu({ asLabel: { run: none } }).listed).not.toContain("Draw as structure");
  });

  it("words that read as no label: the row grey, why in its tip, named from round it; other words: no row", () => {
    const why = '"cat." is not an element, a group or a formula Meno reads.';
    const { html, listed } = menu({ asLabel: { why } });
    expect(listed).toEqual(["Align", "| Make atom label"]);
    expect(html).toMatch(/<div[^>]*data-tip="&quot;cat\.&quot; is not an element, a group or a formula Meno reads\."[^>]*>(<div role="separator"[^>]*><\/div>)?<button(?![^>]*data-tip)(?=[^>]*disabled="")[^>]*disabled:pointer-events-none[^>]*><span>Make atom label/);
    expect(menu({}).listed).toEqual(["Align"]);
  });
});
