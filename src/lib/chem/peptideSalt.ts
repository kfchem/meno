/**
 * A peptide's line written with its acid - H-Phe-OMe.HCl, HCl·H-Phe-OMe, H-Lys-OMe·2HCl, H-Phe-OMe TFA (salt) - as the salt it names
 * (docs/EDITOR-2D.md, *A line of residues*): the peptide with an H more on each N that takes one up, and as many of the acid's anions
 * beside it. Which N takes it is never guessed: written with fewer acids than it has such N, the acid stands beside it whole.
 */
import type { SmilesAtomOut, SmilesBond } from "./smiles";

type Graph = { atoms: SmilesAtomOut[]; bonds: SmilesBond[] };

/** The acids of one H a peptide is sold and isolated with: as they are written, whole, and as their anion. */
const ACIDS: readonly { label: string; also?: readonly string[]; whole: string; anion: string }[] = [
  { label: "HCl", whole: "Cl", anion: "[Cl-]" },
  { label: "HBr", whole: "Br", anion: "[Br-]" },
  { label: "TFA", also: ["CF3CO2H", "CF3COOH"], whole: "OC(=O)C(F)(F)F", anion: "[O-]C(=O)C(F)(F)F" },
  { label: "AcOH", also: ["HOAc"], whole: "CC(=O)O", anion: "CC(=O)[O-]" },
  { label: "TsOH", also: ["p-TsOH"], whole: "CC1=CC=C(C=C1)S(=O)(=O)O", anion: "CC1=CC=C(C=C1)S(=O)(=O)[O-]" },
  { label: "MsOH", whole: "CS(=O)(=O)O", anion: "CS(=O)(=O)[O-]" },
];
type Acid = (typeof ACIDS)[number];
const BY_NAME = new Map(ACIDS.flatMap((a) => [a.label, ...(a.also ?? [])].map((l) => [l.toLowerCase(), a] as const)));

const DOT = "\\s*[.\u00b7\u2022\u2219\u22c5]\\s*";
const NAMES = [...BY_NAME.keys()].join("|");
const FIRST = new RegExp(`^(\\d*)\\s*(${NAMES})${DOT}(.+)$`, "i");
const LAST = new RegExp(`^(.+?)(?:${DOT}|\\s+)(\\d*)\\s*(${NAMES})(?:\\s+salt)?$`, "i");

/** A line and the acid written before it or after it, a dot between them - or, after it, a space alone -, and how many of it; null for a line without one. */
export function acidBeside(text: string): { line: string; acid: Acid; count: number } | null {
  const first = FIRST.exec(text);
  const last = first ? null : LAST.exec(text);
  const [line, count, name] = first ? [first[3], first[1], first[2]] : last ? [last[1], last[2], last[3]] : [];
  return line ? { line, acid: BY_NAME.get(name!.toLowerCase())!, count: count ? Number(count) : 1 } : null;
}

/** The N of a peptide that take up an acid's H: an amine's, on carbons with single bonds alone; and an imidazole's, a guanidine's or a pyridine's by its double bond - none beside a C=O, an S or another N (Arg(Pbf), Arg(NO2)). */
function basic({ atoms, bonds }: Graph): number[] {
  const around: { to: number; order: number }[][] = atoms.map(() => []);
  for (const b of bonds) {
    around[b.a1].push({ to: b.a2, order: b.order });
    around[b.a2].push({ to: b.a1, order: b.order });
  }
  const plain = (n: number, but: number) => !atoms[n].charge && around[n].every((b) => b.to === but || (atoms[b.to].el === "C" && !around[b.to].some((c) => c.order === 2 && atoms[c.to].el !== "C" && c.to !== n)));
  return atoms.flatMap((a, n) => {
    if (a.el !== "N" || a.charge) return [];
    const double = around[n].find((b) => b.order === 2);
    if (!double) return around[n].every((b) => b.order === 1 && atoms[b.to].el === "C" && around[b.to].every((c) => c.order === 1)) ? [n] : [];
    const c = double.to;
    return atoms[c].el === "C" && plain(n, c) && around[c].every((b) => atoms[b.to].el !== "N" || plain(b.to, c)) ? [n] : [];
  });
}

/** `peptide`, written `line`, with `count` of `acid`: the peptide as it stands in the salt, the acid's SMILES beside it and how the two are written; or why it takes no such many. */
export function saltOf(peptide: Graph, line: string, { acid, count }: { acid: Acid; count: number }): { graph: Graph; beside: string; line: string } | { problem: string } {
  const sites = basic(peptide);
  if (!sites.length) return { problem: `${line} has no N that takes up ${acid.label}` };
  if (!count || count > sites.length) return { problem: `${line} takes up ${sites.length} ${acid.label} at most` };
  const written = `${line}·${count > 1 ? count : ""}${acid.label}`;
  const beside = (one: string) => Array<string>(count).fill(one).join(".");
  if (count < sites.length) return { graph: peptide, beside: beside(acid.whole), line: written };
  const on = new Set(sites);
  return { graph: { atoms: peptide.atoms.map((a, i) => (on.has(i) ? { ...a, hs: a.hs + 1, charge: 1 } : a)), bonds: peptide.bonds }, beside: beside(acid.anion), line: written };
}
