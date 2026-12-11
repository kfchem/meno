import { describe, expect, it } from "vitest";
import benchmark from "../../../scripts/layout/molecules.json";
import heldout from "../../../scripts/layout/heldout.json";
import { measured } from "../../testing/timeouts";
import { layout2D } from "./engine";
import { perceive, type Molecule } from "./perceive";
import { notAsGiven } from "./readBack";
import { oddMacrolideOutlines, ringClass } from "./ringClasses";
import { fromSmiles } from "./testdata/fromSmiles";

// An odd macrolide offered outlines found for it beside the shapes it has (ringClasses.ts `oddMacrolideOutlines`; docs/LAYOUT-2D.md,
// *A macrocycle by its class*). The known answers are those of the construction and of the rules it keeps: an odd ring closed by
// bending at four atoms (or five) has at most four (five) angles off 120 degrees, the rest on the lattice; the lactone stands at the
// lower left, its C=O pointing out of the ring; each double bond keeps its cis or trans. Atoms by their index in the SMILES; the page's
// y runs up.

type Point = { x: number; y: number };

const smilesOf = (name: string) => [...benchmark.molecules, ...heldout.molecules].find((m) => m.name === name)!.smiles!;

/** A molecule's largest ring, drawn: its atoms' places and the angle at each, in degrees, 0 to 180. */
function drawn(smiles: string) {
  const input = fromSmiles(smiles);
  const mol = perceive(input);
  const out = layout2D(input);
  const ring = mol.rings.reduce((b, r) => (r.length > b.length ? r : b));
  const at = (a: number): Point => ({ x: out.x[a], y: out.y[a] });
  const n = ring.length;
  const angles = ring.map((a, k) => {
    const [p, q] = [ring[(k + n - 1) % n], ring[(k + 1) % n]].map((b) => Math.atan2(out.y[b] - out.y[a], out.x[b] - out.x[a]));
    const t = Math.abs(p - q) % (2 * Math.PI);
    return (Math.min(t, 2 * Math.PI - t) * 180) / Math.PI;
  });
  return { input, mol, out, ring, at, angles };
}

/** Whether a point lies inside a polygon. */
function inside(p: Point, poly: readonly Point[]): boolean {
  let within = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = [poly[i], poly[j]];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) within = !within;
  }
  return within;
}

/** A ring's lactone: its carbonyl carbon, the C=O's O, and C2, the ring atom beside the carbon that is not the ring O. */
function lactoneOf(mol: Molecule, ring: readonly number[]): { c1: number; o: number; c2: number } {
  const n = ring.length;
  const order = (a: number, b: number) => mol.bonds[mol.bondIndex.get(a < b ? `${a},${b}` : `${b},${a}`)!].order;
  for (let k = 0; k < n; k++) {
    const c1 = ring[k];
    const o = mol.neighbours[c1].find((b) => !ring.includes(b) && mol.el[b] === "O" && order(c1, b) === 2);
    const [before, after] = [ring[(k + n - 1) % n], ring[(k + 1) % n]];
    if (o != null && mol.el[c1] === "C" && (mol.el[before] === "O" || mol.el[after] === "O")) return { c1, o, c2: mol.el[after] === "O" ? before : after };
  }
  throw new Error("no lactone");
}

/** The angles a ring bends off 120 degrees by more than 3. */
const bentOf = (angles: readonly number[]) => angles.filter((a) => Math.abs(a - 120) > 3);

describe("an odd macrolide offered outlines of its own beside the shapes it has", () => {
  it("draws azithromycin's 15-ring bent at four atoms at most, each within 100 to 143 degrees, the rest at 120 (thirteen off on main)", { timeout: measured(3_000) }, () => {
    const { ring, angles } = drawn(smilesOf("Azithromycin"));
    expect(ring).toHaveLength(15);
    const bent = bentOf(angles);
    expect(bent.length, bent.join(",")).toBeLessThanOrEqual(4);
    bent.forEach((a) => expect(a >= 100 && a <= 143, `${a}`).toBe(true));
  });

  it("sets azithromycin's lactone at the lower left, its C=O pointing out of the ring, and reads it back as given", { timeout: measured(3_000) }, () => {
    const { input, mol, out, ring, at } = drawn(smilesOf("Azithromycin"));
    const { c1, o, c2 } = lactoneOf(mol, ring);
    const poly = ring.map(at);
    const mid = { x: poly.reduce((s, p) => s + p.x, 0) / poly.length, y: poly.reduce((s, p) => s + p.y, 0) / poly.length };
    // (its carbonyl carbon left of and below the ring's middle, the ring running counterclockwise from it to C2)
    expect(at(c1).x).toBeLessThan(mid.x - 0.5);
    expect(at(c1).y).toBeLessThan(mid.y - 0.5);
    expect((at(c1).x - mid.x) * (at(c2).y - mid.y) - (at(c1).y - mid.y) * (at(c2).x - mid.x)).toBeGreaterThan(0);
    expect(inside(at(o), poly)).toBe(false);
    expect(notAsGiven(input, out)).toEqual([]);
  });

  it.each([
    ["oxacyclotridecan-2-one", "O=C1CCCCCCCCCCCO1"],
    ["oxacyclopentadecan-2-one", "O=C1CCCCCCCCCCCCCO1"],
    ["(E)-oxacyclopentadec-8-en-2-one", "O=C1CCCCC/C=C/CCCCCCO1"],
    ["(Z)-oxacyclopentadec-8-en-2-one", "O=C1CCCCC/C=C\\CCCCCCO1"],
  ])("draws %s bent at four atoms, the rest at 120, its C=O out and its double bond as given", (_name, smiles) => {
    const { input, mol, out, ring, at, angles } = drawn(smiles);
    expect(ring.length % 2).toBe(1);
    const bent = bentOf(angles);
    expect(bent.length, bent.join(",")).toBeLessThanOrEqual(4);
    bent.forEach((a) => expect(a >= 100 && a <= 143, `${a}`).toBe(true));
    expect(angles.filter((a) => Math.abs(a - 120) > 1e-6 && Math.abs(a - 120) <= 3)).toEqual([]);
    expect(inside(at(lactoneOf(mol, ring).o), ring.map(at))).toBe(false);
    expect(notAsGiven(input, out)).toEqual([]);
  });

  it("offers none for an even macrolide, for one with a ring fused on it, nor for a ring of another class", () => {
    const largest = (mol: Molecule) => mol.rings.reduce((b, r) => (r.length > b.length ? r : b));
    for (const name of ["Erythromycin", "Clarithromycin", "Tylosin", "Brefeldin A", "Tacrolimus", "Sirolimus"]) {
      const mol = perceive(fromSmiles(smilesOf(name)));
      const ring = largest(mol);
      expect(ringClass(mol, ring), name).toBe("macrolide");
      expect(oddMacrolideOutlines(mol, ring, mol.rings, []), name).toBeNull();
    }
    // (brefeldin A's 13-ring, tacrolimus's 21 and sirolimus's 29 are odd, each with a ring fused on it)
    for (const name of ["Brefeldin A", "Tacrolimus", "Sirolimus"]) expect(largest(perceive(fromSmiles(smilesOf(name)))).length % 2, name).toBe(1);
    // (a bare odd ring and an odd crown are not macrolides)
    for (const smiles of ["C1CCCCCCCCCCCC1", "C1COCCOCCOCCOCCO1"]) {
      const mol = perceive(fromSmiles(smiles));
      expect(oddMacrolideOutlines(mol, largest(mol), mol.rings, []), smiles).toBeNull();
    }
    const azithromycin = perceive(fromSmiles(smilesOf("Azithromycin")));
    const offered = oddMacrolideOutlines(azithromycin, largest(azithromycin), azithromycin.rings, [])!;
    expect(offered.length).toBeGreaterThan(0);
    expect(offered.length).toBeLessThanOrEqual(3);
  });
});
