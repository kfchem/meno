// The steps of a synthesis on a large molecule: every atom the two have is seen to stay, and the bond that changes is the one that does -
// whichever of the two comes first, and however the second lies.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Model } from "../store/types";
import { CORE_MOST_ATOMS_OFF } from "../../../../lib/layout/morph";
import { sharedAsked, sharedIn } from "./atomsShared";
import { drawnFromSmiles } from "./smilesDrawn";
import { measured } from "../../../../testing/timeouts";

const bench = JSON.parse(readFileSync("scripts/layout/molecules.json", "utf8")).molecules as { name: string; smiles?: string }[];
const known = (name: string) => bench.find((m) => m.name === name)!.smiles!;
/** `s` with `was`, which it has once, as `now`. */
const put = (s: string, was: string, now: string) => {
  if (s.split(was).length !== 2) throw new Error(`not there once: ${was}`);
  return s.replace(was, now);
};

const TBS = "O[Si](C)(C)C(C)(C)C";
const [FMOC, BOC] = ["O=C(OCC1c2ccccc2-c2ccccc12)", "CC(C)(C)OC(=O)"];
const SIDE: Record<string, string> = { A: "C", V: "C(C)C", L: "CC(C)C", F: "Cc1ccccc1", S: "CO", K: "CCCCN", D: "CC(=O)O", Q: "CCC(=O)N", Y: "Cc1ccc(O)cc1", T: "C(C)O", N: "CC(=O)N" };
/** A peptide by its letters, from what is on its N to what is on its last C=O. */
const peptide = (letters: string, end: string, start = "") => `${start}${[...letters].map((x) => (x === "G" ? "NCC(=O)" : `N[C@@H](${SIDE[x]})C(=O)`)).join("")}${end}`;
const LONG = "LSDAVFTDNYTKLKKQLAVKKYLNSGLN";

const paclitaxel = known("Paclitaxel");
const erythromycin = known("Erythromycin");
const halichondrin = known("Halichondrin B");
const vancomycin = known("Vancomycin");

/** Each: the one, the other, how many of their atoms are one, and the bonds broken and made as the first becomes the second. */
const STEPS: [string, string, string, { atoms: number; broken: string[]; made: string[] }][] = [
  ["paclitaxel's side chain put on", put(paclitaxel, "OC(=O)[C@@H]([C@H](C5=CC=CC=C5)NC(=O)C6=CC=CC=C6)O", "O"), paclitaxel, { atoms: 42, broken: [], made: ["C O"] }],
  ["paclitaxel, the benzoyl of its amide off", paclitaxel, put(paclitaxel, "NC(=O)C6=CC=CC=C6", "N"), { atoms: 54, broken: ["C N"], made: [] }],
  ["paclitaxel, the benzoyl of its ester off", paclitaxel, put(paclitaxel, "OC(=O)C7=CC=CC=C7", "O"), { atoms: 54, broken: ["C O"], made: [] }],
  ["erythromycin's silyl ether taken off", put(erythromycin, "N(C)C)O)(C)O)C)C)O)(C)O", `N(C)C)${TBS})(C)O)C)C)O)(C)O`), erythromycin, { atoms: 51, broken: ["O Si"], made: [] }],
  ["halichondrin B's silyl ether taken off", put(halichondrin, "C[C@H](CO)O)O)C)C)O", `C[C@H](C${TBS})O)O)C)C)O`), halichondrin, { atoms: 79, broken: ["O Si"], made: [] }],
  ["vancomycin, its amino sugar off", vancomycin, put(vancomycin, "C[C@H]1[C@H]([C@@](C[C@@H](O1)O[C@@H]2", "O[C@@H]2").replace(/\)\(C\)N\)O$/, ""), { atoms: 91, broken: ["C O"], made: [] }],
  ["a macrolactone closed", "CC[C@@H](O)[C@H](C)[C@@H](O)[C@@H](C)C(=O)[C@H](C)C[C@H](C)[C@@H](O)[C@H](C)[C@@H](O)[C@@H](C)C(=O)O", "CC[C@H]1OC(=O)[C@H](C)[C@@H](O)[C@H](C)[C@@H](O)[C@@H](C)C[C@@H](C)C(=O)[C@H](C)[C@@H](O)[C@H]1C", { atoms: 27, broken: ["C O"], made: ["C O"] }],
  ["ciclosporin closed", put(put(known("Ciclosporin"), "CC[C@H]1C", "CC[C@H](N)C"), "C(=O)N1)", "C(=O)O)"), known("Ciclosporin"), { atoms: 85, broken: ["C O"], made: ["C N"] }],
  ["two halves of a peptide joined, from the acid", peptide(LONG.slice(0, 7), "O", BOC), peptide(LONG.slice(0, 14), "OC", BOC), { atoms: 59, broken: ["C O"], made: ["C N"] }],
  ["two halves of a peptide joined, from the amine", peptide(LONG.slice(7, 14), "OC"), peptide(LONG.slice(0, 14), "OC", BOC), { atoms: 63, broken: [], made: ["C N"] }],
];
/** Those of more atoms than are matched on the page's own thread. */
const LARGE: typeof STEPS = [
  ["a peptide of 14, its Fmoc off", peptide(LONG.slice(0, 14), "OC", FMOC), peptide(LONG.slice(0, 14), "OC"), { atoms: 115, broken: ["C N"], made: [] }],
  ["two halves of 14 joined, from the amine", peptide(LONG.slice(14), "N"), peptide(LONG, "N"), { atoms: 111, broken: [], made: ["C N"] }],
];

/** As a talk has it worked out, beside the page. */
const sharedBy = (a: Model, b: Model) => sharedIn(sharedAsked(a, b), CORE_MOST_ATOMS_OFF);

/** What `a` and `b` share, hydrogens left out, and the bonds that change, each by its two elements. */
function seen(a: Model, b: Model) {
  const of = sharedBy(a, b);
  if (!of) return null;
  const back = a.atoms.map((_, i) => of.indexOf(i));
  const bondsOf = (m: Model) => {
    const at = new Map(m.atoms.map((p, i) => [p.id, i]));
    return m.bonds.map((x) => [at.get(x.a)!, at.get(x.b)!] as const);
  };
  const [A, B] = [bondsOf(a), bondsOf(b)];
  const without = (m: Model, mine: typeof A, theirs: typeof A, to: readonly number[]) => {
    const all = new Set(theirs.flatMap(([i, j]) => [`${i} ${j}`, `${j} ${i}`]));
    return mine.flatMap(([i, j]) => {
      const both = [m.atoms[i].el, m.atoms[j].el].sort();
      return both.includes("H") || (to[i] < 0 && to[j] < 0) || all.has(`${to[i]} ${to[j]}`) ? [] : [both.join(" ")];
    });
  };
  return { atoms: of.filter((i) => i >= 0 && a.atoms[i].el !== "H").length, broken: without(a, A, B, back), made: without(b, B, A, of) };
}

/** Turned by a right angle, its atoms and bonds told in the other order. */
const turned = (m: Model): Model => ({ ...m, atoms: m.atoms.map((p) => ({ ...p, x: -p.y, y: p.x })).reverse(), bonds: [...m.bonds].reverse() });

describe("a step of a synthesis on a large molecule", () => {
  it.each([...STEPS, ...LARGE])("%s", (_, from, to, by) => {
    const [a, b] = [drawnFromSmiles(from), drawnFromSmiles(to)];
    const other = { atoms: by.atoms, broken: by.made, made: by.broken };
    expect([seen(a, b), seen(a, turned(b)), seen(b, a), seen(turned(b), a)]).toEqual([by, by, other, other]);
  }, measured(2200));

  it("a copy with a group taken off, turned by a right angle: every atom left is itself, a ring's too", () => {
    for (const [smiles, of] of [
      [paclitaxel, 8],
      // (a dozen groups that match as well either way about: more ways than are ever looked at)
      [peptide("FLVYFLVYFLVY", "OC", FMOC), 17],
    ] as const) {
      const a = drawnFromSmiles(smiles);
      // (the group: the benzoyl ending the text, or the Fmoc beginning it, and the hydrogens drawn on none of the rest)
      const off = new Set(smiles === paclitaxel ? benzoylOf(a) : a.atoms.slice(0, of).map((p) => p.id));
      expect(off.size).toBe(of);
      const b = turned({ ...a, atoms: a.atoms.filter((p) => !off.has(p.id)), bonds: a.bonds.filter((x) => !off.has(x.a) && !off.has(x.b)) });
      const shared = sharedBy(a, b)!;
      expect(shared.map((i) => a.atoms[i]?.id)).toEqual(b.atoms.map((p) => p.id));
    }
  });
});

/** The benzoyl on paclitaxel's N, by its atoms' ids. */
function benzoylOf(m: Model): number[] {
  const near = (id: number) => m.bonds.flatMap((x) => (x.a === id ? [x.b] : x.b === id ? [x.a] : []));
  const el = (id: number) => m.atoms.find((p) => p.id === id)!.el;
  const n = m.atoms.find((p) => p.el === "N")!.id;
  const out = [near(n).find((c) => near(c).some((o) => el(o) === "O"))!];
  for (const c of out) for (const x of near(c)) if (x !== n && !out.includes(x)) out.push(x);
  return out;
}
