import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import SeveralMotions from "./SeveralMotions";
import type { FilmList, MoleculeName, StepsOffered } from "./filmSteps";

// Vitest runs in Node, with no page to mount on: the list as the server's
// renderer writes it, as it first shows; how it is moved and changed is
// ./filmSteps' own (filmSteps.test.ts).

const offered: StepsOffered = {
  opens: [{ id: "dawn", label: "Dawn" }],
  shows: [{ id: "shimmer", label: "Shimmer" }],
  changes: [{ id: "swap", label: "Swap" }, { id: "depart>arrive", label: "Depart, then Arrive" }],
  closes: [{ id: "depart", label: "Depart" }],
};
const names: MoleculeName[] = [{ text: "caffeine" }, { text: "C9H8O4", formula: true }, { text: "ibuprofen" }];
const list = (molecules: number[], patch: Partial<FilmList> = {}): FilmList => ({ stops: molecules.map((molecule, key) => ({ key, molecule, shows: "" })), change: "swap", opens: "dawn", closes: "", ...patch });
const drawn = (l: FilmList, loop = false) => renderToString(<SeveralMotions list={l} names={names} offered={offered} loop={loop} onChange={() => {}} />);
/** Each row, in order: its name and what is chosen in it. */
const rows = (html: string) => [...html.matchAll(/<button[^>]*role="menuitem"[^>]*aria-label="([^"]*)"/g)].map((m) => m[1]);

describe("the list of a film's motions, on the Render card", () => {
  it("shows each molecule with a row for each choice of it, the first's opening and the last's closing with theirs, and one row for every change", () => {
    expect(rows(drawn(list([0, 1, 2])))).toEqual([
      "Every change: Swap",
      ...["Opens with: Dawn", "Shows: Nothing", "Becomes C9H8O4: Swap"],
      ...["Shows: Nothing", "Becomes ibuprofen: Swap"],
      ...["Shows: Nothing", "Closes with: Nothing"],
      "Show one again",
    ]);
  });

  it("looped, has no opening and no closing, and the last becomes the first", () => {
    const said = rows(drawn(list([0, 1]), true));
    expect(said).toEqual(["Every change: Swap", "Shows: Nothing", "Becomes C9H8O4: Swap", "Shows: Nothing", "Becomes caffeine: Swap", "Show one again"]);
  });

  it("with one change says it once, beside its molecule; between two places of one molecule there is none", () => {
    expect(rows(drawn(list([0, 1])))).toEqual(["Opens with: Dawn", "Shows: Nothing", "Becomes C9H8O4: Swap", "Shows: Nothing", "Closes with: Nothing", "Show one again"]);
    expect(rows(drawn(list([0, 0])))).toEqual(["Opens with: Dawn", "Shows: Nothing", "Shows: Nothing", "Closes with: Nothing", "Show one again"]);
  });

  it("says what is chosen: an exception beside its own molecule, a molecule alone in a loop by what it is shown by", () => {
    const l = list([0, 1, 2], { closes: "depart" });
    l.stops[1] = { ...l.stops[1], shows: "shimmer", by: "depart>arrive" };
    expect(rows(drawn(l)).slice(4, 6)).toEqual(["Shows: Shimmer", "Becomes ibuprofen: Depart, then Arrive"]);
    expect(rows(drawn(l))).toContain("Closes with: Depart");
    expect(rows(drawn(list([0]), true))).toEqual(["Shows: Shimmer", "Show one again"]);
  });

  it("lets each molecule be moved, by a hand on it or by the arrows, and taken out while there is another", () => {
    const html = drawn(list([0, 1]));
    expect(html).toContain('aria-label="Move caffeine"');
    expect(html).toContain('aria-label="Take caffeine out of the film"');
    expect(drawn(list([0]))).not.toContain("out of the film");
    // (a formula's counts below the line)
    expect(html).toMatch(/<span>C<\/span><span style="[^"]*top:[^"]*">9<\/span>/);
  });
});
