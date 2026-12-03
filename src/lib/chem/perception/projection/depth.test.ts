import { describe, expect, it, vi } from "vitest";
import benchmark from "../../../../../scripts/layout/molecules.json";
import { fromSmiles } from "../../../layout/testdata/fromSmiles";
import { layout2D } from "../../../layout/engine";
import { cageViews } from "../../../layout/recognised";
import { identity, type IdentityInput } from "../../identity";
import { readStereo, type DrawnAtom, type DrawnBond } from "../stereo/from2d";
import { recognisedSaid, withRecognisedDepth } from "./depth";
import { NOT_ONE_SHAPE, READ_IN_PERSPECTIVE } from "./recognise";
import { measured } from "../../../../testing/timeouts";

// The reader of a drawing in perspective takes a ring system's rings from the core's facts - every ring of it, not a smallest set - so that
// what it reads of a cage goes by the drawing alone, not by the order its atoms are listed in. Known answers counted on the structures: a
// cage's every ring is the same set of rings in each order; a smallest set of it is one ring short, and which one goes by the order.

// (every ring of a system the reader asks for, recorded: the reader asks the facts of a graph it makes of the drawing)
const asked: (readonly (readonly number[])[])[] = [];
vi.mock("../facts", async (actual) => {
  const facts = await actual<typeof import("../facts")>();
  return {
    ...facts,
    factsOf: (g: Parameters<typeof facts.factsOf>[0]) => {
      const f = facts.factsOf(g);
      return new Proxy(f, {
        get: (t, p) =>
          p === "everyRing"
            ? (s: number) => {
                const every = t.everyRing(s);
                asked.push(every);
                return every;
              }
            : Reflect.get(t, p),
      });
    },
  };
});

const TETRODOTOXIN = "C([C@@]1([C@H]2[C@@H]3[C@H](N=C(N[C@@]34[C@@H]([C@@H]1O[C@]([C@H]4O)(O2)O)O)N)O)O)O";
const QUINUCLIDINOL = "O[C@@H]1CN2CCC1CC2";
const smilesOf = (name: string) => (benchmark.molecules as { name: string; smiles: string }[]).find((m) => m.name === name)!.smiles;

/** A structure as the engine draws it, then its depth taken away - drawn bond by bond - and its ring bond nearest the viewer drawn bold. */
function drawnMarked(smiles: string): { atoms: DrawnAtom[]; bonds: DrawnBond[] } {
  const input = fromSmiles(smiles);
  const out = layout2D(input);
  const depth = input.atoms.map((_, i) => out.depth[i] ?? -Infinity);
  const ringBond = (k: number) => {
    // (another way round from one end of the bond to the other)
    const { a, b } = input.bonds[k];
    const seen = new Set([a]);
    const todo = [a];
    while (todo.length) {
      const n = todo.pop()!;
      for (const [j, e] of input.bonds.entries()) {
        if (j === k || (e.a !== n && e.b !== n)) continue;
        const m = e.a === n ? e.b : e.a;
        if (m === b) return true;
        if (seen.has(m)) continue;
        seen.add(m);
        todo.push(m);
      }
    }
    return false;
  };
  const near = input.bonds
    .map((b, k) => ({ k, z: depth[b.a] + depth[b.b], ring: input.atoms[b.a].el === "C" && input.atoms[b.b].el === "C" && ringBond(k) }))
    .filter((b) => b.ring)
    .sort((p, q) => q.z - p.z)[0].k;
  return {
    atoms: input.atoms.map((a, i) => ({ x: out.x[i], y: out.y[i], hs: a.hs ?? 0, el: a.el })),
    bonds: input.bonds.map(({ a, b, order }, k): DrawnBond => ({ a, b, order, ...(k === near ? { bold: true } : {}) })),
  };
}

/** The drawing with its atoms listed in another order, the same from the same seed - as another hand might have drawn it - and each atom's new place. */
function reordered(d: { atoms: DrawnAtom[]; bonds: DrawnBond[] }, seed: number) {
  let x = seed;
  const next = () => (x = (x * 1103515245 + 12345) % 2147483648) / 2147483648;
  const to = d.atoms.map((_, i) => i);
  for (let i = to.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [to[i], to[j]] = [to[j], to[i]];
  }
  const from: number[] = [];
  to.forEach((t, o) => (from[t] = o));
  return { to, atoms: from.map((o) => ({ ...d.atoms[o] })), bonds: d.bonds.map((b) => ({ ...b, a: to[b.a], b: to[b.b] })) };
}

/** The drawing in its own order and in thirty others. */
const inEveryOrder = (d: { atoms: DrawnAtom[]; bonds: DrawnBond[] }) => [{ to: d.atoms.map((_, i) => i), ...d }, ...Array.from({ length: 30 }, (_, k) => reordered(d, (k + 1) * 7919))];

/**
 * The rings the reader asks of the largest ring system of a drawing, as sets of the atoms of the drawing's own order: asked of its depth
 * alone, which with no near bond marked fits no view of a cage.
 */
function ringsAsked(d: { atoms: DrawnAtom[]; bonds: DrawnBond[] }, to: readonly number[]): string[] {
  const own = new Map(to.map((t, o) => [t, o]));
  asked.length = 0;
  withRecognisedDepth(d.atoms, d.bonds.map(({ bold: _b, ...b }) => b), cageViews);
  const largest = asked.reduce((best, r) => (r.flat().length > best.flat().length ? r : best), [] as readonly (readonly number[])[]);
  return largest.map((r) => r.map((i) => own.get(i)!).sort((p, q) => p - q).join(",")).sort();
}

/** What the reader says of each atom and the depth it gives it, by the atoms of the drawing's own order. */
function reading(d: { atoms: DrawnAtom[]; bonds: DrawnBond[] }, to: readonly number[]) {
  const said = recognisedSaid(d.atoms, d.bonds, cageViews);
  const got = withRecognisedDepth(d.atoms, d.bonds, cageViews);
  return to.map((t) => ({ said: said.get(t) ?? null, z: got[t].z ?? null, centre: got[t].centre ?? false }));
}

/** The structure a drawing is read as: its identity, its centres as read. */
function identityRead(d: { atoms: DrawnAtom[]; bonds: DrawnBond[] }): string {
  const depthAtoms = withRecognisedDepth(d.atoms, d.bonds, cageViews);
  const stereo = readStereo(depthAtoms, d.bonds);
  const input: IdentityInput = {
    atoms: d.atoms.map((a, i) => ({ el: a.el ?? "C", hs: a.hs, ...(stereo.tetra.get(i) ? { tetra: stereo.tetra.get(i)! } : {}) })),
    bonds: d.bonds.map((b) => ({ a: b.a, b: b.b, order: b.order })),
  };
  return identity(input).text;
}

describe("a cage drawn in perspective is read from every ring of it, whatever the order of its atoms", () => {
  it.each([
    // (tetrodotoxin's fourteen-atom ring system: the four six-ring faces of its ten-atom cage and the guanidine ring fused to it - a smallest
    //  set has bonds - atoms + 1 = 18 - 14 + 1 = 4 of them; adamantane's four chairs, of which a smallest set holds 12 - 10 + 1 = 3;
    //  quinuclidine's three six-rings, each two bridges of the three, of which a smallest set holds 9 - 8 + 1 = 2)
    ["tetrodotoxin", 5, TETRODOTOXIN],
    ["adamantane", 4, smilesOf("Adamantane")],
    ["quinuclidin-3-ol", 3, QUINUCLIDINOL],
  ] as const)("asks %s's %i rings in its own order and in thirty others", (_name, count, smiles) => {
    const all = inEveryOrder(drawnMarked(smiles)).map((o) => ringsAsked(o, o.to));
    for (const rings of all) {
      expect(rings).toHaveLength(count);
      expect(rings).toEqual(all[0]);
    }
  }, measured(3_200));

  it("reads quinuclidin-3-ol, its nearest ring bond bold, as the same compound in thirty orders, the same words at each atom", () => {
    // (the engine's drawing, one bond bold: C3 read from the cage drawn in perspective, its two bridgeheads and every other atom of the cage
    //  said to be read so - in any order the atoms are listed in)
    const orders = inEveryOrder(drawnMarked(QUINUCLIDINOL));
    const own = reading(orders[0], orders[0].to);
    expect(own.filter((r) => r.said === READ_IN_PERSPECTIVE)).toHaveLength(8);
    const structure = identityRead(orders[0]);
    for (const o of orders) {
      const got = reading(o, o.to);
      expect(got.map((r) => [r.said, r.centre])).toEqual(own.map((r) => [r.said, r.centre]));
      expect(identityRead(o)).toBe(structure);
    }
  }, measured(1_800));

  it("leaves adamantane with its depth taken off unread in thirty orders, as not clearly one shape at each atom", () => {
    const marked = drawnMarked(smilesOf("Adamantane"));
    const d = { atoms: marked.atoms, bonds: marked.bonds.map(({ bold: _b, ...b }) => b) };
    for (const o of inEveryOrder(d)) {
      const got = reading(o, o.to);
      expect(got.every((r) => r.z == null && !r.centre && r.said === NOT_ONE_SHAPE)).toBe(true);
    }
  }, measured(3_400));

  it("leaves tetrodotoxin with its depth taken off unread in thirty orders, marked or not: no atom given a depth, never another compound", () => {
    const marked = drawnMarked(TETRODOTOXIN);
    const bare = { atoms: marked.atoms, bonds: marked.bonds.map(({ bold: _b, ...b }) => b) };
    // (the structure with no configuration read from the drawing: what a drawing with no depth, no wedge and no mark shows)
    const unread = identity({ atoms: bare.atoms.map((a) => ({ el: a.el ?? "C", hs: a.hs })), bonds: bare.bonds.map(({ a, b, order }) => ({ a, b, order })) }).text;
    for (const d of [marked, bare])
      for (const o of inEveryOrder(d)) {
        expect(reading(o, o.to).every((r) => r.z == null && !r.centre)).toBe(true);
        expect(identityRead(o)).toBe(unread);
      }
  }, measured(9_800));
});
