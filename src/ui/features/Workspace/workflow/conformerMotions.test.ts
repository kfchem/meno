import { describe, expect, it } from "vitest";
import { STYLE_3D } from "../../../../lib/chem/style3d";
import { propertiesSaid } from "../fileActions";
import { structureFileText } from "../exportMade";
import type { Drawn, Molecule3D } from "../store/types";
import { joined } from "../utils/asConformers";
import { readCarried3D } from "../utils/copyPaste";
import { notesOf, solidOf } from "../utils/molecule3d";
import { listsAt, MOTIONS_MOST, motionsBytes, motionsFitting, motionsKept, motionsKey, motionsSaid, rowsOfList } from "../utils/motions";
import { VIBRATION_PEAK, vibrationOffsets } from "../utils/vibration3d";
import { WORLD_PER_ANGSTROM } from "../utils/molecule3d";
import { carriedOf } from "../utils/workspace";
import { setEntries, type SetEntry } from "./entries";
import { runMeno } from "./meno";
import { isFailure, workedOf } from "./programs";
import { resultsOf, type Worked } from "./run";
import { framesMolecule } from "./setTable";
import "../../../../testing/runsThere";

// A conformer set whose conformers each keep their own vibrations - a made-up water, its three conformers' motions told apart by their
// numbers - and every way such a set is made, taken apart and saved.

const ELEMENTS = ["O", "H", "H"];
/** Water as conformer `number`, its H opened out by 0.01 for each. */
const water = (number: number): SetEntry => ({
  compound: 0,
  number,
  atoms: ELEMENTS.map((el) => ({ el, x: 0, y: 0, z: 0 })),
  bonds: [
    { a1: 0, a2: 1, order: 1 },
    { a1: 0, a2: 2, order: 1 },
  ],
  xyz: [0, 0, 0, 0.96, 0, 0, -0.24, 0.93 + 0.01 * number, 0],
});
/** Conformer `n`'s three motions as its program gives them: its first hydrogen along x by `n` hundredths, its second along y by a tenth, twice, thrice. */
const movesOf = (n: number) => [1, 2, 3].map((k) => [0, 0, 0, n / 100, 0, 0, 0, k / 10, 0]);
/** The same as a conformer keeps them: each motion's largest number 1. */
const keptOf = (n: number) => [1, 2, 3].map((k) => [0, 0, 0, Math.round((n / 100 / (k / 10)) * 1000) / 1000, 0, 0, 0, 1, 0]);

/** What a program's reader gives of a frequency job on conformer `n`: its energy, and its vibrations - none where `without`. */
const read = (e: SetEntry, n: number, without = false) => ({
  schema: 1,
  program: "tightbind",
  atoms: ELEMENTS,
  frames: [[...e.xyz]],
  energies: [-5 - 0.001 * n],
  imaginary: [],
  results: without
    ? []
    : [{ id: "vibrations", on: "list", group: "Vibrations", label: "Vibrations", columns: [{ label: "Frequency", quantity: "wavenumber" }], rows: movesOf(n).map((move, k) => ({ cells: [1000 * (k + 1) + n], move })) }],
});
const workedFor = (n: number, without = false): Worked => {
  const e = water(n);
  const done = workedOf("frequencies", e, read(e, n, without), ["tightbind 1.0.0"]);
  if (isFailure(done)) throw new Error(done.why);
  return done as Worked;
};
const asSet = (kept: SetEntry[]) => ({ ...resultsOf({ ok: true, holds: "conformers", kept: kept as Worked[], aside: [], said: "" }, "frequencies").molecules[0], id: 2, at: { x: 0, y: 0 } }) as Molecule3D;
/** The set: conformers 1 to 3, the third the lowest; `without` those no frequencies ran on. */
const set = (without: number[] = []) => asSet([1, 2, 3].map((n) => workedFor(n, without.includes(n))));

/** Each frame's motions as its list shows them, and its frequencies. */
const moves = (m: Molecule3D, f: number) => listsAt(m, f).find((l) => l.id === "vibrations")?.rows.map((r) => r.move);
const frequencies = (m: Molecule3D, f: number) => listsAt(m, f).find((l) => l.id === "vibrations")?.rows.map((r) => r.cells[0]);
const saved = (m: Molecule3D) => JSON.parse(JSON.stringify(carriedOf({ molecules3d: [m], turns3d: {}, frames3d: {} })[0]));

describe("each conformer's own motions", () => {
  it("are kept with three decimals of each one's largest, and listed for the conformer in sight", () => {
    const m = set();
    for (const n of [1, 2, 3]) {
      expect(moves(m, n - 1)).toEqual(keptOf(n));
      expect(frequencies(m, n - 1)).toEqual([1000 + n, 2000 + n, 3000 + n]);
    }
    // (asked again, the same motion: one shown is not begun anew by a redraw)
    expect(moves(m, 1)![0]).toBe(moves(m, 1)![0]);
    expect(listsAt(m, 1)[0]).toBe(listsAt(m, 1)[0]);
  });

  it("are listed for a molecule by itself too, one conformer or a set of molecules, as its file opened lists them", () => {
    for (const holds of ["molecules", "conformers"] as const) {
      const out = resultsOf({ ok: true, holds, kept: [workedFor(1)], aside: [], said: "" }, "frequencies").molecules;
      expect(out.length).toBe(1);
      const m = { ...out[0], id: 2, at: { x: 0, y: 0 } } as Molecule3D;
      expect(listsAt(m, 0).map((l) => [l.group, l.label, l.rows.length]), holds).toEqual([["Vibrations", "Vibrations", 3]]);
      expect(frequencies(m, 0), holds).toEqual([1001, 2001, 3001]);
      // (each move there itself, three numbers an atom - not one still to be asked of its file)
      expect(moves(m, 0)!.every((move) => Array.isArray(move) && move.length === 9), holds).toBe(true);
    }
  });

  it("a conformer none were worked out for has no list, and shuts none opened on another", () => {
    const m = set([2]);
    expect(listsAt(m, 1)).toEqual([]);
    expect(moves(m, 0)).toEqual(keptOf(1));
    expect(moves(m, 2)).toEqual(keptOf(3));
    expect(rowsOfList(m, "vibrations")).toBe(3);
    expect(rowsOfList(m, "orbitals")).toBe(0);
    expect(motionsSaid(m)).toEqual([]);
  });

  it("go with their conformer through the steps that sort, choose and leave out", () => {
    const entries = setEntries([set()], "conformers");
    for (const [step, settings] of [["rank", { property: "energy", order: "lowest first", keep: 3, within: "each group" }], ["energy-window", { window: 0.7 }], ["filter", { conditions: "energy < -5.0015", match: "all" }]] as const) {
      const out = runMeno(step, entries, "conformers", settings);
      if (!out.ok) throw new Error(`${step}: ${out.said}`);
      expect(out.kept.length, step).toBeGreaterThan(1);
      const m = asSet(out.kept);
      m.numbers!.forEach((_, f) => {
        // (told by its first frequency, which conformer it was)
        const was = (frequencies(m, f)![0] as number) - 1000;
        expect(m.energies![f]).toBeCloseTo(-5 - 0.001 * was, 9);
        expect(moves(m, f)).toEqual(keptOf(was));
      });
    }
  });

  it("go with a conformer taken out alone, or some taken out together", () => {
    const m = set([2]);
    const third = { ...framesMolecule(m, [2]), id: 5, at: { x: 0, y: 0 } } as Molecule3D;
    expect(moves(third, 0)).toEqual(keptOf(3));
    const two = { ...framesMolecule(m, [2, 1]), id: 6, at: { x: 0, y: 0 } } as Molecule3D;
    expect(moves(two, 0)).toEqual(keptOf(3));
    expect(listsAt(two, 1)).toEqual([]);
    // (and back in a set again)
    const [entry] = setEntries([third], "conformers");
    expect(moves(asSet([entry]), 0)).toEqual(keptOf(3));
  });

  it("are never carried onto another geometry or species: gone with the rest of their calculation", () => {
    const entries = setEntries([set()], "conformers");
    expect(entries[0].properties!.modes).toBeDefined();
    const other = runMeno("species", entries, "conformers", { charge: "1", multiplicity: "2" });
    if (!other.ok) throw new Error(other.said);
    for (const e of other.kept) expect([e.properties?.vibrations, e.properties?.modes]).toEqual([undefined, undefined]);
    const moved = entries[0].xyz.map((v, i) => (i === 3 ? v + 0.05 : v));
    const again = workedOf("optimise", entries[0], { ...read(entries[0], 1, true), frames: [moved] }, ["tightbind 1.0.0"]);
    if (isFailure(again)) throw new Error(again.why);
    expect([(again as Worked).properties?.vibrations, (again as Worked).properties?.modes]).toEqual([undefined, undefined]);
    // (worked out at their own geometry again, for an energy: theirs still)
    const energy = workedOf("energy", entries[1], read(entries[1], 2, true), ["tightbind 1.0.0"]);
    if (isFailure(energy)) throw new Error(energy.why);
    expect(moves(asSet([energy as Worked]), 0)).toEqual(keptOf(2));
  });

  it("a set of one keeps its calculation's own numbers, once", () => {
    const one = asSet([workedFor(1)]);
    expect(one.properties![0].modes).toBeUndefined();
    expect(listsAt(one, 0)).toHaveLength(1);
    expect(moves(one, 0)).toEqual(movesOf(1));
  });

  it("are the same after a save and an open, and a copy and a paste", () => {
    const m = set([2]);
    const back = { ...readCarried3D(saved(m))!, id: 9, at: { x: 0, y: 0 } } as Molecule3D;
    expect(back.properties).toEqual(m.properties);
    expect([0, 1, 2].map((f) => moves(back, f))).toEqual([keptOf(1), undefined, keptOf(3)]);
  });

  it("a set saved before they were kept opens as it was: its frequencies listed, nothing moving, nothing said", () => {
    const old = saved(set());
    for (const p of old.properties) delete p.modes;
    const back = { ...readCarried3D(old)!, id: 9, at: { x: 0, y: 0 } } as Molecule3D;
    expect(back.properties).toEqual(old.properties);
    expect(moves(back, 0)).toEqual([undefined, undefined, undefined]);
    expect(motionsSaid(back)).toEqual([]);
  });

  it("of outputs joined as one set are each its own, put in the first's order of atoms", () => {
    const opened = (n: number, id: number): Molecule3D => {
      const { atoms, bonds } = water(n);
      const { calc, xyz } = workedFor(n);
      return { id, at: { x: 0, y: 0 }, title: `w${n}`, atoms: atoms.map((a, i) => ({ ...a, x: xyz[3 * i], y: xyz[3 * i + 1], z: xyz[3 * i + 2] })), bonds, calc } as Molecule3D;
    };
    const first = opened(1, 1);
    // (the second's file lists its oxygen last)
    const by = [1, 2, 0];
    const second = opened(2, 2);
    const listed = second.calc!.results![0];
    if (listed.on !== "list") throw new Error("no list");
    const other: Molecule3D = {
      ...second,
      atoms: by.map((j) => second.atoms[j]),
      bonds: [{ a1: 2, a2: 0, order: 1 }, { a1: 2, a2: 1, order: 1 }],
      calc: { ...second.calc!, results: [{ ...listed, rows: listed.rows.map((r) => ({ ...r, move: by.flatMap((j) => (r.move as number[]).slice(3 * j, 3 * j + 3)) })) }] },
    };
    const out = joined([first, other]);
    if ("why" in out) throw new Error(out.why);
    expect(moves(out.set, 0)).toEqual(keptOf(1));
    expect(moves(out.set, 1)).toEqual(keptOf(2));
  });

  it("are left out of an SD file with their table, which alone is said", () => {
    const m = set();
    const drawn = { atoms: [], bonds: [], arrows: [], pluses: [], molecules3d: carriedOf({ molecules3d: [m], turns3d: {}, frames3d: {} }) } as unknown as Drawn;
    expect(structureFileText(drawn, "/x/w.sdf")).not.toMatch(/modes/i);
    const said = propertiesSaid(drawn).join(" ");
    expect(said).toContain("vibrations");
    expect(said).not.toContain("modes");
  });
});

describe("how much of them a file takes", () => {
  it("counts what they add to it, to the byte", () => {
    const modes = motionsKept([[1, -0.5, 0.25, 0.125, 0, -1], [3e-5, 1e-5, -2e-5, 0, 0, 0]]);
    const p = { value: { modes }, unit: "none", status: "computed" } as const;
    // (what the two brackets round them all take is not counted)
    expect(motionsBytes(p)).toBe(JSON.stringify(modes).length - 1);
  });

  it("a set over the most keeps those of its lowest conformer, every one's frequencies, and its mark says whose", () => {
    const m = set();
    const all = m.properties!.reduce((sum, p) => sum + motionsBytes(p.modes), 0);
    expect(motionsFitting([m], all)[0]).toBe(m);
    const [left] = motionsFitting([m], all - 1);
    expect(moves(left, 2)).toEqual(keptOf(3));
    expect([moves(left, 0), moves(left, 1)]).toEqual([[undefined, undefined, undefined], [undefined, undefined, undefined]]);
    expect([0, 1, 2].map((f) => frequencies(left, f)![0])).toEqual([1001, 1002, 1003]);
    expect(motionsSaid(left)).toEqual(["Motions kept for conformer 3 only"]);
    expect(notesOf(left, solidOf(left, STYLE_3D), "primary")).toContain("Motions kept for conformer 3 only");
    expect(notesOf(m, solidOf(m, STYLE_3D), "primary").join()).not.toContain("Motions");
    expect(MOTIONS_MOST).toBe(20_000_000);
  });

  // (each number at most half a thousandth of the largest off, so an atom 0.00026 A, and as much again where the atom that moves most, which sets the scale, is itself off)
  it("three decimals move no atom from where all of them would by more than 0.0006 angstrom, however small a program writes its numbers", () => {
    let seed = 7;
    const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
    let most = 0;
    for (const scale of [1, 0.004]) {
      const modes = Array.from({ length: 40 }, () => Array.from({ length: 150 }, () => random() ** 3 * scale));
      const kept = motionsKept(modes);
      expect(motionsKept(kept)).toEqual(kept);
      modes.forEach((mode, k) => {
        const [a, b] = [vibrationOffsets(mode, 1), vibrationOffsets(kept[k], 1)];
        for (let i = 0; i < a.length; i += 3) most = Math.max(most, Math.hypot(a[i] - b[i], a[i + 1] - b[i + 1], a[i + 2] - b[i + 2]) / WORLD_PER_ANGSTROM);
      });
    }
    expect(VIBRATION_PEAK).toBe(0.3);
    expect(most).toBeGreaterThan(0);
    expect(most).toBeLessThan(0.0006);
  });

  it("a step's key tells other motions apart by a few characters, not by all of them", () => {
    const [a, b] = [keptOf(1), keptOf(2)];
    expect(motionsKey(a)).toBe(motionsKey(keptOf(1)));
    expect(motionsKey(a)).not.toBe(motionsKey(b));
    expect(motionsKey(a).length).toBeLessThan(16);
  });
});
