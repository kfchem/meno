import { describe, expect, it } from "vitest";
import { identityText, type IdentityInput } from "../../../../lib/chem/identity";
import { smilesInput } from "../../../../lib/layout/smilesInput";
import { measured } from "../../../../testing/timeouts";
import { optionsOf } from "../workflow/kinds";
import { stereoisomersAnswer } from "../workflow/stereoisomers";
import { STEREO_OPTIONS } from "../workflow/stereoOptions";
import type { Model } from "../store/types";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { madeDrawn } from "./fromSmiles";
import { identityOfStructure } from "./identityOf";
import { isomerOn } from "./isomersOnDrawing";
import { drawnBlocksOf, writtenFrom } from "./make3d";
import { stereoOf } from "./stereoOf";

const DEFAULTS = optionsOf(STEREO_OPTIONS, {});
const textOf = (smiles: string) => identityText(smilesInput(smiles) as unknown as IdentityInput);

/** `m` as a chemist may have it: turned by `deg`, elsewhere on the page, its atoms' ids their own. */
function turned(m: Model, deg: number): Model {
  const [c, s] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
  return { ...m, atoms: m.atoms.map((a) => ({ ...a, x: 7 + c * a.x - s * a.y, y: s * a.x + c * a.y - 3 })) };
}

/** The page's drawing of `smiles` turned by 37 degrees; with a `*` before it, each double bond it gives cis or trans left open, drawn as it lies and marked as of either. */
function rowOf(asked: string): Model {
  const m = turned(drawnFromSmiles(asked.replace("*", "")), 37);
  if (!asked.startsWith("*")) return m;
  const sided = new Set(stereoOf(m).doubles.keys());
  return { ...m, bonds: m.bonds.map((b) => (sided.has(`${Math.min(b.a, b.b)},${Math.max(b.a, b.b)}`) ? { ...b, stereo: "either" as const } : b)) };
}

/** The stereoisomers of a drawing as the step puts them down, each with the SMILES it was made as. */
async function isomers(row: Model): Promise<{ smiles: string; drawn: Model }[]> {
  const a = await stereoisomersAnswer(drawnBlocksOf(row, row.atoms.map((x) => x.id)).map((b) => b.molblock), DEFAULTS);
  if (!("made" in a) || "ask" in a) throw new Error(JSON.stringify(a));
  const drawn = await madeDrawn(a, undefined, writtenFrom(row));
  return drawn.map((d, k) => ({ smiles: a.smiles![k], drawn: d }));
}

/** How many of the drawing's atoms an isomer has elsewhere, past 1e-6. */
const moved = (m: Model, row: Model) => {
  const at = new Map(m.atoms.map((a) => [a.id, a]));
  return row.atoms.filter((a) => !at.has(a.id) || at.get(a.id)!.el !== a.el || Math.hypot(at.get(a.id)!.x - a.x, at.get(a.id)!.y - a.y) > 1e-6).length;
};

/** Structures of many kinds, each with how many stereoisomers it has, counted by hand: every one of them on the drawing, no atom moved. */
const KEPT: [string, [string, number][]][] = [
  ["chains", [["CC(O)C(F)Cl", 4], ["CC(O)c1ccccc1", 2], ["CC(O)CC(O)CC(O)C", 4], ["NC(CO)C(O)c1ccccc1", 4], ["CC(Br)C(Br)c1ccccc1", 4], ["CC(O)COC(C)=O", 2], ["N#CC(C)CC(C)C#N", 3], ["CC(C(C)O)C(C)O", 4], ["O[C@H](C)C(F)Cl", 2], ["CC(O)[C@@H](N)CS", 2], ["N[C@@H](C)C(=O)NC(C)C(=O)O", 2], ["[O-]C(=O)C(C)[NH3+]", 2]]],
  ["meso forms", [["CC(O)C(O)C", 3], ["CC(O)C#CC(C)O", 3], ["CC1OC1C", 3], ["OC1CCC(O)CC1", 2], ["CC1CC(C)CC(C)C1", 2], ["C[C@@H](O)C(O)[C@H](C)O", 2]]],
  ["centres with a lone pair, and of P, Si and N+", [["CC(F)S(=O)C", 4], ["C[S+]([O-])CC(C)O", 4], ["CP(=O)(CC)c1ccccc1", 2], ["C[Si](CC)(CCC)O", 2], ["C[N+](CC)(CCC)CC=C", 2], ["CC(O)CC[P+](C)(CC)c1ccccc1", 4]]],
  ["rings, sugars, chairs and steroids", [["CC1CCCCC1O", 4], ["CC1CCC(O)C(C1)C(C)C", 8], ["O=C1CCCCC1C(=O)OC", 2], ["CN1CCCC1c1cccnc1", 2], ["Clc1ccccc1C(O)C1CCCN1", 4], ["CC(O)[C@H]1CC[C@@H](C)CC1", 2], ["OCC1OC(O)CC1O", 8], ["OCC1OC(O)C(O)C(O)C1O", 32], ["O=C1OC(CO)C(O)C1O", 8], ["OC[C@H]1OC(O)[C@H](O)[C@@H](O)[C@@H]1O", 2], ["OC[C@H]1O[C@@H](OC(C)CC)[C@H](O)[C@@H](O)[C@@H]1O", 2], ["OC1CCC2CCCCC2C1", 8], ["CC12CC[C@H]3[C@@H](CCC4CC(O)CCC34C)[C@@H]1CCC2O", 32], ["CC(=O)O[C@@H]1CC[C@]2(C)C(C1)CCC1C2CC[C@]2(C)C(O)CCC12", 32], ["CC(O)C1CCCCCCCCCCC1", 2]]],
  ["spiro rings", [["CC1CC2(C1)CC(O)C2", 2], ["C1CCC2(CC1)CCC(C)O2", 2], ["C1CC2(CCC1)OCC(C)O2", 2], ["OC1CCOC12CCCC2", 2]]],
  ["cages, a bridge in front of the rings or behind", [["C1CC2CC1C1OC21", 2], ["OC1CC2CCC1C2", 4], ["CC1=CCC2CC1C2(C)C", 2], ["O=C1OC(=O)C2C1C1CCC2C1", 2], ["CN1C2CCC1CC(O)C2", 2], ["C1CC2CC2C1O", 4]]],
  ["allenes, metals, several pieces", [["CC(O)C=C=C", 2], ["CC(O)C[Mg]Br", 2], ["CC(O)c1ccccc1[Hg]Cl", 2], ["CC(O)C.CC(F)Cl", 2]]],
  ["double bonds given", [["C/C=C/C(O)C", 2], ["C/C(Cl)=C/C(C)O", 2], ["CC(O)/C=C\\CC(F)C", 4], ["C/C=C/C=C/C(O)CC", 2]]],
];
/** Double bonds left open, drawn cis or trans and marked as of either: how many isomers, and how many of them as the drawing has the double bond; of the others, one side turned over. */
const OPENED: [string, number, number][] = [
  ["*C/C=C/C", 2, 1],
  ["*CC(O)/C=C/F", 4, 2],
  ["*C/C(CC)=C/CO", 2, 1],
  ["*C/C=C\\C(C)O", 4, 2],
  ["*CC(O)C/C=C/c1ccccc1", 4, 2],
  ["*C/C=C/C=C/C", 3, 1],
  ["*O=C(O)/C=C/C(=O)O", 2, 1],
  ["*C/C(Cl)=C(/F)Br", 2, 1],
  ["*CC/C=N/O", 2, 1],
];

async function told(row: Model): Promise<{ n: number; kept: number; turnedOver: number; anew: number }> {
  const all = await isomers(row);
  const out = { n: all.length, kept: 0, turnedOver: 0, anew: 0 };
  const texts = new Set<string>();
  for (const { smiles, drawn } of all) {
    const is = identityOfStructure(drawn).text;
    expect(is, smiles).toBe(textOf(smiles));
    texts.add(is);
    const away = moved(drawn, row);
    if (away === 0) out.kept++;
    else if (away <= row.atoms.length / 2) out.turnedOver++;
    else out.anew++;
  }
  expect(texts.size).toBe(all.length);
  return out;
}

describe("a drawing's stereoisomers stand as it stands", () => {
  // (each read back as its own isomer, by its identity, and no two of them one: `told`)
  it.each(KEPT)("%s: each on the drawing, no atom moved", async (_kind, structures) => {
    for (const [smiles, n] of structures) expect({ smiles, ...(await told(rowOf(smiles))) }).toEqual({ smiles, n, kept: n, turnedOver: 0, anew: 0 });
  }, measured(60_000));

  it.each(OPENED)("a double bond left open, %s: as drawn, or its smaller side turned over about it", async (asked, n, kept) => {
    expect(await told(rowOf(asked))).toEqual({ n, kept, turnedOver: n - kept, anew: 0 });
  });

  it("turns over only the smaller side of a double bond, about its line, and nothing else moves", async () => {
    const row = rowOf("*CC(O)/C=C/F");
    const f = row.atoms.find((a) => a.el === "F")!;
    const double = row.bonds.find((b) => b.order === 2)!;
    const [p, q] = [double.a, double.b].map((id) => row.atoms.find((a) => a.id === id)!);
    const all = await isomers(row);
    for (const { drawn } of all) {
      const away = row.atoms.filter((a) => drawn.atoms.some((b) => b.id === a.id && Math.hypot(a.x - b.x, a.y - b.y) > 1e-6)).map((a) => a.id);
      expect([[], [f.id]]).toContainEqual(away);
      const now = drawn.atoms.find((a) => a.id === f.id)!;
      expect(Math.hypot(now.x - q.x, now.y - q.y)).toBeCloseTo(Math.hypot(f.x - q.x, f.y - q.y), 6);
      expect(Math.hypot(now.x - p.x, now.y - p.y)).toBeCloseTo(Math.hypot(f.x - p.x, f.y - p.y), 6);
    }
  });

  it("shows norbornene oxide's two one the same way round: the bridge in front of its rings or behind them, both bridgeheads marked into it", async () => {
    const row = rowOf("C1CC2CC1C1OC21");
    const bridge = row.atoms.find((a) => row.atoms.every((b) => (b.z ?? 0) <= (a.z ?? 0)))!.id;
    const all = await isomers(row);
    const into = all.map(({ drawn }) => drawn.bonds.filter((b) => (b.a === bridge || b.b === bridge) && b.narrow !== bridge).map((b) => b.stereo));
    expect(into.map((x) => x.join()).sort()).toEqual(["down,down", "up,up"]);
    expect(all.map(({ drawn }) => Math.sign(drawn.atoms.find((a) => a.id === bridge)!.z!)).sort()).toEqual([-1, 1]);
  });

  it("keeps a mark set by hand at a centre that was not open, on the bond it was put on", async () => {
    const plain = rowOf("O[C@H](C)C(F)Cl");
    const wedge = plain.bonds.find((b) => b.stereo === "up" || b.stereo === "down")!;
    const all = await isomers(plain);
    for (const { drawn } of all) expect(drawn.bonds.find((b) => b.id === wedge.id)).toMatchObject({ stereo: wedge.stereo, narrow: wedge.narrow });
  });

  it("turns the marks of an AND group's half, on the bonds they are on, and leaves it in no group", async () => {
    const m = rowOf("C[C@H](O)CC[C@@H](F)Cl");
    const centres = new Set(stereoOf(m).centres.keys());
    const row: Model = { ...m, atoms: m.atoms.map((a) => (centres.has(a.id) ? { ...a, stereoGroup: { kind: "and" as const, n: 1 } } : a)) };
    const marks = (x: Model) => x.bonds.flatMap((b) => (b.stereo === "up" || b.stereo === "down" ? [`${b.id} ${b.stereo}`] : []));
    const all = await isomers(row);
    expect(all.map((x) => moved(x.drawn, row))).toEqual([0, 0]);
    const over = marks(row).map((k) => (k.endsWith("up") ? k.replace("up", "down") : k.replace("down", "up")));
    expect(all.map((x) => marks(x.drawn).join()).sort()).toEqual([marks(row).join(), over.join()].sort());
    expect(all.flatMap((x) => x.drawn.atoms.filter((a) => a.stereoGroup))).toEqual([]);
  });

  it("keeps a biaryl's axis as its wedge states it, its open centre given both ways", async () => {
    const m = rowOf("Cc1cccc(C(C)O)c1-c1c(C)cccc1Cl");
    const ring = (id: number) => m.bonds.filter((b) => b.a === id || b.b === id);
    // (the bond between the two rings, by the places of its atoms in the SMILES)
    const [p, q] = [m.atoms[9].id, m.atoms[10].id];
    const on = ring(p).find((b) => b.order === 1 && b.a !== q && b.b !== q)!;
    const row: Model = { ...m, bonds: m.bonds.map((b) => (b === on ? { ...b, stereo: "up" as const, narrow: p } : b)) };
    const axes = [...stereoOf(row).axes];
    expect(axes).toHaveLength(1);
    const all = await isomers(row);
    expect(all.map(({ drawn }) => [moved(drawn, row), [...stereoOf(drawn).axes]])).toEqual([[0, axes], [0, axes]]);
  });

  it("shows no R or S of its own, and keeps the colours of the drawing", async () => {
    const m = rowOf("CC(O)C(F)Cl");
    const row: Model = { ...m, atoms: m.atoms.map((a) => ({ ...a, stereoShown: true as const, color: "#aa3300" })) };
    for (const { drawn } of await isomers(row)) expect([drawn.atoms.some((a) => a.stereoShown), drawn.atoms.every((a) => a.color === "#aa3300")]).toEqual([false, true]);
  });

  it("keeps a group written by its name as it is written", async () => {
    const m = rowOf("CC(F)CCl");
    const row: Model = { ...m, atoms: m.atoms.map((a) => (a.el === "Cl" ? { ...a, el: "OAc" } : a)) };
    const all = await isomers(row);
    expect(all.map(({ drawn }) => [moved(drawn, row), drawn.atoms.filter((a) => a.el === "OAc").length])).toEqual([[0, 1], [0, 1]]);
  });
});

describe("laid out anew only where it cannot stand on the drawing", () => {
  it("a double bond drawn straight on: both isomers on one new drawing, alike but for the side turned over", async () => {
    const row = rowOf("CC(F)C=CC(C)O");
    expect(await told(row)).toEqual({ n: 8, kept: 0, turnedOver: 0, anew: 8 });
    const all = await isomers(row);
    const [first] = all;
    const shared = all.map(({ drawn }) => first.drawn.atoms.filter((a) => drawn.atoms.some((b) => b.id === a.id && Math.hypot(a.x - b.x, a.y - b.y) < 1e-6)).length);
    // (of the nine atoms, the three of the smaller side past the double bond move at the most)
    expect(Math.min(...shared)).toBeGreaterThanOrEqual(5);
  });

  it("a double bond in a ring: the one drawn stands, the other is laid out", async () => {
    expect(await told(rowOf("*C1CCCCC/C=C/CCCC1"))).toEqual({ n: 2, kept: 1, turnedOver: 0, anew: 1 });
  });

  it("a cage drawn as a solid, its centres read by their places: no mark put on it", async () => {
    const row = rowOf("CC1(C)C2CCC1(C)C(O)C2");
    expect(await told(row)).toEqual({ n: 4, kept: 0, turnedOver: 0, anew: 4 });
  });

  it("a side that would lie on another part of the drawing", () => {
    const row = rowOf("*F/C=C/F");
    const double = row.bonds.find((b) => b.order === 2)!;
    const fluorine = (of: number) => row.bonds.flatMap((b) => (b !== double && (b.a === of || b.b === of) ? [b.a === of ? b.b : b.a] : []))[0];
    const cis = { centres: new Map(), doubles: [{ ends: [double.a, double.b], refs: [fluorine(double.a), fluorine(double.b)], cis: true }] } as const;
    const on = isomerOn(row, cis)!;
    const over = on.atoms.find((a) => moved({ ...on, atoms: on.atoms.filter((b) => b.id !== a.id) }, { ...row, atoms: row.atoms.filter((b) => b.id !== a.id) }) === 0)!;
    // (a water where the fluorine would come: no room there)
    const filled: Model = { ...row, atoms: [...row.atoms, { id: 900, el: "O", r: 0.9, x: over.x + 0.1, y: over.y }] };
    expect([moved(on, row), isomerOn(filled, cis)]).toEqual([1, null]);
  });

  it("never turns a mark against the side a bridge is on: the bridge goes behind its rings with it", async () => {
    const row = rowOf("C1CC2CC1C1OC21");
    const [first] = await isomers(row);
    const drawn = first.drawn;
    const over = new Map([...stereoOf(drawn).centres].map(([c, t]) => [c, { neighbours: t.neighbours, volume: (t.volume === 1 ? -1 : 1) as 1 | -1 }]));
    // (its mirror image, every centre turned: a meso form, so the same compound seen from behind)
    const on = isomerOn(drawn, { centres: over, doubles: [] })!;
    const bridge = (m: Model) => m.atoms.reduce((p, a) => (Math.abs(a.z ?? 0) > Math.abs(p.z ?? 0) ? a : p)).z!;
    expect([moved(on, drawn), Math.sign(bridge(on))]).toEqual([0, -Math.sign(bridge(drawn))]);
    expect(identityOfStructure(on).text).toBe(identityOfStructure(drawn).text);
  });

  it("without the drawing - a plugin's own, a structure in none - as before", async () => {
    const row = rowOf("CC(O)C(F)Cl");
    const a = await stereoisomersAnswer(drawnBlocksOf(row, row.atoms.map((x) => x.id)).map((b) => b.molblock), DEFAULTS);
    if (!("made" in a) || "ask" in a) throw new Error("not made");
    for (const m of await madeDrawn(a)) expect(moved(m, row)).toBeGreaterThan(0);
  });
});
