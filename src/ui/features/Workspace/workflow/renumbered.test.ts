/**
 * An entry renumbered (./renumbered): every thing it keeps by atom is, after,
 * on the atom it was on - each checked by the atom's own place.
 */
import { describe, expect, it } from "vitest";
import { geometryKey, type Property } from "../../../../lib/entry";
import { chiral, fluorobenzene, listed, shuffled } from "../../../../lib/chem/atomOrder.fixtures";
import type { Molecule } from "../../../../lib/chem/molecule";
import { NUMBERING, OWN_NUMBERING } from "../../../../lib/steps/restraints";
import { convergedAt } from "./converged";
import { calcProperties, keptAlike, numberingOf, unlikeMade, type SetEntry } from "./entries";
import { asFirst, entryRenumbered, numberedAnew } from "./renumbered";
import { runMeno } from "./meno";

const xyzOf = (m: Molecule) => m.atoms.flatMap((a) => [a.x, a.y, a.z]);
const told = { perceived: true as const, elements: [], key: "A", by: { plugin: "invented", version: "1.0.0" } };
const entry = (m: Molecule, extra: Partial<SetEntry> = {}): SetEntry => ({ compound: 0, number: 1, atoms: m.atoms, bonds: m.bonds, xyz: xyzOf(m), stereo: told, ...extra }) as SetEntry;
const computed = (value: Property["value"], more: Partial<Property> = {}): Property => ({ value, unit: "none", status: "computed", ...more });

/**
 * A molecule of eleven atoms with something of each kind that is kept by
 * atom: what is atom `a`'s is worked out from `a` alone, `a` the atom it
 * was built as, whatever line it is listed on.
 */
function full(order: readonly number[]): SetEntry {
  const m = listed(chiral(180, 75), order);
  const xyz = xyzOf(m);
  const line = (a: number) => order.indexOf(a);
  const mode = (k: number) => order.flatMap((a) => [a + k, a / 10 + k, -a]);
  const row = (kind: "distance" | "dihedral", ...atoms: number[]) => ({ kind, atoms: atoms.map(line), value: 1.5 });
  const list = { id: "vibrations", group: "Vibrations", label: "Vibrations", on: "list", columns: [{ label: "Mode", quantity: "number" }, { label: "Frequency", quantity: "wavenumber" }], rows: [{ cells: [1, 100.5], move: mode(0) }, { cells: [2, 900.5], move: mode(1) }] };
  return {
    ...entry(m),
    energy: -1.5,
    charge: 0,
    multiplicity: 1,
    degeneracy: 2,
    // (the two hydrogens of the CH2 stand for each other in its mirror image)
    mirror: order.map((a) => line(a === 6 ? 7 : a === 7 ? 6 : a)),
    imaginary: [],
    partOf: true,
    properties: {
      charges: computed({ list: order.map((a) => a / 100), per: "atom" }),
      push: computed({ modes: [mode(5)] }),
      [`distance ${[line(0), line(4)].map((i) => i + 1).join("-")}`]: computed(1.4, { at: { geometry: geometryKey(xyz) } }),
      restraints: computed({ restraints: [row("distance", 0, 4), row("dihedral", 3, 0, 1, 2)], start: xyz }),
      solubility: computed(3),
    },
    calc: {
      readers: ["meno"],
      program: "Invented",
      method: "M",
      held: [line(3), line(8)],
      results: [
        { id: "q", group: "Partial charges", label: "Made up", on: "atoms", values: order.map((a) => a / 10), quantity: "charge" },
        { id: "b", group: "Bond orders", label: "Made up", on: "pairs", pairs: [[line(0), line(4), 0.9]] },
        list,
      ],
    },
    keep: { drawnFrom: [...order], drawnAs: "drawn", stereo: { atoms: { [line(0)]: "S" }, bonds: { [m.bonds.findIndex((b) => [b.a1, b.a2].includes(line(4)))]: "of Cl" } } },
    stereo: { ...told, elements: [{ kind: "centre", atoms: [0, 1, 3, 4, 5].map(line), specified: true }] },
    converged: convergedAt("optimisation with restraints held", xyz, [line(3)], [row("distance", 0, 4)]),
  } as unknown as SetEntry;
}

const OWN = Array.from({ length: 11 }, (_, i) => i);

describe("an entry renumbered", () => {
  for (const seed of [1, 2, 3])
    it(`listed in another order (${seed}) and put back, everything kept by atom is on its atom`, () => {
      const was = full(shuffled(11, seed));
      const order = OWN.map((a) => shuffled(11, seed).indexOf(a));
      const r = entryRenumbered(was, order);
      if ("failed" in r) throw new Error(r.failed);
      // (as it would be had it been listed so from the start, but for its bonds' order in the list, and its vibrations, whose rows move atoms: below)
      const want = full(OWN);
      const { properties, calc, keep, bonds, ...rest } = r.entry;
      const { properties: p2, calc: c2, keep: k2, bonds: _b, ...rest2 } = want;
      expect(rest).toEqual(rest2);
      for (const [name, p] of Object.entries(p2!)) expect([name, properties![name]]).toEqual([name, p]);
      expect(calc).toEqual({ ...c2, results: c2!.results!.slice(0, 2) });
      expect(keep!.drawnFrom).toEqual(k2!.drawnFrom);
      expect(keep!.stereo!.atoms).toEqual(k2!.stereo!.atoms);
      const [at] = Object.keys(keep!.stereo!.bonds).map(Number);
      expect([bonds[at].a1, bonds[at].a2].sort()).toEqual([0, 4]);
      // (its vibrations' frequencies its own now, of the geometry it has: what its calculation can no longer say)
      expect(r.leftBehind).toBe(true);
      expect(properties!.vibrations?.value).toEqual(calcProperties(was).vibrations?.value);
      expect(properties!.vibrations?.value).toBeDefined();
    });

  it("a restraint made in the numbering it had is held on its own atoms after: its rows say the numbering they are in now", () => {
    const first = entry(chiral(60, 60), { name: "one" });
    const was = full(shuffled(11, 2));
    const one = asFirst([first, was]);
    if ("why" in one) throw new Error(one.why);
    const made = one.entries[1];
    const v = made.properties!.restraints.value as { restraints: { atoms: number[] }[]; numbering?: string };
    expect(v.restraints.map((r) => r.atoms)).toEqual([[0, 4], [3, 0, 1, 2]]);
    expect(v.numbering).toBe(numberingOf(made));
    expect(numberingOf(made)).not.toBe(OWN_NUMBERING);
    expect(String(made.properties![NUMBERING].value)).toMatch(/^as one \(/);
  });

  it("restraints in another entry's numbering, which name none of its atoms, stay in that one", () => {
    const was = full(shuffled(11, 2));
    const others = { restraints: [{ kind: "distance" as const, atoms: [0, 1], value: 2 }], numbering: "as another (k)" };
    const theirs = { ...was, properties: { ...was.properties, restraints: computed(others) } } as SetEntry;
    const r = entryRenumbered(theirs, shuffled(11, 3));
    if ("failed" in r) throw new Error(r.failed);
    expect(numberedAnew(r.entry, theirs, [entry(chiral(60, 60))]).properties!.restraints.value).toEqual(others);
  });

  it("is refused an order that does not name each atom once", () => {
    expect(entryRenumbered(full(OWN), [0, 0, 2, 3, 4, 5, 6, 7, 8, 9, 10])).toHaveProperty("failed");
    expect(entryRenumbered(full(OWN), [0, 1])).toHaveProperty("failed");
  });
});

describe("one compound's entries as its first", () => {
  it("each at its own atoms' places, in either Kekule structure written as the first's, their energies of one calculation still", () => {
    const calc = { readers: ["meno"], program: "Invented", method: "M" };
    const first = entry(fluorobenzene(false), { energy: -1, calc } as Partial<SetEntry>);
    const other = entry(listed(fluorobenzene(true), shuffled(12, 4)), { energy: -2, number: 2, calc } as Partial<SetEntry>);
    const one = asFirst([first, other]);
    if ("why" in one) throw new Error(one.why);
    expect(one.matched.moved).toBe(1);
    expect(one.entries[0]).toBe(first);
    expect(one.entries[1].bonds).toEqual(first.bonds);
    expect(one.entries[1].atoms.map((a) => a.el)).toEqual(first.atoms.map((a) => a.el));
    expect(unlikeMade(one.entries)).toBeNull();
    // (flat, the ring is itself turned over: its fluorine and that one's carbon at least are where they were)
    expect(one.entries[1].xyz.slice(0, 3)).toEqual(first.xyz.slice(0, 3));
    expect(one.entries[1].xyz.slice(18, 21)).toEqual(first.xyz.slice(18, 21));
  });

  it("a metal's bonds to a ring's centre, and which labels are shown, stay with the compound", () => {
    const order = shuffled(11, 4);
    const line = (a: number) => order.indexOf(a);
    const kept = (at: (a: number) => number) => ({ keep: { centres: [{ metal: at(4), atoms: [5, 1, 3].map(at) }], stereo: { atoms: { [at(0)]: "S", [at(1)]: "R" }, bonds: {}, shown: { atoms: [1, 0].map(at), bonds: [] } } } }) as unknown as Partial<SetEntry>;
    const first = entry(chiral(60, 60), kept((a) => a));
    // (as another file of it has them: by its own numbers, from the lowest)
    const other = entry(listed(chiral(180, 75), order), kept(line));
    other.keep!.centres![0].atoms.sort((a, b) => a - b);
    other.keep!.stereo!.shown!.atoms.sort((a, b) => a - b);
    const one = asFirst([first, other]);
    if ("why" in one) throw new Error(one.why);
    expect(one.matched.moved).toBe(1);
    expect(keptAlike(one.entries)).toMatchObject({ centres: first.keep!.centres, stereo: first.keep!.stereo });
  });

  it("a sum's parts are at the geometry it has now, as the sum is", () => {
    const m = listed(chiral(180, 75), shuffled(11, 2));
    const at = { geometry: geometryKey(xyzOf(m)) };
    const was = entry(m, { properties: { sum: computed(3, { at, parts: [{ property: "a", value: 1, unit: "none", at }, { property: "b", value: 2, unit: "none", at, parts: [{ property: "c", value: 2, unit: "none", at }] }] }) } });
    const r = entryRenumbered(was, OWN.map((a) => shuffled(11, 2).indexOf(a)));
    if ("failed" in r) throw new Error(r.failed);
    const now = { geometry: geometryKey(r.entry.xyz) };
    expect(now).not.toEqual(at);
    const { sum } = r.entry.properties!;
    expect([sum.at, sum.parts![0].at, sum.parts![1].at, sum.parts![1].parts![0].at]).toEqual([now, now, now, now]);
  });

  it("an entry in the first's order already is the entry that came", () => {
    const [a, b] = [entry(chiral(60, 60)), entry(chiral(180, 75), { number: 2 })];
    const one = asFirst([a, b]);
    expect("why" in one ? one.why : [one.matched.moved, one.entries[1] === b]).toEqual([0, true]);
  });

  it("As conformers says how many it renumbered; one it cannot match for certain, it refuses with why, and makes nothing", () => {
    const [a, b, c] = [entry(chiral(60, 60)), entry(listed(chiral(180, 75), shuffled(11, 5))), entry(chiral(-60, 60))];
    const o = runMeno("as-conformers", [a, b, c].map((e, i) => ({ ...e, compound: i })), "molecules");
    expect(o.ok && [o.said, o.kept.map((e) => [e.compound, e.number])]).toEqual(["1 compound \u00b7 3 \u00b7 atoms of 1 put in the first's order", [[0, 1], [0, 2], [0, 3]]]);
    // (its mirror image, told the same stereoisomer by a plugin that errs, its atoms in another order: no order of them has its hand)
    const m = chiral(180, 75);
    const mirrored = listed({ ...m, atoms: m.atoms.map((x) => ({ ...x, z: -x.z })) }, shuffled(11, 5));
    expect(runMeno("as-conformers", [a, { ...c, compound: 1 }, { ...entry(mirrored), compound: 2 }], "molecules")).toEqual({
      ok: false,
      said: "Compound a: the atoms of entry 3 are listed in another order than entry 1's, and which is which is not certain: no way to match its atoms with the first's keeps every centre and double bond as the first has them",
    });
  });
});
