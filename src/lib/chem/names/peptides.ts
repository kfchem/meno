/**
 * The name of a peptide read (P-103.3): acyl groups from the N end, the last residue by its acid's, ester's or amide's name.
 *
 * Each residue is read as the name of its own amino acid with what stands before it ("O-benzyl-L-seryl" as O-benzyl-L-serine), so that its groups,
 * places and hand are the reader's own; here they are only joined, C=O to N. A residue of the common acids without a hand is L (P-103.3.4).
 */
import type { IdentityInput } from "../identity";
import { movedAtom } from "../structureBonds";
import { MOST_ATOMS, MOST_PIECES } from "./build";
import * as say from "./refusals";
import { fragmentOf, type Row } from "./table";
import { ACID_SIDES, AMINO_ACIDS, AMINO_ACYLS, GREEK_LETTERS, GREEK_NITROGEN, LAST_WORDS, type AminoAcyl } from "./table/amino";

type Read = { ways: IdentityInput[] } | { stopped: { said: string; at: number; to: number } };
/** A residue, its own amino acid's atoms first and in the order of its row, and the nitrogens already acylated. */
type Chain = { m: IdentityInput; row: Row; bound: readonly number[]; by: string };
type Unit = { from: number; word: string; is: AminoAcyl; hand: string; by: string; front: string; locant: string | null; branches: { locant: string; text: string; from: number }[] };

class NoPeptide extends Error {
  constructor(readonly said: string, readonly at: number, readonly to: number) {
    super(said);
  }
}

const anyOf = (words: readonly string[]) => [...new Set(words)].sort((a, b) => b.length - a.length).map((w) => w.replace(/[()]/g, "\\$&")).join("|");
const ACYL = new RegExp(anyOf(AMINO_ACYLS.map((a) => a.word)), "gi");
const LAST = new RegExp(anyOf(AMINO_ACIDS.map((r) => r.word.replace("(e)", "e"))), "gi");
const SPELLED = Object.keys(GREEK_LETTERS).join("|");
const LETTERS = Object.values(GREEK_LETTERS).join("");
/** The hand and the letter of the acid group right before a residue's word, in either order. */
const BEFORE = new RegExp(`(?:(?<![A-Za-z])(?:(DL|[DL])-)?(?:(${SPELLED}|[${LETTERS}])-)?(?:(DL|[DL])-)?)?$`);
const NITROGEN = `N(?:\\d|-?\\(?(?:${SPELLED}|[${LETTERS}])\\)?)?`;
const ON_NITROGEN = new RegExp(`^${NITROGEN}-$`);
const BRANCH = new RegExp(`(?:^|-)(?:(${NITROGEN})-)?\\u0001\\u0000*\\u0002-?`, "g");
const lettered = (l: string) => GREEK_LETTERS[l] ?? l;
const rowOf = (word: string) => AMINO_ACIDS.find((r) => r.word.replace("(e)", "e") === word.toLowerCase())!;

/** The text with what stands in brackets hidden, place for place. */
function outermost(text: string): string {
  let depth = 0;
  return [...text].map((c) => ("([{".includes(c) ? (depth++ ? "\0" : "\u0001") : ")]}".includes(c) ? (--depth ? "\0" : "\u0002") : depth ? "\0" : c)).join("");
}

/** `name` as a peptide's, every way its residues can be read; null where it is none: no acyl group of an amino acid before the name of another. */
export function peptideNamed(name: string, read: (text: string) => Read | null): Read | null {
  const seen = outermost(name);
  const last = lastOf(seen);
  if (!last || !(seen.slice(0, last.at).match(ACYL) || BRANCHED(name.slice(0, last.at)))) return null;
  try {
    return { ways: chained(name, 0, last, read).map((c) => c.m) };
  } catch (e) {
    if (e instanceof NoPeptide) return { stopped: { said: e.said, at: e.at, to: e.to } };
    throw e;
  }
}

/** The last residue's word: after every acyl group, and nothing after it but a word for its ester or amide. */
function lastOf(seen: string): { at: number; word: string } | null {
  const after = [...seen.matchAll(ACYL)].reduce((e, m) => m.index! + m[0].length, 0);
  const found = [...seen.slice(after).matchAll(LAST)].map((m) => ({ at: after + m.index!, word: m[0] })).pop();
  const tail = found && seen.slice(found.at + found.word.length);
  return found && (!tail || LAST_WORDS.test(tail)) ? found : null;
}

/** Whether brackets in `front` hold an acyl group of an amino acid, its word their last. */
const BRANCHED = (front: string): boolean => branchesOf(front).branches.length > 0;
function branchesOf(front: string): { branches: { locant: string; text: string; from: number }[]; rest: string } {
  const branches: { locant: string; text: string; from: number }[] = [];
  let rest = "";
  let done = 0;
  for (const m of outermost(front).matchAll(BRANCH)) {
    const from = m.index! + m[0].indexOf("\u0001") + 1;
    const text = front.slice(from, m.index! + m[0].indexOf("\u0002"));
    const end = [...outermost(text).matchAll(ACYL)].pop();
    if (!end || end.index! + end[0].length !== text.length) continue;
    branches.push({ locant: m[1] ?? "N", text, from });
    rest += front.slice(done, m.index!) + (rest || m.index! ? "-" : "");
    done = m.index! + m[0].length;
  }
  return { branches, rest: (rest + front.slice(done)).replace(/^-/, "") };
}

/** A row of residues, and every way it can be: whole, or (`last` null) an acyl group itself. */
function chained(text: string, at: number, last: { at: number; word: string } | null, read: (text: string) => Read | null): Chain[] {
  const seen = outermost(text);
  let done = 0;
  const unitOf = (from: number, word: string, is: AminoAcyl): Unit => {
    const between = text.slice(done, from);
    const [said, one, letter, two] = BEFORE.exec(between)!;
    const front = between.slice(0, between.length - said.length).replace(/^-/, done ? "" : "-");
    const hand = one ?? two ?? "";
    if (hand === "DL" || (one && two)) throw new NoPeptide(say.racemicResidue, at + from - said.length, at + from);
    const unit = { from: at + done, word, is, hand, by: letter ? lettered(letter) : "", ...(ON_NITROGEN.test(front) ? { front: "", locant: front.slice(0, -1), branches: [] } : { locant: null, ...(({ branches, rest }) => ({ front: rest, branches: branches.map((b) => ({ ...b, from: b.from + at + done })) }))(branchesOf(front)) }) };
    done = from + word.length;
    return unit;
  };
  const units = [...seen.slice(0, last?.at).matchAll(ACYL)].map((m) => unitOf(m.index!, m[0], AMINO_ACYLS.find((a) => a.word === m[0].toLowerCase())!));
  let head = "";
  if (last) {
    const common = AMINO_ACYLS.some((a) => a.common && (a.acid === rowOf(last.word).word || rowOf(last.word).word.startsWith(a.acid.replace(/(?:ic acid|e)$/, "")) && !a.front && a.acid !== "tryptophan") || /^tryptophan/i.test(last.word));
    units.push(unitOf(last.at, last.word, { word: last.word, acid: last.word, common }));
    // (an ester's group is a word of its own before the whole name, and is the last residue's)
    const space = outermost(units[0].front).lastIndexOf(" ") + 1;
    head = units[0].front.slice(0, space);
    units[0].front = units[0].front.slice(space);
  }
  const fault = (u: Unit, said = say.noPeptideLink(u.word)): never => {
    throw new NoPeptide(said, u.from, u.from + u.word.length);
  };
  const residue = (u: Unit, end: boolean): Chain[] => {
    const row = rowOf(u.is.acid);
    const hand = u.hand || (u.is.common && row.structure!.includes("@") ? "L" : "");
    const own = (u.is.front ?? "") + (hand && `${hand}-`) + u.is.acid;
    const r = read((end ? head : "") + u.front + own + (end ? text.slice(last!.at + last!.word.length) : ""));
    if (!r || "stopped" in r) return fault(u, r ? r.stopped.said : undefined);
    const by = u.is.by ?? (u.by ? ACID_SIDES[u.is.acid]?.[u.by] ?? fault(u) : "1");
    return r.ways.map((m) => ({ m, row, bound: [], by }));
  };
  const all = units.map((u, i) => residue(u, !!last && i === units.length - 1));
  const into: Chain[][] = [];
  for (let i = units.length - 1; i >= 0; i--) {
    into[i] = all[i];
    for (const b of units[i].branches) into[i] = joinedAll(into[i], b.locant, chained(b.text, b.from, null, read), () => fault(units[i]));
  }
  // (a residue with an N's own place before it is on that N of the next, and the one before it goes past it)
  const root = (i: number): number => (i < units.length && units[i].locant != null ? root(i + 1) : i);
  for (let i = 0; i < units.length - 1; i++) {
    const on = root(i + 1);
    into[on] = joinedAll(into[on], units[i].locant ?? "N", into[i], () => fault(units[i]));
  }
  if (units[units.length - 1].locant != null) fault(units[units.length - 1]);
  return into[units.length - 1];
}

function joinedAll(parents: readonly Chain[], locant: string, acyls: readonly Chain[], fault: () => never): Chain[] {
  if (parents.length * acyls.length > MOST_PIECES) fault();
  const made = parents.flatMap((p) => acyls.flatMap((a) => joined(p, locant, a) ?? []));
  return made.length ? made : fault();
}

/** `acyl` by its C=O on the nitrogen `locant` of `on`, whose atoms keep their places; null where either is not free. */
function joined(on: Chain, locant: string, acyl: Chain): Chain | null {
  const letter = new RegExp(`${SPELLED}|[${LETTERS}]`).exec(locant)?.[0];
  const place = letter ? GREEK_NITROGEN[lettered(letter)] : locant;
  const own = fragmentOf(on.row).atoms;
  const side = place && place !== "N" && place !== "N2" ? own.findIndex((a) => a.locant === place) : own.findIndex((a) => a.el === "N");
  const atoms = fragmentOf(acyl.row);
  // (the first carboxyl group is drawn last in every row: its carbon, =O and OH)
  const c = acyl.by === "1" ? atoms.atoms.length - 3 : atoms.atoms.findIndex((a) => a.locant === acyl.by);
  const oh = c + 2;
  if (side < 0 || on.bound.includes(side) || on.m.atoms[side].el !== "N" || on.m.atoms[side].charge || !on.m.atoms[side].hs) return null;
  if (acyl.m.atoms[oh]?.el !== "O" || acyl.m.atoms[oh].hs !== 1 || !acyl.m.bonds.some((b) => (b.a === c && b.b === oh) || (b.b === c && b.a === oh))) return null;
  const from = on.m.atoms.length;
  if (from + acyl.m.atoms.length > MOST_ATOMS) return null;
  const to = (i: number) => from + i - (i > oh ? 1 : 0);
  const groups = [...(on.m.groups ?? []), ...(acyl.m.groups ?? []).map((g) => ({ ...g, atoms: g.atoms.map(to) }))];
  return {
    ...on,
    bound: [...on.bound, side],
    m: {
      ...on.m,
      atoms: [...on.m.atoms.map((a, i) => (i === side ? { ...a, hs: a.hs! - 1 } : a)), ...acyl.m.atoms.filter((_, i) => i !== oh).map((a) => movedAtom(a as never, to) as typeof a)],
      bonds: [...on.m.bonds, ...acyl.m.bonds.filter((b) => b.a !== oh && b.b !== oh).map((b) => ({ ...b, a: to(b.a), b: to(b.b) })), { a: to(c), b: side, order: 1 }],
      ...(groups.length ? { groups } : {}),
    },
  };
}
