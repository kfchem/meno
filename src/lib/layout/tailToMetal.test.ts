/**
 * A donor that a tetrapyrrole's own chain carries round to its metal (docs/LAYOUT-2D.md, *Rings of rings*): vitamin B12's benzimidazole and a haem's
 * imidazole on a propionic acid. The ways the metal's bond may take are worked out by hand from the ring's construction (./tetrapyrrole.test): it
 * passes no atom nearer than 0.3. In a corrin the lower link is 2.322 out at 264.07 degrees and the carbon next to it 2.118 out at 289.59, so right of
 * the link the bond leaves between 264.07 + asin(0.3 / 2.322) = 271.5 and 289.59 - asin(0.3 / 2.118) = 281.4; in a porphyrin's square, 2.466 out at 270
 * and 2.249 out at 293.9 and at 246.1, between 277.0 and 286.2 or 253.8 and 263.0.
 */
import { describe, expect, it } from "vitest";
import { layout2D } from "./engine";
import { segmentsCross } from "./geometry";
import { landingOf } from "./labelsRead";
import { pointToSegment } from "./metrics";
import { partInput } from "./partInput";
import { perceive } from "./perceive";
import { misreadCentres, turnedDoubleBonds } from "./readBack";
import { fromSmiles } from "./testdata/fromSmiles";
import { metalOfTetrapyrrole } from "./tetrapyrrole";
import { measured } from "../../testing/timeouts";

const ADO = "Nc7ncnc8n(cnc78)[C@@H]9O[C@H](C[Co+]*)[C@@H](O)[C@H]9O";
/** A cobalamin: the cobalt and what it holds besides, its ring's and its tail's closures at `*`; the chain between the phosphate and the amide. */
const cobalamin = (metal: string, link = "[C@H](C)C") =>
  `CC1=CC2=C(C=C1C)N(C=N2->%20)[C@@H]3[C@@H]([C@@H]([C@H](O3)CO)OP(=O)([O-])O${link}NC(=O)CC[C@@]4([C@H]([C@@H]5[C@]6([C@@]([C@@H](/C(=C(/C7=N->%21/C(=C\\C8=N->%23/C(=C(\\C4=N5->%22)/C)/[C@H](C8(C)C)CCC(=O)N)/[C@H]([C@]7(C)CC(=O)N)CCC(=O)N)\\C)/N6%24)CCC(=O)N)(C)CC(=O)N)C)CC(=O)N)C)O.${metal.replace("*", "%20%21%22%23%24")}`;
const COBALAMINS = { cyano: "N#C[Co+]*", methyl: "C[Co+]*", hydroxo: "O[Co+]*", aqua: "[OH2]->[Co+2]*", adenosyl: ADO, nor: "N#C[Co+]*" };
/** Haem b, one propionic acid an amide or an ester (`tail`) that ends in a donor on the iron: an imidazole on three CH2 but where told. */
const haem = (also = "", tail = "NCCCn7ccn->%15c7") => `Cc1c2n3c(c1CCC(=O)${tail})C=C4C(=C(C5=[N]4[Fe]36%15${also}[N]8=C(C=C9N6C(=C5)C(=C9C)C=C)C(=C(C8=C2)C)C=C)C)CCC(=O)O`;

function laid(smiles: string) {
  const input = fromSmiles(smiles);
  const out = layout2D(input);
  const { metal, ns } = metalOfTetrapyrrole(input)!;
  const mol = perceive(input);
  const at = (a: number) => ({ x: out.x[a] - out.x[metal], y: out.y[a] - out.y[metal] });
  const way = (a: number) => ((Math.atan2(at(a).y, at(a).x) * 180) / Math.PI + 360) % 360;
  const donors = mol.neighbours[metal].filter((a) => !ns.includes(a));
  // (the tail's donor: the ring is reached from it without the metal)
  const reached = (from: number) => {
    const seen = new Set([from]);
    for (const a of seen) for (const b of mol.neighbours[a]) if (b !== metal) seen.add(b);
    return seen;
  };
  const donor = donors.find((a) => reached(a).has(ns[0]))!;
  const others = donors.filter((a) => a !== donor);
  /** The same without the metal and what else it holds, laid out as it is free: the places of its atoms here. */
  const rest = input.atoms.flatMap((_, a) => (reached(donor).has(a) ? [a] : []));
  const free = layout2D(partInput(input, rest));
  const freeAt = new Map(rest.map((a, i) => [a, { x: free.x[i], y: free.y[i] }]));
  return { input, out, mol, metal, ns, donor, others, at, way, rest, freeAt };
}
type Laid = ReturnType<typeof laid>;
type Place = { x: number; y: number };
const between = (p: Place, q: Place) => Math.hypot(p.x - q.x, p.y - q.y);
const angle = (p: Place, o: Place, q: Place) => {
  const t = Math.abs(((Math.atan2(p.y - o.y, p.x - o.x) - Math.atan2(q.y - o.y, q.x - o.x)) * 180) / Math.PI);
  return Math.min(t, 360 - t);
};

/** Nothing on anything: the metal's long bonds cross the ring once each and pass no atom near and no label; no other two bonds cross, no two atoms lie on each other. */
function expectClear(d: Laid, of: string) {
  const { input, mol, metal, donor, others, at } = d;
  const lines = input.bonds.filter((b) => b.a !== metal && b.b !== metal);
  for (const long of [donor, ...others.filter((a) => Math.hypot(at(a).x, at(a).y) > 2)]) {
    const crossed = lines.filter((b) => b.a !== long && b.b !== long && segmentsCross({ x: 0, y: 0 }, at(long), at(b.a), at(b.b)));
    expect(crossed, of).toHaveLength(1);
    input.atoms.forEach((_, a) => {
      if (a !== metal && a !== long) expect(pointToSegment(at(a).x, at(a).y, 0, 0, at(long).x, at(long).y), `${of}: ${a} by the bond`).toBeGreaterThan(0.299);
    });
  }
  lines.forEach((b, i) =>
    lines.slice(i + 1).forEach((c) => {
      if (![b.a, b.b].some((a) => a === c.a || a === c.b)) expect(segmentsCross(at(b.a), at(b.b), at(c.a), at(c.b)), `${of}: ${b.a}-${b.b} over ${c.a}-${c.b}`).toBe(false);
    }),
  );
  input.atoms.forEach((_, a) => {
    for (let b = 0; b < a; b++) if (a !== metal && b !== metal && !mol.neighbours[a].includes(b)) expect(between(at(a), at(b)), `${of}: ${a} and ${b}`).toBeGreaterThan(0.75);
  });
  expect(landing(d).filter((k) => [donor, ...others].some((a) => [`${metal}-${a}`, `${a}-${metal}`].includes(k.split("/")[1]))), of).toEqual([]);
}
/** Each label on a line or on another label, but a ring's own N by the metal's bonds. */
function landing({ input, out, mol, metal, ns, at }: Laid): string[] {
  const atoms = input.atoms.map((a, i) => ({ el: a.el, hs: mol.hs[i], charge: mol.charge[i] }));
  const o = at(metal);
  const from = { x: out.x[metal] - o.x, y: out.y[metal] - o.y };
  return [...landingOf(atoms, input.bonds, (i) => ({ x: at(i).x + from.x, y: at(i).y + from.y }), out, out.reads)].filter((k) => !ns.includes(+k.split("/")[0]));
}

describe("vitamin B12's tail", () => {
  it.each(Object.entries(COBALAMINS))("%scobalamin: hangs below, the bond to it right of the lower link, what else the cobalt holds above, nothing on anything", (name, metal) => {
    const d = laid(cobalamin(metal, name === "nor" ? "CC" : undefined));
    expect(d.way(d.donor)).toBeGreaterThan(271.5);
    expect(d.way(d.donor)).toBeLessThan(281.4);
    const other = d.others[0];
    expect(Math.abs(d.way(other) - 90), name).toBeLessThan(name === "methyl" || name === "hydroxo" ? 0.01 : 15);
    expectClear(d, name);
    // (the whole tail below the ring, and nothing of what the cobalt holds below it)
    const sugar = d.input.atoms.findIndex((a) => a.el === "P");
    expect(d.at(sugar).y).toBeLessThan(-4);
    // (the short side at the left, as a corrin's alone)
    const [p, q] = d.ns.filter((a) => d.at(a).x < 0);
    expect(d.at(p).y).toBeCloseTo(-d.at(q).y, 1);
    expect(misreadCentres(d.input, d.out)).toEqual([]);
  }, measured(540));

  it("is folded, not bent: every bond of it as long as in the free compound and every angle, but where two O of the phosphate change places", () => {
    const d = laid(cobalamin(COBALAMINS.cyano));
    const p = d.input.atoms.findIndex((a) => a.el === "P");
    const by = { x: d.freeAt.get(d.ns[0])!.x - d.at(d.ns[0]).x, y: d.freeAt.get(d.ns[0])!.y - d.at(d.ns[0]).y };
    const moved = (a: number) => between(d.at(a), { x: d.freeAt.get(a)!.x - by.x, y: d.freeAt.get(a)!.y - by.y }) > 0.1;
    let folded = 0;
    for (const a of d.rest) {
      const near = d.mol.neighbours[a].filter((b) => b !== d.metal);
      for (const b of near) expect(between(d.at(a), d.at(b))).toBeCloseTo(between(d.freeAt.get(a)!, d.freeAt.get(b)!), 6);
      const angles = (place: (v: number) => Place) => near.flatMap((b, i) => near.slice(i + 1).map((c) => angle(place(b), place(a), place(c))));
      const [now, then] = [angles(d.at), angles((v) => d.freeAt.get(v)!)];
      if (a === p) expect(now.sort().map(Math.round)).toEqual(then.sort().map(Math.round));
      else now.forEach((t, i) => expect(t, `${a}`).toBeCloseTo(then[i], 4));
      if (moved(a)) folded++;
    }
    expect(folded).toBeGreaterThan(10);
    // (of the six other side chains one is turned, and once: its O and its NH2 change places, the O by the bond to the tail)
    const amides = d.rest.filter((a) => d.input.atoms[a].el === "N" && d.mol.hs[a] === 2);
    expect(amides).toHaveLength(6);
    const turned = amides.filter(moved);
    expect(turned).toHaveLength(1);
    const c = d.mol.neighbours[turned[0]][0];
    expect([c, ...d.mol.neighbours[c]].filter(moved).map((a) => d.input.atoms[a].el).sort()).toEqual(["N", "O"]);
  });
});

describe("a haem's imidazole on its propionic acid's chain", () => {
  it("hangs below, the bond to it beside the lower link, each angle of the chain within six degrees; a CO above, on one line with it", () => {
    for (const also of ["", "(<-[C-]#[O+])"]) {
      const d = laid(haem(also));
      const off = Math.abs(d.way(d.donor) - 270);
      expect(off).toBeGreaterThan(7);
      expect(off).toBeLessThan(16.2);
      expectClear(d, `haem ${also}`);
      if (also) expect(Math.abs(d.way(d.others[0]) - d.way(d.donor) + 180)).toBeLessThan(8);
      for (const a of d.rest) {
        const near = d.mol.neighbours[a].filter((b) => b !== d.metal);
        near.forEach((b, i) => near.slice(i + 1).forEach((c) => expect(Math.abs(angle(d.at(b), d.at(a), d.at(c)) - angle(d.freeAt.get(b)!, d.freeAt.get(a)!, d.freeAt.get(c)!)), `${a}`).toBeLessThan(6.01)));
      }
    }
  });

  /** How far the metal's bond leaves the donor off the way its own two bonds leave free. */
  const leans = (d: Laid) => {
    const [p, q] = d.mol.neighbours[d.donor].filter((a) => a !== d.metal).map(d.at);
    const o = d.at(d.donor);
    return Math.abs(angle({ x: 2 * o.x - (p.x + q.x) / 2, y: 2 * o.y - (p.y + q.y) / 2 }, o, { x: 0, y: 0 }));
  };
  const TAILS: Record<string, { tail: string; below?: false }> = {
    "four CH2 and an imidazole": { tail: "NCCCCn7ccn->%15c7" },
    "a histidine ester": { tail: "N[C@@H](Cc7cn->%15c[nH]7)C(=O)OC" },
    "a glycylhistidine ester": { tail: "NCC(=O)N[C@@H](Cc7cn->%15c[nH]7)C(=O)OC", below: false },
    "a cysteine ester": { tail: "N[C@@H](CS%15)C(=O)OC" },
    "a methionine ester": { tail: "N[C@@H](CCS->%15C)C(=O)OC" },
    "a tertiary fluoride": { tail: "NC[C@@](F)(CC)CCn7ccn->%15c7", below: false },
    "a phosphate": { tail: "NCCOP(=O)([O-])OCCn7ccn->%15c7" },
    "a trans alkene": { tail: "NC/C=C/Cn7ccn->%15c7" },
    "a cis alkene": { tail: "NC/C=C\\Cn7ccn->%15c7" },
    "a trans-decalin": { tail: "NCC[C@H]7CC[C@H]8C[C@@H](Cn9ccn->%15c9)CC[C@@H]8C7", below: false },
  };
  it.each(Object.entries(TAILS))("%s: nothing on anything, the donor led into straight, each centre and double bond as given", (name, { tail, below }) => {
    const d = laid(haem("", tail));
    expectClear(d, name);
    expect(misreadCentres(d.input, d.out)).toEqual([]);
    expect(turnedDoubleBonds(d.input, d.out)).toEqual([]);
    if (d.mol.neighbours[d.donor].length === 3) expect(leans(d)).toBeLessThan(40);
    expect(Math.abs(d.at(d.donor).x) < -d.at(d.donor).y).toBe(below ?? true);
    // (each angle as it was, or all along the chain opened or closed by the same few degrees)
    for (const a of d.rest) {
      const near = d.mol.neighbours[a].filter((b) => b !== d.metal);
      if (d.input.atoms[a].el !== "P" && !d.input.atoms[a].tetra) near.forEach((b, i) => near.slice(i + 1).forEach((c) => expect(Math.abs(angle(d.at(b), d.at(a), d.at(c)) - angle(d.freeAt.get(b)!, d.freeAt.get(a)!, d.freeAt.get(c)!)), `${a}`).toBeLessThan(name === "a tertiary fluoride" ? 180 : 6.01)));
    }
    // (an H drawn on a centre goes with it)
    for (const h of d.out.hydrogens) expect(between({ x: d.out.x[h.on], y: d.out.y[h.on] }, h.at)).toBeLessThan(1.01);
    // (the other propionic acid hangs as in the free compound, but where it would be in the way there)
    const by = { x: d.freeAt.get(d.ns[0])!.x - d.at(d.ns[0]).x, y: d.freeAt.get(d.ns[0])!.y - d.at(d.ns[0]).y };
    const free = (a: number) => ({ x: d.freeAt.get(a)!.x - by.x, y: d.freeAt.get(a)!.y - by.y });
    const acid = [d.input.atoms.findIndex((a, i) => a.el === "O" && d.mol.hs[i] === 1 && d.mol.charge[i] === 0)];
    for (const a of acid) for (const b of d.mol.neighbours[a]) if (!acid.includes(b) && acid.length < 5) acid.push(b);
    const hung = (a: number) => (acid.includes(a) ? free(a) : d.at(a));
    const inTheWay =
      acid.some((a) => pointToSegment(free(a).x, free(a).y, 0, 0, d.at(d.donor).x, d.at(d.donor).y) < 0.3 || d.rest.some((b) => !acid.includes(b) && !d.mol.neighbours[a].includes(b) && between(free(a), d.at(b)) < 0.95)) ||
      landing({ ...d, at: hung }).some((k) => k.match(/\d+/g)!.some((a) => acid.includes(+a)));
    expect(between(free(acid[0]), d.at(acid[0])) > 0.1, name).toBe(inTheWay);
    // (and is then turned about one bond of it, not more: along ring, CH2, CH2, C and OH one bond has its two ends' groups the other way round)
    const along = [acid[0]];
    for (const a of along) for (const b of d.mol.neighbours[a]) if (!along.includes(b) && along.length < 6 && d.input.atoms[b].el === "C") along.push(b);
    const across = (at: (a: number) => Place) =>
      along.slice(3).map((_, k) => {
        const [a, b, c, e] = along.slice(k, k + 4).map(at);
        const side = (p: Place) => Math.sign((c.x - b.x) * (p.y - b.y) - (c.y - b.y) * (p.x - b.x));
        return side(a) === side(e);
      });
    const then = across(free);
    expect(across(d.at).filter((s, k) => s !== then[k]), name).toHaveLength(inTheWay ? 1 : 0);
  }, measured(250));

  it("stays as it hangs in the free compound where no way of folding it serves: one on the far end of a phenyl", () => {
    const d = laid("C1=CC2=C(c9ccc(OCCCn8ccn->%15c8)cc9)C3=CC=C(N3%10)C(c9ccccc9)=C4C=CC(=N4->%12)C(c9ccccc9)=C5C=CC(N5%11)=C(c9ccccc9)C1=N2->%13.[Fe]%10%11%12%13%15");
    // (each distance from the donor; the ring's two halves are alike, so either may be the left one)
    const from = (place: (a: number) => Place) => d.rest.map((a) => between(place(a), place(d.donor))).sort((p, q) => p - q);
    const free = from((a) => d.freeAt.get(a)!);
    from(d.at).forEach((v, i) => expect(v, `${i}`).toBeCloseTo(free[i], 4));
  });
});
