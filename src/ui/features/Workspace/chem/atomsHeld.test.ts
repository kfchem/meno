/**
 * What a drawing holds, atom for atom (./atomsHeld), and what every whole layout is held to: a label that would stand for other atoms
 * than its group is not written, and a drawing that would not hold the structure's own atoms is not made - the structure left as it is,
 * and said so. Known answers, counted by hand; a label by the atoms
 * *Expand abbreviation* draws out of it.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import type { Contraction } from "../../../../lib/chem/contract";
import { createWorkspaceDocument, emptyWorkspaceDocument, expandAbbreviation, groupHeldAt } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Atom, Bond, Model } from "../store/types";
import { atomsHeld, sameAtomsHeld } from "./atomsHeld";
import { cleanUp, laidOut, NOT_ITS_ATOMS } from "./cleanUp";
import { measured } from "../../../../testing/timeouts";

// (the groups a Clean-up writes, put wrong here to see the drawing refused: none, unless a test sets it)
const wrong = vi.hoisted(() => ({ labels: null as Contraction[] | null, lost: false }));
vi.mock("../../../../lib/chem/contract", async (own) => {
  const real = await own<typeof import("../../../../lib/chem/contract")>();
  return { ...real, labelTrials: (...asked: Parameters<typeof real.labelTrials>) => (wrong.labels ? [wrong.labels][Symbol.iterator]() : real.labelTrials(...asked)) };
});
// (and a layout that leaves the last atom out, where a test asks for one)
vi.mock("./engineLayout", async (own) => {
  const real = await own<typeof import("./engineLayout")>();
  return {
    ...real,
    relayingFrom: function* (...asked: Parameters<typeof real.relayingFrom>): ReturnType<typeof real.relayingFrom> {
      const change = yield* real.relayingFrom(...asked);
      return wrong.lost ? { ...change, removed: [asked[1].atoms[asked[1].atoms.length - 1].id] } : change;
    },
  };
});
afterEach(() => Object.assign(wrong, { labels: null, lost: false }));

const atom = (id: number, x: number, y: number, el = "C", more: Partial<Atom> = {}): Atom => ({ id, x, y, r: 0.9, el, ...more });
const bond = (id: number, a: number, b: number, order: Bond["order"] = 1): Bond => ({ id, a, b, order });
const said = (m: Model) => Object.fromEntries(atomsHeld(m));
/** A label on `on`, an atom beside it. */
const labelOn = (label: string, on: string): Model => ({ atoms: [atom(1, 0, 0, label), atom(2, 1.3, 0.75, on)], bonds: [bond(3, 1, 2)] });

describe("what a drawing holds", () => {
  it("counts an H drawn and an H not drawn alike, each isotope by its mass number", () => {
    // ethanol, its O-H drawn; ethanol-O-d; ethanol with a 13C
    const ethanol = (h: Partial<Atom>, c: Partial<Atom> = {}): Model => ({
      atoms: [atom(1, 0, 0, "C", c), atom(2, 1.3, 0.75), atom(3, 2.6, 0, "O"), atom(4, 3.9, 0.75, "H", h)],
      bonds: [bond(5, 1, 2), bond(6, 2, 3), bond(7, 3, 4)],
    });
    expect(said(ethanol({}))).toEqual({ C: 2, H: 6, O: 1 });
    expect(said(ethanol({ isotope: 2 }))).toEqual({ C: 2, H: 5, O: 1, "2H": 1 });
    expect(said(ethanol({}, { isotope: 13 }))).toEqual({ "13C": 1, C: 1, H: 6, O: 1 });
    expect(sameAtomsHeld(ethanol({}), ethanol({ isotope: 2 }))).toBe(false);
    // (an H of an aluminium, which no count gives it: there where it is drawn only)
    const alane = (h: boolean): Model => ({ atoms: [atom(1, 0, 0), atom(2, 1.3, 0.75, "Al"), atom(3, 2.6, 0), ...(h ? [atom(4, 1.3, 2.2, "H")] : [])], bonds: [bond(5, 1, 2), bond(6, 2, 3), ...(h ? [bond(7, 2, 4)] : [])] });
    expect([said(alane(true)), said(alane(false))]).toEqual([{ C: 2, H: 7, Al: 1 }, { C: 2, H: 6, Al: 1 }]);
  });

  it("counts a label as its group, on the atom it is on: Boc, NHBoc, CF3; PPh3 on palladium; one Meno has no group for as the label it is", () => {
    // (on a methyl's carbon)
    expect(said(labelOn("Boc", "C"))).toEqual({ C: 6, H: 12, O: 2 });
    expect(said(labelOn("NHBoc", "C"))).toEqual({ C: 6, H: 13, N: 1, O: 2 });
    expect(said(labelOn("CF3", "C"))).toEqual({ C: 2, H: 3, F: 3 });
    expect(said(labelOn("PPh3", "Pd"))).toEqual({ C: 18, H: 15, P: 1, Pd: 1 });
    expect(said(labelOn("R", "C"))).toEqual({ R: 1, C: 1, H: 3 });
  });

  it("counts a label as Expand abbreviation draws it out, a label of every kind on a carbon, an N and a metal", () => {
    const LABELS = ["Me", "tBu", "Ph", "Boc", "TBS", "NO2", "CO2Me", "NHBoc", "N(iPr)2", "OTBS", "PPh2", "PPh3", "PCy3", "AlHiBu", "AliBu2", "SiHEt2", "MgBr", "Bpin", "OCD3", "Cp", "Cp*", "cod", "bpy", "dppf", "IMes", "en", "NHSO2CF3"];
    for (const label of LABELS)
      for (const on of ["C", "N", "Pd", "Na"]) {
        const m = labelOn(label, on);
        const out = expandAbbreviation({ ...emptyWorkspaceDocument(), model: m, nextId: 10 }, 1).model;
        expect(out.atoms.length, label).toBeGreaterThan(m.atoms.length - 1);
        expect(said(m), `${label} on ${on}`).toEqual(said(out));
      }
  }, measured(1_850));

  it("counts Pr, Ac, Fm, Ts and At as the element where the atom holds no group, and as the group where it does", () => {
    // (on a methyl's carbon: butane, acetone, methyl tolyl sulfone; Fm and At as Expand abbreviation draws them)
    const HELD: [string, Record<string, number>][] = [["Pr", { C: 4, H: 10 }], ["Ac", { C: 3, H: 6, O: 1 }], ["Ts", { C: 8, H: 10, O: 2, S: 1 }]];
    for (const label of ["Pr", "Ac", "Fm", "Ts", "At"]) for (const on of ["C", "N", "Pd"]) {
      const m = labelOn(label, on);
      expect(said(m)[label], `${label} on ${on}, the element`).toBe(1);
      const held = { ...m, atoms: m.atoms.map((a) => (a.id === 1 ? { ...a, abbrev: groupHeldAt({ ...emptyWorkspaceDocument(), model: m }, 1, label) } : a)) };
      const out = expandAbbreviation({ ...emptyWorkspaceDocument(), model: held, nextId: 10 }, 1).model;
      expect(out.atoms.length, label).toBeGreaterThan(2);
      expect(said(held), `${label}, the group`).toEqual(said(out));
      expect(said(held)[label], label).toBeUndefined();
      const known = HELD.find(([l]) => l === label);
      if (known && on === "C") expect(said(held), label).toEqual(known[1]);
    }
  });

  it("is the same of rings and of an allyl bound atom by atom to Pr, Ac or Fm, the metals, as to iron: laid out every way, none refused; propylbenzene by the label Pr is propylbenzene", async () => {
    const LABELS = ["auto", "byName", "byNameAlkylsDrawn", "drawnOut", "kept"] as const;
    const ring = (from: number, y: number) => Array.from({ length: 5 }, (_, i) => atom(from + i, 0.85 * Math.sin((2 * Math.PI * i) / 5), y + 0.4 * Math.cos((2 * Math.PI * i) / 5)));
    const round = (from: number, id: number) => Array.from({ length: 5 }, (_, i) => bond(id + i, from + i, from + ((i + 1) % 5), i === 0 || i === 2 ? 2 : 1));
    for (const metal of ["Fe", "Pr", "Ac", "Fm"]) {
      const rings: Model = { atoms: [atom(1, 0, 0, metal), ...ring(2, 1.5), ...ring(7, -1.5)], bonds: [...round(2, 20), ...round(7, 30), ...Array.from({ length: 10 }, (_, i) => bond(40 + i, 1, 2 + i))] };
      const allyl: Model = { atoms: [atom(1, 0, 0, metal), atom(2, -1.2, 1.4), atom(3, 0, 1.9), atom(4, 1.2, 1.4), atom(5, -1.2, -1, "Cl"), atom(6, 1.2, -1, "Cl")], bonds: [bond(11, 2, 3, 2), bond(12, 3, 4), bond(13, 1, 2), bond(14, 1, 3), bond(15, 1, 4), bond(16, 1, 5), bond(17, 1, 6)] };
      for (const [name, m] of [["two rings", rings], ["an allyl", allyl]] as const)
        for (const labels of LABELS) {
          const doc = createWorkspaceDocument();
          doc.reset({ ...doc.getState(), model: m, nextId: 100 });
          const store = createEditorStore(doc);
          connectStoreToDocument(store, doc);
          await cleanUp(store, null, { ...CLEAN_UP_DEFAULTS, labels });
          expect(said(store.getState().model), `${name} on ${metal}, ${labels}`).toEqual(said(m));
          expect(store.getState().model.atoms.some((a) => a.el === metal && !a.abbrev), `${name} on ${metal}, ${labels}`).toBe(true);
        }
    }
    const benzene = Array.from({ length: 6 }, (_, i) => atom(i + 1, 1.5 * Math.cos((Math.PI * i) / 3), 1.5 * Math.sin((Math.PI * i) / 3)));
    const typed: Model = { atoms: [...benzene, atom(7, 3, 0, "Pr")], bonds: [...Array.from({ length: 6 }, (_, i) => bond(11 + i, i + 1, ((i + 1) % 6) + 1, i % 2 ? 1 : 2)), bond(20, 1, 7)] };
    const held: Model = { ...typed, atoms: typed.atoms.map((a) => (a.id === 7 ? { ...a, abbrev: groupHeldAt({ ...emptyWorkspaceDocument(), model: typed }, 7, "Pr") } : a)) };
    expect(said(held)).toEqual({ C: 9, H: 12 });
    expect(said(await laidOut(held))).toEqual({ C: 9, H: 12 });
  }, measured(1_550));

  it("is the same of a ring bound to a metal atom by atom and by one bond to its centre: ferrocene drawn with ten bonds, cleaned up", async () => {
    // (cyclopentadiene's six H each, as the rings are drawn, neutral)
    const ring = (from: number, y: number) => Array.from({ length: 5 }, (_, i) => atom(from + i, 0.85 * Math.sin((2 * Math.PI * i) / 5), y + 0.4 * Math.cos((2 * Math.PI * i) / 5)));
    const round = (from: number, id: number) => Array.from({ length: 5 }, (_, i) => bond(id + i, from + i, from + ((i + 1) % 5), i === 0 || i === 2 ? 2 : 1));
    const ferrocene: Model = {
      atoms: [atom(1, 0, 0, "Fe"), ...ring(2, 1.5), ...ring(7, -1.5)],
      bonds: [...round(2, 20), ...round(7, 30), ...Array.from({ length: 10 }, (_, i) => bond(40 + i, 1, 2 + i))],
    };
    const laid = await laidOut(ferrocene);
    expect(laid.bonds.filter((b) => b.endpoints?.length)).toHaveLength(2);
    expect([said(ferrocene), said(laid)]).toEqual([{ Fe: 1, C: 10, H: 10 }, { Fe: 1, C: 10, H: 10 }]);
    // (a file that states each CH's valence, the bond to the iron in it - five, and four at the one with no double bond: C10H10Fe, and
    //  held to that - a carbon that lost its bond and kept its five would have two H)
    const five = (m: Model, less = 0): Model => ({ ...m, atoms: m.atoms.map((a) => (a.el === "C" ? { ...a, valence: ((a.id - 2) % 5 === 4 ? 4 : 5) - less } : a)) });
    expect([said(five(ferrocene)), said(await laidOut(five(ferrocene)))]).toEqual([{ Fe: 1, C: 10, H: 10 }, { Fe: 1, C: 10, H: 10 }]);
    expect([sameAtomsHeld(five(ferrocene), five(laid, 1)), sameAtomsHeld(five(ferrocene), five(laid))]).toEqual([true, false]);
  });
});

describe("a layout that would not hold the structure's atoms", () => {
  it("is not made: a trimethylsilyl put as TES stays drawn; written as TMS, it is; and a layout that left an atom out is refused, the structure as it was drawn, and said why", async () => {
    // but-3-yn-1-yl(trimethyl)silane's chain and silyl, drawn awry
    const m: Model = {
      atoms: [atom(1, 0, 0), atom(2, 1.5, 0.4), atom(3, 2.4, -0.6), atom(4, 4, 0, "Si"), atom(5, 5.2, 0.8), atom(6, 4.4, -1.4), atom(7, 3.8, 1.5)],
      bonds: [bond(11, 1, 2, 3), bond(12, 2, 3), bond(13, 3, 4), bond(14, 4, 5), bond(15, 4, 6), bond(16, 4, 7)],
    };
    const run = async (label: string) => {
      wrong.labels = [{ atoms: [3, 4, 5, 6], at: 3, label }];
      const doc = createWorkspaceDocument();
      doc.reset({ ...doc.getState(), model: m, nextId: 100 });
      const store = createEditorStore(doc);
      connectStoreToDocument(store, doc);
      const refused = await cleanUp(store).then(() => "", (e: Error) => e.message);
      return { refused, model: store.getState().model, steps: doc.history().undoDepth };
    };
    const tes = await run("TES");
    expect([tes.refused, tes.model.atoms.map((a) => a.el), said(tes.model)]).toEqual(["", m.atoms.map((a) => a.el), said(m)]);
    wrong.lost = true;
    expect(await run("TMS")).toEqual({ refused: `Clean-up left C6H12Si as drawn: ${NOT_ITS_ATOMS}.`, model: m, steps: 0 });
    wrong.lost = false;
    const tms = await run("TMS");
    expect(tms.refused).toBe("");
    expect(tms.model.atoms.map((a) => a.el)).toEqual(["C", "C", "C", "TMS"]);
  });
});
