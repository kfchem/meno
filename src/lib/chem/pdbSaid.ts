/**
 * What a PDB file of molecules in 3D does not say as they are, in plain
 * words, for the chemist to read before it is written (./pdbWriter): what
 * the format has no room for, what Meno does not know of an entry and
 * writes as the format needs it, and what is called otherwise in the file
 * than on the page. A sentence for each, none where there is nothing to say.
 */
import { isWater, type Biopolymer } from "./biopolymer";
import { NO_FACTOR, WHOLE } from "./entryRecords";
import { residueKind } from "./chainResidues";
import { mostInFigures } from "./pdbNumbers";
import { chainLetters, itsEntry, NoLetters, pdbLeavesOut, type PdbWriteMolecule } from "./pdbWriter";

/** A molecule to be written as it is spoken of: by its name, with the hydrogens it was given (Molecule3D `hydrogensAdded`), and its bonds with their orders. */
export type PdbSpokenOf = Pick<PdbWriteMolecule, "atoms" | "biopolymer"> & { name?: string; hydrogensAdded?: readonly { by: "chosen" | "dictionary"; atoms: readonly number[] }[]; bonds?: readonly { a1: number; a2: number; order: number; quadruple?: true }[] };

/** Most of a kind named one by one in a sentence: more are counted. */
const MOST_NAMED = 4;

/** Words as a list: A, B and C. */
const listed = (words: readonly string[]) => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`);
/** Names as a list, or, of more than a sentence holds, how many there are of `what`. */
const namedOr = (names: readonly string[], what: string) => (names.length > MOST_NAMED ? `${names.length} ${what}` : listed(names));
const sentence = (s: string) => s[0].toUpperCase() + s.slice(1);
/** 1.00, as the format gives an occupancy, and a temperature factor. */
const field = (v: number) => v.toFixed(2);

/** What each molecule is called, one that has another's name or none by which one it is. */
function calledEach(molecules: readonly PdbSpokenOf[]): string[] {
  const nth = (n: number) => ["first", "second", "third", "fourth"][n] ?? `${n + 1}th`;
  return molecules.map(({ name }, k) => {
    if (!name) return molecules.length > 1 ? `the ${nth(k)} molecule` : "the molecule";
    const before = molecules.slice(0, k).filter((m) => m.name === name).length;
    return before ? `the ${nth(before)} ${name}` : name;
  });
}

/** What is said of a file's chains that are not written with their own letters (./pdbWriter `chainLetters`): those whose letter another's before them has, and those of two letters where the file has room for one; of those written with both; or that there are not letters enough. */
function lettersSaid(molecules: readonly PdbSpokenOf[], called: readonly string[]): string[] {
  let letters: Map<string, string>[];
  try {
    ({ letters } = chainLetters(molecules));
  } catch (e) {
    if (e instanceof NoLetters) return [e.message];
    throw e;
  }
  const each = letters.map((as) => [...as].filter(([chain, letter]) => chain !== letter));
  const all = each.flat().length;
  const ofTwo = (chains: readonly (readonly [string, string])[]) => chains.filter(([chain]) => chain.length > 1).length;
  const both = [...new Set(letters.flatMap((as) => [...as.values()].filter((letter) => letter.length > 1)))];
  const inFull = both.length ? [`${both.length > MOST_NAMED ? `${both.length} chains are` : `Chain${both.length > 1 ? "s" : ""} ${listed(both)} ${both.length > 1 ? "are" : "is"}`} written with both letters, as other programs' files have such chains: the format itself has room for one.`] : [];
  if (each.filter((o) => o.length).length > MOST_NAMED) return [`${all} chains are written with a letter other than their own${ofTwo(each.flat()) ? "" : ", which a chain before them has"}.`, ...inFull];
  const otherwise = each.flatMap((other, k) => {
    if (!other.length) return [];
    if (other.length > MOST_NAMED) {
      const two = ofTwo(other);
      const why = [...(two < other.length ? [`${other.length - two} of them have a letter that a chain before them has`] : []), ...(two ? [`${two} of them have two letters, and are written with one`] : [])];
      return [`${sentence(called[k])}'s chains are written with other letters: ${why.join(", ")}.`];
    }
    const without = other.filter(([chain]) => !chain);
    const own = other.filter(([chain]) => chain);
    const s = own.length > 1 ? "s" : "";
    return [
      ...(own.length ? [`${sentence(called[k])}'s chain${s} ${listed(own.map(([chain]) => chain))} ${s ? "are" : "is"} written as chain${s} ${listed(own.map(([, letter]) => letter))}.`] : []),
      ...without.map(([, letter]) => `${sentence(called[k])}'s chain that has no letter is written as chain ${letter}.`),
    ];
  });
  return [...otherwise, ...inFull];
}

/** What is said of what is written as the format itself has it not, though such files do: a residue's name of four letters, and numbers past its columns' figures (./pdbNumbers). */
function formsSaid(molecules: readonly PdbSpokenOf[], entries: readonly (Biopolymer | null)[]): string[] {
  const names = [...new Set(entries.flatMap((bp) => bp?.residues.flatMap((r) => (r.name.length === 4 ? [r.name] : [])) ?? []))];
  const residues = entries.some((bp) => bp?.residues.some((r) => r.seq > mostInFigures(4)));
  const atoms = molecules.reduce((n, m, k) => n + m.atoms.length + (entries[k]?.residues.filter((r) => r.ends).length ?? 0), 0) > mostInFigures(5);
  const past = [...(residues ? ["Residue numbers past 9,999"] : []), ...(atoms ? [residues ? "atom numbers past 99,999" : "Atom numbers past 99,999"] : [])];
  return [
    ...(names.length ? [`${namedOr(names, "residue names")} ${names.length > 1 ? "are" : "is"} written with all four letters, as simulation programs' files have such names: the format itself has room for three.`] : []),
    ...(past.length ? [`${listed(past)} are written with a letter first, as other large files have them: ${residues ? "A000 is 10,000" : "A0000 is 100,000"}.`] : []),
  ];
}

/** What is said of atoms given in more than one place: that they are written in one, and how many are not written, given only in a place that is not shown (./onePlace). */
function placesSaid(entries: readonly (Biopolymer | null)[]): string[] {
  const several = entries.some((bp) => bp && [bp, ...(bp.models ?? [])].some((of) => of.altLocs));
  const elsewhere = entries.reduce((n, bp) => n + (bp?.entry?.elsewhere ?? 0), 0);
  return [
    ...(several ? ["Atoms the file opened gives in more than one place are written in the one shown."] : []),
    ...(elsewhere ? [`${elsewhere.toLocaleString("en")} ${elsewhere > 1 ? "atoms" : "atom"} the file opened gives only in a place that is not shown ${elsewhere > 1 ? "are" : "is"} not written.`] : []),
  ];
}

/** What is said of the hydrogens the molecules were given: that a ligand's have names of Meno's own, and that no temperature factor is known of any. */
function hydrogensSaid(molecules: readonly PdbSpokenOf[], entries: readonly (Biopolymer | null)[]): string[] {
  const ligands = new Set<string>();
  let noFactor = false;
  molecules.forEach(({ atoms, hydrogensAdded }, k) => {
    const bp = entries[k];
    if (!bp || !hydrogensAdded?.length) return;
    const given = new Set(hydrogensAdded.flatMap((h) => h.atoms.map((i) => bp.residueOf[i])));
    const chosen = new Set(hydrogensAdded.flatMap((h) => (h.by === "chosen" ? h.atoms.map((i) => bp.residueOf[i]) : [])));
    atoms.forEach((a, i) => {
      const r = bp.residueOf[i];
      if (a.el !== "H" || !given.has(r)) return;
      if ([bp, ...(bp.models ?? [])].some((of) => of.tempFactors?.[i] === NO_FACTOR)) noFactor = true;
      if (chosen.has(r) && !isWater(bp.residues[r]) && !residueKind(bp.residues[r].name)) ligands.add(bp.residues[r].name);
    });
  });
  const names = [...ligands];
  return [
    ...(names.length ? [`The hydrogens added to ${names.length > MOST_NAMED ? `${names.length} ligands` : `the ligand${names.length > 1 ? "s" : ""} ${listed(names)}`} have names of Meno's own, not the CCD's.`] : []),
    ...(noFactor ? [`The B factors of the hydrogens added are not known: ${field(NO_FACTOR)} is written for them.`] : []),
  ];
}

/**
 * What is said of bond orders: the format has none, its CONECT records saying which atoms are bonded and no more - with how many bonds that
 * are not single ones lose theirs. None is lost of those within a chain's own residues, which every reader knows by their names.
 */
function ordersSaid(molecules: readonly PdbSpokenOf[]): string[] {
  const lost = (m: PdbSpokenOf) => {
    const bp = itsEntry(m);
    const known = (i: number) => !!bp && residueKind(bp.residues[bp.residueOf[i]]?.name ?? "") !== undefined;
    return m.bonds?.filter((b) => (b.order > 1 || b.quadruple) && !(known(b.a1) && known(b.a2))).length ?? 0;
  };
  const n = molecules.reduce((all, m) => all + lost(m), 0);
  return n ? [`A PDB file holds no bond orders: ${n === 1 ? "1 bond's order is" : `${n.toLocaleString("en")} bonds' orders are`} not written.`] : [];
}

/** What a PDB file of these molecules does not say as they are, a sentence for each thing. */
export function pdbSaid(molecules: readonly PdbSpokenOf[]): string[] {
  const entries = molecules.map(itsEntry);
  const called = calledEach(molecules);
  const cannot = pdbLeavesOut(molecules.flatMap((m) => m.atoms));
  const those = (has: (bp: Biopolymer) => boolean) => namedOr(called.filter((_, k) => entries[k] && has(entries[k])).map((name) => `${name}'s`), "molecules'");
  // (an entry of a workspace saved before Meno kept what its file says of each atom; and a file that says it of some atoms or none)
  const [before, blank] = [those((bp) => !bp.entry), those((bp) => !!bp.entry?.blank)];
  const [whole, none] = [field(WHOLE), field(NO_FACTOR)];
  return [
    ...(cannot ? [cannot] : []),
    ...ordersSaid(molecules),
    ...(before ? [`${sentence(before)} occupancies and B factors are not known, as an earlier version of Meno kept none: ${whole} and ${none} are written. Open the file again to have them.`] : []),
    ...(blank ? [`${sentence(blank)} file gives no occupancy or B factor for some atoms, so they are not known: ${whole} and ${none} are written.`] : []),
    ...placesSaid(entries),
    ...lettersSaid(molecules, called),
    ...formsSaid(molecules, entries),
    ...hydrogensSaid(molecules, entries),
  ];
}
