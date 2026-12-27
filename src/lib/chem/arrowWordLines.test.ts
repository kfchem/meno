import { describe, expect, it } from "vitest";
import { wordBreaks } from "./arrowWordLines";
import { ACS_LABEL_SET } from "./layout2d";
import { captionLines, captionPlaces, captionSet, partWide } from "./captions";

/** The lines a text is set in, where each letter is one wide: a room is so many letters. */
const lines = (text: string, room: number) => captionLines(text, 10, ACS_LABEL_SET, undefined, wordBreaks(text, room, (a, b) => b - a));

describe("where the words over an arrow go on to another line", () => {
  // (the room in letters, then the lines, a "|" between them)
  const known: [string, number, string][] = [
    // short enough: one line, and the lines typed
    ["Ac2O, pyridine", 14, "Ac2O, pyridine"],
    ["NaH\nTHF", 3, "NaH|THF"],
    // after a comma, each line as full as it can be
    ["DMP (1.2 equiv), NaHCO3, CH2Cl2, 0 °C to rt, 2 h", 24, "DMP (1.2 equiv), NaHCO3,|CH2Cl2, 0 °C to rt, 2 h"],
    ["DMP (1.2 equiv), NaHCO3, CH2Cl2, 0 °C to rt, 2 h", 16, "DMP (1.2 equiv),|NaHCO3, CH2Cl2,|0 °C to rt, 2 h"],
    ["KMnO4, H2O, reflux, 4 h", 11, "KMnO4, H2O,|reflux, 4 h"],
    // no last word alone, where the word before it can come over and the widest line is the narrower for it
    ["1) KMnO4, NaOH, H2O, reflux; 2) aq. HCl", 24, "1) KMnO4, NaOH,|H2O, reflux;|2) aq. HCl"],
    ["Pd(OAc)2, SPhos, K3PO4, THF, rt", 28, "Pd(OAc)2, SPhos, K3PO4,|THF, rt"],
    ["DMP (1.2 equiv), NaHCO3, CH2Cl2, rt, 2 h", 12, "DMP|(1.2 equiv),|NaHCO3,|CH2Cl2,|rt, 2 h"],
    // but alone where it would only be the other line that is the wider
    ["NaH, THF, reflux", 10, "NaH, THF,|reflux"],
    ["NaH, THF, reflux overnight", 10, "NaH, THF,|reflux|overnight"],
    // nor at a space for a comma, nor out of a bracket, nor from another step
    ["LiAlH4, dry THF, reflux", 17, "LiAlH4, dry THF,|reflux"],
    ["Mg, dry THF reflux", 15, "Mg,|dry THF reflux"],
    ["1) NaH, THF; 2) MeI, DMF", 12, "1) NaH, THF;|2) MeI, DMF"],
    // after a comma rather than at a space, where that takes no line more
    ["HNO3, H2SO4, 0 °C to rt", 17, "HNO3, H2SO4,|0 °C to rt"],
    // at a space, where a comma is too far
    ["sodium borohydride in methanol", 18, "sodium borohydride|in methanol"],
    // a number and what it counts
    ["MeOH, 10 equiv, 2 h", 8, "MeOH,|10 equiv,|2 h"],
    ["THF, −78 °C, 30 min", 7, "THF,|−78 °C,|30 min"],
    ["Pd/C, 10 mol %, H2", 9, "Pd/C,|10 mol %,|H2"],
    ["HCl, 0.5 M in dioxane", 10, "HCl, 0.5 M|in dioxane"],
    // a range, and what is about a number
    ["CuI, 0 to 25 °C, 12 h", 12, "CuI,|0 to 25 °C,|12 h"],
    ["CuI, 0 to 25 °C, 12 h", 9, "CuI,|0 to 25 °C,|12 h"],
    ["buffer, pH 7.4, rt", 7, "buffer,|pH 7.4,|rt"],
    ["neat, ca. 80 °C", 9, "neat,|ca. 80 °C"],
    // what goes on from a number is no unit of it
    ["pH 7 then NaOH", 6, "pH 7|then|NaOH"],
    // a step's number with its step
    ["1) NaH, THF, 2) MeI", 9, "1) NaH,|THF,|2) MeI"],
    ["1) NaH, THF, 2) LiAlH4", 8, "1) NaH,|THF,|2) LiAlH4"],
    // steps named: before a step first, whatever its sign, and only then within one, at a comma - a step so broken on lines of its own
    ["1) KMnO4, NaOH, H2O, reflux; 2) aq. HCl", 32, "1) KMnO4, NaOH, H2O, reflux;|2) aq. HCl"],
    ["1) KMnO4, NaOH, H2O, reflux; 2) aq. HCl", 20, "1) KMnO4, NaOH,|H2O, reflux;|2) aq. HCl"],
    ["1) LDA, THF; 2) MeI; 3) HCl", 21, "1) LDA, THF; 2) MeI;|3) HCl"],
    ["i) SOCl2, ii) NH3, H2O", 18, "i) SOCl2,|ii) NH3, H2O"],
    ["a. NaH, DMF; b. BnBr, rt, 2 h", 20, "a. NaH, DMF;|b. BnBr, rt, 2 h"],
    // (with nothing but a space before a step, or none after its sign)
    ["(1) NaH, DMF (2) BnBr, rt", 17, "(1) NaH, DMF|(2) BnBr, rt"],
    ["a) O3, CH2Cl2, \u221278 \u00b0C b) PPh3", 24, "a) O3, CH2Cl2, \u221278 \u00b0C|b) PPh3"],
    ["1)NaH, THF 2)MeI, THF", 14, "1)NaH, THF|2)MeI, THF"],
    // (a bracket that only looks like one: no step without the one before it)
    ["LiAlH4 (a) in THF", 11, "LiAlH4 (a)|in THF"],
    // (steps gone on with from another arrow's, and a sign that is no unit of the number before it)
    ["2) MeI, DMF; 3) HCl, rt", 20, "2) MeI, DMF;|3) HCl, rt"],
    ["a) HCl, pH 2 b) PPh3, rt", 15, "a) HCl, pH 2|b) PPh3, rt"],
    // a formula and a name are whole, wider than the room or not
    ["Pd(PPh3)4, K2CO3", 5, "Pd(PPh3)4,|K2CO3"],
    ["1,4-dioxane, N,N-dimethylaniline", 6, "1,4-dioxane,|N,N-dimethylaniline"],
    ["K2CO3 · H2O, DMF", 6, "K2CO3 · H2O,|DMF"],
    // a comma with no space after it
    ["NaH,THF,1,4-dioxane", 8, "NaH,THF,|1,4-dioxane"],
    ["(R,R)-cat,toluene", 6, "(R,R)-cat,|toluene"],
    ["[Rh(cod,dppe)]BF4,THF", 8, "[Rh(cod,dppe)]BF4,|THF"],
    // a bracket whole, though a line more; broken only where it is wider than the room
    ["CuI (cat., rt), DMF", 11, "CuI|(cat., rt),|DMF"],
    ["CuI (10 mol%, then 5 mol%)", 14, "CuI (10 mol%,|then 5 mol%)"],
    // the lines typed stay, each broken by itself
    ["NaBH4, MeOH\n0 °C, 1 h", 7, "NaBH4,|MeOH|0 °C,|1 h"],
  ];
  it.each(known)("%s in %i", (text, room, said) => {
    expect(lines(text, room).join("|")).toBe(said);
    // (nothing of it lost, or written)
    expect(lines(text, room).join("").replace(/\s/g, "")).toBe(text.replace(/\s/g, ""));
  });

  it("sets the lines one under the other about the middle, a caret's places on them", () => {
    const text = "Pd(PPh3)4, K2CO3, dioxane";
    const wide = partWide({ text, x: 0, y: 0 }, { fontPx: 10 });
    // (the solvent by itself under the arrow; all over it, not left alone)
    const breaks = wordBreaks(text, wide(0, 17), wide, true);
    expect(breaks).toEqual([18]);
    expect(wordBreaks(text, wide(0, 17), wide)).toEqual([11]);
    const one = captionSet(text, 0, 0, 10);
    const two = captionSet(text, 0, 0, 10, ACS_LABEL_SET, undefined, undefined, undefined, 1.25, breaks);
    expect(two.items.map((t) => t.text)).toEqual(["Pd(PPh3)4, K2CO3,", "dioxane"]);
    expect(two.items[0].y).toBeCloseTo(6.25, 9);
    expect(two.items[1].y).toBeCloseTo(-6.25, 9);
    expect(two.halfW).toBeLessThan(0.75 * one.halfW);
    const p = captionPlaces(text, 0, 0, 10, ACS_LABEL_SET, undefined, undefined, undefined, 1.25, breaks);
    expect(p.at).toHaveLength(text.length + 1);
    expect(p.at[10].line).toBe(0);
    expect(p.at[18].line).toBe(1);
    expect(p.at[18].x).toBeCloseTo(p.lines[1].x0, 9);
  });
});
