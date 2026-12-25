/**
 * Molecules in 3D written as a PDB file, as the wwPDB's "Atomic Coordinate
 * Entry Format Version 3.3" lays it out (./pdb reads it).
 *
 * An entry's atoms are written as the entry has them (./biopolymer): each in
 * its residue, by its name, its residues in their order, their chains ended
 * by TER records; hydrogens given to it with the residue they are in, not
 * after everything else. With them go those of its records that are true of
 * what is written (`headOf`). A molecule that is no entry's is a residue of
 * its own, UNL - the Chemical Component Dictionary's unknown ligand.
 *
 * What the format's columns cannot hold is refused, in words, or said
 * (./pdbSaid); it is never cut short.
 */
import { chainRuns, isWater, type Biopolymer } from "./biopolymer";
import { residueKind } from "./chainResidues";
import { NO_FACTOR, WHOLE } from "./entryRecords";
import { HYDROGENS, inOneCopy, symbol, type PdbLinkEnd, type PdbResidue, type PdbStrand } from "./pdb";
import { column21 } from "./pdbColumn21";
import { numberIn } from "./pdbNumbers";
import { apart, chainResidues, kindBonds } from "./residueBonds";

/** An atom to be written: its element, where it is in ångströms, its charge, and its mass number where it has one. */
export type PdbWriteAtom = { el: string; x: number; y: number; z: number; charge?: number; isotope?: number };
/** A molecule to be written: its atoms, its bonds between them by index, and, of a PDB file's, their names and residues and what else the file says. */
export type PdbWriteMolecule = { atoms: readonly PdbWriteAtom[]; bonds: readonly { a1: number; a2: number }[]; biopolymer?: Biopolymer };

/** Most models a file's numbers hold (MODEL, 11-14). */
const MOST_MODELS = 9_999;
/** The letters a chain may have (Introduction: one character, a letter or a digit), in the order they are given out. */
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
/** A residue the dictionary has no name for (Chemical Component Dictionary, UNL). */
const UNKNOWN = "UNL";

/**
 * A line of 80 columns, each text put at its column, numbered from 1.
 * Throws where one is longer than the columns before the next: a field that
 * runs into its neighbour would read as another value.
 */
function line(...fields: readonly (readonly [number, string])[]): string {
  let s = "";
  for (const [from, text] of fields) {
    if (s.length > from - 1) throw new Error(`A PDB file has no room for "${s.slice(6).trim()}".`);
    s = s.padEnd(from - 1) + text;
  }
  if (s.length > 80) throw new Error(`A PDB file has no room for "${s.slice(6).trim()}".`);
  return s.padEnd(80);
}

/** `s` right-justified in `n` columns. */
const right = (s: string | number, n: number) => String(s).padStart(n);
/**
 * A Real(n.m) field, right-justified; throws where it does not fit, saying
 * what the number is (`of`). A value that rounds to nothing in m decimals is
 * written as 0, never as -0.000.
 */
function realField(v: number, n: number, m: number, of: () => string): string {
  const s = (Math.abs(v) < 0.5 * 10 ** -m ? 0 : v).toFixed(m);
  if (s.length > n || !Number.isFinite(v)) throw new Error(`A PDB file has no room for ${of()}, ${v}.`);
  return right(s, n);
}
/** An atom's or a residue's number in `n` columns, right-justified, past what figures say there with a letter first (./pdbNumbers); throws where it does not fit, saying whose it is (`of`). */
function numberField(v: number, n: number, of: () => string): string {
  const s = numberIn(v, n);
  if (s === null) throw new Error(`A PDB file has no room for the number of ${of()}, ${v}.`);
  return right(s, n);
}
/** An occupancy or a temperature factor, Real(6.2) (ATOM, 55-60 and 61-66) - or, of one too large for two decimals, with one or none: a file opened may give it so, and the columns hold it. */
function looseField(v: number, of: () => string): string {
  const m = [2, 1].find((m) => v.toFixed(m).length <= 6) ?? 0;
  return realField(v, 6, m, of);
}

/** An atom's serial number, or a chain's end's among them (7-11). */
const serialField = (v: number) => numberField(v, 5, () => "an atom");

/** A chain's letter at its column, or its two letters, the first in the column before. */
const chainField = (chain: string, at: number): [number, string] => [chain.length > 1 ? at - 1 : at, chain];

/** A charge in columns 79-80: "2+", "1-"; blank for none, or for one the field cannot hold. */
const chargeField = (c?: number) => (c && Math.abs(c) <= 9 ? `${Math.abs(c)}${c > 0 ? "+" : "-"}` : "");

/** An atom's name as the format aligns it (ATOM, *Details*): a one-letter element's from column 14, a two-letter one's, and a name of four characters, from column 13. */
const aligned = (name: string, sym: string) => (sym.length === 1 && name.length < 4 ? ` ${name}` : name).padEnd(4);

/** Whether a text can stand in `n` columns: no longer, and nothing in it that is no printed character of the format's. */
const stands = (s: string, n: number) => s.length <= n && /^[!-~]*$/.test(s);

/**
 * Names for the atoms of a residue that have none, or one that another atom
 * of it has: the element's symbol and a number, the first not in use
 * (`used`) - and, past what the four columns hold of numbers, letters with
 * them. Null where the element has no more.
 */
function namer(used: Set<string>): (sym: string) => string | null {
  const last = new Map<string, number>();
  return (sym) => {
    const el = sym.toUpperCase();
    const room = 4 - el.length;
    const numbers = 10 ** room;
    for (let n = (last.get(el) ?? 0) + 1; n < numbers + 36 ** room; n++) {
      const name = el + (n < numbers ? String(n) : (n - numbers).toString(36).toUpperCase().padStart(room, "0"));
      if (used.has(name)) continue;
      used.add(name);
      last.set(el, n);
      return name;
    }
    return null;
  };
}

/** A residue as it is written: what its atoms' lines say alike, those atoms by their place in their molecule, each with its name, and whether a TER record comes after them. */
type Residue = { name: string; chain: string; seq: number; iCode: string; record: "ATOM" | "HETATM"; atoms: { i: number; name: string }[]; ends: boolean };
/** What one molecule is written as: its residues in order; and, of an entry's, its records, and the letter or two each of its chains is written with. */
type LaidOut = { residues: Residue[]; bp: Biopolymer | null; letters: ReadonlyMap<string, string> };

/** A molecule's atoms, and what is known of their residues. */
type Residues = Pick<PdbWriteMolecule, "atoms" | "biopolymer">;
/** A molecule's names and residues, where it has them for the atoms it has. */
export const itsEntry = (m: Residues): Biopolymer | null => (m.biopolymer?.names.length === m.atoms.length ? m.biopolymer : null);

/** Why more chains than there are letters are not written. */
const NO_LETTERS = "A PDB file gives each chain one letter or digit, and there are more chains here than those.";
/** Thrown where there is no letter left (`chainLetters`). */
export class NoLetters extends Error {}

/**
 * What each entry's chains are written with: their own letter - but where a
 * molecule before it has a chain of that letter, the next that no chain has:
 * two chains of one letter are one chain to whoever reads the file, whatever
 * their residues' numbers. And one more such letter, asked for (`free`).
 *
 * A chain of two letters has both where whoever reads the file will take
 * them for its (`bothRead`); else the second, or, where another chain has
 * that, the next that none has.
 */
export function chainLetters(molecules: readonly Residues[]): { letters: Map<string, string>[]; free: () => string } {
  const entries = molecules.map(itsEntry);
  const given = (both: boolean) => {
    const used = new Set(entries.flatMap((bp) => bp?.residues.map((r) => r.chain) ?? []));
    const free = () => {
      const letter = [...LETTERS].find((c) => !used.has(c));
      if (!letter) throw new NoLetters(NO_LETTERS);
      used.add(letter);
      return letter;
    };
    const second = (chain: string) => {
      const letter = chain.slice(1);
      if (used.has(letter)) return free();
      used.add(letter);
      return letter;
    };
    const taken = new Set<string>();
    const letters = entries.map((bp) => {
      const as = new Map([...new Set(bp?.residues.map((r) => r.chain))].map((chain) => [chain, !both && chain.length > 1 ? second(chain) : taken.has(chain) ? free() : chain]));
      for (const letter of as.values()) taken.add(letter);
      return as;
    });
    return { letters, free };
  };
  if (entries.some((bp) => bp?.residues.some((r) => r.chain.length > 1))) {
    const both = given(true);
    if (bothRead(molecules, both.letters)) return both;
  }
  return given(false);
}

/** Whether every chain of two letters is read as that, written over its column and the blank one before it: not where a residue's name needs that one, nor where the file does not say whose the letter in it is (./pdbColumn21). */
function bothRead(molecules: readonly Residues[], letters: readonly ReadonlyMap<string, string>[]): boolean {
  const residues = molecules.flatMap((m, k) => {
    const bp = itsEntry(m);
    const ends = bp && endsOf(m, bp);
    return bp?.residues.map((r, i) => ({ ...r, chain: letters[k].get(r.chain)!, ends: ends!.has(i) })) ?? [];
  });
  if (residues.some((r) => r.name.length > 3)) return false;
  const { whose } = column21(residues.map((r, k) => ({ columns: right(r.name, 3) + right(r.chain, 2) + right(numberIn(r.seq, 4) ?? "", 4) + r.iCode, begins: !!residues[k - 1]?.ends })));
  return residues.every((r, k) => r.chain.length < 2 || whose[k] === "chain");
}

/** The residues of an entry that a TER record comes after: those its file has it after - and, of a chain the file does not end, or whose end is not there any more, the last that is the chain's. */
function endsOf({ atoms }: Residues, bp: Biopolymer): Set<number> {
  const ends = new Set(bp.residues.flatMap((r, i) => (r.ends ? [i] : [])));
  const ended = new Set([...ends].map((r) => bp.residues[r].chain));
  const last = new Map(chainRuns(bp, atoms).flatMap((run) => (ended.has(bp.residues[run.residues[0]].chain) ? [] : [[bp.residues[run.residues[0]].chain, 0]])));
  if (last.size) for (const r of chainResidues({ atoms, biopolymer: bp })) if (last.has(bp.residues[r].chain)) last.set(bp.residues[r].chain, r);
  for (const r of last.values()) ends.add(r);
  return ends;
}

/** An entry's residues as they are written, its chains by `letters`: atoms added to one with it, after its own. */
function entryResidues(m: PdbWriteMolecule, bp: Biopolymer, letters: ReadonlyMap<string, string>): Residue[] {
  const members: number[][] = bp.residues.map(() => []);
  bp.residueOf.forEach((r, i) => members[r].push(i));
  const ends = endsOf(m, bp);
  return bp.residues.map((r, k): Residue => {
    // (three columns for a name, one for a chain, and the blank one between them where either needs it, as files that have such names do)
    for (const [is, n, what, most] of [[r.name, 4, "name", "four letters or digits"], [r.chain, 2, "chain", "two letters or digits"], [r.iCode, 1, "insertion code", "one letter or digit"]] as const)
      if (!stands(is, n)) throw new Error(`A PDB file has no room for the ${what} of residue ${calledResidue(r)}: it holds ${most} at most.`);
    // (a name is its own atom's: the first in its residue that has it)
    const used = new Set<string>();
    const own = members[k].map((i) => {
      const name = bp.names[i];
      const has = name !== "" && stands(name, 4) && !used.has(name);
      if (has) used.add(name);
      return has ? name : null;
    });
    const next = namer(used);
    return {
      name: r.name,
      chain: letters.get(r.chain)!,
      seq: r.seq,
      iCode: r.iCode,
      record: r.standard || r.asAtoms ? "ATOM" : "HETATM",
      atoms: members[k].map((i, j) => {
        const name = own[j] ?? next(symbolFor(m.atoms[i].el, m.atoms[i].isotope));
        if (name == null) throw new Error(`A PDB file has no more names for the ${m.atoms[i].el} atoms of one residue.`);
        return { i, name };
      }),
      ends: ends.has(k),
    };
  });
}

/** A molecule that is no entry's as residues of its own, numbered on from `from`: one - or more, where one has no more names for its atoms. */
function ownResidues(m: PdbWriteMolecule, chain: string, from: number): Residue[] {
  const out: Residue[] = [];
  let next = namer(new Set());
  const another = () => {
    next = namer(new Set());
    out.push({ name: UNKNOWN, chain, seq: from + out.length, iCode: "", record: "HETATM", atoms: [], ends: false });
  };
  another();
  m.atoms.forEach((a, i) => {
    const sym = symbolFor(a.el, a.isotope);
    let name = next(sym);
    if (name == null) {
      another();
      name = next(sym)!;
    }
    out[out.length - 1].atoms.push({ i, name });
  });
  return out;
}

function layOut(molecules: readonly PdbWriteMolecule[]): LaidOut[] {
  const entries = molecules.map(itsEntry);
  const { letters, free } = chainLetters(molecules);
  // (molecules of one's own by themselves: chain A)
  let chain: string | null = null;
  let own = 0;
  return molecules.map((m, k) => {
    const bp = entries[k];
    if (bp) return { residues: entryResidues(m, bp, letters[k]), bp, letters: letters[k] };
    chain ??= entries.some(Boolean) ? free() : LETTERS[0];
    const residues = ownResidues(m, chain, own + 1);
    own += residues.length;
    return { residues, bp: null, letters: letters[k] };
  });
}

/**
 * Molecules in 3D written as a PDB file: each model the molecules as they
 * stand in it, its atoms numbered from 1, and the TER records that end its
 * chains among them; MODEL and ENDMDL records only where there is more than
 * one model; END. Two entries with a chain of the same letter have the
 * second's written with a letter of its own. `inPlace`: the one molecule written
 * stands where its own file has it, so that what the file says of its
 * crystal is true of it.
 *
 * Atoms and residues past what the format's columns say in figures are
 * numbered on with a letter first, as such files are (./pdbNumbers). Throws
 * where something of a molecule has no room in them.
 */
export function writePdb(models: readonly (readonly PdbWriteMolecule[])[], { inPlace = false }: { inPlace?: boolean } = {}): string {
  if (models.length > MOST_MODELS) throw new Error(`A PDB file numbers at most ${MOST_MODELS.toLocaleString("en")} models.`);
  const [first = []] = models;
  const laidOut = layOut(first);
  // (each atom's serial number: the same in every model, so that one set of CONECT records serves them all)
  const serials = first.map((m) => new Array<number>(m.atoms.length));
  let serial = 0;
  laidOut.forEach(({ residues }, k) => {
    for (const r of residues) {
      for (const a of r.atoms) serials[k][a.i] = ++serial;
      if (r.ends) serial++;
    }
  });
  const out = headOf(first, laidOut, inPlace);
  models.forEach((molecules, k) => {
    if (molecules.length !== first.length || molecules.some((m, j) => m.atoms.length !== first[j].atoms.length)) throw new Error("A PDB file's models all have the same atoms.");
    if (models.length > 1) out.push(line([1, "MODEL"], [11, right(k + 1, 4)]));
    molecules.forEach((m, j) => coordinates(out, m, laidOut[j], serials[j]));
    if (models.length > 1) out.push(line([1, "ENDMDL"]));
  });
  conect(out, first, laidOut, serials);
  out.push(line([1, "END"]));
  return out.join("\n") + "\n";
}

/** A residue, and an atom of it, as a chemist is told of them where something of theirs cannot be written: "CA of GLY 12 in chain A". */
const calledResidue = (r: Pick<Residue, "name" | "chain" | "seq" | "iCode">) => `${r.name} ${r.seq}${r.iCode}${r.chain ? ` in chain ${r.chain}` : ""}`;
const called = (name: string, r: Residue) => `${name} of ${calledResidue(r)}`;

/** A molecule's ATOM, HETATM and TER records in one model, in `out`: its residues as they are laid out for every model, and what is said of its atoms in this one. */
function coordinates(out: string[], m: PdbWriteMolecule, { residues }: LaidOut, serials: readonly number[]) {
  const bp = itsEntry(m);
  for (const r of residues) {
    const its = [[18, right(r.name, 3)], chainField(r.chain, 22), [23, numberField(r.seq, 4, () => calledResidue(r))], [27, r.iCode]] as const;
    for (const { i, name } of r.atoms) {
      const a = m.atoms[i];
      const sym = symbolFor(a.el, a.isotope);
      const ofIts = (what: string) => () => `the ${what} of ${called(name, r)}`;
      out.push(
        line(
          [1, r.record],
          [7, serialField(serials[i])],
          [13, aligned(name, sym)],
          [17, bp?.altLocs?.[i] ?? ""],
          ...its,
          [31, realField(a.x, 8, 3, ofIts("x coordinate"))],
          [39, realField(a.y, 8, 3, ofIts("y coordinate"))],
          [47, realField(a.z, 8, 3, ofIts("z coordinate"))],
          [55, looseField(bp?.occupancies?.[i] ?? WHOLE, ofIts("occupancy"))],
          [61, looseField(bp?.tempFactors?.[i] ?? NO_FACTOR, ofIts("B factor"))],
          [77, right(sym.toUpperCase(), 2)],
          [79, chargeField(a.charge)],
        ),
      );
    }
    if (r.ends) out.push(line([1, "TER"], [7, serialField(serials[r.atoms[r.atoms.length - 1].i] + 1)], ...its));
  }
}

/**
 * The CONECT records, each bond given from both its atoms, in increasing
 * order, four to a record: of a molecule that is no entry's, every bond; of
 * an entry's, those the format asks for (CONECT, *Details*) - a hetero
 * group's own, but not water's, and its bonds to anything else; a disulfide,
 * and any other bond that the residues' names do not say. And one those names
 * do say whose two atoms are both in others of these: a reader that takes
 * the records of an atom for all of its bonds would lose it.
 */
function conect(out: string[], molecules: readonly PdbWriteMolecule[], laidOut: readonly LaidOut[], serials: readonly (readonly number[])[]) {
  const bonded = new Map<number, Set<number>>();
  const give = (p: number, q: number) => {
    for (const [from, to] of [[p, q], [q, p]]) bonded.set(from, (bonded.get(from) ?? new Set()).add(to));
  };
  molecules.forEach((m, k) => {
    const { bp } = laidOut[k];
    const its = serials[k];
    const said = bp ? saidByNames(m, bp) : null;
    const left: (readonly [number, number])[] = [];
    for (const { a1, a2 } of m.bonds) {
      if (a1 === a2) continue;
      if (said?.(a1, a2)) left.push([its[a1], its[a2]]);
      else give(its[a1], its[a2]);
    }
    const spoken = new Set(bonded.keys());
    for (const [p, q] of left) if (spoken.has(p) && spoken.has(q)) give(p, q);
  });
  for (const from of [...bonded.keys()].sort((a, b) => a - b)) {
    const to = [...bonded.get(from)!].sort((a, b) => a - b);
    for (let i = 0; i < to.length; i += 4) out.push(line([1, "CONECT"], [7, [from, ...to.slice(i, i + 4)].map(serialField).join("")]));
  }
}

/** Which of an entry's bonds need no CONECT record: water's own, and those a standard residue's name says it has, and its chain (./residueBonds) - a hydrogen's in it too. */
function saidByNames(m: PdbWriteMolecule, bp: Biopolymer): (p: number, q: number) => boolean {
  const key = (p: number, q: number) => Math.min(p, q) * m.atoms.length + Math.max(p, q);
  const byKind = new Set(kindBonds({ atoms: m.atoms, biopolymer: bp, ...(bp.altLocs ? { altLocs: bp.altLocs } : {}) }).map(([p, q]) => key(p, q)));
  const of = (i: number) => bp.residues[bp.residueOf[i]];
  return (p, q) => {
    const [a, b] = [of(p), of(q)];
    if (isWater(a) || isWater(b)) return bp.residueOf[p] === bp.residueOf[q];
    if (!a.standard || !b.standard) return false;
    return byKind.has(key(p, q)) || ((m.atoms[p].el === "H" || m.atoms[q].el === "H") && a.name === b.name && !!residueKind(a.name));
  };
}

/**
 * The records before the coordinates, in the format's order: of what the
 * entries' files say (./entryRecords), what is true of what is written.
 *
 * - TITLE: of an entry written by itself.
 * - SEQRES: of each chain that is there: what the chain is, whatever of it was not located.
 * - HELIX, and SHEET: where the residues they begin and end with are there. A
 *   sheet some of whose strands are not is the sheets that are left of it.
 * - SSBOND: where its two sulfurs are there, and bonded.
 * - LINK: where its two atoms are there.
 * - CRYST1, and an SSBOND or a LINK to a symmetry copy: of an entry that
 *   stands where its file has it (`inPlace`).
 */
function headOf(molecules: readonly PdbWriteMolecule[], laidOut: readonly LaidOut[], inPlace: boolean): string[] {
  const seqres: string[] = [], helices: string[] = [], sheets: string[] = [], ssbonds: string[] = [], links: string[] = [];
  const sequenced = new Set<string>();
  const [helixIds, sheetIds] = [new Set<string>(), new Set<string>()];
  const only = molecules.length === 1 ? laidOut[0].bp?.entry : undefined;
  laidOut.forEach(({ bp, letters }, k) => {
    const entry = bp?.entry;
    if (!entry) return;
    const { atoms, bonds } = molecules[k];
    const keyOf = (r: PdbResidue) => `${r.chainID}|${r.seqNum}|${r.iCode}`;
    const there = new Set(bp.residues.map((r) => `${r.chain}|${r.seq}|${r.iCode}`));
    const atomAt = new Map<string, number>();
    atoms.forEach((_, i) => {
      const r = bp.residues[bp.residueOf[i]];
      const key = `${r.chain}|${r.seq}|${r.iCode}|${r.name}|${bp.names[i]}`;
      // (by its name alone, and by its alternate location: the first so named)
      for (const as of [key, `${key}|${bp.altLocs?.[i] ?? ""}`]) if (!atomAt.has(as)) atomAt.set(as, i);
    });
    const find = (r: PdbResidue, atom: string, altLoc?: string) => atomAt.get([keyOf(r), r.resName, atom, ...(altLoc === undefined ? [] : [altLoc])].join("|"));
    const letterOf = (r: PdbResidue) => letters.get(r.chainID) ?? r.chainID;
    /** A residue from column `at` on: its name, its chain after a blank, and its number and insertion code `gap` columns after that. */
    const residue = (r: PdbResidue, at: number, gap: number): [number, string][] => [[at, right(r.resName, 3)], chainField(letterOf(r), at + 4), [at + 5 + gap, numberField(r.seqNum, 4, () => `residue ${r.resName}`)], [at + 9 + gap, r.iCode]];
    const nameOf = (i: number, name: string) => aligned(name, symbolFor(atoms[i].el, atoms[i].isotope));

    for (const [chain, names] of Object.entries(entry.sequences ?? {})) {
      const letter = letters.get(chain);
      if (letter === undefined || sequenced.has(letter)) continue;
      sequenced.add(letter);
      for (let i = 0; i < names.length; i += 13)
        seqres.push(line([1, "SEQRES"], [8, right(i / 13 + 1, 3)], chainField(letter, 12), [14, right(names.length, 4)], ...names.slice(i, i + 13).map((n, j): [number, string] => [20 + 4 * j, right(n, 3)])));
    }

    const helixId = freshIds(helixIds);
    for (const h of entry.helices ?? []) {
      if (!there.has(keyOf(h.init)) || !there.has(keyOf(h.end))) continue;
      helices.push(
        line(
          [1, "HELIX"],
          [8, right(molecules.length === 1 ? h.serNum : helices.length + 1, 3)],
          [12, right(helixId(h.helixID), 3)],
          ...residue(h.init, 16, 1),
          ...residue(h.end, 28, 1),
          [39, right(h.helixClass, 2)],
          [41, h.comment ?? ""],
          [72, h.length === undefined ? "" : right(h.length, 5)],
        ),
      );
    }

    const sheetId = freshIds(sheetIds);
    for (const { id, strands, whole } of sheetsLeft(entry.strands ?? [], (s) => there.has(keyOf(s.init)) && there.has(keyOf(s.end)))) {
      const name = right(whole ? sheetId(id) : sheetId(), 3);
      strands.forEach((s, j) => {
        const by = s.registration;
        const [cur, prev] = by ? [find(by.cur, by.cur.atom), find(by.prev, by.prev.atom)] : [];
        sheets.push(
          line(
            [1, "SHEET"],
            [8, right(whole ? s.strand : j + 1, 3)],
            [12, name],
            [15, right(whole ? s.numStrands : strands.length, 2)],
            ...residue(s.init, 18, 0),
            ...residue(s.end, 29, 0),
            // (the first of what is left is to no strand before it)
            [39, right(whole || j ? s.sense : 0, 2)],
            ...(by && cur != null && prev != null && (whole || j)
              ? ([[42, nameOf(cur, by.cur.atom)], ...residue(by.cur, 46, 0), [57, nameOf(prev, by.prev.atom)], ...residue(by.prev, 61, 0)] as [number, string][])
              : []),
          ),
        );
      });
    }

    const near = new Set(bonds.map((b) => `${Math.min(b.a1, b.a2)} ${Math.max(b.a1, b.a2)}`));
    const copies = inPlace && !!entry.cell;
    /** The ends of a bond as a record gives them: each one's symmetry operator, and how long it is - as it stands, between two atoms that are there: as its file says, where they have not moved. */
    const joined = (l: { symmetry: [string, string]; length?: number }, p: number, q: number): [number, string][] => {
      const [s, t] = copies ? l.symmetry : [IDENTITY, IDENTITY];
      const now = apart(atoms[p], atoms[q]);
      const length = inOneCopy(l) && !(l.length !== undefined && Math.abs(l.length - now) < LENGTH_ROUNDS) ? now : l.length;
      return [[60, right(s, 6)], [67, right(t, 6)], [74, length === undefined ? "" : realField(length, 5, 2, () => "a bond's length")]];
    };
    for (const d of entry.disulfides ?? []) {
      const [p, q] = d.ends.map((r) => find(r, "SG"));
      if (p == null || q == null || !(inOneCopy(d) ? near.has(`${Math.min(p, q)} ${Math.max(p, q)}`) : copies)) continue;
      ssbonds.push(line([1, "SSBOND"], [8, right(ssbonds.length + 1, 3)], ...residue(d.ends[0], 12, 1), ...residue(d.ends[1], 26, 1), ...joined(d, p, q)));
    }
    for (const l of entry.links ?? []) {
      const [p, q] = l.ends.map((r) => find(r, r.atom, r.altLoc));
      if (p == null || q == null || !(inOneCopy(l) || copies)) continue;
      const end = (r: PdbLinkEnd, i: number, at: number): [number, string][] => [[at, nameOf(i, r.atom)], [at + 4, r.altLoc], ...residue(r, at + 5, 0)];
      links.push(line([1, "LINK"], ...end(l.ends[0], p, 13), ...end(l.ends[1], q, 43), ...joined(l, p, q)));
    }
  });
  const cell = inPlace ? only?.cell : undefined;
  return [
    ...titleLines(only?.title ?? ""),
    ...seqres,
    ...helices,
    ...sheets,
    ...ssbonds,
    ...links,
    ...(cell ? [line([1, "CRYST1"], [7, cell.edges.map((v) => realField(v, 9, 3, () => "an edge of the crystal's cell")).join("")], [34, cell.angles.map((v) => realField(v, 7, 2, () => "an angle of the crystal's cell")).join("")], [56, cell.group], [67, cell.z === undefined ? "" : right(cell.z, 4)])] : []),
  ];
}

/** How far a bond's length as its file says it, in two decimals and from places finer than the file's own, may be from that between them, in ångströms: half of its last decimal, and what three decimals lose at both its ends. */
const LENGTH_ROUNDS = 0.007;
/** The symmetry operator that leaves an atom where it is (Connectivity Annotation Section): 1555. */
const IDENTITY = "1555";

/**
 * A helix's or a sheet's identifier as one molecule's records are written
 * with it: its own, but where a molecule before has it, or it has none
 * (asked for with no name), one that no other has: a number.
 */
function freshIds(used: Set<string>): (id?: string) => string {
  const before = new Set(used);
  const as = new Map<string, string>();
  const free = () => {
    let n = 1;
    while (used.has(String(n)) || before.has(String(n))) n++;
    used.add(String(n));
    return String(n);
  };
  return (id) => {
    if (id === undefined) return free();
    const was = as.get(id);
    if (was !== undefined) return was;
    const its = before.has(id) ? free() : id;
    used.add(its);
    as.set(id, its);
    return its;
  };
}

/** A sheet, or what is left of one: the strands of it that are there, and whether that is all of them. */
type SheetLeft = { id: string; strands: PdbStrand[]; whole: boolean };

/** An entry's sheets as they are left, `there` saying which strands are: each whole, or each run of strands of one that follow each other in it. */
function sheetsLeft(strands: readonly PdbStrand[], there: (s: PdbStrand) => boolean): SheetLeft[] {
  const sheets = new Map<string, PdbStrand[]>();
  for (const s of strands) sheets.set(s.sheetID, [...(sheets.get(s.sheetID) ?? []), s]);
  return [...sheets].flatMap(([id, all]): SheetLeft[] => {
    if (all.every(there)) return [{ id, strands: all, whole: true }];
    const runs: PdbStrand[][] = [[]];
    for (const s of all) {
      if (there(s)) runs[runs.length - 1].push(s);
      else runs.push([]);
    }
    return runs.filter((r) => r.length).map((r) => ({ id, strands: r, whole: false }));
  });
}

/** A title in TITLE records (Title Section): 70 columns to the first, 69 to each after it, numbered from 2; broken between words. */
function titleLines(title: string): string[] {
  const rows: string[] = [];
  for (const word of title.split(/\s+/).filter(Boolean)) {
    let rest = word;
    const k = rows.length - 1;
    if (k >= 0 && rows[k].length + 1 + rest.length <= (k ? 69 : 70)) {
      rows[k] += ` ${rest}`;
      continue;
    }
    // (a word longer than a line, over as many as it needs)
    while (rest) {
      const room = rows.length ? 69 : 70;
      rows.push(rest.slice(0, room));
      rest = rest.slice(room);
    }
  }
  return rows.map((s, k) => (k ? line([1, "TITLE"], [9, right(k + 1, 2)], [12, s]) : line([1, "TITLE"], [11, s])));
}

/**
 * An atom's element for its element columns (77-78) and its name: a label
 * that is no element - an abbreviation, say - is refused. A hydrogen of
 * mass 2 or 3 is D or T, as neutron entries write deuterium (DOD's atoms
 * D1, D2), and as ./pdb `elementOf` reads them back; any other mass number
 * goes unwritten - the format has no field for it.
 */
function symbolFor(el: string, isotope?: number): string {
  const sym = symbol(el);
  if (!sym) throw new Error(`"${el}" is no element: a PDB file holds atoms of elements only.`);
  if (sym === "H") for (const [own, mass] of HYDROGENS) if (mass === isotope) return own;
  return sym;
}

/**
 * What a PDB file cannot hold of atoms to be written (`writePdb`), in plain
 * words - its mass numbers but hydrogen's D and T, and charges past 9 either
 * way, which its columns 79-80 cannot hold - and how many atoms lose each;
 * null where it holds everything. The format's own limit: said, not got
 * round, and nothing left out in silence.
 */
export function pdbLeavesOut(atoms: readonly Pick<PdbWriteAtom, "el" | "isotope" | "charge">[]): string | null {
  const own = (a: Pick<PdbWriteAtom, "el" | "isotope">) => symbol(a.el) === "H" && [...HYDROGENS.values()].includes(a.isotope ?? 0);
  const isotopes = atoms.filter((a) => a.isotope && !own(a));
  const charges = atoms.filter((a) => a.charge && Math.abs(a.charge) > 9);
  const n = (k: number, what: string) => (k === 1 ? `1 atom's ${what}` : `${k} atoms' ${what}s`);
  const parts = [
    ...(isotopes.length ? [`${n(isotopes.length, "isotope")} (${[...new Set(isotopes.map((a) => `${a.isotope}${symbol(a.el) ?? a.el}`))].join(", ")}) - it holds hydrogen's D and T only`] : []),
    ...(charges.length ? [`${n(charges.length, "charge")} - it holds charges up to 9 either way`] : []),
  ];
  return parts.length ? `A PDB file cannot hold ${parts.join("; or ")}: left out.` : null;
}
