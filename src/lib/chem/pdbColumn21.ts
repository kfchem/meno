/**
 * Whose a letter in column 21 is: the residue's name's, or its chain's.
 *
 * The format leaves the column blank, between a name of three columns
 * (18-20) and a chain of one (22). Files that need more fill it from either
 * side: a name's fourth letter, as simulation programs have them (POPC,
 * TIP3, HISD) - some with every name set to the right in the four columns
 * (" HIS") - or the first letter of a chain named with two, as programs for
 * models of many chains do ("DCBA": DC of chain BA). One line does not say
 * which. The file as a whole does, by its stretches of a chain: residues
 * between the chains' ends of one letter in column 22, their numbers never
 * going back.
 *
 * - A chain's letter is on every residue of a stretch, whatever each is.
 * - A name's is on one residue and not on the next, or is another there.
 * - Of residues that all have one name, the letter may be either's: METH five
 *   times over is five methanes as well as methionines of a chain. They do not
 *   say. Nor has a chain a second letter where its own column is blank.
 */
import { RESIDUES } from "./chainResidues";

/** Whose the letter is; null where the file does not say. */
export type Whose = "name" | "chain" | null;
/** A residue as a file's lines name it, in ten columns: its name (18-20), the one after it, its chain, its number and insertion code (to 27) - and whether a chain's end or a model's is before it. */
export type InColumns = { columns: string; begins: boolean };

/** The letter or figure in a residue's column 21; none, "". */
const letterOf = (columns: string) => /^[A-Za-z\d]?/.exec(columns.slice(3, 4))![0];

/** A residue's name and chain from its columns (`InColumns`), the letter between them being whose it is said to be: neither's, it is left out. */
export function nameAndChain(columns: string, whose: Whose): { resName: string; chainID: string } {
  const its = letterOf(columns) ? whose : null;
  return { resName: columns.slice(0, its === "name" ? 4 : 3).trim(), chainID: columns.slice(its === "chain" ? 3 : 4, 5).trim() };
}

/**
 * The letters that make a standard residue's name another of four: its form
 * by its hydrogens or its bonds, as GROMACS's force fields name them
 * (share/top/residuetypes.dat; its reference manual, *pdb2gmx input files*).
 * A chain of such residues alone may have the same letter on each of them -
 * a lysine by itself, LYSH - and does not say whose it is.
 */
const FORMS: Record<string, string> = { ALA: "D", ARG: "N", ASN: "1", ASP: "1HP", CYS: "12H", GLU: "HP", HIS: "1ABDEHP", LYS: "HN", PHE: "HU", TRP: "HU", TYR: "HU" };

/** How many residues of a chain, one after another, bear one letter by chance, each being its name's: at most. More, among others of their chain without it, are another chain that no TER record parts from it. */
const BY_CHANCE = 3;

/** What a file says of the letters in its residues' column 21. */
export type Column21 = {
  /** Of each of its residues whose the letter is, in order. */
  whose: Whose[];
  /** Of a residue as another record names it, in the same ten columns. */
  elsewhere: (columns: string) => Whose;
  /** The chain that a record means by this letter: that one - or, where no residue is in it and one chain of two letters ends with it, that chain: records may be left as they were while the atoms' chains were given their first letter. */
  inFull: (chainID: string) => string;
};

/** Whose the letters in column 21 are, of all of a file's residues in the order of its atoms. */
export function column21(residues: readonly InColumns[]): Column21 {
  const its = residues.map(({ columns, begins }) => {
    const name = columns.slice(0, 3).trim();
    return { columns, begins, name, letter: letterOf(columns), chain: columns.slice(4, 5), number: Number(columns.slice(5, 9)), usual: RESIDUES.has(name) };
  });
  const said: Whose[] = its.map(() => null);
  const open = new Set(its.flatMap((r, k) => (r.letter ? [k] : [])));
  // (the chains of two letters, by columns 21 and 22; and whether the file has names of four)
  const chains = new Set<string>();
  let names = false;
  const say = (k: number, whose: Whose) => {
    said[k] = whose;
    open.delete(k);
    if (whose === "chain") chains.add(its[k].columns.slice(3, 5));
    else names = true;
  };

  // (names set to the right in four columns: more of them are a chain's residue so than in the format's three)
  const toTheRight = its.filter((r) => r.letter && RESIDUES.has(r.columns.slice(0, 4).trim())).length > its.filter((r) => r.usual).length;
  if (toTheRight) for (const k of open) say(k, "name");

  /** Whether a residue's letter may be its name's: a standard residue's form's. */
  const formed = (k: number) => !!FORMS[its[k].name]?.includes(its[k].letter);
  /** Whether several residues all have one name that a fourth letter may belong to: one that leaves column 18 blank, a nucleotide's, is whole without. */
  const oneName = (run: readonly number[]) => run.length > 1 && its[run[0]].columns[0] !== " " && run.every((k) => its[k].name === its[run[0]].name);
  /** A stretch's residues that a chain is made of, in runs of one letter - or of none; and those of all stretches that have a letter among others that have not. */
  let runs: number[][] = [];
  const among: number[] = [];
  const endStretch = () => {
    for (const run of runs) {
      if (!its[run[0]].letter || !open.has(run[0])) continue;
      const alone = runs.length === 1;
      if (its[run[0]].chain === " ") for (const k of run) say(k, "name");
      else if ((alone || run.length > BY_CHANCE) && !oneName(run) && !run.every(formed)) for (const k of run) say(k, "chain");
      else if (!alone) among.push(...run);
    }
    runs = [];
  };
  its.forEach((r, k) => {
    const before = its[k - 1];
    if (r.begins || r.chain !== before?.chain || r.number < before.number) endStretch();
    // (water's names in the dictionary have three letters, and those of its models, in CHARMM's files, a fourth)
    if (r.letter && /^(HOH|DOD)$/.test(r.name)) say(k, "chain");
    if (r.letter && /^TIP[345]$/.test(r.name + r.letter)) say(k, "name");
    if (!r.usual) return;
    const last = runs[runs.length - 1];
    if (last && its[last[0]].letter === r.letter) last.push(k);
    else runs.push([k]);
  });
  endStretch();
  // (an amino acid by itself, listed with other chains' ligands, is of a chain that other stretches say)
  for (const k of among) say(k, chains.has(its[k].columns.slice(3, 5)) && !formed(k) ? "chain" : "name");

  /** Of what no stretch says - a ligand, a lipid, a residue without atoms: a chain's that the file has, or as the file has the others. */
  const byOthers = (two: string): Whose => {
    if (chains.has(two)) return "chain";
    // (a chain with nothing in its own column has no second letter)
    if (!chains.size || two[1] === " ") return "name";
    return names ? null : "chain";
  };
  for (const k of open) said[k] = byOthers(its[k].columns.slice(3, 5));
  const atomsSay = new Map(its.flatMap((r, k) => (r.letter ? [[r.columns, said[k]] as const] : [])));
  const all = [...new Set(its.map((r, k) => nameAndChain(r.columns, said[k]).chainID))];
  return {
    whose: said,
    elsewhere: (columns) => atomsSay.get(columns) ?? byOthers(columns.slice(3, 5)),
    inFull: (chainID) => {
      const ending = all.includes(chainID) ? [] : all.filter((c) => c[1] === chainID);
      return ending.length === 1 ? ending[0] : chainID;
    },
  };
}
