import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToString } from "react-dom/server";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { STYLE_PRESETS } from "../../../lib/chem/style";
import { DEFAULT_STYLE_3D_CHOICE, style3dOf } from "../../../lib/chem/style3d";
import { useAppSettings } from "../../../lib/settings/appSettings";
import { cardLook } from "../../controls/cardLook";
import { EASE, EASE_LEAVE, eased } from "../../theme/motion";
import ColourSettings from "../SettingsPanel/ColourSettings";
import Style3DEditor from "./Style3DEditor";
import StyleEditor from "./StyleEditor";
import StylePicker3D from "./StylePicker3D";

// A card chosen of several goes over to being chosen, and the last one back, evenly and whole (docs/LOOK.md, *Controls*, *Choice of
// cards*). Vitest runs in Node: what a card's classes say is read, as the server's renderer draws it.

// (one page over another is controls/pageOver.test's: here, what is in one, and by which name)
vi.mock("../../controls/PageOver", () => ({ default: ({ page, children }: { page: string; children: ReactNode }) => <div data-page={page}>{children}</div> }));

const none = () => {};
const was = useAppSettings.getState().colours;
afterEach(() => useAppSettings.setState({ colours: was }));

/** What a class changes of an element, by the property the browser eases. */
const PROPERTY: [RegExp, string][] = [
  [/^border-(?!\d|t$|b$|l$|r$)/, "border-color"],
  [/^bg-/, "background-color"],
  [/^ring-/, "box-shadow"],
  [/^text-(gh|accel)-/, "color"],
];
const plain = (classes: string) => classes.split(/\s+/).filter((c) => c && !c.includes(":"));
/** What changes at once between two looks of a card: each property not among those both ease. */
function atOnce(a: string, b: string): string[] {
  const [p, q] = [plain(a), plain(b)];
  const changed = [...p.filter((c) => !q.includes(c)), ...q.filter((c) => !p.includes(c))].flatMap((c) => PROPERTY.filter(([of]) => of.test(c)).map(([, name]) => name));
  const easing = (cs: string[]) => cs.flatMap((c) => (c === "transition-colors" ? ["color", "background-color", "border-color"] : /^transition-\[(.*)\]$/.exec(c)?.[1].split(",") ?? []));
  return [...new Set(changed)].filter((name) => !easing(p).includes(name) || !easing(q).includes(name));
}
/** The classes of each card in `html`: chosen, and not. */
function cards(html: string, role: string, says: string) {
  const all = [...html.matchAll(/<div\b[^>]*>/g)].map((m) => m[0]).filter((t) => t.includes(`role="${role}"`) && t.includes(`${says}="`));
  const of = (on: boolean) => all.filter((t) => t.includes(`${says}="${on}"`)).map((t) => /class="([^"]*)"/.exec(t)![1]);
  return { chosen: of(true), others: of(false) };
}

describe("a card chosen of several", () => {
  const style = style3dOf(DEFAULT_STYLE_3D_CHOICE);
  const picker = (editing: string) => renderToString(<StylePicker3D choice={DEFAULT_STYLE_3D_CHOICE} style={style} editing={editing} onEdit={none} onChange={none} />);
  const kinds: [string, () => { chosen: string[]; others: string[] }][] = [
    ["a style in 3D in its slot", () => cards(picker("balls"), "button", "aria-pressed")],
    ["a style in 3D of the list", () => cards(picker("licorice"), "listitem", "aria-pressed")],
    ["a drawing style", () => cards(renderToString(<StyleEditor choice={{ preset: STYLE_PRESETS[0].id, changes: {} } as never} onChange={none} />), "radio", "aria-checked")],
    ["a set of colours", () => cards(renderToString(<ColourSettings />), "radio", "aria-checked")],
  ];
  it.each(kinds)("%s: its border, its ring and its ground change by one easing, none of them at once", (_, drawn) => {
    const { chosen, others } = drawn();
    expect(chosen).toHaveLength(1);
    expect(others.length).toBeGreaterThan(0);
    for (const other of others) {
      expect(atOnce(chosen[0], other)).toEqual([]);
      for (const c of [chosen[0], other]) expect(plain(c)).toEqual(expect.arrayContaining(["duration-150", "ease-meno-leave"]));
    }
  });

  it("goes over with no more than a fifth of the way in a frame, where the curve of a hover takes over two fifths in the first", () => {
    const most = (curve: Parameters<typeof eased>[0]) => Math.max(...Array.from({ length: 9 }, (_, k) => eased(curve, (k + 1) / 9) - eased(curve, k / 9)));
    expect(most(EASE_LEAVE)).toBeLessThan(0.2);
    expect(most(EASE)).toBeGreaterThan(0.4);
    expect(plain(cardLook(true, { on: "", off: "" }))).toContain("ease-meno-leave");
  });

  it("is drawn so in one place", () => {
    const src = join(__dirname, "..", "..", "..");
    const files = readdirSync(src, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".tsx") && !f.includes(".test."));
    expect(files.length).toBeGreaterThan(100);
    expect(files.filter((f) => /border-accel-base[^"`]*ring-1 ring-accel-base/.test(readFileSync(join(src, f), "utf8")))).toEqual([]);
  });

  it("so does a page chosen of a PDF's, its ring with its ground", () => {
    const source = readFileSync(join(__dirname, "..", "Workspace", "PdfMakeCards.tsx"), "utf8");
    expect(source).toMatch(/transition-\[background-color,box-shadow\] duration-150 ease-meno-leave",\s+chosen\.has\(k\.page\) \? "[^"]*ring-1 ring-accel-base"/);
  });

  it("has a 3D style's name go over with it, over its settings, by the preview and under it", () => {
    const html = renderToString(<Style3DEditor choice={DEFAULT_STYLE_3D_CHOICE} onChange={none} />);
    const pages = html.split('data-page="balls"').slice(1).map((p) => p.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim());
    expect(pages).toHaveLength(3);
    for (const p of pages) expect(p).toMatch(/^>? ?(A molecule in )?Ball and stick/);
  });
});
