/** What Meno adds to a label just written (utils/labelRuns `lettersAdded`): the letters nobody typed, and no other. */
import { describe, expect, it } from "vitest";
import { lettersAdded, signTyped } from "./labelRuns";
import { labelSetOf, type TextItem } from "../../../../lib/chem/layout2d";
import { editorLayoutOptions } from "../layoutOptions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";

const set = labelSetOf(editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE)));
const label = (runs: string[], anchorRun: number) => ({ text: runs.join(""), x: 0, y: 0, fontPx: 1, atom: 0, runs: runs.map((text) => ({ text })), anchorRun }) as unknown as TextItem;
/** The letters added to `runs` on their symbol, `typed` typed. */
const added = (runs: string[], symbol: number, typed: string) => {
  const g = lettersAdded(label(runs, symbol), typed, set);
  return g ? [...g.came].map((key) => runs[g.now.get(key)!]) : [];
};

describe("what Meno adds to a label written", () => {
  it("is the hydrogens, how many, and the charge that nobody typed", () => {
    expect(added(["N", "H", "2"], 0, "N")).toEqual(["H", "2"]);
    expect(added(["H", "2", "N"], 2, "N")).toEqual(["H", "2"]);
    expect(added(["N", "H", "2"], 0, "NH")).toEqual(["2"]);
    expect(added(["N", "H", "3", "+"], 0, "N")).toEqual(["H", "3", "+"]);
    expect(added(["N", "H", "3", "+"], 0, "N+")).toEqual(["H", "3"]);
  });

  it("is none of what was typed, in whatever order it is drawn, nor of a group's own letters", () => {
    for (const [runs, symbol, typed] of [[["N", "H", "2"], 0, "NH2"], [["H", "2", "N"], 2, "NH2"], [["O", "Me"], 0, "OMe"], [["BocH", "N"], 1, "NHBoc"], [["Hg"], 0, "Hg"], [["N", "H", "3", "+"], 0, "NH3+"]] as const) expect(added([...runs], symbol, typed), typed).toEqual([]);
    // (mercury's H is no hydrogen)
    expect(added(["Hg", "H"], 0, "Hg")).toEqual(["H"]);
    expect([signTyped("N+"), signTyped("O-"), signTyped("NH2")]).toEqual([true, true, false]);
  });
});
