import { describe, expect, it } from "vitest";
import "./fonts";
import { boldMadeUp, cutCode, emphasisedWeight, familyAndBold, nearestWeight, registerGlyphs, registerWeights, runWeight, weightName, weightSet, weightsOf } from "./labelFonts";

const letters = { has: () => true, advance: () => 0.5, hull: () => [], capHeight: 0.7 };
const PLEX = [400, 500, 600, 700];

registerGlyphs("One Weight", letters);
registerWeights("One Weight", [400]);
registerGlyphs("No Bold", letters);
registerWeights("No Bold", [300, 400, 600]);
registerGlyphs("All Weights", letters);
registerWeights("All Weights", [900, 400, 700, 100]);

describe("the weights of a typeface", () => {
  it("are found as CSS Fonts 4 finds them where the one asked for is not there", () => {
    // (from 400 to 500: up to 500 first, then lighter, then heavier)
    expect(nearestWeight([300, 500, 700], 400)).toBe(500);
    expect(nearestWeight([400, 700], 500)).toBe(400);
    expect(nearestWeight([600, 700], 500)).toBe(600);
    // (below 400 lighter ones first, above 500 heavier ones)
    expect(nearestWeight([100, 400], 300)).toBe(100);
    expect(nearestWeight([400, 700], 300)).toBe(400);
    expect(nearestWeight([400, 700], 600)).toBe(700);
    expect(nearestWeight([400, 500], 900)).toBe(500);
    expect(nearestWeight(PLEX, 600)).toBe(600);
  });

  it("set a label meant to stand out in the bold one, or else in the heaviest", () => {
    expect(emphasisedWeight(PLEX, 400)).toBe(700);
    expect(emphasisedWeight(PLEX, 500)).toBe(700);
    expect(emphasisedWeight([100, 400, 700, 900], 500)).toBe(700);
    expect(emphasisedWeight([100, 400, 700, 900], 700)).toBe(900);
    expect(emphasisedWeight([400, 600], 400)).toBe(600);
    expect(emphasisedWeight(PLEX, 700)).toBe(700);
  });

  it("are Arial's two while nothing else is told, and one and a made-up bold where there is one alone", () => {
    expect(weightsOf("IBM Plex Sans")).toEqual(PLEX);
    expect(weightsOf("Arial")).toEqual([400, 700]);
    expect([weightsOf("One Weight"), boldMadeUp("One Weight"), boldMadeUp("Arial")]).toEqual([[400, 700], true, false]);
    expect([weightName(500), weightName(700), weightName(700, true), weightName(450)]).toEqual(["Medium", "Bold", "Bold (thickened)", "450"]);
  });

  it("keep regular a word of its own where the style's weight is the heaviest there is, and there alone", () => {
    expect(weightSet("IBM Plex Sans", 700, "regular")).toBe(400);
    expect(weightSet("IBM Plex Sans", 500, "regular")).toBe(500);
    expect(weightSet("One Weight", 700, "regular")).toBe(400);
    expect(weightSet("Arial", 500)).toBe(400);
  });

  it("are a run's: the style's, but for words in a typeface of their own", () => {
    const set = { fontFamily: "IBM Plex Sans", labelWeight: 500 };
    expect(runWeight({}, set)).toEqual({ weight: 500 });
    expect(runWeight({ family: "Arial" }, set)).toEqual({});
    expect(runWeight({ bold: true }, set)).toEqual({});
    expect(runWeight({ bold: true }, { fontFamily: "No Bold" })).toEqual({ weight: 600 });
    expect(runWeight({ weight: 400 }, set)).toEqual({ weight: 400 });
    expect([cutCode("IBM Plex Sans", { weight: 500, italic: true }), cutCode("IBM Plex Sans", { weight: 400 }), cutCode("Arial", { bold: true })]).toEqual(["500italic", "", "bold"]);
  });

  it("go to other programs by the face's own family between regular and bold, and by the plain one for these", () => {
    expect(familyAndBold("IBM Plex Sans", { weight: 500 })).toEqual({ family: "IBM Plex Sans Medm", bold: false });
    expect(familyAndBold("IBM Plex Sans", { weight: 600, italic: true })).toEqual({ family: "IBM Plex Sans SmBld", bold: false });
    expect(familyAndBold("IBM Plex Sans", { bold: true })).toEqual({ family: "IBM Plex Sans", bold: true });
    expect(familyAndBold("Arial", {})).toEqual({ family: "Arial", bold: false });
  });
});
