import { describe, expect, it } from "vitest";
import { bondGiven, CLEAN_UP_DEFAULTS, CLEAN_UP_ROWS, optionsForm, optionsRead, rowsFor, type CleanUpFacts } from "./cleanUpOptions";

// What one Clean-up is asked, from one table (docs/EDITOR-2D.md, *Clean up with options*): the screen's rows, the form a conversation
// is told and the record the door takes, all read from it. Known answers, written out.

describe("the options of one Clean-up", () => {
  it("are Labels (Auto, Written by name, Written by name, alkyls drawn, Drawn out, Kept as written), Way round (Standard, As it lies, This bond level, This bond upright), Hydrogens (Auto, Fewer, None), Perspective (Auto, Flat), Chairs (Auto, Flat) and Reaction (Each on its own, Alike across the arrow), in that order; the first choice of each is the key's", () => {
    expect(CLEAN_UP_ROWS.map((r) => [r.field, r.name, r.choices.map((c) => `${c.value}=${c.name}`)])).toEqual([
      ["labels", "Labels", ["auto=Auto", "byName=Written by name", "byNameAlkylsDrawn=Written by name, alkyls drawn", "drawnOut=Drawn out", "kept=Kept as written"]],
      ["wayRound", "Way round", ["standard=Standard", "asItLies=As it lies", "level=This bond level", "upright=This bond upright"]],
      ["hydrogens", "Hydrogens", ["auto=Auto", "fewer=Fewer", "none=None"]],
      ["perspective", "Perspective", ["auto=Auto", "flat=Flat"]],
      ["chairs", "Chairs", ["auto=Auto", "flat=Flat"]],
      ["reaction", "Reaction", ["own=Each on its own", "alike=Alike across the arrow"]],
    ]);
    expect(CLEAN_UP_DEFAULTS).toEqual({ labels: "auto", wayRound: "standard", hydrogens: "auto", perspective: "auto", chairs: "auto", reaction: "own" });
    expect(Object.isFrozen(CLEAN_UP_DEFAULTS)).toBe(true);
  });

  it("are listed only where they can change something: Chairs only where a structure holds a sugar unit, none for a part", () => {
    const names = (facts: Omit<CleanUpFacts, "turnable" | "bond" | "reaction" | "stereoH" | "bridged">) => rowsFor({ ...facts, turnable: false, bond: false, reaction: false, stereoH: false, bridged: false }).map((r) => r.name);
    expect(names({ whole: true, sugar: false })).toEqual(["Labels"]);
    expect(names({ whole: true, sugar: true })).toEqual(["Labels", "Chairs"]);
    expect(names({ whole: false, sugar: true })).toEqual([]);
    expect(names({ whole: false, sugar: false })).toEqual([]);
  });

  it("list Way round with the choices that can turn: As it lies for a whole structure, the bond's two where a bond is named, none in perspective", () => {
    const way = (facts: Omit<CleanUpFacts, "sugar" | "reaction" | "stereoH" | "bridged">) => rowsFor({ ...facts, sugar: false, reaction: false, stereoH: false, bridged: false }).find((r) => r.field === "wayRound")?.choices.map((c) => c.name);
    expect(way({ whole: true, turnable: true, bond: false })).toEqual(["Standard", "As it lies"]);
    expect(way({ whole: true, turnable: true, bond: true })).toEqual(["Standard", "As it lies", "This bond level", "This bond upright"]);
    // (a part: no As it lies; its bond's two only where a bond is named)
    expect(way({ whole: false, turnable: true, bond: true })).toEqual(["Standard", "This bond level", "This bond upright"]);
    expect(way({ whole: false, turnable: true, bond: false })).toBeUndefined();
    // (a ring system in perspective is never turned: the row not listed at all - Standard alone changes nothing)
    expect(way({ whole: true, turnable: false, bond: true })).toBeUndefined();
    expect(way({ whole: false, turnable: false, bond: true })).toBeUndefined();
    // (a row listed keeps its first choice first)
    expect(rowsFor({ whole: false, sugar: false, turnable: true, bond: true, reaction: false, stereoH: false, bridged: false }).map((r) => r.name)).toEqual(["Way round"]);
  });

  it("list Reaction, last, only where a whole structure lies in a step whose atom map is made: both its choices, Each on its own first", () => {
    const rows = (whole: boolean, reaction: boolean) => rowsFor({ whole, sugar: true, turnable: false, bond: false, reaction, stereoH: false, bridged: false }).map((r) => `${r.name}: ${r.choices.map((c) => c.name).join(", ")}`);
    expect(rows(true, true)).toEqual(["Labels: Auto, Written by name, Written by name, alkyls drawn, Drawn out, Kept as written", "Chairs: Auto, Flat", "Reaction: Each on its own, Alike across the arrow"]);
    expect(rows(true, false)).toEqual(["Labels: Auto, Written by name, Written by name, alkyls drawn, Drawn out, Kept as written", "Chairs: Auto, Flat"]);
    // (a part: none)
    expect(rows(false, true)).toEqual([]);
  });
});

describe("the Hydrogens option", () => {
  it("is listed, after Way round, for whole structures one of which holds a stereocentre its drawing states with an H of its own - not for a part - and nowhere else", () => {
    const rows = (whole: boolean, stereoH: boolean) => rowsFor({ whole, sugar: false, turnable: true, bond: true, reaction: false, stereoH, bridged: false }).map((r) => r.name);
    expect(rows(true, true)).toEqual(["Labels", "Way round", "Hydrogens"]);
    expect(rows(true, false)).toEqual(["Labels", "Way round"]);
    expect(rows(false, true)).toEqual(["Way round"]);
    expect(rows(false, false)).toEqual(["Way round"]);
    expect(rowsFor({ whole: true, sugar: false, turnable: true, bond: false, reaction: false, stereoH: true, bridged: false }).find((r) => r.field === "hydrogens")?.choices.map((c) => c.name)).toEqual(["Auto", "Fewer", "None"]);
  });

  it("is read from what a conversation gives as from the screen's picks: Auto left out, each of the three by its value, any other refused", () => {
    expect(optionsRead({})).toEqual({ ok: true, options: CLEAN_UP_DEFAULTS });
    for (const v of ["auto", "fewer", "none"] as const) expect(optionsRead({ hydrogens: v })).toEqual({ ok: true, options: { ...CLEAN_UP_DEFAULTS, hydrogens: v } });
    expect(optionsRead({ hydrogens: "medium" })).toEqual({ ok: false, why: '"hydrogens" is one of "auto", "fewer", "none", not "medium"' });
  });
});

describe("the Perspective option", () => {
  it("is listed, after Hydrogens and before Chairs, for whole structures one of which holds a bridged ring system - not for a part - and nowhere else", () => {
    const rows = (whole: boolean, bridged: boolean) => rowsFor({ whole, sugar: true, turnable: false, bond: false, reaction: false, stereoH: true, bridged }).map((r) => r.name);
    expect(rows(true, true)).toEqual(["Labels", "Hydrogens", "Perspective", "Chairs"]);
    expect(rows(true, false)).toEqual(["Labels", "Hydrogens", "Chairs"]);
    expect(rows(false, true)).toEqual([]);
  });

  it("is read from what a conversation gives as from the screen's picks: Auto left out, Flat by its value, any other refused", () => {
    for (const v of ["auto", "flat"] as const) expect(optionsRead({ perspective: v })).toEqual({ ok: true, options: { ...CLEAN_UP_DEFAULTS, perspective: v } });
    expect(optionsRead({ perspective: "none" })).toEqual({ ok: false, why: '"perspective" is one of "auto", "flat", not "none"' });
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
      if (!ofBond.length) expect(p).toMatchObject({ type: "string", enum: plain });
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
  });
});

describe("what is asked, read", () => {
  it("takes every option left out at its first choice: none given at all is the key's record", () => {
    for (const given of [undefined, null, {}]) expect(optionsRead(given)).toEqual({ ok: true, options: { labels: "auto", wayRound: "standard", hydrogens: "auto", perspective: "auto", chairs: "auto", reaction: "own" } });
    expect(optionsRead({ labels: "drawnOut" })).toEqual({ ok: true, options: { labels: "drawnOut", wayRound: "standard", hydrogens: "auto", perspective: "auto", chairs: "auto", reaction: "own" } });
    expect(optionsRead({ chairs: "flat" })).toEqual({ ok: true, options: { labels: "auto", wayRound: "standard", hydrogens: "auto", perspective: "auto", chairs: "flat", reaction: "own" } });
    expect(optionsRead({ labels: "drawnOut", chairs: "flat" })).toEqual({ ok: true, options: { labels: "drawnOut", wayRound: "standard", hydrogens: "auto", perspective: "auto", chairs: "flat", reaction: "own" } });
    expect(optionsRead({ labels: "byName" })).toEqual({ ok: true, options: { labels: "byName", wayRound: "standard", hydrogens: "auto", perspective: "auto", chairs: "auto", reaction: "own" } });
    expect(optionsRead({ labels: "kept" })).toEqual({ ok: true, options: { labels: "kept", wayRound: "standard", hydrogens: "auto", perspective: "auto", chairs: "auto", reaction: "own" } });
    expect(optionsRead({ wayRound: "asItLies" })).toEqual({ ok: true, options: { labels: "auto", wayRound: "asItLies", hydrogens: "auto", perspective: "auto", chairs: "auto", reaction: "own" } });
  });

  it("reads a bond named to lie level or upright to the bond's id, as the screen picks it and a conversation gives it", () => {
    expect(optionsRead({ wayRound: { bond: "bond:12", lies: "level" } })).toEqual({ ok: true, options: { labels: "auto", wayRound: { bond: 12, lies: "level" }, hydrogens: "auto", perspective: "auto", chairs: "auto", reaction: "own" } });
    expect(optionsRead({ wayRound: { lies: "upright", bond: "bond:3" } })).toEqual({ ok: true, options: { labels: "auto", wayRound: { bond: 3, lies: "upright" }, hydrogens: "auto", perspective: "auto", chairs: "auto", reaction: "own" } });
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
    expect(optionsRead({ shape: "square" })).toEqual({ ok: false, why: 'Clean-up has no option "shape": only "labels", "wayRound", "hydrogens", "perspective", "chairs", "reaction"' });
    // (one known beside it: still refused, nothing taken)
    expect(optionsRead({ labels: "drawnOut", shape: "square" })).toEqual({ ok: false, why: 'Clean-up has no option "shape": only "labels", "wayRound", "hydrogens", "perspective", "chairs", "reaction"' });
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
