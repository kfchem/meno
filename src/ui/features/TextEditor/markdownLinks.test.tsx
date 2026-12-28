/**
 * A link in a Markdown text read in the column is followed from its
 * right-click menu alone, as a PDF's is (docs/PDF.md, *Markdown*): no click,
 * with a key or without one, follows it. Here: the row its menu offers and
 * the hint over it, what the row does, the row first in the words' menu,
 * and that nothing but that row follows a link.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToString } from "react-dom/server";

vi.mock("@tauri-apps/plugin-opener", () => ({ openUrl: vi.fn(() => Promise.resolve()) }));

import { openUrl } from "@tauri-apps/plugin-opener";
import { appsPdf } from "../../../test/appsPdf";
import { MarkdownReader } from "./markdownReader";
import { followMarkdownLink, headingOf, HEADING_NAMED_MOST, markdownLinkHint, markdownLinkRow } from "./markdownLinks";
import { TextMenu } from "./TextMenuHost";
import type { TextMenuTarget } from "./textMenu";

/** A text of our own, its links to a heading of its, one it does not have, the web, mail, a file and a script. */
const TEXT = [
  "# Aim",
  "",
  "See [the results](#results), [how](#methods-and-materials), [a site]( https://example.com/ ), <someone@example.com>, [notes](notes.md), [x](javascript:alert(1)), [gone](#nowhere), [quoted](#quoted-heading), [listed](#listed-heading) and [long](#a-heading-whose-name-runs-on-past-forty-letters-of-it).",
  "",
  "## Results",
  "",
  "## Methods and *materials*",
  "",
  "> ### Quoted heading",
  "",
  "- ### Listed heading",
  "",
  "## A heading whose name runs on past forty letters of it",
  "",
  "## Résultats",
].join("\n");

const reader = new MarkdownReader(TEXT);
const named = (slug: string) => reader.headingNamed(slug);

describe("a link in a Markdown text, on its right-click menu", () => {
  it("is offered: a web page or a mail opened, its address the tip; a heading of the text's gone to, named; any other, nothing", () => {
    expect(markdownLinkRow(" https://example.com/ ", named)).toEqual({ name: "Open link", tip: "https://example.com/" });
    expect(markdownLinkRow("mailto:someone@example.com", named)).toEqual({ name: "Open link", tip: "mailto:someone@example.com" });
    expect(markdownLinkRow("#results", named)).toEqual({ name: "Go to “Results”" });
    // (named as it reads: its emphasis's marks not shown)
    expect(markdownLinkRow("#methods-and-materials", named)).toEqual({ name: "Go to “Methods and materials”" });
    // (one in a quote, and one in a list's item, as the text goes to them)
    expect(markdownLinkRow("#quoted-heading", named)).toEqual({ name: "Go to “Quoted heading”" });
    expect(markdownLinkRow("#listed-heading", named)).toEqual({ name: "Go to “Listed heading”" });
    // (its name as written in the address, its escapes read: "R%C3%A9sultats" is "Résultats", a capital as the text's own)
    expect(markdownLinkRow("#R%C3%A9sultats", named)).toEqual({ name: "Go to “Résultats”" });
    // (a heading the text does not have, a file, a script, a link to no address: never followed, so no row)
    expect(markdownLinkRow("#nowhere", named)).toBeNull();
    expect(markdownLinkRow("notes.md", named)).toBeNull();
    expect(markdownLinkRow("javascript:alert(1)", named)).toBeNull();
    expect(markdownLinkRow("file:///etc/passwd", named)).toBeNull();
    expect(markdownLinkRow("", named)).toBeNull();
  });

  it("names a long heading cut to 40 letters, the whole name its tip; a heading of no words, as a heading", () => {
    const whole = "A heading whose name runs on past forty letters of it";
    expect(whole.length).toBe(53);
    const row = markdownLinkRow("#a-heading-whose-name-runs-on-past-forty-letters-of-it", named);
    expect(row).toEqual({ name: "Go to “A heading whose name runs on past forty…”", tip: whole });
    expect(HEADING_NAMED_MOST).toBe(40);
    // (a name of exactly 40 letters: whole, no tip)
    const forty = "x".repeat(40);
    expect(markdownLinkRow("#forty", () => forty)).toEqual({ name: `Go to “${forty}”` });
    expect(markdownLinkRow("#", () => "")).toEqual({ name: "Go to heading" });
  });

  it("reads where a link inside the text goes: the name after #, its escapes read - none for a link elsewhere", () => {
    expect(headingOf("#results")).toBe("results");
    expect(headingOf("#r%C3%A9sultats")).toBe("résultats");
    // (an escape that is not one: as written)
    expect(headingOf("#100%")).toBe("100%");
    expect(headingOf("https://example.com/#results")).toBeNull();
  });

  it("says over it that a right-click opens it - no click, with a key or without one - and nothing over one never followed", () => {
    expect(markdownLinkHint(" https://example.com/ ", named)).toBe("Right-click to open https://example.com/");
    expect(markdownLinkHint("#results", named)).toBe("Right-click to go to “Results”");
    expect(markdownLinkHint("#nowhere", named)).toBe("");
    expect(markdownLinkHint("notes.md", named)).toBe("");
  });
});

describe("a Markdown text's link row chosen", () => {
  beforeEach(() => (appsPdf(), void vi.mocked(openUrl).mockClear()));

  it("goes to the heading, the text moving there; opens the web's and mail's by the system; follows nothing else", () => {
    const goToHeading = vi.fn(() => true);
    followMarkdownLink("#results", { goToHeading });
    followMarkdownLink("#R%C3%A9sultats", { goToHeading });
    expect(goToHeading.mock.calls).toEqual([["results"], ["Résultats"]]);
    expect(openUrl).not.toHaveBeenCalled();
    followMarkdownLink(" https://example.com/ ", { goToHeading });
    followMarkdownLink("mailto:someone@example.com", { goToHeading });
    expect(vi.mocked(openUrl).mock.calls).toEqual([["https://example.com/"], ["mailto:someone@example.com"]]);
    followMarkdownLink("notes.md", { goToHeading });
    followMarkdownLink("javascript:alert(1)", { goToHeading });
    followMarkdownLink("file:///etc/passwd", { goToHeading });
    expect(openUrl).toHaveBeenCalledTimes(2);
    expect(goToHeading).toHaveBeenCalledTimes(2);
  });
});

describe("the words' menu on a link in a Markdown text", () => {
  const read = (more: Partial<TextMenuTarget> = {}): TextMenuTarget => ({ selected: () => "", hasText: () => true, selectAll: () => {}, ...more });
  const shown = (target: TextMenuTarget) => {
    const html = renderToString(<TextMenu x={10} y={10} target={target} />);
    return { html, rows: [...html.matchAll(/role="menuitem"[^>]*>(?:<span>)?([^<]+)/g)].map((m) => m[1]) };
  };

  it("has the link's row first, a rule under it, the address its tip; none elsewhere", () => {
    const run = vi.fn();
    const web = shown(read({ link: { name: "Open link", tip: "https://example.com/", run } }));
    expect(web.rows).toEqual(["Open link", "Cut", "Copy", "Paste", "Select All"]);
    expect(web.html).toMatch(/<button role="menuitem"[^>]*data-tip="https:\/\/example.com\/"[^>]*>Open link<\/button><div[^>]*role="separator"[^>]*><\/div><button role="menuitem"[^>]*><span>Cut<\/span>/);
    const inside = shown(read({ link: { name: "Go to “Results”", run } }));
    expect(inside.rows[0]).toBe("Go to “Results”");
    expect(inside.html).not.toMatch(/data-tip=[^>]*>Go to/);
    // (off a link: the words' menu as it was, no rule over Cut)
    const off = shown(read());
    expect(off.rows).toEqual(["Cut", "Copy", "Paste", "Select All"]);
    expect(off.html).not.toContain('role="separator"');
    expect(run).not.toHaveBeenCalled();
  });
});

describe("a Markdown text's link followed", () => {
  const dir = join(process.cwd(), "src/ui/features/TextEditor");
  const body = readFileSync(join(dir, "MarkdownBody.tsx"), "utf8");

  it("from its right-click menu alone: the row the menu is given there is the one caller", () => {
    const calls = [...body.matchAll(/followMarkdownLink\(/g)].map((m) => m.index!);
    expect(calls).toHaveLength(1);
    const menu = body.indexOf("onContextMenu={");
    expect(menu).toBeGreaterThan(-1);
    expect(calls[0]).toBeGreaterThan(menu);
    expect(body.indexOf("useTextMenu.getState().open(", menu)).toBeLessThan(calls[0]);
    // (nor opened by the body itself, past the row)
    expect(body).not.toMatch(/openUrl|goToHeading/);
  });

  it("never at a press: no link is looked for under one, and the pointer over a link is never the hand", () => {
    const press = body.slice(body.indexOf("const onMouseDown"), body.indexOf("const onMouseMove"));
    expect(press.length).toBeGreaterThan(0);
    expect(press.replace(/\/\/.*$/gm, "")).not.toMatch(/link/i);
    expect(body).not.toMatch(/cursor\s*=[^;\n]*"pointer"/);
    expect(body).not.toMatch(/"pointer"/);
  });
});
