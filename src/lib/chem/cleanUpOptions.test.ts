import { describe, expect, it } from "vitest";
import { bondGiven, CLEAN_UP_DEFAULTS, CLEAN_UP_ROWS, optionsForm, optionsRead, ratioAsked, rowsFor, type CleanUpFacts } from "./cleanUpOptions";

// What one Clean-up is asked, from one table (docs/EDITOR-2D.md, *Clean up with options*): the screen's rows, the form a conversation
// is told and the record the door takes, all read from it. Known answers, written out.

describe("the options of one Clean-up", () => {
  it("are Labels (Auto, Written by name, Written by name, alkyls drawn, Drawn out, Kept as written), Way round (Standard, As it lies, This bond level, This bond upright), Skeleton (Auto, As it lies), Hydrogens (Auto, Fewer, None), Perspective (Auto, Flat), Chairs (Auto, Flat), Shape (As it comes, Square, Wide, Tall) and Reaction (Each on its own, Alike across the arrow), in that order; the first choice of each is the key's", () => {
    expect(CLEAN_UP_ROWS.map((r) => [r.field, r.name, r.choices.map((c) => `${c.value}=${c.name}`)])).toEqual([
      ["labels", "Labels", ["auto=Auto", "byName=Written by name", "byNameAlkylsDrawn=Written by name, alkyls drawn", "drawnOut=Drawn out", "kept=Kept as written"]],
      ["wayRound", "Way round", ["standard=Standard", "asItLies=As it lies", "level=This bond level", "upright=This bond upright"]],
      ["skeleton", "Skeleton", ["auto=Auto", "asItLies=As it lies"]],
      ["hydrogens", "Hydrogens", ["auto=Auto", "fewer=Fewer", "none=None"]],
      ["perspective", "Perspective", ["auto=Auto", "flat=Flat"]],
      ["chairs", "Chairs", ["auto=Auto", "flat=Flat"]],
      ["shape", "Shape", ["asItComes=As it comes", "square=Square", "wide=Wide", "tall=Tall"]],
      ["reaction", "Reaction", ["own=Each on its own", "alike=Alike across the arrow"]],
    ]);
    expect(CLEAN_UP_DEFAULTS).toEqual({ labels: "auto", wayRound: "standard", skeleton: "auto", hydrogens: "auto", perspective: "auto", chairs: "auto", shape: "asItComes", reaction: "own" });
    expect(Object.isFrozen(CLEAN_UP_DEFAULTS)).toBe(true);
  });

  it("are listed only where they can change something: Chairs only where a structure holds a sugar unit, none for a part", () => {
    const names = (facts: Omit<CleanUpFacts, "turnable" | "bond" | "reaction" | "stereoH" | "foldable" | "bridged" | "groups">) => rowsFor({ ...facts, turnable: false, bond: false, reaction: false, stereoH: false, foldable: false, bridged: false, groups: false }).map((r) => r.name);
    expect(names({ whole: true, sugar: false })).toEqual(["Labels"]);
    expect(names({ whole: true, sugar: true })).toEqual(["Labels", "Chairs"]);
    expect(names({ whole: false, sugar: true })).toEqual([]);
    expect(names({ whole: false, sugar: false })).toEqual([]);
  });

  it("list Way round with the choices that can turn: As it lies for a whole structure, the bond's two where a bond is named, none in perspective", () => {
    const way = (facts: Omit<CleanUpFacts, "sugar" | "reaction" | "stereoH" | "foldable" | "bridged" | "groups">) => rowsFor({ ...facts, sugar: false, reaction: false, stereoH: false, foldable: false, bridged: false, groups: false }).find((r) => r.field === "wayRound")?.choices.map((c) => c.name);
    expect(way({ whole: true, turnable: true, bond: false })).toEqual(["Standard", "As it lies"]);
    expect(way({ whole: true, turnable: true, bond: true })).toEqual(["Standard", "As it lies", "This bond level", "This bond upright"]);
    // (a part: no As it lies; its bond's two only where a bond is named)
    expect(way({ whole: false, turnable: true, bond: true })).toEqual(["Standard", "This bond level", "This bond upright"]);
    expect(way({ whole: false, turnable: true, bond: false })).toBeUndefined();
    // (a ring system in perspective is never turned: the row not listed at all - Standard alone changes nothing)
    expect(way({ whole: true, turnable: false, bond: true })).toBeUndefined();
    expect(way({ whole: false, turnable: false, bond: true })).toBeUndefined();
    // (a row listed keeps its first choice first)
    expect(rowsFor({ whole: false, sugar: false, turnable: true, bond: true, reaction: false, stereoH: false, foldable: false, bridged: false, groups: false }).map((r) => r.name)).toEqual(["Way round"]);
  });

  it("list Reaction, last, only where a whole structure lies in a step whose atom map is made: both its choices, Each on its own first", () => {
    const rows = (whole: boolean, reaction: boolean) => rowsFor({ whole, sugar: true, turnable: false, bond: false, reaction, stereoH: false, foldable: false, bridged: false, groups: false }).map((r) => `${r.name}: ${r.choices.map((c) => c.name).join(", ")}`);
    expect(rows(true, true)).toEqual(["Labels: Auto, Written by name, Written by name, alkyls drawn, Drawn out, Kept as written", "Chairs: Auto, Flat", "Reaction: Each on its own, Alike across the arrow"]);
    expect(rows(true, false)).toEqual(["Labels: Auto, Written by name, Written by name, alkyls drawn, Drawn out, Kept as written", "Chairs: Auto, Flat"]);
    // (a part: none)
    expect(rows(false, true)).toEqual([]);
  });
});

describe("the Hydrogens option", () => {
  it("lists Skeleton after Way round, for whole structures one of which has a group on its skeleton, not for a part", () => {
    const rows = (whole: boolean, groups: boolean) => rowsFor({ whole, sugar: false, turnable: true, bond: true, reaction: false, stereoH: true, foldable: false, bridged: false, groups }).map((r) => r.name);
    expect(rows(true, true)).toEqual(["Labels", "Way round", "Skeleton", "Hydrogens"]);
    expect(rows(true, false)).toEqual(["Labels", "Way round", "Hydrogens"]);
    expect(rows(false, true)).toEqual(["Way round"]);
  });

  it("is listed, after Way round, for whole structures one of which holds a stereocentre its drawing states with an H of its own - not for a part - and nowhere else", () => {
    const rows = (whole: boolean, stereoH: boolean) => rowsFor({ whole, sugar: false, turnable: true, bond: true, reaction: false, stereoH, foldable: false, bridged: false, groups: false }).map((r) => r.name);
    expect(rows(true, true)).toEqual(["Labels", "Way round", "Hydrogens"]);
    expect(rows(true, false)).toEqual(["Labels", "Way round"]);
    expect(rows(false, true)).toEqual(["Way round"]);
    expect(rows(false, false)).toEqual(["Way round"]);
    expect(rowsFor({ whole: true, sugar: false, turnable: true, bond: false, reaction: false, stereoH: true, foldable: false, bridged: false, groups: false }).find((r) => r.field === "hydrogens")?.choices.map((c) => c.name)).toEqual(["Auto", "Fewer", "None"]);
  });

  it("is read from what a conversation gives as from the screen's picks: Auto left out, each of the three by its value, any other refused", () => {
    expect(optionsRead({})).toEqual({ ok: true, options: CLEAN_UP_DEFAULTS });
    for (const v of ["auto", "fewer", "none"] as const) expect(optionsRead({ hydrogens: v })).toEqual({ ok: true, options: { ...CLEAN_UP_DEFAULTS, hydrogens: v } });
    expect(optionsRead({ hydrogens: "medium" })).toEqual({ ok: false, why: '"hydrogens" is one of "auto", "fewer", "none", not "medium"' });
  });
});

describe("the Perspective option", () => {
  it("is listed, after Hydrogens and before Chairs, for whole structures one of which holds a bridged ring system - not for a part - and nowhere else", () => {
    const rows = (whole: boolean, bridged: boolean) => rowsFor({ whole, sugar: true, turnable: false, bond: false, reaction: false, stereoH: true, foldable: false, bridged, groups: false }).map((r) => r.name);
    expect(rows(true, true)).toEqual(["Labels", "Hydrogens", "Perspective", "Chairs"]);
    expect(rows(true, false)).toEqual(["Labels", "Hydrogens", "Chairs"]);
    expect(rows(false, true)).toEqual([]);
  });

  it("is read from what a conversation gives as from the screen's picks: Auto left out, Flat by its value, any other refused", () => {
    for (const v of ["auto", "flat"] as const) expect(optionsRead({ perspective: v })).toEqual({ ok: true, options: { ...CLEAN_UP_DEFAULTS, perspective: v } });
    expect(optionsRead({ perspective: "none" })).toEqual({ ok: false, why: '"perspective" is one of "auto", "flat", not "none"' });
  });
});

describe("the Shape option", () => {
  it("is listed, after Chairs and before Reaction, for whole structures one of which can be turned or folded - not for a part - with all four of its choices", () => {
    const rows = (whole: boolean, foldable: boolean) => rowsFor({ whole, sugar: true, turnable: false, bond: false, reaction: true, stereoH: false, foldable, bridged: false, groups: false }).map((r) => r.name);
    expect(rows(true, true)).toEqual(["Labels", "Chairs", "Shape", "Reaction"]);
    expect(rows(true, false)).toEqual(["Labels", "Chairs", "Reaction"]);
    expect(rows(false, true)).toEqual([]);
    expect(rowsFor({ whole: true, sugar: false, turnable: false, bond: false, reaction: false, stereoH: false, foldable: true, bridged: false, groups: false }).find((r) => r.field === "shape")?.choices.map((c) => c.name)).toEqual(["As it comes", "Square", "Wide", "Tall"]);
  });

  it("is a width by a height: 1 by 1, 2 by 1, 1 by 2, none for As it comes, and any other a conversation gives", () => {
    expect(ratioAsked("asItComes")).toBeNull();
    expect(ratioAsked("square")).toEqual({ w: 1, h: 1 });
    expect(ratioAsked("wide")).toEqual({ w: 2, h: 1 });
    expect(ratioAsked("tall")).toEqual({ w: 1, h: 2 });
    expect(ratioAsked({ w: 3, h: 2 })).toEqual({ w: 3, h: 2 });
  });

  it("is read from what a conversation gives: each choice by its value, any width by a height above 0, any other refused with how it is given", () => {
    for (const v of ["asItComes", "square", "wide", "tall"] as const) expect(optionsRead({ shape: v })).toEqual({ ok: true, options: { ...CLEAN_UP_DEFAULTS, shape: v } });
    expect(optionsRead({ shape: { w: 3, h: 2 } })).toEqual({ ok: true, options: { ...CLEAN_UP_DEFAULTS, shape: { w: 3, h: 2 } } });
    expect(optionsRead({ shape: { h: 90, w: 55.5 } })).toEqual({ ok: true, options: { ...CLEAN_UP_DEFAULTS, shape: { w: 55.5, h: 90 } } });
    expect(optionsRead({ shape: { w: 100, h: 1 } })).toMatchObject({ ok: true });
    const head = '"shape" is one of "asItComes", "square", "wide", "tall", or a width by a height as {"w": 3, "h": 2}, both above 0 and neither over 100 times the other, not ';
    for (const v of ["Square", 1.5, null, [3, 2], { w: 3 }, { w: 0, h: 2 }, { w: -3, h: -2 }, { w: "3", h: 2 }, { w: 3, h: 2, unit: "cm" }, { w: 1e300, h: 1e-300 }, { w: 1e-308, h: 1 }, { w: 101, h: 1 }, { w: 1, h: 101 }]) expect(optionsRead({ shape: v })).toEqual({ ok: false, why: `${head}${JSON.stringify(v)}` });
  });
});

describe("the form a conversation is told the options in", () => {
  it("is the table's: one argument for each option, in its order, its values the choices in theirs, nothing else taken", () => {
    const form = optionsForm();
    expect(form.type).toBe("object");
    expect(form.additionalProperties).toBe(false);
    expect(Object.keys(form.properties)).toEqual(CLEAN_UP_ROWS.map((r) => r.field));
    for (const r of CLEAN_UP_ROWS) {
      const p = form.properties[r.field];
      const ofBond = r.choices.filter((c) => "bond" in c).map((c) => c.value);
      const plain = r.choices.filter((c) => !("bond" in c)).map((c) => c.value);
      // (any width by a height besides its plain values, where the option takes one)
      if ("ratio" in r)
        expect(p).toMatchObject({
          anyOf: [
            { type: "string", enum: plain },
            { type: "object", properties: { w: { type: "number" }, h: { type: "number" } }, required: ["w", "h"], additionalProperties: false },
          ],
        });
      else if (!ofBond.length) expect(p).toMatchObject({ type: "string", enum: plain });
      // (a choice said of a bond: an object naming the bond and how it lies, beside the plain values)
      else
        expect(p).toMatchObject({
          anyOf: [
            { type: "string", enum: plain },
            { type: "object", properties: { bond: { type: "string" }, lies: { type: "string", enum: ofBond } }, required: ["bond", "lies"], additionalProperties: false },
          ],
        });
      // (each value said with the name the screen gives it)
      for (const c of r.choices) expect(p.description).toContain("bond" in c ? `{"bond": "bond:7", "lies": "${c.value}"} (${c.name})` : `"${c.value}" (${c.name})`);
    }
    expect(form.description).toContain("first value");
  });

  it("says each option's choices as the screen names them, word for word", () => {
    expect(optionsForm().properties.labels.description).toBe(
      'Labels: groups such as OAc, OBz or PPh3. "auto" (Auto): each group a chemist would write by name written so, where that hides less, and a lone ion such as PF6- as its formula; a label already there that would not be written so drawn out; "byName" (Written by name): every group that has a name written by it, methyl and ethyl too, the largest first, as long as two atoms stay drawn beside it; "byNameAlkylsDrawn" (Written by name, alkyls drawn): as Written by name, except that an alkyl on a carbon - methyl, ethyl, isopropyl, tert-butyl - stays drawn, and a group holding a ring, such as Ph, is written only where the structure has another ring (a protecting group such as OTs always): OMe, OAc, NHBoc, OTBS, CF3 written; toluene drawn; anisole\'s ring drawn, its OMe written; "drawnOut" (Drawn out): no group written by name: each drawn out where its label would stand, as a structure placed from a SMILES is, a label already there too; "kept" (Kept as written): every label already there kept with its words, no other written, the rest laid out round them.',
    );
    expect(optionsForm().properties.wayRound.description).toBe(
      'Way round: which way round the drawing lies, turned as a whole and never mirrored. "standard" (Standard): the way round Meno\'s rules draw it, however it lay; "asItLies" (As it lies): the standard drawing turned by steps of 30 degrees to lie nearest to how it lay - its largest ring system, else its longest chain, moved least; for a whole structure; {"bond": "bond:7", "lies": "level"} (This bond level): the standard drawing turned until the bond named lies level, by the smaller of the two turns that do it; with a part named, its structure turned as one and then the part cleaned up; {"bond": "bond:7", "lies": "upright"} (This bond upright): the same, the bond named upright.',
    );
    expect(optionsForm().properties.chairs.description).toBe(
      'Chairs: sugar rings. "auto" (Auto): each sugar ring a chair where it is known which chair, else flat with wedges; a chair or Haworth ring drawn by hand kept; "flat" (Flat): every sugar ring flat with wedges, and a chair or Haworth ring drawn by hand laid flat too.',
    );
    expect(optionsForm().properties.shape.description).toBe(
      'Shape: the outline of the drawing, its width to its height. "asItComes" (As it comes): the outline Meno\'s rules give it; "square" (Square): folded toward as wide as high: chains bent and rings hung the other way at single bonds, as few as bring it there, and the whole turned a quarter where that serves and no other way round is asked for - no bond length, ring, double bond or configuration changed, and never drawn smaller; a structure that does not come nearer is left as drawn, which is said; "wide" (Wide): the same, twice as wide as high; "tall" (Tall): the same, twice as high as wide; {"w": 3, "h": 2}: the same, toward any other width to height.',
    );
  });
});

describe("what is asked, read", () => {
  it("takes every option left out at its first choice: none given at all is the key's record", () => {
    for (const given of [undefined, null, {}]) expect(optionsRead(given)).toEqual({ ok: true, options: { labels: "auto", wayRound: "standard", skeleton: "auto", hydrogens: "auto", perspective: "auto", chairs: "auto", shape: "asItComes", reaction: "own" } });
    expect(optionsRead({ labels: "drawnOut" })).toEqual({ ok: true, options: { labels: "drawnOut", wayRound: "standard", skeleton: "auto", hydrogens: "auto", perspective: "auto", chairs: "auto", shape: "asItComes", reaction: "own" } });
    expect(optionsRead({ perspective: "auto", chairs: "flat" })).toEqual({ ok: true, options: { labels: "auto", wayRound: "standard", skeleton: "auto", hydrogens: "auto", perspective: "auto", chairs: "flat", shape: "asItComes", reaction: "own" } });
    expect(optionsRead({ labels: "drawnOut", perspective: "auto", chairs: "flat" })).toEqual({ ok: true, options: { labels: "drawnOut", wayRound: "standard", skeleton: "auto", hydrogens: "auto", perspective: "auto", chairs: "flat", shape: "asItComes", reaction: "own" } });
    expect(optionsRead({ labels: "byName" })).toEqual({ ok: true, options: { labels: "byName", wayRound: "standard", skeleton: "auto", hydrogens: "auto", perspective: "auto", chairs: "auto", shape: "asItComes", reaction: "own" } });
    expect(optionsRead({ labels: "kept" })).toEqual({ ok: true, options: { labels: "kept", wayRound: "standard", skeleton: "auto", hydrogens: "auto", perspective: "auto", chairs: "auto", shape: "asItComes", reaction: "own" } });
    expect(optionsRead({ wayRound: "asItLies" })).toEqual({ ok: true, options: { labels: "auto", wayRound: "asItLies", skeleton: "auto", hydrogens: "auto", perspective: "auto", chairs: "auto", shape: "asItComes", reaction: "own" } });
  });

  it("reads a bond named to lie level or upright to the bond's id, as the screen picks it and a conversation gives it", () => {
    expect(optionsRead({ wayRound: { bond: "bond:12", lies: "level" } })).toEqual({ ok: true, options: { labels: "auto", wayRound: { bond: 12, lies: "level" }, skeleton: "auto", hydrogens: "auto", perspective: "auto", chairs: "auto", shape: "asItComes", reaction: "own" } });
    expect(optionsRead({ wayRound: { lies: "upright", bond: "bond:3" } })).toEqual({ ok: true, options: { labels: "auto", wayRound: { bond: 3, lies: "upright" }, skeleton: "auto", hydrogens: "auto", perspective: "auto", chairs: "auto", shape: "asItComes", reaction: "own" } });
    // (the screen's pick is the conversation's form, word for word)
    expect(bondGiven(12, "level")).toEqual({ bond: "bond:12", lies: "level" });
    expect(optionsRead({ wayRound: bondGiven(12, "level") })).toEqual(optionsRead({ wayRound: { bond: "bond:12", lies: "level" } }));
  });

  it("refuses a bond named otherwise, saying how it is named", () => {
    const head = '"wayRound" is one of "standard", "asItLies", or {"bond": "bond:7", "lies": "level"} or {"bond": "bond:7", "lies": "upright"}';
    expect(optionsRead({ wayRound: "level" })).toEqual({ ok: false, why: `${head}, not "level"` });
    expect(optionsRead({ wayRound: 12 })).toEqual({ ok: false, why: `${head}, not 12` });
    expect(optionsRead({ wayRound: { bond: "bond:12", lies: "flat" } })).toEqual({ ok: false, why: `${head}: "lies" is "level" or "upright", not "flat"` });
    expect(optionsRead({ wayRound: { bond: 12, lies: "level" } })).toEqual({ ok: false, why: `${head}: "bond" is a bond's name, as bond:7, not 12` });
    expect(optionsRead({ wayRound: { bond: "atom:12", lies: "level" } })).toEqual({ ok: false, why: `${head}: "atom:12" names no bond: a bond is named as bond:7` });
    expect(optionsRead({ wayRound: { bond: "bond:12", lies: "level", by: 30 } })).toEqual({ ok: false, why: `${head}: it takes "bond" and "lies" only, not "by"` });
    const bad = optionsRead({ wayRound: { bond: "bond:x", lies: "level" } });
    expect(bad.ok).toBe(false);
    expect(!bad.ok && bad.why.startsWith(`${head}: `)).toBe(true);
  });

  it("gives a new record each time, never the key's own", () => {
    const read = optionsRead({});
    expect(read.ok && read.options).not.toBe(CLEAN_UP_DEFAULTS);
  });

  it("refuses an option the table has not, naming it and the options there are", () => {
    expect(optionsRead({ outline: "square" })).toEqual({ ok: false, why: 'Clean-up has no option "outline": only "labels", "wayRound", "skeleton", "hydrogens", "perspective", "chairs", "shape", "reaction"' });
    // (one known beside it: still refused, nothing taken)
    expect(optionsRead({ labels: "drawnOut", outline: "square" })).toEqual({ ok: false, why: 'Clean-up has no option "outline": only "labels", "wayRound", "skeleton", "hydrogens", "perspective", "chairs", "shape", "reaction"' });
  });

  it("refuses a value an option has not, naming the option, its values and what was given", () => {
    expect(optionsRead({ labels: "Written by name" })).toEqual({ ok: false, why: '"labels" is one of "auto", "byName", "byNameAlkylsDrawn", "drawnOut", "kept", not "Written by name"' });
    expect(optionsRead({ chairs: "Flat" })).toEqual({ ok: false, why: '"chairs" is one of "auto", "flat", not "Flat"' });
    expect(optionsRead({ labels: 1 })).toEqual({ ok: false, why: '"labels" is one of "auto", "byName", "byNameAlkylsDrawn", "drawnOut", "kept", not 1' });
    expect(optionsRead({ labels: null })).toEqual({ ok: false, why: '"labels" is one of "auto", "byName", "byNameAlkylsDrawn", "drawnOut", "kept", not null' });
  });

  it("reads Written by name, alkyls drawn as the screen names it to its own value, beside Written by name", () => {
    expect(optionsRead({ labels: "byNameAlkylsDrawn" })).toEqual({ ok: true, options: { ...CLEAN_UP_DEFAULTS, labels: "byNameAlkylsDrawn" } });
    expect(optionsRead({ labels: "byName" })).toEqual({ ok: true, options: { ...CLEAN_UP_DEFAULTS, labels: "byName" } });
  });

  it("refuses what is no object", () => {
    for (const given of ["drawnOut", 3, ["labels"]]) expect(optionsRead(given)).toEqual({ ok: false, why: 'Give the options as an object, as {"labels": "drawnOut"}' });
  });
});
