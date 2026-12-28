/**
 * A page and a copy saved while an arrow was drawn out for the words over it: opened, each arrow is as long as it was drawn, its words
 * on the lines they were typed in; one of the form written now, as long as it says it is (docs/FILE-IO.md, *Files saved by earlier builds*).
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("../../../../lib/calc/workers", () => ({ readerClient: () => Promise.reject(new Error("no workers in tests")) }));
import { ARROW_PAST_WORDS, wordsSet } from "../../../../lib/chem/captions";
import { currentForm, RECORD, WORKSPACE } from "../../../../lib/fileForms";
import { labelSetOf } from "../../../../lib/chem/layout2d";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { editorLayoutOptions } from "../layoutOptions";
import { editing, select } from "../chem/testdata/mappedPage";
import { wordsAsLaid } from "./arrowWords";
import { readRecord, recordText } from "./copyPaste";
import { partTaken } from "./partTaken";
import { templateDrawing } from "./templates";
import { readWorkspace, workspaceText } from "./workspace";

const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));
const LONG = "DMP (1.2 equiv), NaHCO3, CH2Cl2, 0 °C to rt, 2 h";
const need = 2 * (wordsSet({ text: LONG, x: 0, y: 0 }, opts, labelSetOf(opts)).halfW + ARROW_PAST_WORDS * opts.fontPx);

/** A page with a long arrow's worth of words over a short arrow, few over another, and none by a third; a molecule stands at either end of the first. */
function page() {
  const e = editing();
  const st = () => e.st();
  const made = [st().addArrow(0, 0, 0, 4), st().addArrow(0, -30, 0, 4), st().addArrow(0, -60, 0, 4)];
  const lengths = st().arrows.map((a) => a.length);
  st().addCaption(LONG, 0, 0.9 * opts.fontPx, made[0]);
  st().addCaption("rt", 0, -30 + 0.9 * opts.fontPx, made[1]);
  return { e, made, lengths };
}
const inForm = (text: string, version: number) => JSON.stringify({ ...JSON.parse(text), version });

describe("arrows drawn out for their words, in what was saved before", () => {
  it("open as long as they were drawn, their words on one line; short words' and wordless ones as they were made", () => {
    const { e, lengths } = page();
    const text = workspaceText(e.st());
    expect(lengths[0]).toBeLessThan(need);
    for (const version of [5, 6, 7]) {
      const back = readWorkspace(inForm(text, version))!.drawn;
      expect(back.arrows!.map((a) => a.length), `form ${version}`).toEqual([expect.closeTo(need, 6), lengths[1], lengths[2]]);
      expect(back.arrows!.map((a) => [a.x, a.y])).toEqual(e.st().arrows.map((a) => [a.x, a.y]));
      expect(back.captions!.map((c) => [c.text, c.x, c.y])).toEqual(e.st().captions.map((c) => [c.text, c.x, c.y]));
      // (a wall by either end of the arrow as it was made: its words, as wide as their arrow, stay on their line)
      const walls = { atoms: [1, 2].map((id) => ({ id, el: "C", x: (id * 2 - 3) * (lengths[0] / 2 + 1), y: 0 })), bonds: [] };
      expect(wordsAsLaid({ model: walls, arrows: back.arrows!, captions: back.captions! } as never, opts)).toBe(back.captions);
    }
  });

  it("are measured in the page's own style", () => {
    const { e } = page();
    const style = { ...DEFAULT_STYLE_CHOICE, changes: { fontSize: { value: 14, unit: "pt" as const } } };
    const now = editorLayoutOptions(styleOf(style));
    expect(now.fontPx).toBeGreaterThan(opts.fontPx);
    const back = readWorkspace(JSON.stringify({ ...JSON.parse(workspaceText(e.st())), style, version: 7 }))!.drawn;
    expect(back.arrows![0].length).toBeCloseTo(2 * (wordsSet({ text: LONG, x: 0, y: 0 }, now, labelSetOf(now)).halfW + ARROW_PAST_WORDS * now.fontPx), 6);
  });

  it("are left as the file has them in the form written now, and once opened are saved so, with no mark", () => {
    const { e, lengths } = page();
    const text = workspaceText(e.st());
    expect(readWorkspace(text)!.drawn.arrows!.map((a) => a.length)).toEqual(lengths);
    const again = editing();
    again.st().openWorkspace(readWorkspace(inForm(text, 7))!, true);
    const saved = workspaceText(again.st());
    expect(saved).not.toMatch(/drawnOut/i);
    expect(JSON.parse(saved).version).toBe(currentForm(WORKSPACE));
    expect(readWorkspace(saved)!.drawn.arrows![0].length).toBeCloseTo(need, 6);
  });

  it("are pasted, and put down from a template, as long as they were drawn", () => {
    const { e, made, lengths } = page();
    select(e, [], made);
    e.store.setState({ selCaptions: new Set(e.st().captions.map((c) => c.id)) });
    const record = recordText(partTaken(e.st())!.part);
    expect(readRecord(inForm(record, currentForm(RECORD)))!.arrows!.map((a) => a.length)).toEqual(lengths);
    for (const version of [3, 5]) expect(readRecord(inForm(record, version))!.arrows![0].length, `form ${version}`).toBeCloseTo(need, 6);
    expect(templateDrawing({ drawing: { ...JSON.parse(inForm(record, 5)), atoms: [{ id: 1, el: "O", x: -9, y: 0 }], bonds: [] } } as never)!.arrows![0].length).toBeCloseTo(need, 6);
  });
});
