/**
 * The residues a protein's and a nucleic acid's chains are made of, as
 * Meno knows them of its own (docs/WORKSPACE.md, *A protein's hydrogens*):
 * the twenty amino acids of the genetic code and selenomethionine, and the
 * nucleotides of RNA and DNA, with the small groups that close a protein's
 * chain - each one's atoms by the names a PDB entry gives them, the bonds
 * between them with their orders, and the charges it always has. How many
 * hydrogens an atom carries is not in the table: it follows from its valence
 * (./chainHydrogens). What is written here is how the residue is drawn
 * neutral; the forms the chemist chooses among change some orders and
 * charges of it.
 */

/** A bond of a residue, by its atoms' names. */
export type ResidueBond = { a: string; b: string; order: 1 | 2 };
/** The atoms by which a residue is bonded to the one before it in its chain, and to the one after. */
export type ResidueLinks = { before?: string; after?: string };
/**
 * A residue's atoms, each with its element; its bonds; the charge an atom of
 * it always has; its links in its chain; and, for a cap - a group that
 * closes a protein's chain - its hydrogens' names, by the atom they are on.
 */
export type ResidueKind = { type: "protein" | "nucleic" | "cap"; atoms: Map<string, string>; bonds: ResidueBond[]; charges: Record<string, number>; links: ResidueLinks; hydrogens?: Record<string, string[]> };

/** "CA-CB CG=OD1" as bonds: a dash a single one, an equals sign a double. */
const bondsOf = (text: string): ResidueBond[] =>
  text
    .split(" ")
    .filter(Boolean)
    .map((t) => {
      const [, a, order, b] = /^([^-=]+)([-=])([^-=]+)$/.exec(t)!;
      return { a, b, order: order === "=" ? 2 : 1 };
    });

/** An atom's element, by its name: each here is of a one-letter element but selenium. */
const elementOf = (name: string) => (name === "SE" ? "Se" : name.charAt(0));

function kindOf(type: ResidueKind["type"], text: string, charges: Record<string, number> = {}): ResidueKind {
  const bonds = bondsOf(text);
  const atoms = new Map<string, string>();
  for (const { a, b } of bonds) for (const n of [a, b]) atoms.set(n, elementOf(n));
  return { type, atoms, bonds, charges, links: type === "nucleic" ? { before: "P", after: "O3'" } : { before: "N", after: "C" } };
}

/** A cap by its bonds, the one atom it is linked by, and its hydrogens' names. */
const cap = (text: string, links: ResidueLinks, hydrogens: Record<string, string[]>): ResidueKind => {
  const kind = kindOf("cap", text);
  for (const n of Object.keys(hydrogens)) kind.atoms.set(n, elementOf(n));
  return { ...kind, links, hydrogens };
};

/** An amino acid by its side chain's bonds: each written from the backbone outward, so that an atom's first neighbour is the one nearer the backbone. */
const amino = (side: string) => kindOf("protein", `N-CA CA-C C=O ${side}`);

/** The benzene ring of phenylalanine and tyrosine. */
const PHENYL = "CB-CG CG=CD1 CG-CD2 CD1-CE1 CD2=CE2 CE1=CZ CE2-CZ";

/** A nucleotide's phosphate and sugar, up to its base: each CH2's inner neighbour first. */
const SUGAR = "P=OP1 P-OP2 P-O5' C4'-C5' C5'-O5' C4'-O4' C4'-C3' C3'-O3' C3'-C2' C2'-C1' C1'-O4'";
// (each amino group's ring neighbour of the lower number first: its H61, H41 or H21 is the one beside it - ./chainHydrogens)
const PURINE = "C1'-N9 N9-C8 C8=N7 N7-C5 C5=C4 C4-N9 C4-N3 C2-N1 N3=C2";
const ADENINE = `${PURINE} N1=C6 C6-C5 C6-N6`;
const HYPOXANTHINE = `${PURINE} N1-C6 C6=O6 C6-C5`;
const GUANINE = `${HYPOXANTHINE} C2-N2`;
const CYTOSINE = "C1'-N1 N1-C2 C2=O2 C2-N3 N3=C4 C4-C5 C4-N4 C5=C6 C6-N1";
const URACIL = "C1'-N1 N1-C2 C2=O2 C2-N3 N3-C4 C4=O4 C4-C5 C5=C6 C6-N1";
const THYMINE = `${URACIL} C5-C7`;

const PHOSPHATE = { OP2: -1 };
const rna = (base: string) => kindOf("nucleic", `${SUGAR} C2'-O2' ${base}`, PHOSPHATE);
const dna = (base: string) => kindOf("nucleic", `${SUGAR} ${base}`, PHOSPHATE);

/** Each residue by its name in a PDB entry. */
export const RESIDUES: ReadonlyMap<string, ResidueKind> = new Map(
  Object.entries({
    ALA: amino("CA-CB"),
    ARG: amino("CA-CB CB-CG CG-CD CD-NE NE-CZ CZ-NH1 CZ-NH2"),
    ASN: amino("CA-CB CB-CG CG=OD1 CG-ND2"),
    ASP: amino("CA-CB CB-CG CG=OD1 CG-OD2"),
    CYS: amino("CA-CB CB-SG"),
    GLN: amino("CA-CB CB-CG CG-CD CD=OE1 CD-NE2"),
    GLU: amino("CA-CB CB-CG CG-CD CD=OE1 CD-OE2"),
    GLY: amino(""),
    HIS: amino("CA-CB CB-CG CG-ND1 CG=CD2 ND1-CE1 CE1-NE2 NE2-CD2"),
    ILE: amino("CA-CB CB-CG1 CB-CG2 CG1-CD1"),
    LEU: amino("CA-CB CB-CG CG-CD1 CG-CD2"),
    LYS: amino("CA-CB CB-CG CG-CD CD-CE CE-NZ"),
    MET: amino("CA-CB CB-CG CG-SD SD-CE"),
    MSE: amino("CA-CB CB-CG CG-SE SE-CE"),
    PHE: amino(`CA-CB ${PHENYL}`),
    PRO: amino("CA-CB CB-CG CG-CD CD-N"),
    SER: amino("CA-CB CB-OG"),
    THR: amino("CA-CB CB-OG1 CB-CG2"),
    TRP: amino("CA-CB CB-CG CG=CD1 CG-CD2 CD1-NE1 NE1-CE2 CD2=CE2 CD2-CE3 CE3=CZ3 CZ3-CH2 CH2=CZ2 CZ2-CE2"),
    TYR: amino(`CA-CB ${PHENYL} CZ-OH`),
    VAL: amino("CA-CB CB-CG1 CB-CG2"),
    // (an acetyl or a formyl on a chain's first nitrogen; an amide's NH2, or its N-methyl, on a last carbonyl)
    ACE: cap("C=O C-CH3", { after: "C" }, { CH3: ["H1", "H2", "H3"] }),
    FOR: cap("C=O", { after: "C" }, { C: ["H1"] }),
    NH2: cap("", { before: "N" }, { N: ["HN1", "HN2"] }),
    NME: cap("N-C", { before: "N" }, { N: ["HN2"], C: ["H1", "H2", "H3"] }),
    A: rna(ADENINE),
    C: rna(CYTOSINE),
    G: rna(GUANINE),
    I: rna(HYPOXANTHINE),
    U: rna(URACIL),
    DA: dna(ADENINE),
    DC: dna(CYTOSINE),
    DG: dna(GUANINE),
    DI: dna(HYPOXANTHINE),
    DT: dna(THYMINE),
    DU: dna(URACIL),
  }),
);

/**
 * A residue's name as the dictionary has it: its own - but of four letters
 * that begin with a standard residue's, that residue's: a form of it, as
 * dynamics programs name a histidine by where its hydrogens are (HISD, HISE)
 * or a lysine that has all of its own (LYSH). Its atoms still say whether it
 * is one (./residueBonds `isKind`).
 */
export const standardName = (name: string): string => (name.length === 4 && !RESIDUES.has(name) && RESIDUES.has(name.slice(0, 3)) ? name.slice(0, 3) : name);
/** The kind a residue's name says it is of; none, a residue the table has not. */
export const residueKind = (name: string): ResidueKind | undefined => RESIDUES.get(standardName(name));

/** Names older entries and other programs' files give some atoms, by what the entries give them now: a phosphate's O1P, a sugar's O5*, thymine's C5M, isoleucine's CD, an N-methyl cap's CH3. */
export function currentName(residue: string, name: string): string {
  const n = name.replace(/\*/g, "'");
  const phosphate = /^O([123])P$/.exec(n);
  if (phosphate) return `OP${phosphate[1]}`;
  if (residue === "DT" && n === "C5M") return "C7";
  if (standardName(residue) === "ILE" && n === "CD") return "CD1";
  if (residue === "NME" && n === "CH3") return "C";
  return n;
}

/**
 * The names of an atom's hydrogens, as a PDB entry's are: an H and the
 * atom's name without its element, numbered where there are more than one -
 * a CH2's 2 and 3, after the carbon beyond it, any other's from 1 - but a
 * sugar's, whose second is marked by one more prime (H5' and H5''), and its
 * hydroxyls', which keep the O (HO3').
 */
export function hydrogenNames(kind: ResidueKind, name: string, n: number): string[] {
  if (kind.hydrogens) return kind.hydrogens[name].slice(0, n);
  const el = kind.atoms.get(name) ?? elementOf(name);
  const rest = name.slice(el.length);
  if (name === "N") return n === 1 ? ["H"] : kind.bonds.some((b) => b.a === "CD" && b.b === "N") ? ["H2", "H3"] : ["H1", "H2", "H3"].slice(0, n);
  // (an amino group's or an amide's stay numbered where one of them is not there: arginine's NH1, drawn as an imine, has HH11)
  const tip = el === "N" && kind.bonds.filter((b) => b.a === name || b.b === name).length === 1;
  if (n === 1 && tip) return [`H${rest}1`];
  if (kind.type === "nucleic") {
    if (el === "O") return [`H${name}`];
    if (rest.endsWith("'")) return n === 1 ? [`H${rest}`] : [`H${rest}`, `H${rest}'`];
    return n === 1 ? [`H${rest}`] : [1, 2, 3].slice(0, n).map((k) => `H${rest}${k}`);
  }
  if (n === 1) return [`H${rest}`];
  return (el === "C" && n === 2 ? [2, 3] : [1, 2, 3].slice(0, n)).map((k) => `H${rest}${k}`);
}
