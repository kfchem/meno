/**
 * Export's card as a picture's size is chosen in it, mounted into a stand-in
 * document (src/test/fakeDom): its rows opened, a width picked and one typed,
 * what the card says of each, and what is exported and kept for next time.
 */
import { container, FakeNode } from "../../../test/fakeDom";
import { afterEach, beforeEach, expect, it } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MotionGlobalConfig } from "motion/react";
import { WRITERS, writeRole } from "../../../lib/io/writers";
import type { OptionValues } from "../../../lib/options";
import type { PictureDrawn } from "../../../lib/picture/askedWidth";
import { useAppSettings } from "../../../lib/settings/appSettings";
import ExportCard from "./ExportCard";

MotionGlobalConfig.skipAnimations = true;
// (the card's own easing asks where it is)
Object.assign(FakeNode.prototype, { getBoundingClientRect: () => ({ x: 0, y: 0, left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }) });
const roots: Root[] = [];
beforeEach(() => useAppSettings.setState({ options: {} }));
afterEach(async () => {
  for (const r of roots.splice(0)) await act(async () => r.unmount());
});

const px = (mm: number) => (mm / 25.4) * 96;
/** A drawing 184 mm wide and 200 high: 48 million pixels at some 930 dpi. */
const DRAWN: PictureDrawn = { width: px(184), height: px(200), bond: 14.4, letters: 6, smallest: 6, line: 0.5 };

type Handlers = { onClick: (e: unknown) => void; onChange: (e: unknown) => void; onKeyDown: (e: unknown) => void; disabled?: boolean };
const props = (el: FakeNode) => Object.entries(el).find(([k]) => k.startsWith("__reactProps$"))![1] as Handlers;

async function card(ownWidth?: string, drawn: PictureDrawn = DRAWN, from = "png") {
  const measured: string[] = [];
  const exported: [string, OptionValues][] = [];
  const at = container();
  const root = createRoot(at as unknown as Element);
  roots.push(root);
  // (drawn anew by the canvas round it, each time with functions of its own)
  const draw = () => act(async () =>
    root.render(
      <ExportCard
        writers={Object.values(WRITERS)}
        from={from}
        what={{ solid: false, reaction: false, drawn: true }}
        selected={[]}
        known={() => ({})}
        skeletons={() => 0}
        bare={() => null}
        ownWidth={ownWidth}
        measure={async (id) => (measured.push(id), drawn)}
        onExport={(w, values) => exported.push([w.id, values])}
        onCancel={() => {}}
      />,
    ),
  );
  await draw();
  const buttons = () => at.all("button");
  const named = (name: string) => buttons().find((b) => b.textContent === name || b.getAttribute("data-choice") === name)!;
  return {
    draw,
    measured,
    exported,
    press: (name: string) => act(async () => props(named(name)).onClick({})),
    type: (text: string) => act(async () => props(at.all("input")[0]).onChange({ target: { value: text } })),
    enter: () => act(async () => props(at.all("input")[0]).onKeyDown({ key: "Enter" })),
    /** The choices of the row that is open, the one on marked. */
    choices: () => buttons().filter((b) => b.getAttribute("role") === "menuitemradio").map((b) => `${b.getAttribute("aria-checked") === "true" ? "*" : ""}${b.textContent}`),
    row: (name: string) => named(name).getAttribute("aria-label"),
    said: () => at.all("p").map((p) => p.textContent),
    may: () => !props(named("Export…")).disabled,
  };
}

it("says what each width makes of the drawing as it is chosen, and exports what was chosen, kept for the next time", async () => {
  const c = await card();
  expect(c.said()).toEqual(["As drawn: 184 mm wide."]);
  await c.press("Width");
  expect(c.choices()).toEqual(["*As drawn", "84 mm", "178 mm"]);
  await c.press("178 mm");
  expect(c.row("Width")).toBe("Width: 178 mm");
  // (picked, the row shuts)
  expect(c.choices()).toEqual([]);
  expect(c.said()).toEqual(["184 mm made 178 mm: bonds 13.9 pt, letters 5.8 pt, lines 0.48 pt."]);
  await c.press("Export…");
  expect(c.exported).toEqual([["png", { width: "178", typedWidth: "", dpi: "600" }]]);
  expect(useAppSettings.getState().options[writeRole("png")]).toMatchObject({ width: "178", dpi: "600" });
  // (of each kind its own)
  await c.press("SVG picture");
  expect(c.row("Width")).toBe("Width: As drawn");
  // (measured once a kind, not at every choice, nor as the canvas is drawn)
  await c.draw();
  expect(c.measured).toEqual(["png", "svg"]);
});

it("takes a width typed as it is typed, and keeps the last one typed as a choice of its own", async () => {
  const c = await card();
  await c.press("Width");
  await c.type("4.5 in");
  expect(c.said()).toEqual(["184 mm made 114.3 mm: bonds 8.9 pt, letters 3.7 pt, lines 0.31 pt."]);
  // (no width: the last one that was stands)
  await c.type("4.5 inn");
  expect(c.row("Width")).toBe("Width: 4.5 in");
  // (no row comes into the list while one is typed)
  expect(c.choices()).toEqual(["As drawn", "84 mm", "178 mm"]);
  await c.type("120");
  await c.enter();
  expect(c.choices()).toEqual([]);
  await c.press("Width");
  expect(c.choices()).toEqual(["As drawn", "84 mm", "178 mm", "*120 mm"]);
  await c.press("As drawn");
  await c.press("Width");
  expect(c.choices()).toEqual(["*As drawn", "84 mm", "178 mm", "120 mm"]);
});

it("does not export a picture too large to draw, and says what can be", async () => {
  const c = await card();
  await c.press("Resolution");
  await c.press("1200 dpi");
  expect(c.said()[1]).toMatch(/^Too large at 1200 dpi\. 184 mm wide, it can be 600 dpi; at 1200 dpi, up to \d+ mm wide\.$/);
  expect(c.may()).toBe(false);
  await c.press("Export…");
  expect(c.exported).toEqual([]);
  // (as wide as it says, it is)
  const widest = /up to (\d+) mm/.exec(c.said()[1]!)![1];
  await c.press("Width");
  await c.type(widest);
  expect(c.said()).toHaveLength(1);
  expect(c.may()).toBe(true);
});

it("says a column of the page's own width, with none to choose, and writes at it whatever width another picture was given", async () => {
  const c = await card("84 mm");
  expect(c.said()[0]).toBe("Width84 mm");
  expect(c.row("Resolution")).toMatch(/^Resolution: /);
  await c.press("Export…");
  expect(c.exported[0][1].width).toBe("drawn");
});

it("says the typefaces an SVG only names, of a column of the page as of any drawing", async () => {
  const line = "The SVG only names Didot: on a computer without it, its words are drawn in another typeface.";
  expect((await card(undefined, { ...DRAWN, named: ["Didot"] }, "svg")).said()).toContain(line);
  expect((await card("84 mm", { ...DRAWN, named: ["Didot"] }, "svg")).said()).toContain(line);
  expect((await card("84 mm", { ...DRAWN, named: ["Didot"] })).said()).not.toContain(line);
});
