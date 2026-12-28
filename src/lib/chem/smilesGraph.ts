/**
 * A SMILES's marks put together as atoms and bonds, the second of the reader's three steps (./smiles `readSmiles`): one walk with an
 * explicit stack of branches and a table of open rings, so that nesting has no depth to run out of. Every rule of OpenSMILES's
 * *Formal Grammar*, *Branches*, *Rings* and *Disconnected Structures* that two marks together break is a named check here, said in
 * words with its place (./smilesError). The neighbours of each atom are kept in the order a stereo mark reads them (*Tetrahedral
 * Centers*): the atom before it, its own H, its ring closures as their digits come, then the atoms after it. Nothing here is any
 * program's.
 */
import type { SmilesAtom, SmilesBond } from "./smiles";
import { SmilesError, character, type Place } from "./smilesError";
import type { BondSymbol, TextMark, WrittenMark } from "./smilesText";

const BOND_ORDER: Record<BondSymbol, number> = { "-": 1, "=": 2, "#": 3, $: 3, ":": 4, "/": 1, "\\": 1, "->": 1, "<-": 1 };
/** What a written symbol makes of a bond: its order, and a `$`'s that it is a quadruple bond (./perception/graph `isQuadruple`). */
const bondAs = (symbol: BondSymbol): Pick<SmilesBond, "order" | "quadruple"> => ({ order: BOND_ORDER[symbol], ...(symbol === "$" ? { quadruple: true as const } : {}) });
/** A lent bond's two symbols: `->` lent by the atom before it to the atom after, `<-` by the atom after it to the atom before. */
const LENT: Partial<Record<BondSymbol, "on" | "back">> = { "->": "on", "<-": "back" };

/** A directional bond (/ or \) as written: from the atom before it to the atom after; where its mark is in the text. */
export type Directed = { from: number; to: number; up: boolean; at: number };

/** The atoms and bonds as written, each with its place, and what the stereo marks are read from. */
export type Graph = {
  atoms: SmilesAtom[];
  bonds: SmilesBond[];
  atomPlaces: Place[];
  bondPlaces: Place[];
  /** Each atom as written: "C", "c", "[C@@H]". */
  written: string[];
  /** Whether each was written in brackets. */
  bracket: boolean[];
  /** Each atom's neighbours in a stereo mark's order; -1 its own H. */
  around: number[][];
  /** The atoms written first, with no atom before them; those that carry a ring-closure digit. */
  first: Set<number>;
  closes: Set<number>;
  /** The bonds written with no symbol between two aromatic atoms, aromatic for now (one in no ring is single: ./smilesMeaning). */
  unwritten: Set<number>;
  directed: Directed[];
  /** Each atom's stereo mark, as written. */
  marks: Map<number, WrittenMark>;
};

type Branch = { atom: number; at: number; atoms: number };
type OpenRing = { atom: number; bond: (TextMark & { kind: "bond" }) | null; slot: number; at: number; length: number; label: string };

/**
 * The atoms and bonds `marks` write; throws the first fault in the text - one of how the marks are put together, or else `fault`, the
 * one the text's own walk stopped at (./smilesText), which lies after every mark it gave.
 */
/**
 * Whether an unwritten bond between two atoms is aromatic: both written aromatic, in lowercase, or one of them and a `*`, which may be
 * part of an aromatic ring (OpenSMILES, *The Wildcard Atomic Symbol*) - one that lies in no ring of them is made single by the next pass.
 */
function aromaticPair(p: SmilesAtom, q: SmilesAtom): boolean {
  return (!!p.aromatic && (!!q.aromatic || q.el === "*")) || (!!q.aromatic && p.el === "*");
}

export function smilesGraph(text: string, marks: readonly TextMark[], fault: SmilesError | null): Graph {
  const g: Graph = { atoms: [], bonds: [], atomPlaces: [], bondPlaces: [], written: [], bracket: [], around: [], first: new Set(), closes: new Set(), unwritten: new Set(), directed: [], marks: new Map() };
  const stack: Branch[] = [];
  const rings = new Map<number, OpenRing>();
  // (each pair of atoms bonded, and the ring that bonds them - none for a chain's bond)
  const joined = new Map<string, string | null>();
  const key = (a: number, b: number) => (a < b ? `${a},${b}` : `${b},${a}`);
  let prev = -1;
  let pending: (TextMark & { kind: "bond" }) | null = null;
  // (the atoms since the text's start or its last dot - none: a dot here separates nothing; and the mark before this one)
  let since = 0;
  let last: TextMark | null = null;
  let lastBefore: TextMark | null = null;
  let lastDot: TextMark | null = null;
  // (where each atom's first branch opens: C1(C)(C) offered for C(C)(C)1)
  const firstBranch = new Map<number, number>();
  const top = () => stack[stack.length - 1];

  for (const m of marks) {
    switch (m.kind) {
      case "atom": {
        const a = g.atoms.length;
        g.atoms.push(m.atom);
        g.atomPlaces.push({ at: m.at, length: m.length });
        g.written.push(m.text);
        g.bracket.push(m.bracket);
        if (m.mark) g.marks.set(a, m.mark);
        if (prev < 0) g.first.add(a);
        g.around[a] = prev >= 0 ? [prev] : [];
        if (m.atom.hs === 1) g.around[a].push(-1);
        if (prev >= 0) {
          const both = aromaticPair(g.atoms[prev], m.atom);
          const lent = pending && LENT[pending.symbol];
          if (!pending && both) g.unwritten.add(g.bonds.length);
          if (lent) g.bonds.push(lent === "on" ? { a1: prev, a2: a, order: 1, coordination: true } : { a1: a, a2: prev, order: 1, coordination: true });
          else g.bonds.push({ a1: prev, a2: a, ...(pending ? bondAs(pending.symbol) : { order: both ? 4 : 1 }) });
          g.bondPlaces.push(pending ? { at: pending.at, length: pending.length } : { at: m.at, length: 0 });
          joined.set(key(prev, a), null);
          g.around[prev].push(a);
          if (pending && (pending.symbol === "/" || pending.symbol === "\\")) g.directed.push({ from: prev, to: a, up: pending.symbol === "/", at: pending.at });
        }
        pending = null;
        prev = a;
        since++;
        if (top()) top().atoms++;
        break;
      }
      case "bond": {
        if (pending) throw new SmilesError("bond-twice", `two bonds are written together at ${character(pending.at)}`, { at: pending.at, length: m.at + m.length - pending.at });
        if (prev < 0) throw new SmilesError("bond-nothing", `the ${m.symbol} at ${character(m.at)} joins no atom`, m);
        pending = m;
        break;
      }
      case "ring": {
        if (prev < 0 || (top() && !top().atoms && last?.kind === "(")) {
          const where = lastDot && !since ? " after the ." : top() && !top().atoms ? " inside the ( before it" : "";
          throw new SmilesError("ring-first", `the ${m.label} at ${character(m.at)} comes before any atom${where}`, m);
        }
        // (an atom's ring digits come before its branches, *Formal Grammar*: `branched_atom ::= atom ringbond* branch*` - C1(C), never
        //  C(C)1, whose digit, after the ")", would close at the atom before the branch)
        if (last?.kind === ")" || (last?.kind === "bond" && lastBefore?.kind === ")")) {
          const branchAt = firstBranch.get(prev)!;
          const fixed = `${text.slice(0, branchAt)}${text.slice(pending?.at ?? m.at, m.at + m.length)}${text.slice(branchAt, pending?.at ?? m.at)}${text.slice(m.at + m.length)}`.trim();
          throw new SmilesError("ring-after-branch", `the ${m.label} at ${character(m.at)} comes after a branch; an atom's ring digits are written before its branches: ${fixed}`, m, prev);
        }
        const open = rings.get(m.number);
        if (!open) {
          g.around[prev].push(-2);
          rings.set(m.number, { atom: prev, bond: pending, slot: g.around[prev].length - 1, at: m.at, length: m.length, label: m.label });
          g.closes.add(prev);
          pending = null;
          break;
        }
        const place = pending ? { at: pending.at, length: m.at + m.length - pending.at } : { at: m.at, length: m.length };
        if (open.atom === prev) throw new SmilesError("ring-self", `ring ${m.number} opens and closes on one atom`, { at: open.at, length: m.at + m.length - open.at }, prev);
        const had = joined.get(key(open.atom, prev));
        if (had !== undefined)
          throw new SmilesError("ring-twice", had == null ? `ring ${m.number} joins two atoms that are bonded already` : `rings ${had} and ${m.number} join the same two atoms twice`, place);
        // (a / or \ at both ends of one ring bond: each is read from the atom it follows, so a / at one end and a \ at the other say
        //  one direction - the specification's own cyclooctatetraene, C/1=C/C=C\C=C/C=C\1 - and are read; the same mark at both ends
        //  points the bond two ways - C/1CCCC/1 - and is a conflict, as two marks at one end of a double bond that put its groups on one
        //  side are. Any other two symbols that differ are refused, as the specification's *Rings* says)
        const directional = (b: { symbol: string } | null | undefined) => b?.symbol === "/" || b?.symbol === "\\";
        if (pending && open.bond && directional(pending) && directional(open.bond)) {
          if (pending.symbol === open.bond.symbol)
            throw new SmilesError("directions-conflict", `ring ${m.number} has a ${pending.symbol} at both ends, which point it opposite ways: write it at one end only, or ${pending.symbol === "/" ? "\\" : "/"} at the other`, place, prev);
        } else if (pending && open.bond && pending.symbol !== open.bond.symbol)
          throw new SmilesError("ring-bonds-differ", `ring ${m.number} is opened with ${open.bond.symbol} and closed with ${pending.symbol}`, place);
        const both = aromaticPair(g.atoms[open.atom], g.atoms[prev]);
        const sym = pending ?? open.bond;
        if (!sym && both) g.unwritten.add(g.bonds.length);
        // (a lent bond's symbol read from the atom whose digit carries it to the other: at the closing digit from this atom, at the
        //  opening one from the atom that opened it - as a / or \ is)
        const lent = pending && LENT[pending.symbol] ? { from: prev, to: open.atom, way: LENT[pending.symbol]! } : open.bond && LENT[open.bond.symbol] ? { from: open.atom, to: prev, way: LENT[open.bond.symbol]! } : null;
        if (lent) {
          const [from, to] = lent.way === "on" ? [lent.from, lent.to] : [lent.to, lent.from];
          g.bonds.push({ a1: from, a2: to, order: 1, coordination: true });
        } else g.bonds.push({ a1: open.atom, a2: prev, ...(sym ? bondAs(sym.symbol) : { order: both ? 4 : 1 }) });
        g.bondPlaces.push(place);
        joined.set(key(open.atom, prev), String(m.number));
        g.around[open.atom][open.slot] = prev;
        g.around[prev].push(open.atom);
        g.closes.add(prev);
        // (a ring bond's direction as written where its mark is: at its closing digit, from this atom to the one that opened it; at its
        //  opening one, from that atom to this)
        if (pending && (pending.symbol === "/" || pending.symbol === "\\")) g.directed.push({ from: prev, to: open.atom, up: pending.symbol === "/", at: pending.at });
        else if (open.bond && (open.bond.symbol === "/" || open.bond.symbol === "\\")) g.directed.push({ from: open.atom, to: prev, up: open.bond.symbol === "/", at: open.bond.at });
        rings.delete(m.number);
        pending = null;
        break;
      }
      case "(": {
        if (pending) {
          const s = pending.symbol;
          const fixed = `${text.slice(0, pending.at)}(${s}${text.slice(m.at + 1)}`.trim();
          throw new SmilesError("bond-before-branch", `the ${s} at ${character(pending.at)} comes before a (; a bond is written inside it: ${fixed}`, pending);
        }
        if (prev < 0 || (top() && !top().atoms && last?.kind === "(")) {
          const where = lastDot && !since ? " after the ." : top() && !top().atoms && last?.kind === "(" ? " inside the ( before it" : "";
          throw new SmilesError("branch-first", where ? `the ( at ${character(m.at)} comes before any atom${where}` : "a ( comes before any atom", m);
        }
        if (!firstBranch.has(prev)) firstBranch.set(prev, m.at);
        stack.push({ atom: prev, at: m.at, atoms: 0 });
        since = 1;
        lastDot = null;
        break;
      }
      case ")": {
        const open = top();
        if (!open) throw new SmilesError("branch-close", "a ) closes no (", m);
        if (pending) throw new SmilesError("bond-nothing", `the ${pending.symbol} at ${character(pending.at)} joins no atom`, pending);
        if (last?.kind === ".") throw new SmilesError("dot-nothing", `the . at ${character(last.at)} separates nothing`, last);
        if (!open.atoms) throw new SmilesError("branch-empty", `the ( ) at ${character(open.at)} holds no atom`, { at: open.at, length: m.at + 1 - open.at });
        stack.pop();
        prev = open.atom;
        since = 1;
        lastDot = null;
        if (top()) top().atoms++;
        break;
      }
      case ".": {
        if (pending) throw new SmilesError("bond-nothing", `the ${pending.symbol} at ${character(pending.at)} joins no atom`, pending);
        // (a dot first inside a branch is one: c1cc(.NCCO)ccc1, *Disconnected Structures*)
        if (!since && !(last?.kind === "(")) throw new SmilesError("dot-nothing", `the . at ${character(m.at)} separates nothing`, m);
        prev = -1;
        since = 0;
        lastDot = m;
        break;
      }
    }
    lastBefore = last;
    last = m;
  }
  if (fault) throw fault;
  // (at the text's end: the first of what it leaves open, in the text's order)
  const open: SmilesError[] = [];
  if (pending) open.push(new SmilesError("bond-nothing", `the ${pending.symbol} at ${character(pending.at)} joins no atom`, pending));
  if (last?.kind === ".") open.push(new SmilesError("dot-nothing", `the . at ${character(last.at)} separates nothing`, last));
  if (stack.length) open.push(new SmilesError("branch-open", "a ( is not closed", { at: stack[0].at, length: 1 }));
  const ring = [...rings.values()].sort((p, q) => p.at - q.at)[0];
  if (ring) open.push(new SmilesError("ring-open", `a ring is left open: ${ring.label} is opened and not closed`, ring, ring.atom));
  if (open.length) throw open.sort((p, q) => p.at - q.at)[0];
  if (!g.atoms.length) throw new SmilesError("empty", "it is empty", { at: 0, length: 0 });
  return g;
}
