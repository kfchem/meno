/**
 * What a PDB entry says of a molecule beyond its atoms, kept with the
 * molecule in 3D so that it can be drawn as a biopolymer (docs/WORKSPACE.md,
 * *Ribbons*): each atom's name and residue, and each residue's secondary
 * structure as the entry's HELIX and SHEET records give it - Meno does not
 * work secondary structure out itself. Read as the wwPDB's "Atomic
 * Coordinate Entry Format Version 3.3" lays it out (./pdb).
 */
import { readRecords, recordsOfAdded, type EntryRecords, type FrameRecords } from "./entryRecords";
import type { PdbAtom, PdbHelix, PdbResidue, PdbStrand } from "./pdb";

/**
 * A residue: its name, chain, sequence number and insertion code (which,
 * together, are the residue: ATOM, *Details*) - the atoms listed one after
 * another that share them (`sameResidue`), and its hydrogens where the file
 * lists them apart from those (`ownResidues`); whether a standard residue's
 * ATOM records give it; whether it is water named as a molecular
 * dynamics program names it (`mdWater`), which its name alone does not say;
 * whether the entry says it is an expression tag's (SEQADV);
 * and, of a chain's first or last, what the entry says of its chain beyond
 * it (./chainEnds): that it has residues before it, or after, that the entry
 * gives no atoms of, or that were taken away or not copied with it
 * (Workspace/utils/partOf3d) - `unseen` - or that the chain begins, or ends, with it
 * (`tip`). Neither, and it is not known: the entry does not say, or it was
 * saved before Meno kept it. Of a water, whether a LINK record of the entry
 * names it (`linked`): a bond of its own, if only to a symmetry copy's atom,
 * which is not among these. And, to write it as it was given, whether a
 * TER record ends its chain after it (`ends`), and whether ATOM records gave
 * it though it is no standard residue (`asAtoms`), as a dynamics program
 * gives its water.
 */
export type BioResidue = { name: string; chain: string; seq: number; iCode: string; standard: boolean; water?: true; tag?: true; unseen?: Unseen; tip?: Tip; linked?: true; ends?: true; asAtoms?: true };
export type Unseen = "before" | "after" | "both";
export type Tip = "first" | "last" | "both";

/** A residue's secondary structure, where a record gives one. */
export type Structure = "helix" | "strand";

export type Biopolymer = FrameRecords & {
  /** Each atom's name (13-16), blanks trimmed. */
  names: string[];
  /** Each atom's residue, by its place in `residues`. */
  residueOf: number[];
  /** The residues, in the order the entry lists their atoms: a protein's from its amino end, a nucleic acid's from its 5' end (ATOM, *Details*). */
  residues: BioResidue[];
  /** Each residue's secondary structure; null, a HELIX or SHEET record takes in none. */
  structure: (Structure | null)[];
  /** The entry's other records, as its file gives them: what a PDB file written of it says again (./entryRecords). None: saved before Meno kept them, nor what the file says of each atom. */
  entry?: EntryRecords;
  /** Whether the entry's LINK records were looked at for its waters (`linked`) as it was read: of one saved before Meno did, which of its waters they name is not known. */
  linksRead?: true;
};

const keyOf = (chain: string, seq: number, iCode: string) => `${chain}|${seq}|${iCode}`;
const keyOfRecord = (r: PdbResidue) => keyOf(r.chainID, r.seqNum, r.iCode);

/**
 * Whether an atom is of the residue of the atom listed before it (`before`):
 * of the same chain, sequence number, insertion code and residue name. The
 * format lists a residue's atoms together, its residues in order (ATOM,
 * *Details*), so a residue is a run of atoms - not every atom in a file
 * that shares its number. A file of more residues than the format numbers
 * in four columns (ATOM, resSeq: 23-26) - a molecular dynamics frame in its
 * water - may number them over again, and give one number to residues far
 * apart; or go on past the columns (./pdbNumbers).
 */
export const sameResidue = (a: PdbAtom, before: PdbAtom | undefined): boolean =>
  before !== undefined && a.chainID === before.chainID && a.resSeq === before.resSeq && a.iCode === before.iCode && a.resName === before.resName;

/**
 * The residues from `init` to `end` - a helix's or a strand's, its first
 * the N-terminal one - by their place among a chain's residues as listed:
 * every one between, whatever its number. None where either is not there.
 */
function between(residues: readonly BioResidue[], at: Map<string, number>, init: PdbResidue, end: PdbResidue): number[] {
  const a = at.get(keyOfRecord(init));
  const b = at.get(keyOfRecord(end));
  if (a === undefined || b === undefined || residues[a].chain !== residues[b].chain) return [];
  const out: number[] = [];
  for (let i = Math.min(a, b); i <= Math.max(a, b); i++) if (residues[i].chain === residues[a].chain) out.push(i);
  return out;
}

/**
 * A model's atoms as a biopolymer: their names and residues, and the
 * residues' secondary structure from `helices` and `strands`, and which are an expression tag's (`tags`). Undefined
 * where it holds no chain to draw - no alpha carbon and no phosphorus of a
 * nucleic acid's backbone (Introduction, MDLTYP: "C alpha or P atoms").
 */
export function biopolymerOf(atoms: readonly PdbAtom[], helices: readonly PdbHelix[], strands: readonly PdbStrand[], tags: readonly PdbResidue[] = []): Biopolymer | undefined {
  return atoms.some((a) => traceKind(a.name, a.element)) ? entryResidues(atoms, helices, strands, tags) : undefined;
}

/** How far a hydrogen listed apart from its residue's other atoms may stand from the nearest of them and be its residue's, in ångströms: past any bond a hydrogen makes, and about as far as an atom one further off. */
const HYDROGEN_REACH = 2.5;

/**
 * Each atom's residue, by the place of an atom listed in it: the atoms
 * listed one after another that share its name, chain, number and insertion
 * code (`sameResidue`) - and a hydrogen of a list of hydrogens alone, as a
 * file has them that lists its hydrogens apart from all its other atoms, is
 * of the residue so named, of its chain and number, that has the atom nearest
 * to it, `HYDROGEN_REACH` away at the most. Where in the file it is listed
 * says nothing of whose it is: a number may be two residues' far apart
 * (`sameResidue`). One no such residue has an atom near is left as it is
 * listed, with the hydrogens beside it: a residue of hydrogens alone
 * (`hydrogensAlone`).
 */
function ownResidues(atoms: readonly PdbAtom[]): number[] {
  const listed: number[] = [];
  atoms.forEach((a, i) => listed.push(sameResidue(a, atoms[i - 1]) ? listed[i - 1] : i));
  const whole = new Set(listed.filter((_, i) => atoms[i].element !== "H"));
  if (listed.every((r) => whole.has(r))) return listed;
  const called = (a: PdbAtom) => `${keyOf(a.chainID, a.resSeq, a.iCode)}|${a.resName}`;
  const others = new Map<string, number[]>();
  atoms.forEach((a, i) => {
    if (a.element === "H") return;
    const its = others.get(called(a));
    if (its) its.push(i);
    else others.set(called(a), [i]);
  });
  return atoms.map((a, i) => {
    let [own, least] = [listed[i], HYDROGEN_REACH];
    if (whole.has(own)) return own;
    for (const j of others.get(called(a)) ?? []) {
      const d = Math.hypot(a.x - atoms[j].x, a.y - atoms[j].y, a.z - atoms[j].z);
      if (d <= least) [own, least] = [listed[j], d];
    }
    return own;
  });
}

/** A model's atoms by name and residue, whether it has a chain to draw or none. */
export function entryResidues(atoms: readonly PdbAtom[], helices: readonly PdbHelix[] = [], strands: readonly PdbStrand[] = [], tags: readonly PdbResidue[] = []): Biopolymer {
  const own = ownResidues(atoms);
  // (in the order listed; a standard residue's as its own atoms' records say, not those of hydrogens listed elsewhere, which a program may write as it likes)
  const first = [...new Set(own)].sort((a, b) => a - b);
  const place = new Map(first.map((i, r) => [i, r]));
  const residueOf = own.map((i) => place.get(i)!);
  const residues = first.map((i): BioResidue => ({ name: atoms[i].resName, chain: atoms[i].chainID, seq: atoms[i].resSeq, iCode: atoms[i].iCode, standard: false }));
  for (let i = 0, r = 0; i < atoms.length; i++) {
    if (!sameResidue(atoms[i], atoms[i - 1])) r = i;
    if (own[i] === r && atoms[i].record === "ATOM") residues[residueOf[i]].standard = true;
  }
  // (each residue by its chain, number and insertion code, as HELIX and SHEET records name it: the first so numbered)
  const at = new Map<string, number>();
  residues.forEach((r, i) => {
    const key = keyOf(r.chain, r.seq, r.iCode);
    if (!at.has(key)) at.set(key, i);
  });
  // (water as a dynamics program names it: so only where its atoms are water's - and no standard residue, ATOM records or not)
  const members: PdbAtom[][] = residues.map(() => []);
  atoms.forEach((a, i) => members[residueOf[i]].push(a));
  residues.forEach((r, i) => {
    if (mdNamed(r.name) && mdWater(members[i])) {
      r.water = true;
      r.standard = false;
    }
  });
  for (const t of tags) {
    const i = at.get(keyOfRecord(t));
    if (i !== undefined) residues[i].tag = true;
  }
  const structure: (Structure | null)[] = residues.map(() => null);
  for (const h of helices) for (const i of between(residues, at, h.init, h.end)) structure[i] = "helix";
  for (const s of strands) for (const i of between(residues, at, s.init, s.end)) structure[i] = "strand";
  return { names: atoms.map((a) => a.name), residueOf, residues, structure };
}

/**
 * What an atom traces a chain's backbone as, by its name and element: a
 * protein's alpha carbon (CA), or a nucleic acid's phosphorus (P); neither,
 * null - calcium is named CA too, but is no carbon.
 */
export function traceKind(name: string, element: string): "protein" | "nucleic" | null {
  if (name === "CA" && element === "C") return "protein";
  if (name === "P" && element === "P") return "nucleic";
  return null;
}

/**
 * Water as molecular dynamics programs name it in the PDB files they write -
 * the names their own documentation gives (docs/WORKSPACE.md, *Water*):
 * GROMACS's SOL (its reference manual, *Topology file*; its
 * share/top/residuetypes.dat), Amber's WAT (tleap, as its own tutorial
 * shows it; residuetypes.dat), and CHARMM's TIP3, TIP4 and TIP5 (CHARMM's
 * io documentation; residuetypes.dat) - TIP alone too, of a file with the
 * format's three columns for a name. By their first three letters
 * (`mdNamed`): a workspace saved while a PDB file's fourth was not read has
 * those. SOL is also a
 * component of the wwPDB's dictionary, L-sorbose: these are water only where
 * a residue's atoms are water's (`mdWater`). Names that are components and
 * no program's documented water (T3P, thymidine 3'-phosphate; SPC; T4P,
 * T5P, OHH, T3H), or no program documents (H2O), are none.
 */
const MD_WATER = new Set(["SOL", "WAT", "TIP"]);
const mdNamed = (resName: string) => resName.length <= 4 && MD_WATER.has(resName.slice(0, 3));

/** Whether a residue's atoms are a water molecule's: one oxygen, and otherwise only hydrogens, two at most (a TIP4P or TIP5P model's massless sites have no element, and are not read: ./pdb, and lib/io/structures, which leaves them out unsaid). */
function mdWater(atoms: readonly Pick<PdbAtom, "element">[]): boolean {
  let o = 0;
  let h = 0;
  for (const a of atoms) {
    if (a.element === "O") o++;
    else if (a.element === "H") h++;
    else return false;
  }
  return o === 1 && h <= 2;
}

/** Water: by its residue name in the wwPDB's Chemical Component Dictionary (HOH, DOD), as the format's examples write it - or as a dynamics program names it, its atoms water's (`biopolymerOf`). */
export const isWater = (r: Pick<BioResidue, "name" | "water">) => r.name === "HOH" || r.name === "DOD" || r.water === true;

/** A biopolymer with its waters marked that a LINK record names (`BioResidue` `linked`), `named` the residues those records name; and that they were looked at (`linksRead`). */
export function withLinkedWaters(bp: Biopolymer, named: readonly PdbResidue[]): Biopolymer {
  if (!named.length) return { ...bp, linksRead: true };
  const those = new Set(named.map((r) => `${keyOfRecord(r)}|${r.resName}`));
  return { ...bp, linksRead: true, residues: bp.residues.map((r) => (isWater(r) && those.has(`${keyOf(r.chain, r.seq, r.iCode)}|${r.name}`) ? { ...r, linked: true } : r)) };
}

/** Whether each residue is hydrogens alone: a file may list its hydrogens after all its other atoms as a residue of another name, or far from their own (`ownResidues`), and a workspace saved before those were known for their residue's has them so - which atoms these are of, their bonds say, or their residue's name and number. */
export function hydrogensAlone(bp: Pick<Biopolymer, "residues" | "residueOf">, atoms: readonly { el: string }[]): boolean[] {
  const alone = bp.residues.map(() => true);
  atoms.forEach((a, i) => {
    if (a.el !== "H") alone[bp.residueOf[i]] = false;
  });
  return alone;
}

/** Whether a residue's name is water's, as the dictionary or a dynamics program names it (`isWater`, `mdNamed`), whatever its atoms. */
export const namedWater = (resName: string) => resName === "HOH" || resName === "DOD" || mdNamed(resName);

/**
 * A biopolymer with more hydrogens, after its molecule's atoms: each by its
 * name, and in the residue of the atom it is on (`on`, by place).
 */
export function withAdded(bp: Biopolymer, hydrogens: readonly { name: string; on: number }[]): Biopolymer {
  return {
    ...bp,
    names: [...bp.names, ...hydrogens.map((h) => h.name)],
    residueOf: [...bp.residueOf, ...hydrogens.map((h) => bp.residueOf[h.on])],
    ...recordsOfAdded(bp, hydrogens.map((h) => h.on)),
  };
}

/** A biopolymer as it reads back from a copy or a saved workspace, for a molecule of `n` atoms; undefined where it does not read. */
export function readBiopolymer(raw: unknown, n: number): Biopolymer | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const r = raw as Partial<Record<keyof Biopolymer, unknown>>;
  const { names, residueOf, residues, structure, linksRead } = r;
  if (!Array.isArray(names) || !Array.isArray(residueOf) || !Array.isArray(residues) || !Array.isArray(structure)) return undefined;
  if (names.length !== n || residueOf.length !== n || structure.length !== residues.length) return undefined;
  if (!names.every((s) => typeof s === "string")) return undefined;
  if (!residueOf.every((i) => Number.isInteger(i) && i >= 0 && i < residues.length)) return undefined;
  const fine = (x: unknown): x is BioResidue => {
    const v = x as Partial<BioResidue>;
    return (
      typeof v?.name === "string" &&
      typeof v.chain === "string" &&
      Number.isInteger(v.seq) &&
      typeof v.iCode === "string" &&
      typeof v.standard === "boolean" &&
      (v.water === undefined || v.water === true) &&
      (v.tag === undefined || v.tag === true) &&
      (v.unseen === undefined || v.unseen === "before" || v.unseen === "after" || v.unseen === "both") &&
      (v.tip === undefined || v.tip === "first" || v.tip === "last" || v.tip === "both") &&
      (v.linked === undefined || v.linked === true) &&
      (v.ends === undefined || v.ends === true) &&
      (v.asAtoms === undefined || v.asAtoms === true)
    );
  };
  if (!residues.every(fine)) return undefined;
  if (!structure.every((s) => s === null || s === "helix" || s === "strand")) return undefined;
  const records = readRecords(r, n);
  if (!records) return undefined;
  if (linksRead !== undefined && linksRead !== true) return undefined;
  return {
    names: names as string[],
    residueOf: residueOf as number[],
    residues: (residues as BioResidue[]).map(({ name, chain, seq, iCode, standard, water, tag, unseen, tip, linked, ends, asAtoms }) => ({
      name,
      chain,
      seq,
      iCode,
      standard,
      ...(water ? { water } : {}),
      ...(tag ? { tag } : {}),
      ...(unseen ? { unseen } : {}),
      ...(tip ? { tip } : {}),
      ...(linked ? { linked } : {}),
      ...(ends ? { ends } : {}),
      ...(asAtoms ? { asAtoms } : {}),
    })),
    structure: structure as (Structure | null)[],
    ...records,
    ...(linksRead ? { linksRead } : {}),
  };
}

/**
 * A run of a chain drawn as one ribbon: protein or nucleic acid; its
 * residues in order, by their place in `residues`; each one's backbone
 * atom - its alpha carbon, or its phosphorus - and, for a protein, its
 * carbonyl oxygen (O), which says which way its peptide's plane faces.
 */
export type ChainRun = { kind: "protein" | "nucleic"; residues: number[]; trace: number[]; guide: (number | null)[] };

/** How far apart two residues' backbone atoms stand, at most, to be one run - a protein's alpha carbons are about 3.8 Å apart, a nucleic acid's phosphorus atoms about 6 to 7 - in ångströms; further, the chain is broken there. */
const RUN_GAP = { protein: 4.5, nucleic: 8.5 };

const runs = new WeakMap<Biopolymer, { xyz: readonly unknown[]; v: ChainRun[] }>();

/**
 * A biopolymer's chains as runs to draw (`ChainRun`), from where its atoms
 * stand (`atoms`, as the molecule's first frame has them): consecutive
 * residues of one chain whose backbone atoms are near enough, two or more
 * of them - a lone residue is drawn as its atoms.
 */
export function chainRuns(bp: Biopolymer, atoms: readonly { el: string; x: number; y: number; z: number }[]): ChainRun[] {
  const known = runs.get(bp);
  if (known && known.xyz === atoms) return known.v;
  const trace = new Map<number, { atom: number; kind: "protein" | "nucleic" }>();
  const guide = new Map<number, number>();
  atoms.forEach((a, i) => {
    const r = bp.residueOf[i];
    const kind = traceKind(bp.names[i], a.el);
    if (kind && !trace.has(r)) trace.set(r, { atom: i, kind });
    if (bp.names[i] === "O" && a.el === "O" && !guide.has(r)) guide.set(r, i);
  });
  const out: ChainRun[] = [];
  let run: ChainRun = { kind: "protein", residues: [], trace: [], guide: [] };
  const close = () => {
    if (run.residues.length >= 2) out.push(run);
    run = { kind: "protein", residues: [], trace: [], guide: [] };
  };
  for (let r = 0; r < bp.residues.length; r++) {
    const t = trace.get(r);
    if (!t) {
      close();
      continue;
    }
    if (run.residues.length) {
      const p = atoms[run.trace[run.trace.length - 1]];
      const q = atoms[t.atom];
      const near = Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) <= RUN_GAP[t.kind];
      if (run.kind !== t.kind || bp.residues[run.residues[0]].chain !== bp.residues[r].chain || !near) close();
    }
    if (!run.residues.length) run.kind = t.kind;
    run.residues.push(r);
    run.trace.push(t.atom);
    run.guide.push(t.kind === "protein" ? (guide.get(r) ?? null) : null);
  }
  close();
  runs.set(bp, { xyz: atoms, v: out });
  return out;
}

/** How near a residue's atom comes to a ligand's or an ion's, at most, for the residue to be drawn about it, in ångströms: a contact's reach. */
export const POCKET_REACH = 4.5;

/** A protein residue's backbone atoms by name - what its ribbon stands for even where its side chain is drawn about a ligand. */
const BACKBONE = new Set(["N", "C", "O", "OXT", "H", "H1", "H2", "H3"]);

type Placed = readonly { el: string; x: number; y: number; z: number }[];

const pockets = new WeakMap<Biopolymer, { xyz: Placed; v: { inRun: Uint8Array; near: Uint8Array; bound: boolean } }>();

/** Each residue in a run (`chainRuns`), and each of those within `POCKET_REACH` of something bound to the chains: a ligand, an ion - water is none; and whether there is any such. */
function runAndPocketResidues(bp: Biopolymer, atoms: Placed): { inRun: Uint8Array; near: Uint8Array; bound: boolean } {
  const known = pockets.get(bp);
  if (known && known.xyz === atoms) return known.v;
  const inRun = new Uint8Array(bp.residues.length);
  for (const run of chainRuns(bp, atoms)) for (const r of run.residues) inRun[r] = 1;
  // what is bound: atoms of residues in no run, water left out
  const bound = atoms.flatMap((a, i) => (!inRun[bp.residueOf[i]] && !isWater(bp.residues[bp.residueOf[i]]) ? [a] : []));
  const near = new Uint8Array(bp.residues.length);
  if (bound.length) {
    const reach2 = POCKET_REACH * POCKET_REACH;
    atoms.forEach((a, i) => {
      const r = bp.residueOf[i];
      if (!inRun[r] || near[r]) return;
      for (const b of bound) {
        const dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z;
        if (dx * dx + dy * dy + dz * dz <= reach2) {
          near[r] = 1;
          return;
        }
      }
    });
  }
  const v = { inRun, near, bound: near.includes(1) };
  pockets.set(bp, { xyz: atoms, v });
  return v;
}

/**
 * Which of an entry's chains' atoms are drawn: the side chains near what is
 * bound to them (`POCKET_REACH`), every atom, or none. What is bound - a
 * ligand, an ion - is drawn whichever; water, with every atom only.
 */
export type AtomsDrawn = "near" | "shown" | "hidden";

/**
 * What the chemist has chosen to see of an entry's chains in one of its
 * looks (docs/WORKSPACE.md, *Ribbons*): its ribbon, and its chains' atoms,
 * each said of the entry, and otherwise of a chain, by its letter; the
 * atoms of single residues, by their place in `residues`; and the colour a
 * chain's ribbon is given of its own (`#rrggbb`). What is not said is as the
 * look has it.
 */
export type ChainsDrawn = {
  ribbon?: boolean;
  atoms?: AtomsDrawn;
  chains?: { chain: string; ribbon?: boolean; atoms?: AtomsDrawn; colour?: string }[];
  residues?: { shown?: number[]; hidden?: number[] };
};

/**
 * What is drawn of an entry's chains: the runs whose ribbon is, the atoms
 * that are not (`left`: 1), and the residues whose ribbon goes through their
 * own backbone atom (`through`: 1), so that a side chain asked for stands on
 * it; null, where it goes smoothly past every one.
 */
export type ChainLayers = { runs: ChainRun[]; left: Uint8Array; through: Uint8Array | null };

/** What the entry, a chain and a residue are to be drawn as, each word looked up where it is said: the residue's, else its chain's, else the entry's, else the look's. */
function wordsOf(ribbons: boolean, said: ChainsDrawn | undefined) {
  const chains = new Map((said?.chains ?? []).map((c) => [c.chain, c]));
  const residues = new Map([...(said?.residues?.shown ?? []).map((r) => [r, true] as const), ...(said?.residues?.hidden ?? []).map((r) => [r, false] as const)]);
  const base: AtomsDrawn = said?.atoms ?? (ribbons ? "near" : "shown");
  return {
    base,
    ribbon: (chain: string) => chains.get(chain)?.ribbon ?? said?.ribbon ?? ribbons,
    /** Which atoms of a chain are drawn, but for the residues said of alone. */
    chain: (chain: string): AtomsDrawn => chains.get(chain)?.atoms ?? base,
    residue: (r: number) => residues.get(r),
  };
}

/**
 * What is drawn of an entry's chains in a look that draws them as ribbons
 * of itself, or as atoms (`ribbons`), and as the chemist has chosen
 * (`said`). The ribbon and the atoms are two layers, each drawn or not
 * whatever the other is: under a ribbon, a residue near what is bound, or
 * one asked for alone, is drawn from its alpha carbon outward, its ribbon
 * standing for the rest of its backbone; with no ribbon there, whole. A
 * nucleotide is drawn whole either way.
 */
export function chainLayers(bp: Biopolymer, atoms: Placed, ribbons: boolean, said?: ChainsDrawn): ChainLayers {
  const { inRun, near } = runAndPocketResidues(bp, atoms);
  const words = wordsOf(ribbons, said);
  const runs = chainRuns(bp, atoms).filter((run) => words.ribbon(bp.residues[run.residues[0]].chain));
  const banded = new Uint8Array(bp.residues.length);
  for (const run of runs) for (const r of run.residues) banded[r] = 1;
  const through = new Uint8Array(bp.residues.length);
  // (how much of each residue: 0 none, 1 from its alpha carbon outward, 2 that and a proline's own nitrogen, which its ring closes on, 3 all of it)
  const drawn = bp.residues.map((res, r) => {
    if (isWater(res)) return words.base === "shown" ? 3 : 0;
    if (!inRun[r]) return 3;
    const alone = words.residue(r);
    if (alone === false) return 0;
    const chain = words.chain(res.chain);
    if (chain === "shown") return 3;
    if (chain === "near" && near[r]) return banded[r] ? 1 : 3;
    if (!alone) return 0;
    if (!banded[r]) return 3;
    through[r] = 1;
    return res.name === "PRO" ? 2 : 1;
  });
  const left = new Uint8Array(atoms.length);
  for (let i = 0; i < atoms.length; i++) {
    const much = drawn[bp.residueOf[i]];
    const name = bp.names[i];
    if (much === 0 || (much < 3 && BACKBONE.has(name) && !(much === 2 && name === "N"))) left[i] = 1;
  }
  // (nothing left of it to see - a file's words no menu gives: its ribbon)
  if (said && !runs.length && left.every((l) => l === 1)) return { runs: chainRuns(bp, atoms), left, through: null };
  return { runs, left, through: through.includes(1) ? through : null };
}

/** The atoms not drawn as atoms in a look that draws ribbons, as it has them of itself (`chainLayers`). */
export const ribbonAtoms = (bp: Biopolymer, atoms: Placed): Uint8Array => chainLayers(bp, atoms, true).left;

/** A choice of what is seen of an entry's chains: of all of it, of some of its chains - their ribbons' colour too, null for none of their own - or of some of its residues' atoms. */
export type ChainsChange = { chains: readonly string[]; colour: string | null } | { ribbon: boolean } | { atoms: AtomsDrawn } | { chains: readonly string[]; ribbon: boolean } | { chains: readonly string[]; atoms: AtomsDrawn } | { residues: readonly number[]; atoms: boolean };

/**
 * What the chemist has chosen to see (`said`) after another choice. One
 * made of the entry takes the place of those made of its chains, and one
 * made of a chain, of those of its residues. One that would leave nothing
 * of the entry to see shows the other layer. What comes to the same as
 * having said nothing is not kept: undefined, all as the look has it.
 */
export function chainsChanged(bp: Biopolymer, atoms: Placed, ribbons: boolean, said: ChainsDrawn | undefined, change: ChainsChange): ChainsDrawn | undefined {
  const { inRun, near, bound } = runAndPocketResidues(bp, atoms);
  let ribbon = said?.ribbon;
  let base = said?.atoms;
  const chains = new Map((said?.chains ?? []).map((c) => [c.chain, { ...c }]));
  const nearIn = new Set(bp.residues.flatMap((res, r) => (near[r] ? [res.chain] : [])));
  const residues = new Map([...(said?.residues?.shown ?? []).map((r) => [r, true] as const), ...(said?.residues?.hidden ?? []).map((r) => [r, false] as const)]);
  const ribbonIs = (on: boolean) => {
    ribbon = on;
    for (const c of chains.values()) delete c.ribbon;
  };
  const atomsAre = (which: AtomsDrawn) => {
    // (with nothing bound, none near it: hidden as the look has them hidden)
    base = which === "hidden" && !bound && ribbons ? "near" : which;
    for (const c of chains.values()) delete c.atoms;
    residues.clear();
  };
  if ("chains" in change) {
    for (const chain of change.chains) {
      const c = chains.get(chain) ?? { chain };
      chains.set(chain, c);
      if ("colour" in change) {
        if (change.colour === null) delete c.colour;
        else c.colour = change.colour.toLowerCase();
      } else if ("ribbon" in change) c.ribbon = change.ribbon;
      else {
        c.atoms = change.atoms;
        for (const r of [...residues.keys()]) if (bp.residues[r]?.chain === chain) residues.delete(r);
      }
    }
  } else if ("residues" in change) {
    for (const r of change.residues) if (inRun[r]) residues.set(r, change.atoms);
  } else if ("ribbon" in change) ribbonIs(change.ribbon);
  else atomsAre(change.atoms);

  const written = (): ChainsDrawn | undefined => {
    const out: ChainsDrawn = {};
    if (ribbon !== undefined && ribbon !== ribbons) out.ribbon = ribbon;
    if (base !== undefined && base !== (ribbons ? "near" : "shown")) out.atoms = base;
    const words = wordsOf(ribbons, out);
    const kept = [...chains.values()].flatMap((c) => {
      const own = c.ribbon !== undefined && c.ribbon !== words.ribbon(c.chain) ? { ribbon: c.ribbon } : {};
      // (of a chain near nothing bound, those near it are none)
      const same = c.atoms === words.base || (!nearIn.has(c.chain) && c.atoms !== "shown" && words.base !== "shown");
      const its = c.atoms !== undefined && !same ? { atoms: c.atoms } : {};
      const ink = c.colour !== undefined ? { colour: c.colour } : {};
      return "ribbon" in own || "atoms" in its || "colour" in ink ? [{ chain: c.chain, ...own, ...its, ...ink }] : [];
    });
    if (kept.length) out.chains = kept;
    const now = wordsOf(ribbons, out);
    const alone = (want: boolean) =>
      [...residues]
        .filter(([r, on]) => {
          const chain = now.chain(bp.residues[r].chain);
          return on === want && on !== (chain === "shown" || (chain === "near" && near[r] === 1));
        })
        .map(([r]) => r)
        .sort((a, b) => a - b);
    const [shown, hidden] = [alone(true), alone(false)];
    if (shown.length || hidden.length) out.residues = { ...(shown.length ? { shown } : {}), ...(hidden.length ? { hidden } : {}) };
    return Object.keys(out).length ? out : undefined;
  };
  const next = written();
  // (nothing left to see: the other layer)
  const runs = chainRuns(bp, atoms);
  const words = wordsOf(ribbons, next);
  const seen = runs.some((run) => words.ribbon(bp.residues[run.residues[0]].chain)) || chainLayers(bp, atoms, ribbons, { ...next, ribbon: false, chains: next?.chains?.map((c) => ({ ...c, ribbon: false })) }).left.includes(0);
  if (seen) return next;
  if ("ribbon" in change) atomsAre("shown");
  else ribbonIs(true);
  return written();
}

/** Whether a layer is drawn: all of it, none of it, or some. */
export type LayerShown = "shown" | "hidden" | "some";

const layerOf = (on: number, of: number): LayerShown => (on === 0 ? "hidden" : on === of ? "shown" : "some");

/**
 * What is seen of an entry's chains, as its menus say it: its ribbon and
 * which of its atoms - null, where some are otherwise than the rest; and
 * whether any is near something bound (`bound`): where none is, those near
 * it are hidden ones.
 */
export function chainsShown(bp: Biopolymer, atoms: Placed, ribbons: boolean, said?: ChainsDrawn): { ribbon: LayerShown; atoms: AtomsDrawn | null; bound: boolean } {
  const runs = chainRuns(bp, atoms);
  const { bound } = runAndPocketResidues(bp, atoms);
  const words = wordsOf(ribbons, said);
  const own = said?.residues || said?.chains?.some((c) => c.atoms !== undefined);
  return { ribbon: layerOf(runs.filter((run) => words.ribbon(bp.residues[run.residues[0]].chain)).length, runs.length), atoms: own ? null : words.base === "near" && !bound ? "hidden" : words.base, bound };
}

/** The same of some of an entry's chains; and of some of its residues, whether their atoms are. */
export function chainPartsShown(
  bp: Biopolymer,
  atoms: Placed,
  ribbons: boolean,
  said: ChainsDrawn | undefined,
  chains: readonly string[],
  residues: readonly number[],
): { ribbon: LayerShown; atoms: AtomsDrawn | null; bound: boolean; residues: LayerShown } {
  const { near } = runAndPocketResidues(bp, atoms);
  const words = wordsOf(ribbons, said);
  const drawn = (r: number): boolean => {
    const chain = words.chain(bp.residues[r].chain);
    return words.residue(r) ?? (chain === "shown" || (chain === "near" && near[r] === 1));
  };
  const theirs = chainRuns(bp, atoms).filter((run) => chains.includes(bp.residues[run.residues[0]].chain)).flatMap((run) => run.residues);
  const whole = theirs.filter((r) => words.residue(r) !== false && words.chain(bp.residues[r].chain) === "shown").length;
  const asBound = theirs.every((r) => words.residue(r) === undefined && words.chain(bp.residues[r].chain) === "near");
  return {
    ribbon: layerOf(chains.filter((c) => words.ribbon(c)).length, chains.length),
    atoms: !theirs.some(drawn) ? "hidden" : whole === theirs.length ? "shown" : asBound ? "near" : null,
    bound: theirs.some((r) => near[r] === 1),
    residues: layerOf(residues.filter(drawn).length, residues.length),
  };
}

/** The residues of runs that some of an entry's atoms are of, in order, and the chains those are of: what its ribbon's and its atoms' rows on their menu are of. */
export function residuesAmong(bp: Biopolymer, atoms: Placed, of: readonly number[]): { residues: number[]; chains: string[] } {
  const { inRun } = runAndPocketResidues(bp, atoms);
  const residues = [...new Set(of.map((i) => bp.residueOf[i]).filter((r) => r !== undefined && inRun[r] === 1))].sort((a, b) => a - b);
  return { residues, chains: [...new Set(residues.map((r) => bp.residues[r].chain))] };
}

/** What the chemist has chosen to see of an entry's chains, as it reads back from a copy or a saved workspace; undefined where it says nothing, or does not read. */
export function readChainsDrawn(raw: unknown, bp: Biopolymer): ChainsDrawn | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const { ribbon, atoms, chains, residues } = raw as Partial<Record<keyof ChainsDrawn, unknown>>;
  const flag = (x: unknown) => x === undefined || typeof x === "boolean";
  const which = (x: unknown) => x === undefined || x === "near" || x === "shown" || x === "hidden";
  if (!flag(ribbon) || !which(atoms)) return undefined;
  const letters = new Set(bp.residues.map((r) => r.chain));
  const chainFine = (x: unknown): x is NonNullable<ChainsDrawn["chains"]>[number] => {
    const c = x as Partial<Record<"chain" | "ribbon" | "atoms" | "colour", unknown>> | null;
    return typeof c === "object" && c !== null && typeof c.chain === "string" && letters.has(c.chain) && flag(c.ribbon) && which(c.atoms) && (c.colour === undefined || (typeof c.colour === "string" && /^#[0-9a-f]{6}$/i.test(c.colour)));
  };
  if (chains !== undefined && !(Array.isArray(chains) && chains.every(chainFine))) return undefined;
  const list = (x: unknown): x is number[] | undefined => x === undefined || (Array.isArray(x) && x.every((r) => Number.isInteger(r) && r >= 0 && r < bp.residues.length));
  const r = residues as { shown?: unknown; hidden?: unknown } | undefined;
  if (r !== undefined && (typeof r !== "object" || r === null || !list(r.shown) || !list(r.hidden))) return undefined;
  const out: ChainsDrawn = {
    ...(ribbon !== undefined ? { ribbon: ribbon as boolean } : {}),
    ...(atoms !== undefined ? { atoms: atoms as AtomsDrawn } : {}),
    ...(chains?.length
      ? { chains: (chains as NonNullable<ChainsDrawn["chains"]>).map((c) => ({ chain: c.chain, ...(c.ribbon !== undefined ? { ribbon: c.ribbon } : {}), ...(c.atoms !== undefined ? { atoms: c.atoms } : {}), ...(c.colour !== undefined ? { colour: c.colour.toLowerCase() } : {}) })) }
      : {}),
    ...((r?.shown as number[] | undefined)?.length || (r?.hidden as number[] | undefined)?.length
      ? { residues: { ...((r!.shown as number[] | undefined)?.length ? { shown: [...(r!.shown as number[])] } : {}), ...((r!.hidden as number[] | undefined)?.length ? { hidden: [...(r!.hidden as number[])] } : {}) } }
      : {}),
  };
  return Object.keys(out).length ? out : undefined;
}
