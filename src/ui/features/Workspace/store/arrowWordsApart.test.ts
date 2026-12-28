import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from ".";
import { createWorkspaceDocument } from "../document";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { arrowLines, arrowOfLines, laid as lying, wordsLines } from "../../../../lib/chem/arrowBranches";
import { ARROW_CLEAR, wordsSet } from "../../../../lib/chem/captions";
import { labelSetOf } from "../../../../lib/chem/layout2d";
import { styleOf, type StyleChoice } from "../../../../lib/chem/style";
import { editorLayoutOptions } from "../layoutOptions";
import { pageAsLaid, type Laid } from "../utils/arrowWords";
import { readRecord, recordText } from "../utils/copyPaste";
import { selectionMover } from "../utils/dragSelection";
import { partTaken } from "../utils/partTaken";
import { readWorkspace, workspaceText } from "../utils/workspace";
import type { Arrow } from "./types";

type Pt = { x: number; y: number };
const TWO = "1) KMnO4, NaOH, H2O, reflux; 2) aq. HCl";
const DMP = "DMP (1.2 equiv), NaHCO3, CH2Cl2, rt, 2 h";
/** The arrows a chemist draws: level, bent to a right angle, and forked to two products. */
const LINES: Record<string, { line: Pt[]; branches: Pt[][] }> = {
  straight: { line: [{ x: -1.25 * L, y: 0 }, { x: 1.25 * L, y: 0 }], branches: [] },
  slanting: { line: [{ x: -1.2 * L, y: -0.4 * L }, { x: 1.2 * L, y: 0.4 * L }], branches: [] },
  bent: { line: [{ x: -2 * L, y: 1.5 * L }, { x: -2 * L, y: 0 }, { x: 2 * L, y: 0 }], branches: [] },
  forked: { line: [{ x: -2 * L, y: 0 }, { x: 2 * L, y: 0 }], branches: [] },
};
const STYLES = ["acs1996", "nature"];
const cases = Object.keys(LINES).flatMap((kind) => STYLES.flatMap((preset) => [TWO, DMP].map((text) => [kind, preset, text] as const)));

function page(kind: string, preset: string, text: string) {
  const doc = createWorkspaceDocument(undefined, { preset, changes: {} } as StyleChoice);
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const opts = editorLayoutOptions(styleOf(st().docStyle));
  const of = lying({ id: 0, x: 0, y: 0, angle: 0, length: 1 } as Arrow, arrowOfLines(LINES[kind], LINES[kind].line.length > 2));
  const arrow = st().addArrow(of.x, of.y, of.angle, of.length);
  if (of.corners) st().updateArrow(arrow, { corners: of.corners });
  if (kind === "forked") st().addArrowHead(arrow);
  // (over the middle of its level stretch, or of what comes before the fork)
  const by = kind === "bent" ? { x: 0, y: 0, angle: 0 } : wordsLines(st().arrows[0])[0];
  const size = wordsSet({ text, x: 0, y: 0 }, opts, labelSetOf(opts));
  const out = ARROW_CLEAR * opts.fontPx + Math.abs(Math.sin(by.angle)) * size.halfW + Math.abs(Math.cos(by.angle)) * size.halfH;
  const words = st().addCaption(text, by.x - Math.sin(by.angle) * out, by.y + Math.cos(by.angle) * out, arrow)!;
  const seen = (d: { arrows: readonly Arrow[] } = st()) => {
    const p = pageAsLaid(d as never, opts);
    const a = p.arrows.find((x) => x.id === arrow);
    const c = p.captions.find((x) => x.id === words) as Laid | undefined;
    return { line: a && [arrowLines(a).line, ...arrowLines(a).branches].flat(), words: c && look(c) };
  };
  const look = (c: Laid) => ({ x: c.x, y: c.y, breaks: [...(c.breaks ?? [])], over: c.apart?.over, gap: c.apart?.y ?? 0, across: c.apart?.x ?? 0 });
  return { doc, store, st, opts, arrow, words, seen, look, back: () => doc.undo(), again: () => doc.redo() };
}
/** The same to the eye, by `d`. */
const lineAs = (was: Pt[] | undefined, d: Pt = { x: 0, y: 0 }) => was!.map((p) => ({ x: expect.closeTo(p.x + d.x, 9), y: expect.closeTo(p.y + d.y, 9) }));
type Look = NonNullable<ReturnType<ReturnType<typeof page>["seen"]>["words"]>;
const wordsAs = (was: Look | undefined, d: Pt = { x: 0, y: 0 }) => ({ ...was!, x: expect.closeTo(was!.x + d.x, 9), y: expect.closeTo(was!.y + d.y, 9), gap: expect.closeTo(was!.gap, 9), across: expect.closeTo(was!.across, 9) });

describe.each(cases)("a %s arrow and the words over it, in %s: %s", (kind, preset, text) => {
  const FAR = { x: 3 * L, y: -9 * L };

  it("the arrow dragged by itself goes as long as it is, and the words stand in their lines", () => {
    const p = page(kind, preset, text);
    const was = p.seen();
    // (words too long for it: in lines, and a straight one drawn out for them)
    expect(was.words!.breaks.length).toBeGreaterThan(0);
    const kept = JSON.stringify([p.st().arrows, p.st().captions]);
    const a = pageAsLaid(p.st(), p.opts).arrows[0];
    for (const t of [0.1, 0.4, 1]) {
      const d = { x: FAR.x * t, y: FAR.y * t };
      p.st().moveArrowAlone(p.arrow, { x: a.x + d.x, y: a.y + d.y }, new Map([[p.words, null]]), "g");
      expect(p.seen()).toEqual({ line: lineAs(was.line, d), words: wordsAs(was.words) });
    }
    expect(p.st().captions[0].arrow).toBeUndefined();
    expect(p.st().captions[0].text).toBe(text);
    const moved = JSON.stringify([p.st().arrows, p.st().captions]);
    p.back();
    expect(JSON.stringify([p.st().arrows, p.st().captions])).toBe(kept);
    p.again();
    expect(JSON.stringify([p.st().arrows, p.st().captions])).toBe(moved);
  });

  it("let go a little way along, over them still, neither changes; brought back, it lays them again", () => {
    const p = page(kind, preset, text);
    const was = p.seen();
    const a = pageAsLaid(p.st(), p.opts).arrows[0];
    const d = { x: 0.3 * L, y: 0 };
    p.st().moveArrowAlone(p.arrow, { x: a.x + d.x, y: a.y + d.y }, new Map([[p.words, p.arrow]]), "g");
    expect(p.st().captions[0].arrow).toBe(p.arrow);
    expect(p.seen()).toEqual({ line: lineAs(was.line, d), words: wordsAs(was.words) });
    p.st().moveArrowAlone(p.arrow, { x: a.x, y: a.y }, new Map([[p.words, p.arrow]]), "h");
    expect(p.seen()).toEqual({ line: lineAs(was.line), words: wordsAs(was.words) });
    // (a forked one drawn out is drawn out from its tail and at its points: its shaft's middle is no longer the words', which stand on)
    if (kind !== "forked") expect(p.st().captions[0].stands).toBeUndefined();
  });

  it("moved with the selection or by the arrow keys, either of them goes as it is and leaves the other so", () => {
    for (const which of ["arrow", "words"] as const) {
      const p = page(kind, preset, text);
      const was = p.seen();
      if (which === "arrow") p.st().selectArrows([p.arrow]);
      else p.st().selectCaptions([p.words]);
      const mover = selectionMover(p.store, "g");
      for (const d of [{ x: 0.1 * L, y: 0 }, { x: 0.2 * L, y: 0.1 * L }, FAR]) {
        mover.to(d.x, d.y);
        expect(p.seen()).toEqual({ line: lineAs(was.line, which === "arrow" ? d : undefined), words: wordsAs(was.words, which === "words" ? d : undefined) });
      }
    }
  });

  it("the words dragged off by themselves keep their lines, and it its length; put over it again, it lays them as before", () => {
    const p = page(kind, preset, text);
    const was = p.seen();
    const c = p.st().captions[0];
    p.st().updateCaption(p.words, { x: c.x + FAR.x, y: c.y + FAR.y, arrow: null }, "g");
    expect(p.seen()).toEqual({ line: lineAs(was.line), words: wordsAs(was.words, FAR) });
    p.st().updateCaption(p.words, { x: c.x, y: c.y, arrow: p.arrow }, "h");
    expect(p.st().captions[0].stands).toBeUndefined();
    if (kind !== "forked") expect(p.seen()).toEqual({ line: lineAs(was.line), words: wordsAs(was.words) });
  });

  it("the arrow cut or deleted, the words stand in their lines; pasted, it is as long as it was", () => {
    const p = page(kind, preset, text);
    const was = p.seen();
    p.st().selectArrows([p.arrow]);
    const { part } = partTaken(p.st())!;
    const back = readRecord(recordText(part))!;
    expect([arrowLines(back.arrows![0]).line, ...arrowLines(back.arrows![0]).branches].flat()).toEqual(lineAs(was.line));
    p.st().deleteSelection();
    expect(p.st().arrows).toEqual([]);
    expect(p.seen().words).toEqual(wordsAs(was.words));
    p.back();
    expect(p.seen()).toEqual({ line: lineAs(was.line), words: wordsAs(was.words) });
    // (and the words copied without it)
    p.st().clearSel();
    p.st().selectCaptions([p.words]);
    const words = readRecord(recordText(partTaken(p.st())!.part))!;
    expect(p.look(pageAsLaid({ model: { atoms: [], bonds: [] }, arrows: [], captions: words.captions }, p.opts).captions[0])).toEqual(wordsAs(was.words));
  });

  it("saved and opened again, both are as they were left", () => {
    const p = page(kind, preset, text);
    const a = pageAsLaid(p.st(), p.opts).arrows[0];
    p.st().moveArrowAlone(p.arrow, { x: a.x + FAR.x, y: a.y + FAR.y }, new Map([[p.words, null]]), "g");
    const was = p.seen();
    const opened = page(kind, preset, text);
    opened.st().openWorkspace(readWorkspace(workspaceText(p.st()))!, true);
    expect(p.seen(opened.st())).toEqual({ line: lineAs(was.line), words: wordsAs(was.words) });
  });
});
