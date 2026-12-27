/**
 * A peptide written as a line of symbols - H-Ala-Gly-OH, Boc-Ser(tBu)-D-Phe-OMe, cyclo(Ala-Gly) - read as the compound it names
 * (docs/EDITOR-2D.md, *A line of residues*): from the N end to the C end, each residue's N on the C=O of the one before it.
 *
 *   line = [end -] residue (- residue)* [- end], or cyclo( residue (- residue)* )
 *   residue = [D- | L-] [Me] symbol [( group )]
 *   salt = line . [count] acid, or [count] acid . line (./peptideSalt)
 *
 * An end not written is H at the N and OH at the C=O. A group is any with one bond that ./abbreviations knows; on a side chain it
 * stands in place of an H (Ser(tBu), Lys(Boc)) or, on an acid, of its OH (Asp(OtBu)) - or is a line itself, on an acid by its N
 * (Glu(Cys-Gly-OH)), on an N, O or S by its C=O (Lys(H-Gly)). The symbols are those of ./residueTable. What is not known is never
 * guessed at nor left out: the whole line is refused, and why is said of the symbol that is not.
 */
import { abbreviationOf, ENDS } from "./abbreviations";
import { kekuleOrders } from "./kekulize";
import { AMINO_ACID_LETTERS, residueAtoms, residueRead, residueSpelt, residueUnstated } from "./residueTable";
import { acidBeside, saltOf } from "./peptideSalt";
import { readSmiles, smilesWritten, type SmilesAtomOut, type SmilesBond } from "./smiles";
import { movedAtom, movedBond } from "./structureBonds";

/** A line read: as it is written with both its ends, how many residues it has in all, whether a ring, and the compound's SMILES; or why it is not read. */
export type PeptideRead = { line: string; residues: number; ring?: true; smiles: string } | { problem: string };

/** What a line cannot be, said. */
class NotRead extends Error {}
const no = (why: string): never => {
  throw new NotRead(why);
};

/** One place of a line, between two hyphens: as it is typed, its hand, and what stands before and in its brackets. */
type Part = { text: string; hand: string; name: string; group?: string };
type Graph = { atoms: SmilesAtomOut[]; bonds: SmilesBond[] };
/** A label given its case, as the place it is typed in does. */
type Cased = (label: string) => string;

/** The hyphens a page is printed with, as text copied out of a PDF has them - the hyphen, the one no line breaks at, the figure and the en dash, the minus -, each read as the one a keyboard types. */
export const hyphened = (text: string): string => text.replace(/[\u2010-\u2013\u2212]/g, "-");

/**
 * `text` as a line of residues; null where it is none: no residue among its parts, or a residue's symbol alone, which ./residueTable
 * reads. A line still being typed, its last hyphen with nothing after it, is read without that hyphen. With an acid written beside it, it
 * is their salt (./peptideSalt). `cased`: what gives a group typed in small letters its case.
 */
export function peptideRead(text: string, cased: Cased = (l) => l): PeptideRead | null {
  const typed = hyphened(text.trim());
  const acid = acidBeside(typed);
  const own = acid && lineRead(acid.line, cased);
  const read = own ?? lineRead(typed, cased);
  if (!read || "problem" in read) return read;
  const salt = own ? saltOf(read.graph, read.line, acid!) : null;
  if (salt && "problem" in salt) return salt;
  const { atoms, bonds } = (salt ?? read).graph;
  const smiles = smilesWritten(atoms, bonds).text;
  return { line: (salt ?? read).line, residues: read.residues, ...(read.ring ? { ring: true as const } : {}), smiles: salt ? `${smiles}.${salt.beside}` : smiles };
}

/** A line with no acid beside it, as its atoms and bonds (`peptideRead`). */
function lineRead(text: string, cased: Cased): { graph: Graph; line: string; residues: number; ring: boolean } | { problem: string } | null {
  const typed = text.replace(/(?<=.)-$/, "");
  const ring = /^cyclo\(-?(.*?)-?\)$/i.exec(typed);
  const parts = partsOf(ring ? ring[1] : typed);
  // (a word with a residue's letters in small ones - pro-drug - is no line got wrong)
  if (!parts?.some((p) => symbolOf(p.name) || unstatedOf(p.name))) return null;
  const alone = !ring && parts.length === 1 && parts[0].group == null ? symbolOf(parts[0].name) : null;
  if (alone && residueAtoms(parts[0].hand + alone)) return null;
  const sure = ring || parts.some((p) => residueRead(p.name) || unstatedOf(p.name));
  try {
    const { graph, line, residues } = built(parts, ring ? "ring" : "whole", cased);
    return { graph, line: ring ? `cyclo(${line})` : line, residues, ring: !!ring };
  } catch (e) {
    if (!(e instanceof NotRead)) throw e;
    return sure ? { problem: e.message } : null;
  }
}

/** Two or more capitals, each an amino acid's one letter, as the line they write - GGGG, H-Gly-Gly-Gly-Gly-OH; null for any other text. Such a text may well be something else, which comes first. */
export function peptideOfLetters(text: string): PeptideRead | null {
  const symbols = [...text.trim()].map((c) => AMINO_ACID_LETTERS[c]);
  return symbols.length > 1 && symbols.every(Boolean) ? peptideRead(symbols.join("-")) : null;
}

/** A line cut at its hyphens, not those in brackets nor those of a part itself (D-Ala, 1-Nal); null where a bracket or a part is not whole. */
function partsOf(text: string): Part[] | null {
  const pieces = [""];
  let depth = 0;
  for (const c of text) {
    if (c === "(") depth++;
    if (c === ")" && --depth < 0) return null;
    if (c === "-" && !depth) pieces.push("");
    else pieces[pieces.length - 1] += c;
  }
  if (depth || pieces.some((p) => !p)) return null;
  const parts: Part[] = [];
  for (let i = 0; i < pieces.length; i++) {
    const hand = /^[DL]$/.test(pieces[i]) && i + 1 < pieces.length ? `${pieces[i++]}-` : "";
    const whole = /^[12]$/.test(pieces[i]) && /^nal/i.test(pieces[i + 1] ?? "") ? `${pieces[i++]}-${pieces[i]}` : pieces[i];
    const m = /^([^()]+)\((.*)\)$/.exec(whole);
    parts.push({ text: hand + whole, hand, name: m ? m[1] : whole, ...(m ? { group: m[2] } : {}) });
  }
  return parts;
}

/** The amino acid a part names, in its very letters or in small ones: Ala, ala, MeAla. */
function symbolOf(name: string): string | null {
  const symbol = residueRead(name) ? name : residueSpelt(name);
  return symbol && residueAtoms(symbol) ? symbol : null;
}

/** Why a symbol of a residue says no one compound. */
function unstatedOf(name: string): string | null {
  if (name === "Xaa") return "Xaa is any residue: it has no formula";
  const two = residueUnstated(name);
  return two && `${name} may be ${two[0]} or ${two[1]}: write the one meant`;
}

/**
 * The atoms and bonds of a line: a compound of its own, a ring, or - in brackets - a group, its "*" on the first residue's N
 * (`"by N"`) or on the last one's C=O (`"by C=O"`), that end not written.
 */
function built(parts: readonly Part[], as: "whole" | "ring" | "by N" | "by C=O", cased: Cased): { graph: Graph; line: string; residues: number } {
  const symbols = parts.map((p) => symbolOf(p.name));
  const known = (i: number) => symbols[i] != null || unstatedOf(parts[i].name) != null;
  const first = parts.findIndex((_, i) => known(i));
  let last = parts.length - 1;
  while (!known(last)) last--;
  const written = (from: number, to: number) => parts.slice(from, to).map((p) => p.text).join("-");
  const nEnd = written(0, first), cEnd = written(last + 1, parts.length);
  if (as === "ring" && (nEnd || cEnd)) no(`${nEnd || cEnd} is no residue, and a ring has no ends`);
  if (as === "ring" && last === first) no("A ring takes two residues or more");
  if (as === "by N" && nEnd) no(`${nEnd} stands where the line is bonded, by its N`);
  if (as === "by C=O" && cEnd) no(`${cEnd} stands where the line is bonded, by its C=O`);

  const graph: Graph = { atoms: [], bonds: [] };
  const { atoms, bonds } = graph;
  const gone = new Set<number>();
  /** `g` put in, its "*", if it has one, the atom `on` already there: the place of each of its atoms. */
  const put = (g: Graph, on?: number): ((i: number) => number) => {
    const star = on == null ? -1 : g.atoms.findIndex((a) => a.el === "*");
    const from = atoms.length;
    const to = (i: number) => (i === star ? on! : from + i - (star >= 0 && i > star ? 1 : 0));
    g.atoms.forEach((a, i) => i !== star && atoms.push(movedAtom(a, to)));
    bonds.push(...g.bonds.map((b) => ({ ...movedBond(b, to), order: b.order })));
    return to;
  };
  const loses = (at: number, why: string) => {
    if (!atoms[at].hs) no(why);
    atoms[at] = { ...atoms[at], hs: atoms[at].hs - 1 };
  };
  const star: Graph = { atoms: [{ el: "*", hs: 0 }, { el: "*", hs: 0 }], bonds: [{ a1: 0, a2: 1, order: 1 }] };
  const names: string[] = [];
  let residues = 0;
  /** The last residue's C=O and the OH on it. */
  let end = { c: -1, oh: -1 };
  let start = -1;
  for (let i = first; i <= last; i++) {
    const part = parts[i];
    const symbol = symbols[i] ?? no(unstatedOf(part.name) ?? `${part.text} is neither a residue nor a group Meno knows`);
    const free = residueAtoms(part.hand + symbol) ?? no(residueRead(symbol)!.residue.hand ? `${part.hand}${symbol} is not read` : `${symbol} takes no D- or L-`);
    const to = put(free);
    const [n, oh] = [to(free.place(1)), to(free.place(2))];
    const noH = `${symbol} has no H on its N to be bonded by`;
    if (i > first) {
      loses(n, noH);
      bonds.push({ a1: end.c, a2: n, order: 1 });
      gone.add(end.oh);
    } else {
      start = n;
      if (nEnd && nEnd.toUpperCase() !== "H") {
        const group = groupOf(nEnd, "in place of H", "at the N end", cased);
        loses(n, noH);
        put(group.graph, n);
        names.push(group.label);
      } else if (as === "whole" || as === "by C=O") names.push("H");
      if (as === "by N") {
        loses(n, noH);
        put(star, n);
      }
    }
    let own = part.hand + symbol;
    if (part.group != null) {
      const acid = free.place(5) >= 0;
      if (!acid && free.place(4) < 0) no(`${symbol} has no place for a group in brackets`);
      const group = groupOf(part.group, acid ? "in place of OH" : "in place of H", `on ${symbol}`, cased);
      const at = to(free.place(acid ? 5 : 4));
      if (acid) {
        gone.add(at);
        put(group.graph, carbonOf(bonds, at));
      } else {
        loses(at, `${symbol} has no H for ${part.group}`);
        put(group.graph, at);
      }
      residues += group.residues;
      own += `(${group.label})`;
    }
    names.push(own);
    residues++;
    end = { c: carbonOf(bonds, oh), oh };
  }
  if (as === "ring") {
    loses(start, `${symbols[first]} has no H on its N to be bonded by`);
    bonds.push({ a1: end.c, a2: start, order: 1 });
    gone.add(end.oh);
  } else if (as === "by C=O") {
    put(star, end.c);
    gone.add(end.oh);
  } else if (cEnd && cEnd.toUpperCase() !== "OH") {
    const group = groupOf(cEnd, "in place of OH", "at the C end", cased);
    put(group.graph, end.c);
    gone.add(end.oh);
    names.push(group.label);
  } else names.push("OH");
  return { graph: without(graph, gone), line: names.join("-"), residues };
}

const carbonOf = (bonds: readonly SmilesBond[], oh: number): number => {
  const b = bonds.find((x) => x.a1 === oh || x.a2 === oh)!;
  return b.a1 === oh ? b.a2 : b.a1;
};

/** A graph without some of its atoms, no centre's among them (an acid's OH), and their bonds. */
function without({ atoms, bonds }: Graph, gone: ReadonlySet<number>): Graph {
  let next = 0;
  const to = atoms.map((_, i) => (gone.has(i) ? -1 : next++));
  return {
    atoms: atoms.filter((_, i) => !gone.has(i)).map((a) => movedAtom(a, (i) => to[i])),
    bonds: bonds.filter((b) => !gone.has(b.a1) && !gone.has(b.a2)).map((b) => movedBond(b, (i) => to[i])),
  };
}

/**
 * A group at an end or in brackets, its "*" the residue's atom. In place of an acid's OH it is bonded by an O, an N or an S, as an ester or
 * an amide is; in place of an H by none of those (H2N at an N end, an O on an O), but a nitro's or a nitroso's N and an S (StBu on Cys).
 */
function groupOf(text: string, place: "in place of H" | "in place of OH", where: string, cased: Cased): { graph: Graph; label: string; residues: number } {
  const parts = partsOf(text.replace(place === "in place of OH" ? /^-(?=.)/ : /(?<=.)-$/, ""));
  if (parts?.some((p) => residueRead(p.name) || unstatedOf(p.name))) {
    const { graph, line, residues } = built(parts, place === "in place of OH" ? "by N" : "by C=O", cased);
    return { graph, label: line, residues };
  }
  const known = (label: string) => ENDS.get(label) ?? abbreviationOf(label);
  const label = known(text) ? text : cased(text);
  const is = known(label);
  if (!is?.smiles || is.kind || is.carrying) return no(`${text} is neither a residue nor a group Meno knows`);
  const read = readSmiles(is.smiles);
  const orders = kekuleOrders(read.atoms, read.bonds);
  const star = read.atoms.findIndex((a) => a.el === "*");
  const joins = read.bonds.findIndex((b) => b.a1 === star || b.a2 === star);
  const at = read.bonds[joins].a1 === star ? read.bonds[joins].a2 : read.bonds[joins].a1;
  const { el, charge } = read.atoms[at];
  const oxidized = el === "N" && (charge || read.bonds.some((b, i) => orders[i] === 2 && (b.a1 === at || b.a2 === at)));
  const fits = place === "in place of OH" ? ["O", "N", "S"].includes(el) && !charge : oxidized || !["O", "N", "F", "Cl", "Br", "I"].includes(el);
  if (!fits || orders[joins] !== 1) no(`${label} is no group ${where}`);
  const atoms = read.atoms.map((a, i): SmilesAtomOut => ({ el: a.el, hs: read.hydrogens[i], ...(a.charge ? { charge: a.charge } : {}), ...(a.isotope ? { isotope: a.isotope } : {}), ...(a.tetra ? { tetra: a.tetra } : {}) }));
  return { graph: { atoms, bonds: read.bonds.map((b, i) => ({ ...b, order: orders[i] })) }, label, residues: 0 };
}
