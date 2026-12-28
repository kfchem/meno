/**
 * *Skeleton* *As it lies* (docs/EDITOR-2D.md, *Clean up with options*; chem/skeletonKept): rings, the longest chain and what joins them stay
 * exactly where the chemist drew them, and only the groups on them are laid out. Each skeleton counted by hand; each drawing put awry
 * here, and what is asked of it stated against that drawing.
 */
import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { bondGiven, CLEAN_UP_DEFAULTS, optionsRead, type CleanUpOptions } from "../../../../lib/chem/cleanUpOptions";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { cleanUp, SKELETON_KEPT } from "./cleanUp";
import { cleanUpRowsAt } from "./cleanUpRows";
import { sameStereo } from "./engineLayout";
import { structureFromSmiles } from "./fromSmiles";
import { liesOnItself } from "./namedWhereCrossed";
import { groupsOnSkeleton, skeletonOf } from "./skeletonKept";

const k = NOMINAL_BOND_LENGTH;
const LIES: CleanUpOptions = { ...CLEAN_UP_DEFAULTS, labels: "kept", skeleton: "asItLies" };
const placed = async (smiles: string): Promise<Model> => {
  const r = await structureFromSmiles(smiles);
  if (!r) throw new Error(smiles);
  return r as Model;
};
async function cleaned(m: Model, options: CleanUpOptions) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model: m, nextId: 5000 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const said = await cleanUp(store, null, options).then(() => "", (e: Error) => e.message);
  return { model: store.getState().model, said, steps: doc.history().undoDepth, undo: () => (doc.undo(), store.getState().model) };
}
const at = (m: Model, id: number) => m.atoms.find((a) => a.id === id)!;
/** The farthest any atom of `ids` lies from where it lay. */
const moved = (a: Model, b: Model, ids: Iterable<number>) => Math.max(...[...ids].map((id) => Math.hypot(at(a, id).x - at(b, id).x, at(a, id).y - at(b, id).y)));
const around = (m: Model, id: number) => m.bonds.flatMap((b) => (b.a === id ? [b.b] : b.b === id ? [b.a] : []));
/** The atoms past the bond from `from` to `to`. */
function past(m: Model, from: number, to: number): Set<number> {
  const out = new Set([to]);
  for (const u of out) for (const v of around(m, u)) if (v !== from) out.add(v);
  return out;
}
/** `ids` turned by `deg` about the atom `about`. */
function swung(m: Model, about: number, ids: ReadonlySet<number>, deg: number): Model {
  const c = at(m, about);
  const [cos, sin] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
  return { ...m, atoms: m.atoms.map((a) => (ids.has(a.id) ? { ...a, x: c.x + (a.x - c.x) * cos - (a.y - c.y) * sin, y: c.y + (a.x - c.x) * sin + (a.y - c.y) * cos } : a)) };
}
/** The angle at `v` between `a` and `b`, in degrees. */
function angle(m: Model, a: number, v: number, b: number): number {
  const [p, q, r] = [at(m, a), at(m, v), at(m, b)];
  const d = Math.abs(Math.atan2(p.y - q.y, p.x - q.x) - Math.atan2(r.y - q.y, r.x - q.x));
  return ((d > Math.PI ? 2 * Math.PI - d : d) * 180) / Math.PI;
}
const els = (m: Model, ids: Iterable<number>) => [...ids].map((id) => at(m, id).el).sort().join("");

const CHOLESTEROL = "C[C@H](CCCC(C)C)[C@H]1CC[C@@H]2[C@@]1(CC[C@H]3[C@H]2CC=C4[C@@]3(CC[C@@H](C4)O)C)C";

describe("a structure's skeleton", () => {
  it("is its rings, a chain of as many atoms as the largest ring or more, and what joins them; beside a ring a shorter chain is a group", async () => {
    const counted: [string, number, string][] = [
      // (cholesterol: 17 ring atoms and the chain's seven, C21 and C20 to C26; not the ring's two methyls, C27 and the O)
      [CHOLESTEROL, 24, "the steroid"],
      ["COc1ccccc1", 6, "anisole's ring"],
      ["CCCCCc1ccccc1", 6, "pentylbenzene's ring: five of a chain are fewer than the ring's six"],
      ["CCCCCCc1ccccc1", 12, "hexylbenzene, all"],
      ["c1ccccc1CC(=O)c1ccccc1", 14, "two rings and the two carbons between, not the O"],
      // (no ring: the longest chain, whatever it is of)
      ["CCC(C)CCO", 6, "3-methylpentan-1-ol but its methyl"],
    ];
    for (const [smiles, n, what] of counted) expect(skeletonOf(await placed(smiles)).size, what).toBe(n);
    expect(els(await placed("CCC(C)CCO"), skeletonOf(await placed("CCC(C)CCO")))).toBe("CCCCCO");
    // (nothing beside it, or nothing at all: nothing to ask)
    for (const smiles of ["c1ccccc1", "CCCCCC", "C"]) expect(groupsOnSkeleton(await placed(smiles)), smiles).toBe(false);
    expect(skeletonOf(await placed("C")).size).toBe(0);
  });

  it("is asked about where a group lies on it, and of whole structures only", async () => {
    const m = await placed("COc1ccccc1");
    const fields = (rows: { field: string }[]) => rows.map((r) => r.field);
    expect(fields(cleanUpRowsAt(m, null))).toContain("skeleton");
    expect(fields(cleanUpRowsAt(m, null, { part: true }))).not.toContain("skeleton");
    expect(fields(cleanUpRowsAt(await placed("c1ccc2ccccc2c1"), null))).not.toContain("skeleton");
    expect(optionsRead({ skeleton: "asItLies" })).toEqual({ ok: true, options: { ...CLEAN_UP_DEFAULTS, skeleton: "asItLies" } });
  });
});

describe("Clean-up with the skeleton as it lies", () => {
  it("leaves cholesterol's rings and its chain, bent by hand, where they are, and lays its hydroxyl and methyls again; Way round keeps none of that shape", async () => {
    const m = await placed(CHOLESTEROL);
    const o = m.atoms.find((a) => a.el === "O")!.id;
    const c3 = around(m, o)[0];
    // (the chain swung by 60 degrees at C17, and the hydroxyl's O by 40: its bond to C3 then lies askew)
    const kept = skeletonOf(m);
    const c17 = [...kept].find((id) => around(m, id).filter((n) => kept.has(n)).length === 3 && around(m, id).some((n) => past(m, id, n).size === 8))!;
    const c20 = around(m, c17).find((n) => past(m, c17, n).size === 8)!;
    const awry = swung(swung(m, c17, past(m, c17, c20), 60), c3, new Set([o]), 40);
    const now = await cleaned(awry, LIES);
    expect(now.said).toBe("");
    expect(moved(awry, now.model, kept)).toBe(0);
    const [p, q] = around(awry, c3).filter((n) => n !== o && at(awry, n).el !== "H");
    expect(Math.abs(angle(awry, p, c3, o) - angle(awry, q, c3, o))).toBeGreaterThan(60);
    expect(Math.abs(angle(now.model, p, c3, o) - angle(now.model, q, c3, o))).toBeLessThan(1);
    expect(sameStereo(awry, now.model)).toBe(true);
    // (once more: nothing moves; undone, the drawing as it was, in one step)
    expect(moved(now.model, (await cleaned(now.model, LIES)).model, m.atoms.map((a) => a.id))).toBeLessThan(1e-6);
    expect(now.steps).toBe(1);
    expect(now.undo()).toEqual(awry);
    // (Way round, As it lies: the whole laid afresh and turned)
    const turned = await cleaned(awry, { ...CLEAN_UP_DEFAULTS, labels: "kept", wayRound: "asItLies" });
    expect(moved(awry, turned.model, kept)).toBeGreaterThan(k / 2);
  }, 60_000);

  it("sets a ketone's O on its chain, whose carbon stays: a group is joined to the skeleton by a double bond too", async () => {
    const m = await placed("CCCC(=O)CCC(C)CC");
    const o = m.atoms.find((a) => a.el === "O")!.id;
    const c = around(m, o)[0];
    const awry = swung(m, c, new Set([o]), 35);
    const now = await cleaned(awry, LIES);
    const kept = skeletonOf(awry);
    expect([kept.has(c), kept.has(o), now.said]).toEqual([true, false, ""]);
    expect(moved(awry, now.model, kept)).toBe(0);
    expect(moved(m, now.model, [o])).toBeLessThan(k / 100);
    expect(now.model.bonds.find((b) => b.a === o || b.b === o)!.order).toBe(2);
  }, 60_000);

  it("writes the groups by name as Labels asks, on the skeleton where it lies", async () => {
    const m = await placed("CC(C)(C)OC(=O)NC1CCC(CC1)C(=O)OC");
    const ring = skeletonOf(m);
    const awry = { ...m, atoms: m.atoms.map((a) => (a.id === [...ring][0] ? { ...a, x: a.x + k / 5 } : a)) };
    const now = await cleaned(awry, { ...LIES, labels: "byName" });
    expect(moved(awry, now.model, ring)).toBe(0);
    expect(now.model.atoms.map((a) => a.el).filter((el) => el !== "C").sort()).toEqual(["NHBoc", "O", "OMe"]);
  }, 60_000);

  it("leaves an amide between two rings where it was turned by hand, its N under the name written there; one whose name would lie on something is laid again", async () => {
    // (atorvastatin: the pyrrole's C, the amide's C, its O and N, the anilide's ring)
    const m = await placed("CC(C)c1c(C(=O)Nc2ccccc2)c(-c2ccccc2)c(-c2ccc(F)cc2)n1CC[C@@H](O)C[C@@H](O)CC(=O)O");
    const n = m.atoms.find((a) => a.el === "N" && around(m, a.id).length === 2)!.id;
    const c = around(m, n).find((id) => els(m, around(m, id)) === "CNO")!;
    const ring = around(m, c).find((id) => at(m, id).el === "C")!;
    const auto: CleanUpOptions = { ...LIES, labels: "auto" };
    for (const [about, deg] of [[ring, 22], [ring, -22], [c, 22]] as const) {
      const bent = swung(m, about, past(m, about, about === ring ? c : n), deg);
      const now = await cleaned(bent, auto);
      expect(now.said).toBe("");
      expect(at(now.model, n).el).toBe("NHPh");
      expect(moved(bent, now.model, [...skeletonOf(bent)].filter((id) => now.model.atoms.some((a) => a.id === id))), `${about} ${deg}`).toBeLessThan(1e-9);
      // (and once more: nothing moves)
      const again = await cleaned(now.model, auto);
      expect(moved(now.model, again.model, now.model.atoms.map((a) => a.id))).toBeLessThan(1e-9);
    }
    // (turned further, NHPh's letters would lie over the bond beside it, where N alone does not)
    const near = swung(m, c, past(m, c, n), 40);
    expect(liesOnItself(near)).toEqual([]);
    const clear = (await cleaned(near, auto)).model;
    expect(at(clear, n).el).toBe("NHPh");
    expect(liesOnItself(clear)).toEqual([]);
    expect(moved(near, clear, [n])).toBeGreaterThan(0.5 * k);
  }, 60_000);

  it("keeps a sugar drawn as a chair a chair, and every group on it on its side", async () => {
    const m = await placed("OC[C@H]1O[C@@H](OC)[C@H](O)[C@@H](O)[C@@H]1O");
    const kept = skeletonOf(m);
    const depths = (x: Model) => [...kept].map((id) => at(x, id).z);
    expect(depths(m).filter((z) => z != null).length).toBeGreaterThan(0);
    const now = await cleaned(m, LIES);
    expect([now.said, moved(m, now.model, kept), depths(now.model)]).toEqual(["", 0, depths(m)]);
    expect(sameStereo(m, now.model)).toBe(true);
  }, 60_000);

  it("turns the whole as one for a bond named, and says that a shape is not taken as well", async () => {
    const m = await placed("Cc1ccc(cc1)C(C)(C)O");
    const kept = skeletonOf(m);
    const awry = swung(m, [...kept][0], new Set(m.atoms.map((a) => a.id)), 17);
    const bond = awry.bonds.find((b) => kept.has(b.a) && kept.has(b.b))!;
    const read = optionsRead({ labels: "kept", skeleton: "asItLies", wayRound: bondGiven(bond.id, "level") });
    if (!read.ok) throw new Error(read.why);
    const level = (await cleaned(awry, read.options)).model;
    expect(Math.abs(at(level, bond.a).y - at(level, bond.b).y)).toBeLessThan(1e-6);
    const far = (x: Model) => [...kept].flatMap((p) => [...kept].map((q) => Math.hypot(at(x, p).x - at(x, q).x, at(x, p).y - at(x, q).y)));
    far(level).forEach((d, i) => expect(d).toBeCloseTo(far(awry)[i], 6));
    const shaped = await cleaned(awry, { ...LIES, shape: "tall" });
    expect([shaped.said, moved(awry, shaped.model, kept)]).toEqual([SKELETON_KEPT, 0]);
  }, 60_000);
});
