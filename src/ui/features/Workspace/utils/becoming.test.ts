// One structure becoming another, moment by moment: which atoms are the same, that it begins as the one and ends as the other, and that
// no moment shows an atom with more bonds than it can have (chem/marks `marksOf`, the page's own check, on what is drawn).
import { describe, expect, it } from "vitest";
import { acsWorldOptions } from "../../../../lib/chem/acs";
import { layoutMolecule, type LineSeg } from "../../../../lib/chem/layout2d";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import { easeInOut } from "../presenting/zoomPath";
import { marksOf } from "../chem/marks";
import { layoutAtomOf, layoutBonds } from "../layoutOptions";
import type { Model } from "../store/types";
import { laidApart } from "../../../../test/laidApart";
import { atomsShared, together, type Part } from "./atomsShared";
import { becomingOf, drawnAt, inkAt, type Becoming } from "./becoming";
import { drawnFromSmiles } from "./smilesDrawn";

const OPTS = acsWorldOptions([], [], { units: "world" });
const ZOOM = 40;
const TENTHS = Array.from({ length: 11 }, (_, k) => k / 10);

const drawn = (smiles: string): Model => drawnFromSmiles(smiles);
/** The two of a reaction: its materials, one or several, and its product. */
const two = (from: string | string[], to: string): [Part, Part] => {
  if (typeof from === "string") return [drawn(from), drawn(to)];
  const [b, ...materials] = laidApart(to, ...from);
  return [together(materials), b];
};
/** Atoms of the second there are: the same as one of the first, and new; and of the first, those the second has none for. */
const counts = (a: Part, b: Part) => {
  const of = atomsShared(a, b);
  if (!of) return null;
  const same = of.filter((i) => i >= 0).length;
  return { same, comes: b.atoms.length - same, goes: a.atoms.length - same };
};

/** What a moment's drawing says, read from its ink as a chemist reads it: the atoms there, the lines between them, and the H written at each - whatever is there at all, however faint; of a ring's second lines at one bond or another, the stronger. */
function readOff(w: Becoming, t: number): Model {
  const seen = drawnAt(w, t, easeInOut(t)).filter((d) => d.strength > (d.way === "from" || d.way === "to" ? 0.5 : 0));
  const ids = new Map<string, number>();
  const model: Model = { atoms: [], bonds: [] };
  // (an atom of both, by its place in the second; one of the first alone after those)
  const idA = (i: number) => (w.back[i] >= 0 ? w.back[i] + 1 : w.b.atoms.length + i + 1);
  const put = (id: number, el: string, charge?: number) => {
    if (ids.has(`${id}`)) return;
    ids.set(`${id}`, id);
    model.atoms.push({ id, x: id, y: 0, el, ...(charge ? { charge } : {}) } as Model["atoms"][number]);
  };
  const lines = new Map<string, { a: number; b: number; n: number }>();
  for (const d of seen) {
    const sides = [d.a && "bond" in d.a ? { bond: w.a.bonds[d.a.bond], id: idA, atoms: w.a.atoms } : null, d.b && "bond" in d.b ? { bond: w.b.bonds[d.b.bond], id: (j: number) => j + 1, atoms: w.b.atoms } : null];
    const s = sides[1] ?? sides[0];
    if (!s || !("line" in d.ink || "poly" in d.ink)) continue;
    const [p, q] = [s.id(s.bond.a1), s.id(s.bond.a2)];
    put(p, s.atoms[s.bond.a1].el);
    put(q, s.atoms[s.bond.a2].el);
    const key = `${Math.min(p, q)} ${Math.max(p, q)}`;
    const was = lines.get(key) ?? { a: p, b: q, n: 0 };
    // (a wedge is one bond, however many shapes it is drawn in)
    lines.set(key, { ...was, n: "line" in d.ink ? was.n + 1 : Math.max(1, was.n) });
  }
  for (const { a, b, n } of lines.values()) model.bonds.push({ id: model.bonds.length + 1, a, b, order: Math.min(3, n) } as Model["bonds"][number]);
  // the H written at each atom: its letters there, and the number after it
  const written = new Map<number, string>();
  for (const d of seen) {
    if (!("text" in d.ink)) continue;
    const o = d.b ?? d.a!;
    if (!("atom" in o)) continue;
    const id = d.b ? o.atom + 1 : idA(o.atom);
    put(id, (d.b ? w.b.atoms[o.atom] : w.a.atoms[o.atom]).el);
    written.set(id, (written.get(id) ?? "") + (d.ink.text.runs ?? [{ text: d.ink.text.text }]).map((r) => r.text).join(""));
  }
  for (const atom of model.atoms) {
    if (!isElementSymbol(atom.el) || atom.el === "H") continue;
    const text = (written.get(atom.id) ?? "").replace(atom.el, "");
    // (two H at once - one going at one side of its letter, one coming at the other - are two)
    const hs = [...text.matchAll(/H(\d?)/g)].reduce((n, m) => n + Number(m[1] || 1), 0) + ([...text.matchAll(/\d/g)].length > 1 ? 1 : 0);
    if (hs) atom.hCount = hs;
  }
  return model;
}

const REACTIONS: [string, string, string][] = [
  ["an esterification", "OC(=O)c1ccccc1O", "OC(=O)c1ccccc1OC(C)=O"],
  ["an amide made", "OC(=O)c1ccccc1", "CCNC(=O)c1ccccc1"],
  ["a Grignard addition", "CC(=O)c1ccccc1", "CC(C)(O)c1ccccc1"],
  ["an SN2 with inversion", "CC[C@H](C)Br", "CC[C@@H](C)O"],
  ["a hydrogenation", "CC=Cc1ccccc1", "CCCc1ccccc1"],
  ["an alkyne to its Z alkene", "CCC#CCC", "CC/C=C\\CC"],
  ["an oxidation", "CC(O)CCc1ccccc1", "CC(=O)CCc1ccccc1"],
  ["Boc put on", "NCc1ccccc1", "CC(C)(C)OC(=O)NCc1ccccc1"],
  ["Boc taken off", "CC(C)(C)OC(=O)NCc1ccccc1", "NCc1ccccc1"],
  ["a Diels-Alder reaction", "C=CC=C.C=CC=O", "O=CC1CCC=CC1"],
  ["a glycosylation", "OC[C@H]1OC(O)[C@H](O)[C@@H](O)[C@@H]1O", "OC[C@H]1OC(OC)[C@H](O)[C@@H](O)[C@@H]1O"],
  ["a ring closed", "OCCCCC(=O)O", "O=C1CCCCO1"],
  ["a lactone opened", "O=C1CCCCO1", "COC(=O)CCCCO"],
  ["an epoxide opened", "CC1CO1", "CC(OC)CO"],
];

/** Several that become one together. */
const TOGETHER: [string, string[], string][] = [
  ["a Diels-Alder reaction of two", ["C=CC=C", "C=CC(=O)OC"], "COC(=O)C1CCC=CC1"],
  ["an endo adduct", ["C1=CC=CC1", "O=C1OC(=O)C=C1"], "O=C1OC(=O)[C@H]2[C@@H]1[C@H]1C=C[C@@H]2C1"],
  ["an acid and an amine", ["OC(=O)c1ccccc1", "NCC"], "CCNC(=O)c1ccccc1"],
  ["a halide and a boronic acid", ["Brc1ccc(OC)cc1", "OB(O)c1ccccc1"], "COc1ccc(cc1)-c1ccccc1"],
  ["an acid chloride and an alcohol", ["ClC(=O)CC", "OCC"], "CCC(=O)OCC"],
];

describe("one structure becoming another", () => {
  it("salicylic acid and aspirin: ten atoms the same, three that come; the other way, three that go", () => {
    const [acid, aspirin] = [drawn("OC(=O)c1ccccc1O"), drawn("OC(=O)c1ccccc1OC(C)=O")];
    expect(counts(acid, aspirin)).toEqual({ same: 10, comes: 3, goes: 0 });
    expect(counts(aspirin, acid)).toEqual({ same: 10, comes: 0, goes: 3 });
  });

  it("toluene and benzoic acid: seven the same; glucose and benzene, too little to go over atom for atom", () => {
    expect(counts(drawn("Cc1ccccc1"), drawn("OC(=O)c1ccccc1"))).toEqual({ same: 7, comes: 2, goes: 0 });
    expect(counts(drawn("OC[C@H]1OC(O)[C@H](O)[C@@H](O)[C@@H]1O"), drawn("c1ccccc1"))).toBeNull();
  });

  it("an alcohol and its ketone: every atom the same, the O of the C-OH that of the C=O", () => {
    expect(counts(drawn("CC(O)CCC"), drawn("CC(=O)CCC"))).toEqual({ same: 6, comes: 0, goes: 0 });
  });

  // (which atom of the first each of the second is, in the order they are written: worked out by hand)
  it.each<[string, string, string, number[]]>([
    ["a lactone hydrolysed", "O=C1CCCCO1", "OC(=O)CCCCO", [-1, 1, 0, 2, 3, 4, 5, 6]],
    ["a lactone by methanol", "O=C1CCCCO1", "COC(=O)CCCCO", [-1, -1, 1, 0, 2, 3, 4, 5, 6]],
    ["a lactone closed", "OCCCCC(=O)O", "O=C1CCCCO1", [6, 5, 4, 3, 2, 1, 0]],
    ["a lactone reduced to its diol", "O=C1CCCC(C)O1", "OCCCCC(C)O", [0, 1, 2, 3, 4, 5, 6, 7]],
    ["a thiolactone by a thiol", "O=C1CCCS1", "CSC(=O)CCCS", [-1, -1, 1, 0, 2, 3, 4, 5]],
    ["a lactam by ammonia", "O=C1CCCN1", "NC(=O)CCCN", [-1, 1, 0, 2, 3, 4, 5]],
    ["an N-methyl lactam by ammonia", "O=C1CCCN1C", "NC(=O)CCCNC", [-1, 1, 0, 2, 3, 4, 5, 6]],
    ["an N-methyl lactam and the amide that has its methyl", "O=C1CCCN1C", "CNC(=O)CCCN", [6, 5, 1, 0, 2, 3, 4, -1]],
    ["an anhydride by methanol", "O=C1CC(C)(C)C(=O)O1", "COC(=O)CC(C)(C)C(=O)O", [-1, -1, 1, 0, 2, 3, 4, 5, 6, 7, 8]],
    ["an epoxide by methoxide, at its CH2", "CC1CO1", "CC(O)COC", [0, 1, 3, 2, -1, -1]],
    ["an epoxide by methanol and acid, at its CH", "CC1CO1", "CC(OC)CO", [0, 1, -1, -1, 2, 3]],
    ["an aziridine by methylamine", "CC1CN1", "CC(N)CNC", [0, 1, 3, 2, -1, -1]],
    ["an ether closed, a mesylate leaving", "CC(O)CCCOS(C)(=O)=O", "CC1CCCO1", [0, 1, 3, 4, 5, 2]],
  ])("%s: the bond broken, or made, is the reaction's", (_, a, b, of) => {
    expect(atomsShared(drawn(a), drawn(b))).toEqual(of);
  });

  it("an alkyne and its alkene, a benzene and its cyclohexane: every atom the same, though few of the bonds are", () => {
    const pairs = [["CCC#CCC", "CC/C=C\\CC", 6], ["CC#CC", "C/C=C/C", 4], ["c1ccccc1", "C1CCCCC1", 6]] as const;
    for (const [one, other, same] of pairs) {
      expect(counts(drawn(one), drawn(other))).toEqual({ same, comes: 0, goes: 0 });
      expect(counts(drawn(other), drawn(one))).toEqual({ same, comes: 0, goes: 0 });
    }
    // (the triple bond's atoms are the double bond's)
    const [a, b] = [drawn("CCC#CCC"), drawn("CC/C=C\\CC")];
    const of = atomsShared(a, b)!;
    const multiple = (m: Model) => m.bonds.flatMap((x) => (x.order > 1 ? [x.a, x.b] : [])).sort();
    expect(multiple(b).map((id) => a.atoms[of[b.atoms.findIndex((x) => x.id === id)]].id).sort()).toEqual(multiple(a));
    // (one joined otherwise shares too little still)
    expect(counts(drawn("CCC#CCC"), drawn("CC(C)=C(C)C"))).toBeNull();
  });

  it("a lactone hydrolysed with an atom map: what the map says", () => {
    const [a, b] = [drawn("O=C1CCCCO1"), drawn("OC(=O)CCCCO")];
    const said = (pairs: [number, number][]) => new Map(pairs.map(([j, i]) => [b.atoms[j].id, a.atoms[i].id]));
    // (as if the ring's O had kept its acyl carbon: said of it, or of it alone)
    expect(atomsShared(a, b, said([[0, 6], [1, 1], [2, 0], [3, 2], [4, 3], [5, 4], [6, 5]]))).toEqual([6, 1, 0, 2, 3, 4, 5, -1]);
    // (a map that says nothing of that O: as without one)
    expect(atomsShared(a, b, said([[1, 1], [2, 0], [3, 2], [4, 3], [5, 4], [6, 5]]))).toEqual([-1, 1, 0, 2, 3, 4, 5, 6]);
  });

  it("a benzene and one turned by 60 degrees: no atom moves", () => {
    const a = drawn("c1ccccc1");
    const mid = { x: a.atoms.reduce((s, p) => s + p.x, 0) / 6, y: a.atoms.reduce((s, p) => s + p.y, 0) / 6 };
    const [cos, sin] = [Math.cos(Math.PI / 3), Math.sin(Math.PI / 3)];
    const b = { ...a, atoms: a.atoms.map((p) => ({ ...p, x: mid.x + cos * (p.x - mid.x) - sin * (p.y - mid.y), y: mid.y + sin * (p.x - mid.x) + cos * (p.y - mid.y) })) };
    const w = becomingOf(a, b, OPTS, ZOOM);
    w.of!.forEach((i, j) => expect(Math.hypot(a.atoms[i].x - b.atoms[j].x, a.atoms[i].y - b.atoms[j].y)).toBeLessThan(1e-6));
  });

  /** `n` alanines in a chain, those `named` with an OH more, as a zigzag. */
  const chain = (n: number, named: readonly number[] = []): Model => {
    const m: Model = { atoms: [], bonds: [] };
    const add = (el: string, x: number, y: number, to?: number, order: 1 | 2 = 1) => {
      const id = m.atoms.length + 1;
      m.atoms.push({ id, el, x, y, r: 0.3 });
      if (to) m.bonds.push({ id: 1000 + id, a: to, b: id, order });
      return id;
    };
    let last: number | undefined;
    for (let k = 0; k < n; k++) {
      const [x, up] = [k * 2.598, k % 2 ? -1 : 1];
      const at = (i: number) => (up * (i % 2 ? 1 : -1)) / 4;
      const alpha = add("C", x + 0.866, at(1), add("N", x, at(0), last));
      const beta = add("C", x + 0.866, at(1) + up, alpha);
      if (named.includes(k)) add("O", x + 1.732, at(1) + up * 1.5, beta);
      last = add("C", x + 1.732, at(2), alpha);
      add("O", x + 1.732, at(2) - up, last, 2);
    }
    add("O", n * 2.598, ((n % 2 ? -1 : 1) * -1) / 4, last);
    return m;
  };

  it("a long chain that repeats, and its copy with one atom put on: all of it the same, each where it was; and grown at its end by one more", () => {
    const [a, b] = [chain(20), chain(20, [9])];
    expect([a.atoms.length, counts(a, b)]).toEqual([101, { same: 101, comes: 1, goes: 0 }]);
    atomsShared(a, b)!.forEach((i, j) => i >= 0 && expect([a.atoms[i].x, a.atoms[i].y]).toEqual([b.atoms[j].x, b.atoms[j].y]));
    expect(counts(a, chain(21))!.same).toBeGreaterThanOrEqual(100);
    // (one atom in the middle of it another element: all the others where they were)
    const other = { ...a, atoms: a.atoms.map((x) => (x.id === 48 ? { ...x, el: x.el === "S" ? "C" : "S" } : x)) };
    expect(atomsShared(a, other)).toEqual(a.atoms.map((x, i) => (x.id === 48 ? -1 : i)));
  });

  it("a chain of 206 atoms turned by a right angle: all of it the same, each atom its own", () => {
    const a = chain(41);
    const turned = { ...a, atoms: a.atoms.map((p) => ({ ...p, x: -p.y, y: p.x })) };
    expect(a.atoms.length).toBe(206);
    expect(atomsShared(a, turned)).toEqual(a.atoms.map((_, i) => i));
  });

  it("a copy with a bond changed in the middle of it, or a group put elsewhere: the rest stays as it lies", () => {
    const octane = drawn("CCCCCCCC");
    const octene = { ...octane, bonds: octane.bonds.map((b, k) => (k === 3 ? { ...b, order: 2 as const } : b)) };
    expect(atomsShared(octane, octene)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    // (a cresol's methyl from beside its OH to across from it: ring and O where they are, and the methyl not one of them)
    const cresol = drawn("Cc1ccccc1O");
    const ring = cresol.atoms.slice(1, 7);
    const mid = { x: ring.reduce((s, p) => s + p.x, 0) / 6, y: ring.reduce((s, p) => s + p.y, 0) / 6 };
    const far = ring[3];
    const moved = { atoms: cresol.atoms.map((p, i) => (i ? p : { ...p, x: mid.x + 2 * (far.x - mid.x), y: mid.y + 2 * (far.y - mid.y) })), bonds: cresol.bonds.map((b) => (b.a === cresol.atoms[0].id ? { ...b, a: far.id, b: cresol.atoms[0].id } : b.b === cresol.atoms[0].id ? { ...b, a: far.id } : b)) };
    expect(atomsShared(cresol, moved)).toEqual([-1, 1, 2, 3, 4, 5, 6, 7]);
  });

  it("a copy left as it was does not change on its way; one edited, or lying elsewhere, does", () => {
    const a = drawn("OC(=O)c1ccccc1O");
    const over = (dx: number): Part => ({ ...a, atoms: a.atoms.map((p) => ({ ...p, id: p.id + 100, x: p.x + dx })), bonds: a.bonds.map((b) => ({ ...b, id: b.id + 100, a: b.a + 100, b: b.b + 100 })) });
    const still = becomingOf(a, over(1e-9), OPTS, ZOOM);
    expect(still.still).toBe(true);
    expect(becomingOf(a, over(0.5), OPTS, ZOOM).still).toBe(false);
    expect(becomingOf(a, { ...over(0), atoms: over(0).atoms.map((p, i) => (i ? p : { ...p, color: "#cc0000" })) }, OPTS, ZOOM).still).toBe(false);
    expect(becomingOf(a, drawn("Oc1ccccc1O"), OPTS, ZOOM).still).toBe(false);
  });

  it("what an atom map between the two says comes first", () => {
    // (propane's two ends, told the other way round from the one that moves them least)
    const [a, b] = [drawn("CCC"), drawn("CCC")];
    expect(atomsShared(a, b)).toEqual([0, 1, 2]);
    const said = new Map(b.atoms.map((x, j) => [x.id, a.atoms[2 - j].id]));
    expect(atomsShared(a, b, said)).toEqual([2, 1, 0]);
  });

  it.each([...REACTIONS, ...TOGETHER])("%s: at the beginning the drawing is the first's, at the end the second's", (_, from, to) => {
    const [a, b] = two(from, to);
    const w = becomingOf(a, b, OPTS, ZOOM);
    for (const [t, part] of [[0, a], [1, b]] as const) {
      const atoms = part.atoms.map((x) => layoutAtomOf(x));
      const alone = layoutMolecule(atoms, layoutBonds(part.bonds, new Map(atoms.map((x, i) => [x.id, i]))), OPTS, ZOOM);
      const { whole, faint, texts, strengths } = inkAt(w, t, t, "#ffffff");
      expect([faint.lines.length, faint.polys.length, faint.fills.length]).toEqual([0, 0, 0]);
      // (each line of the one is a line of the other, to a millionth, and none is more)
      const ends = (l: LineSeg) => [[l.x1, l.y1], [l.x2, l.y2]].map((p) => p.map((v) => Math.round(v * 1e6) / 1e6 + 0)).map((p) => p.join()).sort().join(" ");
      expect([...new Set(whole.lines.map(ends))].sort()).toEqual([...new Set(alone.lines.map(ends))].sort());
      expect(whole.polys.length).toBeGreaterThanOrEqual(alone.polys.length);
      const letters = (l: string[]) => l.join("").split("").sort().join("");
      expect(letters(texts.filter((_, i) => strengths[i] > 0).map((x) => x.text))).toBe(letters(alone.texts.map((x) => x.text)));
    }
  });

  it.each([...REACTIONS, ...TOGETHER])("%s: at every tenth of the way no atom has more bonds than it can", (_, from, to) => {
    const w = becomingOf(...two(from, to), OPTS, ZOOM);
    for (const t of TENTHS) {
      const model = readOff(w, t);
      expect([t, [...marksOf(model).valence].map(([id, p]) => `${model.atoms.find((x) => x.id === id)!.el} with ${p.valence}`)]).toEqual([t, []]);
    }
  });
});
