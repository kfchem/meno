/** What stands inside a ring of another structure, bonded to nothing of it, stays where it stood against that ring as a Clean-up lays the structure out: ions in the middle of real rings, through the command itself, and made-up places. */
import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { cleanUp } from "./cleanUp";
import { guestsIn, guestsKept } from "./guestsKept";

type Pt = { x: number; y: number };
const middle = (ps: readonly Pt[]) => ({ x: ps.reduce((s, p) => s + p.x, 0) / ps.length, y: ps.reduce((s, p) => s + p.y, 0) / ps.length });
const far = (p: Pt, q: Pt) => Math.hypot(p.x - q.x, p.y - q.y) / L;

/** Haem's ring with its two acids on one side, phthalocyanine, and a crown ether with a chain on it, whose own middle is well off its ring's. */
const HOSTS: [string, string, string, number, number][] = [
  ["iron in a haem", "CC1=C(CCC(=O)O)C2=CC3=NC(=CC4=C(C)C(C=C)=C([N-]4)C=C5C(C)=C(C=C)C(=N5)C=C1[N-]2)C(C)=C3CCC(=O)O", "Fe", 2, 4],
  ["zinc in a phthalocyanine", "c1ccc2c(c1)C3=NC4=NC(=NC5=NC(=NC6=NC(=NC2=N3)c7ccccc67)c8ccccc58)c9ccccc49", "Zn", 2, 8],
  ["potassium in a crown ether", "CCCCCCCCCCC1COCCOCCOCCOCCOCCO1", "K", 1, 6],
];

/** `m` as somebody's hand left it: turned, and each atom a little off - by a tenth of a bond, a made-up run of numbers. */
function untidy(m: Model, turn: number): Model {
  let seed = 7;
  const off = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.2 * L;
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  return { ...m, atoms: m.atoms.map((a) => ({ ...a, x: c * a.x - s * a.y + off(), y: s * a.x + c * a.y + off() })) };
}

async function cleaned(model: Model, around: number | null) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model, nextId: 10_000 } as never);
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const depth = doc.history().undoDepth;
  await cleanUp(store, around);
  return { model: doc.getState().model, steps: doc.history().undoDepth - depth };
}

describe("an ion in the middle of a ring", () => {
  for (const [name, smiles, el, charge, holding] of HOSTS)
    it(`${name}: in the middle after a Clean-up of the page, and of the structure alone`, async () => {
      const host = untidy(drawnFromSmiles(smiles), 0.7);
      const ring = guestsIn([host, { atoms: [{ ...host.atoms[0], ...middle(ringOf(host, holding)), el }], bonds: [] }])[0];
      expect(ring.holds).toHaveLength(holding);
      const holds = (m: Model) => ring.holds.map((id) => m.atoms.find((a) => a.id === id)!);
      const ion = { ...host.atoms[0], ...middle(holds(host)), id: 9000, el, charge };
      const page = { ...host, atoms: [...host.atoms, ion] };
      for (const around of [null, host.atoms[0].id]) {
        const { model, steps } = await cleaned(page, around);
        const at = model.atoms.find((a) => a.id === 9000)!;
        expect(steps).toBe(1);
        expect(far(at, middle(holds(model)))).toBeLessThan(0.01);
        // (a bond or more from every atom of the structure)
        expect(Math.min(...model.atoms.filter((a) => a.id !== 9000).map((a) => far(a, at)))).toBeGreaterThan(1);
      }
    }, 60_000);
});

describe("structures moved off one another", () => {
  it("take the ions in them along", async () => {
    // (two crown ethers, each on a long chain and with its K+, side by side upright: level, the one's chain would lie across the other)
    const one = drawnFromSmiles("CCCCCCCCCCCCCCCC1COCCOCCOCCOCCOCCO1");
    const mid = middle(one.atoms);
    const upright = { ...one, atoms: one.atoms.map((a) => ({ ...a, x: mid.y - a.y, y: a.x - mid.x })) };
    const hosts = [0, 1].map((n) => ({
      atoms: upright.atoms.map((a) => ({ ...a, id: 1000 * n + a.id, x: a.x + 11 * n * L })),
      bonds: upright.bonds.map((b) => ({ ...b, id: 1000 * n + b.id, a: 1000 * n + b.a, b: 1000 * n + b.b })),
    }));
    const oxygens = (m: Model, n: number) => m.atoms.filter((a) => a.el === "O" && Math.floor(a.id / 1000) === n);
    const ions = hosts.map((h, n) => ({ ...h.atoms[0], ...middle(oxygens(h, n)), id: 9000 + n, el: "K", charge: 1 }));
    const { model } = await cleaned({ atoms: [...hosts.flatMap((h) => h.atoms), ...ions], bonds: hosts.flatMap((h) => h.bonds) }, null);
    const its = (n: number) => model.atoms.filter((a) => Math.floor(a.id / 1000) === n);
    // (one of them moved aside, up or down, no atom of the one near the other's)
    expect(Math.abs(middle(its(0)).y - middle(its(1)).y)).toBeGreaterThan(L);
    expect(Math.min(...its(0).flatMap((a) => its(1).map((b) => far(a, b))))).toBeGreaterThan(0.6);
    for (const n of [0, 1]) expect(far(model.atoms.find((a) => a.id === 9000 + n)!, middle(oxygens(model, n)))).toBeLessThan(0.01);
  }, 60_000);
});

/** The N and O of the largest ring there is about the middle of `host`: enough of a place to put an ion in it. */
function ringOf(host: Model, n: number): Pt[] {
  const hetero = host.atoms.filter((a) => a.el === "N" || a.el === "O");
  const mid = middle(hetero.filter((a) => host.bonds.filter((b) => b.a === a.id || b.b === a.id).length > 1));
  return [...hetero].sort((a, b) => far(a, mid) - far(b, mid)).slice(0, n);
}

describe("guestsKept", () => {
  /** A ring of `n` atoms, `r` bonds wide, about (x, y); every other an O. */
  const ring = (n: number, r: number, x = 0, y = 0, more: Partial<Model["atoms"][number]> = {}): Model => ({
    atoms: Array.from({ length: n }, (_, i) => ({ id: i + 1, el: i % 2 ? "O" : "C", r: 0.9, x: x + r * L * Math.cos((2 * Math.PI * i) / n), y: y + r * L * Math.sin((2 * Math.PI * i) / n), ...more })),
    bonds: Array.from({ length: n }, (_, i) => ({ id: 100 + i, a: i + 1, b: ((i + 1) % n) + 1, order: 1 as const })),
  });
  const one = (x: number, y: number, more = {}): Model => ({ atoms: [{ id: 500, el: "K", charge: 1, r: 0.9, x: x * L, y: y * L, ...more }], bonds: [] });
  const to = (part: Model, f: (p: Pt) => Pt) => ({ part, change: { atoms: part.atoms.map((a) => ({ id: a.id, ...f(a) })), bonds: [] } });
  const kept = (host: Model, f: ((p: Pt) => Pt) | null, guest: Model) => {
    const all = [{ part: host, laid: f && to(host, f) }, { part: guest, laid: null }];
    const at = guestsKept(all, [all[0].laid?.change ?? null, null], guestsIn([host, guest]))[1]?.atoms[0];
    return at ? [at.x / L, at.y / L].map((v) => Math.round(v * 1e3) / 1e3 + 0) : null;
  };

  it("goes with its ring; near the middle, into it; further off, turned with the ring, turned over with it and as much further out as it is wider", () => {
    const big = ring(18, 5);
    const by = (p: Pt) => ({ x: p.x + 3 * L, y: p.y - 2 * L });
    expect(kept(big, by, one(0, 0))).toEqual([3, -2]);
    expect(kept(big, by, one(0.3, 0.3))).toEqual([3, -2]);
    expect(kept(big, by, one(2, 1))).toEqual([5, -1]);
    expect(kept(big, (p) => ({ x: -p.y, y: p.x }), one(2, 1))).toEqual([-1, 2]);
    expect(kept(big, (p) => ({ x: -p.x, y: p.y }), one(2, 1))).toEqual([-2, 1]);
    expect(kept(big, (p) => ({ x: 1.2 * p.x, y: 1.2 * p.y }), one(2, 1))).toEqual([2.4, 1.2]);
  });

  it("goes to the middle where it would come nearer the ring's atoms than it stood", () => {
    // (the ring laid out half as high: up there is no room now)
    expect(kept(ring(18, 5), (p) => ({ x: p.x * 1.3, y: p.y * 0.4 }), one(0, 3))).toEqual([0, 0]);
  });

  it("stays, its structure left as drawn; and is none's guest outside its rings, beside it, or shown larger", () => {
    expect(kept(ring(18, 5), null, one(0, 0))).toBeNull();
    expect(guestsIn([ring(18, 5), one(4.8, 4.8)])).toEqual([]);
    expect(guestsIn([ring(18, 5), one(9, 0)])).toEqual([]);
    expect(guestsIn([ring(18, 5, 0, 0, { magnified: 2 }), one(0, 0)])).toEqual([]);
    expect(guestsIn([null, one(0, 0)])).toEqual([]);
  });

  it("is a molecule too, all of it inside, its own drawing kept", () => {
    const guest: Model = { atoms: [{ id: 500, el: "N", r: 0.9, x: -L / 2, y: 0 }, { id: 501, el: "C", r: 0.9, x: L / 2, y: 0 }], bonds: [{ id: 900, a: 500, b: 501, order: 1 }] };
    const host = ring(18, 5);
    const all = [{ part: host, laid: to(host, (p) => ({ x: p.x + L, y: p.y })) }, { part: guest, laid: to(guest, (p) => ({ x: p.y, y: p.x })) }];
    const out = guestsKept(all, all.map((a) => a.laid.change), guestsIn([host, guest]))[1]!;
    expect(out.atoms.map((a) => [a.x / L, a.y / L].map((v) => Math.round(v * 1e6) / 1e6))).toEqual([[1, -0.5], [1, 0.5]]);
  });
});
