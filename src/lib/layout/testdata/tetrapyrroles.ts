/**
 * Porphyrins, chlorophylls and vitamin B12 written as SMILES, and every way the double bonds of their rings can be written: for the tests
 * that each of them is one drawing (../tetrapyrroleForm).
 */
import { metal as anyMetal } from "../../chem/perception/elements";
import { partInput } from "../partInput";
import { key, perceive, type LayoutInput } from "../perceive";

/** A porphyrin by the groups on its outer carbons (2, 3, 7, 8, 12, 13, 17 and 18, clockwise from pyrrole A), free or on a metal, `holds` what else that holds, the metal at `*`. */
export function porphyrin(groups: readonly string[], metal = "", holds = "*"): string {
  const g = (k: number) => (groups[k] ? `(${groups[k]})` : "");
  const [a, b, c, d] = metal ? ["N2->%11", "N3%12", "N4->%13", "N5%14"] : ["N2", "N3", "N4", "N5"];
  const ring = `C1${g(0)}=C${g(1)}C2=CC3=C${g(2)}C${g(3)}=C(${b})C=C4C${g(4)}=C${g(5)}C(=${c})C=C5C${g(6)}=C${g(7)}C(${d})=CC1=${a}`;
  return metal ? `${ring}.${holds.replace("*", `${metal}%11%12%13%14`)}` : ring;
}

const [METHYL, VINYL, ACETIC, PROPIONIC, CYSTEINE] = ["C", "C=C", "CC(=O)O", "CCC(=O)O", "[C@@H](C)SC[C@H](N)C(=O)O"];
/** The chain on ring A of haems a and o: an alcohol, and three isoprene units on from it. */
const HYDROXYFARNESYL = "C(O)CC/C=C(C)/CC/C=C(C)/CCC=C(C)C";
/** The groups of nature's porphyrins, as `porphyrin` takes them. */
export const GROUPS = {
  "haem b": [METHYL, VINYL, METHYL, VINYL, METHYL, PROPIONIC, PROPIONIC, METHYL],
  "haem c": [METHYL, CYSTEINE, METHYL, CYSTEINE, METHYL, PROPIONIC, PROPIONIC, METHYL],
  "haem a": [METHYL, HYDROXYFARNESYL, METHYL, VINYL, METHYL, PROPIONIC, PROPIONIC, "C=O"],
  "coproporphyrin I": [METHYL, PROPIONIC, METHYL, PROPIONIC, METHYL, PROPIONIC, METHYL, PROPIONIC],
  "coproporphyrin III": [METHYL, PROPIONIC, METHYL, PROPIONIC, METHYL, PROPIONIC, PROPIONIC, METHYL],
  "heptacarboxylic porphyrin III": [METHYL, PROPIONIC, ACETIC, PROPIONIC, ACETIC, PROPIONIC, PROPIONIC, ACETIC],
  "uroporphyrin I": [ACETIC, PROPIONIC, ACETIC, PROPIONIC, ACETIC, PROPIONIC, ACETIC, PROPIONIC],
  "uroporphyrin III": [ACETIC, PROPIONIC, ACETIC, PROPIONIC, ACETIC, PROPIONIC, PROPIONIC, ACETIC],
} as const;

/** A chlorophyll on its magnesium: `b`, ring B from the ethyl on; `a`, the group on ring A. */
const chlorophyll = (b: string, a: string) =>
  `${b}C2=CC3=C(${a})C(C)=C4C=C5[C@@H](C)[C@H](CCC(=O)OC/C=C(\\C)CCC[C@H](C)CCC[C@H](C)CCCC(C)C)C6=[N]5->[Mg]5(<-[N]2=C1C=C1C(C)=C2C(=O)[C@H](C(=O)OC)C6=C2N15)N34`;
/** Chlorophylls a and b and bacteriochlorophyll a, each on its magnesium. */
export const CHLOROPHYLLS = {
  "chlorophyll a": chlorophyll("CCC1=C(C)", "C=C"),
  "chlorophyll b": chlorophyll("CCC1=C(C=O)", "C=C"),
  "bacteriochlorophyll a": chlorophyll("CC[C@@H]1[C@@H](C)", "C(C)=O"),
};

/** Vitamin B12, its cyanide and its tail's N on the cobalt. */
export const VITAMIN_B12 =
  "CC1=CC2=C(C=C1C)N(C=N2->%20)[C@@H]3[C@@H]([C@@H]([C@H](O3)CO)OP(=O)([O-])O[C@H](C)CNC(=O)CC[C@@]4([C@H]([C@@H]5[C@]6([C@@]([C@@H](/C(=C(/C7=N->%21/C(=C\\C8=N->%23/C(=C(\\C4=N5->%22)/C)/[C@H](C8(C)C)CCC(=O)N)/[C@H]([C@]7(C)CC(=O)N)CCC(=O)N)\\C)/N6%24)CCC(=O)N)(C)CC(=O)N)C)CC(=O)N)C)O.N#C[Co+]%20%21%22%23%24";

/** `input` without its tetrapyrrole's metal and what else that holds: the free ring, its four N as they are left. */
export function withoutItsMetal(input: LayoutInput): LayoutInput {
  const metal = input.atoms.findIndex(({ el }) => anyMetal.has(el));
  const left = perceive({ ...input, bonds: input.bonds.filter((b) => b.a !== metal && b.b !== metal) }).pieces.reduce((p, q) => (q.length > p.length ? q : p));
  return partInput(input, [...left].sort((p, q) => p - q));
}

/**
 * `input`, a tetrapyrrole, in every form its rings' double bonds can be written in: each atom of the ring system that has one has one in
 * all of them, and of the N without an H as many have none, whichever. Written out by trying each pairing, apart from how the layout finds its one.
 */
export function everyForm(input: LayoutInput): LayoutInput[] {
  const metals = new Set(input.atoms.flatMap(({ el }, i) => (anyMetal.has(el) ? [i] : [])));
  const { ringBonds, systems, systemOf, neighbours } = perceive({ ...input, bonds: input.bonds.filter((b) => !metals.has(b.a) && !metals.has(b.b)) });
  // (its largest ring system: vitamin B12's tail has one of its own)
  const system = systems.reduce((best, s, i) => (s.atoms.length > systems[best].atoms.length ? i : best), 0);
  const inIt = input.bonds.filter((b) => ringBonds.has(key(b.a, b.b)) && systemOf[b.a] === system && systemOf[b.b] === system);
  const double = inIt.filter((b) => b.order === 2);
  const bare = systems[system].atoms.filter((a) => input.atoms[a].el === "N" && !input.atoms[a].hs && neighbours[a].length === 2);
  const paired = [...new Set([...double.flatMap((b) => [b.a, b.b]), ...bare])];
  const forms: LayoutInput[] = [];
  const go = (left: readonly number[], pairs: ReadonlySet<string>, spare: number) => {
    const [a, ...others] = left;
    if (a === undefined) {
      if (spare === 0) forms.push({ ...input, bonds: input.bonds.map((b) => (inIt.includes(b) && paired.includes(b.a) && paired.includes(b.b) ? { ...b, order: pairs.has(key(b.a, b.b)) ? 2 : 1 } : b)) });
      return;
    }
    for (const b of others) if (inIt.some((x) => key(x.a, x.b) === key(a, b))) go(others.filter((o) => o !== b), new Set([...pairs, key(a, b)]), spare);
    if (spare && bare.includes(a)) go(others, pairs, spare - 1);
  };
  go(paired, new Set(), paired.length - 2 * double.length);
  return forms;
}
