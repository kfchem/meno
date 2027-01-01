/**
 * Drawings in several parts, made by rule for `perception/symmetryParts.test.ts`: parts alike, mirror images side by side, parts alike
 * but for one centre, salts of several like ions, parts alike but for a charge, an isotope, unpaired electrons or a label, metals'
 * marks, and structures of nothing alike. The same list each time: `chance` is a count of its own, not the machine's.
 */
import { readSmiles } from "../smiles";
import { smilesInput } from "../../layout/smilesInput";
import { reordered } from "../../layout/canonical";
import type { IdentityInput } from "../identity";

const MOLECULES = [
  "C[C@H](N)C(=O)O",
  "CC(C)C[C@H](N)C(=O)O",
  "OC(=O)[C@H](O)[C@@H](O)C(=O)O",
  "OC(=O)[C@H](O)[C@H](O)C(=O)O",
  "C/C=C/C",
  "C/C=C\\C(=O)O",
  "CC(C)(C)C",
  "c1ccccc1",
  "Cc1cc(C)cc(C)c1",
  "OC1CCCCC1",
  "C[C@H]1CC[C@@H](C)CC1",
  "C[C@H]1C[C@@H](C)C[C@H](C)C1",
  "C12C3C4C1C5C4C3C25",
  "C1CC2CCC1C2",
  "C[C@@H]1CC[C@H](C(C)C)C[C@H]1O",
  "CC=[C@]=CC",
  "CC(C)=C(C)C",
  "FC(Cl)(Br)I",
  "F[C@](Cl)(Br)I",
  "C1CN2CCC1CC2",
  "CC(O)C(O)C(C)O",
  "CP(=O)(O)OC",
  "C[S@](=O)CC",
  "N[C@@H](Cc1ccccc1)C(=O)N[C@@H](C)C(=O)O",
  "CC1(C)CCCC(C)(C)N1O",
  "C1=CC=CC=C1C1CCCC1",
  "OCC(CO)(CO)CO",
  "Cl[Pt@SP1](Cl)([NH3])[NH3]",
  "Cl[Pt@SP2](Cl)([NH3])[NH3]",
  "CC(=O)[O-]",
] as const;
const IONS = ["[Na+]", "[Cl-]", "[K+]", "[Br-]", "[NH4+]", "[Ca+2]", "O", "F[B-](F)(F)F", "F[P-](F)(F)(F)(F)F", "C[N+](C)(C)C", "[O-]S(=O)(=O)[O-]"] as const;

/** Numbers from 0 up to 1, the same row for the same `seed`. */
export function chance(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** A SMILES with every centre's mark turned: its mirror image, where it has centres only. */
const turned = (smiles: string) => smiles.replace(/@+(?=[H\]])/g, (m) => (m === "@" ? "@@" : "@"));

type Drawn = { kind: string; input: IdentityInput };

/** Every drawing of the list, by kind: `each` of each kind. */
export function severalParts(each: number): Drawn[] {
  const next = chance(20);
  const below = (n: number) => Math.floor(next() * n);
  const one = <T>(xs: readonly T[]): T => xs[below(xs.length)];
  const times = (n: number, f: () => string) => Array.from({ length: n }, f);
  const again = (n: number, s: string) => times(n, () => s);
  const read = (parts: readonly string[]): IdentityInput => {
    // (the parts put in any order)
    const text = [...parts].map((p) => [next(), p] as const).sort((p, q) => p[0] - q[0]).map(([, p]) => p).join(".");
    const s = readSmiles(text);
    const input = smilesInput(text);
    return { ...input, atoms: input.atoms.map((a, i) => ({ ...a, ...(s.atoms[i].isotope ? { isotope: s.atoms[i].isotope } : {}) })), ...(s.arrangements ? { arrangements: s.arrangements } : {}) };
  };
  const set = <K extends "charge" | "isotope" | "radical" | "el">(input: IdentityInput, key: K, value: IdentityInput["atoms"][number][K]): IdentityInput => {
    // (an atom of any part, but no centre's sense lost by it: what an atom is changes, nothing it is bonded to)
    const at = below(input.atoms.length);
    return { ...input, atoms: input.atoms.map((a, i) => (i === at ? { ...a, [key]: value } : a)) };
  };
  const kinds: Record<string, () => IdentityInput> = {
    "parts alike": () => read(again(2 + below(3), one(MOLECULES))),
    "two kinds, each more than once": () => read([...again(2, one(MOLECULES)), ...again(2, one(MOLECULES))]),
    "mirror images side by side": () => {
      const m = one(MOLECULES.filter((x) => x.includes("@") && !x.includes("SP")));
      return read([...again(1 + below(2), m), ...again(1 + below(2), turned(m))]);
    },
    "alike but for one centre": () => {
      const m = one(MOLECULES.filter((x) => x.includes("@") && !x.includes("SP")));
      const marks = m.split(/(@+)(?=[H\]])/);
      const k = 1 + 2 * below((marks.length - 1) / 2);
      return read([m, m, marks.map((x, i) => (i === k ? (x === "@" ? "@@" : "@") : x)).join("")]);
    },
    "a centre left open in one": () => {
      const m = one(MOLECULES.filter((x) => /\[C@+H\]/.test(x)));
      return read([m, m, m.replace(/\[C@+H\]/, "C")]);
    },
    "salts of like ions": () => read([...times(1 + below(2), () => one(MOLECULES)), ...again(1 + below(4), one(IONS)), ...again(1 + below(4), one(IONS))]),
    "alike but for a charge": () => set(read(again(2 + below(2), one(MOLECULES))), "charge", next() < 0.5 ? 1 : -1),
    "alike but for an isotope": () => set(read(again(2 + below(2), one(MOLECULES))), "isotope", 13),
    "alike but for an unpaired electron": () => set(read(again(2 + below(2), one(MOLECULES))), "radical", "doublet"),
    "alike but for a label": () => set(read(again(2 + below(2), one(MOLECULES))), "el", "R1"),
    "metals' marks": () => read([...again(1 + below(2), "Cl[Pt@SP1](Cl)([NH3])[NH3]"), ...again(1 + below(2), "Cl[Pt@SP2](Cl)([NH3])[NH3]"), ...again(below(2), "Cl[Pt](Cl)([NH3])[NH3]")]),
    "nothing alike": () => read([...new Set(times(3, () => one(MOLECULES)))]),
  };
  return Object.entries(kinds).flatMap(([kind, make]) => Array.from({ length: each }, () => ({ kind, input: make() })));
}

/** `input` with its atoms in another order. */
export function shuffled(input: IdentityInput, next: () => number): IdentityInput {
  const to = input.atoms.map((_, i) => [next(), i] as const).sort((p, q) => p[0] - q[0]).map(([, i]) => i);
  return reordered(input, to);
}

/** A text as four figures, to be told from another by: `severalPartsKnown` keeps the list's so. */
export function figures(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return ((h >>> 16) ^ (h & 0xffff)).toString(16).padStart(4, "0");
}
