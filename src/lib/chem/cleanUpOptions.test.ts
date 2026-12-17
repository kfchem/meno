import { describe, expect, it } from "vitest";
import { CLEAN_UP_DEFAULTS, CLEAN_UP_ROWS, optionsForm, optionsRead, rowsFor } from "./cleanUpOptions";

// What one Clean-up is asked, from one table (docs/EDITOR-2D.md, *Clean up with options*): the screen's rows, the form a conversation
// is told and the record the door takes, all read from it. Known answers, written out.

describe("the options of one Clean-up", () => {
  it("are Labels (Auto, Written by name, Written by name, alkyls drawn, Drawn out, Kept as written) and Chairs (Auto, Flat), in that order; the first choice of each is the key's", () => {
    expect(CLEAN_UP_ROWS.map((r) => [r.field, r.name, r.choices.map((c) => `${c.value}=${c.name}`)])).toEqual([
      ["labels", "Labels", ["auto=Auto", "byName=Written by name", "byNameAlkylsDrawn=Written by name, alkyls drawn", "drawnOut=Drawn out", "kept=Kept as written"]],
      ["chairs", "Chairs", ["auto=Auto", "flat=Flat"]],
    ]);
    expect(CLEAN_UP_DEFAULTS).toEqual({ labels: "auto", chairs: "auto" });
    expect(Object.isFrozen(CLEAN_UP_DEFAULTS)).toBe(true);
  });

  it("are listed only where they can change something: Chairs only where a structure holds a sugar unit, none for a part", () => {
    const names = (facts: Parameters<typeof rowsFor>[0]) => rowsFor(facts).map((r) => r.name);
    expect(names({ whole: true, sugar: false })).toEqual(["Labels"]);
    expect(names({ whole: true, sugar: true })).toEqual(["Labels", "Chairs"]);
    expect(names({ whole: false, sugar: true })).toEqual([]);
    expect(names({ whole: false, sugar: false })).toEqual([]);
  });
});

describe("the form a conversation is told the options in", () => {
  it("is the table's: one argument for each option, in its order, its values the choices in theirs, nothing else taken", () => {
    const form = optionsForm();
    expect(form.type).toBe("object");
    expect(form.additionalProperties).toBe(false);
    expect(Object.keys(form.properties)).toEqual(CLEAN_UP_ROWS.map((r) => r.field));
    for (const r of CLEAN_UP_ROWS) {
      expect(form.properties[r.field].type).toBe("string");
      expect(form.properties[r.field].enum).toEqual(r.choices.map((c) => c.value));
      // (each value said with the name the screen gives it)
      for (const c of r.choices) expect(form.properties[r.field].description).toContain(`"${c.value}" (${c.name})`);
    }
    expect(form.description).toContain("first value");
  });

  it("says each option's choices as the screen names them, word for word", () => {
    expect(optionsForm().properties.labels.description).toBe(
      'Labels: groups such as OAc, OBz or PPh3. "auto" (Auto): each group a chemist would write by name written so, where that hides less, and a lone ion such as PF6- as its formula; a label already there that would not be written so drawn out; "byName" (Written by name): every group that has a name written by it, methyl and ethyl too, the largest first, as long as two atoms stay drawn beside it; "byNameAlkylsDrawn" (Written by name, alkyls drawn): as Written by name, except that an alkyl on a carbon - methyl, ethyl, isopropyl, tert-butyl - stays drawn, and a group holding a ring, such as Ph, is written only where the structure has another ring (a protecting group such as OTs always): OMe, OAc, NHBoc, OTBS, CF3 written; toluene drawn; anisole\'s ring drawn, its OMe written; "drawnOut" (Drawn out): no group written by name: each drawn out where its label would stand, as a structure placed from a SMILES is, a label already there too; "kept" (Kept as written): every label already there kept with its words, no other written, the rest laid out round them.',
    );
    expect(optionsForm().properties.chairs.description).toBe(
      'Chairs: sugar rings. "auto" (Auto): each sugar ring a chair where it is known which chair, else flat with wedges; a chair or Haworth ring drawn by hand kept; "flat" (Flat): every sugar ring flat with wedges, and a chair or Haworth ring drawn by hand laid flat too.',
    );
  });
});

describe("what is asked, read", () => {
  it("takes every option left out at its first choice: none given at all is the key's record", () => {
    for (const given of [undefined, null, {}]) expect(optionsRead(given)).toEqual({ ok: true, options: { labels: "auto", chairs: "auto" } });
    expect(optionsRead({ labels: "drawnOut" })).toEqual({ ok: true, options: { labels: "drawnOut", chairs: "auto" } });
    expect(optionsRead({ chairs: "flat" })).toEqual({ ok: true, options: { labels: "auto", chairs: "flat" } });
    expect(optionsRead({ labels: "drawnOut", chairs: "flat" })).toEqual({ ok: true, options: { labels: "drawnOut", chairs: "flat" } });
    expect(optionsRead({ labels: "byName" })).toEqual({ ok: true, options: { labels: "byName", chairs: "auto" } });
    expect(optionsRead({ labels: "kept" })).toEqual({ ok: true, options: { labels: "kept", chairs: "auto" } });
  });

  it("gives a new record each time, never the key's own", () => {
    const read = optionsRead({});
    expect(read.ok && read.options).not.toBe(CLEAN_UP_DEFAULTS);
  });

  it("refuses an option the table has not, naming it and the options there are", () => {
    expect(optionsRead({ shape: "square" })).toEqual({ ok: false, why: 'Clean-up has no option "shape": only "labels", "chairs"' });
    // (one known beside it: still refused, nothing taken)
    expect(optionsRead({ labels: "drawnOut", hydrogens: "none" })).toEqual({ ok: false, why: 'Clean-up has no option "hydrogens": only "labels", "chairs"' });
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
