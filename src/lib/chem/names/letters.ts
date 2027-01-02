/**
 * The letters a name says, R S r s E Z, kept beside a structure that is not yet the whole compound. A sugar's group is read with an atom in
 * the sugar's place, and what a letter means is settled by rank (P-92.1), which that atom changes: so the letters go along to the finished
 * structure, in a line as an atom's class, and are settled there. So do its AND and OR groups (a racemate, one hand or the other), which a line
 * alone would lose.
 */
import { cipLabels } from "../cip";
import type { IdentityGroup, IdentityInput } from "../identity";
import { readSmiles, writeSmiles } from "../smiles";

/** An anion of an oxime with its hydrogen again: on its N there is the O and nothing else, and its E or Z is the oxime's, wherever the charge is drawn. */
export const asOximes = (m: IdentityInput): IdentityInput => {
  const of = m.atoms.map((a, i) => a.el === "O" && a.charge === -1 && m.bonds.some((b) => b.order === 1 && (b.a === i || b.b === i) && ((n) => m.atoms[n].el === "N" && !m.atoms[n].charge && m.bonds.some((d) => d.order === 2 && (d.a === n || d.b === n)))(b.a === i ? b.b : b.a)));
  return of.some((o) => o) ? { ...m, atoms: m.atoms.map((a, i) => (of[i] ? { ...a, charge: 0, hs: 1 } : a)) } : m;
};

export type Letter = { label: string; atom?: number; bond?: number };
export type Lettered = IdentityInput & { letters?: readonly Letter[] };

/** By their class in a line, from 1; E and Z are on an atom of the double bond. */
const CLASSES = ["R", "S", "r", "s", "E", "Z"];
const TURNED: Readonly<Record<string, string>> = { R: "S", S: "R" };
/** Letters of one structure whose arrangements are all tried where turning the wrong ones does not settle them. */
const MOST_TURNED = 8;

/**
 * An atom's class in a line: its letter's, and seven times what says its group: 1, the kind, whether it is the first and the last of the group
 * in the line, and the group's number there. By the first and the last a line put into another, or there twice, keeps its groups its own.
 */
const LETTERS = CLASSES.length + 1;
const KINDS: readonly IdentityGroup["kind"][] = ["and", "or"];
const groupCode = (kind: number, n: number, first: boolean, last: boolean) => 1 + kind + 2 * +first + 4 * +last + 8 * n;
/** The class of one centre that alone stands both ways, a racemate. */
export const BOTH_WAYS = LETTERS * groupCode(KINDS.indexOf("and"), 0, true, true);

/** The letters of the mirror image; r and s, E and Z are the same there. */
export const lettersTurned = (m: Lettered): Lettered => (m.letters ? { ...m, letters: m.letters.map((l) => ({ ...l, label: TURNED[l.label] ?? l.label })) } : m);

export function lineFrom(w: Lettered, at: number): string {
  const cls = new Map((w.letters ?? []).map((l) => [l.atom ?? w.bonds[l.bond!].a, CLASSES.indexOf(l.label) + 1]));
  const groups = w.groups ?? [];
  groups.forEach((g, n) => g.atoms.forEach((a) => cls.set(a, (cls.get(a) ?? 0) + LETTERS * groupCode(KINDS.indexOf(g.kind), n, false, false))));
  const line = writeSmiles(
    w.atoms.map((a, i) => ({ el: a.el, hs: a.hs ?? 0, ...(a.isotope ? { isotope: a.isotope } : {}), ...(a.charge ? { charge: a.charge } : {}), ...(cls.has(i) ? { cls: cls.get(i)! } : {}), ...(a.tetra ? { tetra: { neighbours: [...a.tetra.neighbours], volume: a.tetra.volume } } : {}) })),
    w.bonds.map((b) => ({ a1: b.a, a2: b.b, order: b.order, ...(b.stereo ? { cisTrans: { refs: [b.stereo.refs[0], b.stereo.refs[1]] as [number, number], cis: b.stereo.cis } } : {}) })),
    at,
  );
  if (!groups.length) return line;
  const left = groups.map((g) => g.atoms.length);
  return line.replace(/:(\d+)\]/g, (own, digits: string) => {
    const [letter, code] = [+digits % LETTERS, Math.floor(+digits / LETTERS) - 1];
    if (code < 0) return own;
    const n = code >> 3;
    return `:${letter + LETTERS * groupCode(code & 1, n, left[n] === groups[n].atoms.length, --left[n] === 0)}]`;
  });
}

export function inputOf(line: string): Lettered {
  const s = readSmiles(line);
  const letters = s.atoms.flatMap((a, atom): Letter[] => {
    const label = a.cls ? CLASSES[(a.cls % LETTERS) - 1] : undefined;
    if (!label) return [];
    return label === "E" || label === "Z" ? [{ label, bond: s.bonds.findIndex((b) => b.cisTrans && (b.a1 === atom || b.a2 === atom)) }] : [{ label, atom }];
  });
  const groups: { kind: IdentityGroup["kind"]; atoms: number[] }[] = [];
  const open: { n: number; atoms: number[] }[] = [];
  s.atoms.forEach((a, atom) => {
    const code = Math.floor((a.cls ?? 0) / LETTERS) - 1;
    if (code < 0) return;
    const n = code >> 3;
    if (code & 2) {
      const atoms: number[] = [];
      groups.push({ kind: KINDS[code & 1], atoms });
      open.unshift({ n, atoms });
    }
    const on = open.findIndex((g) => g.n === n);
    open[on].atoms.push(atom);
    if (code & 4) open.splice(on, 1);
  });
  return {
    atoms: s.atoms.map((a, i) => ({ el: a.el, hs: s.hydrogens[i], ...(a.isotope ? { isotope: a.isotope } : {}), ...(a.charge ? { charge: a.charge } : {}), ...(a.tetra ? { tetra: a.tetra } : {}) })),
    bonds: s.bonds.map((b) => ({ a: b.a1, b: b.a2, order: b.order, ...(b.cisTrans ? { stereo: { refs: b.cisTrans.refs, cis: b.cisTrans.cis } } : {}) })) as IdentityInput["bonds"],
    ...(groups.length ? { groups } : {}),
    ...(letters.length ? { letters } : {}),
  };
}

/**
 * A descriptor can hang on another's, r and s above all: each turned that is not as said, until all are. Left are those that cannot be.
 * `byLetters`: those whose letter alone is not as said, where `wrongNow` has also those no ring system can be built with. The two ends of a
 * bridge stand one way to each other, and have no letter while they do not: turned by that, both would go round together for ever.
 */
export function turnedAsSaid<T>(set: readonly T[], wrongNow: () => T[], turn: (s: T) => void, byLetters = wrongNow): T[] {
  if (!set.length) return [];
  for (let round = 0; round <= set.length + 1; round++) {
    const wrong = byLetters();
    if (!wrong.length) break;
    for (const s of wrong) turn(s);
  }
  const wrong = wrongNow();
  // (centres that hang on one another round a ring: every arrangement in turn, one centre turned at a step)
  if (wrong.length && set.length <= MOST_TURNED) for (let k = 1; k < 2 ** set.length; k++) {
    turn(set[Math.log2(k & -k)]);
    if (!wrongNow().length) return [];
  }
  return wrong;
}

/** Those of `said` that the structure does not have; `anyWay`, by their letters alone, whether or not its rings can be built so. */
export function notAsSaid<T extends { atom?: number; bond?: number }>(m: IdentityInput, said: readonly T[], label: (s: T) => string, anyWay = false): T[] {
  // (R of a centre in a group is that of the hand written)
  const { groups: _, ...drawn } = m;
  const labels = (ignoring: boolean) => cipLabels(drawn, { centres: said.flatMap((s) => (s.atom != null ? [s.atom] : [])), bonds: said.flatMap((s) => (s.bond != null ? [s.bond] : [])), anyWay: ignoring });
  const l = labels(anyWay);
  let without: typeof l | undefined;
  return said.filter((s) => {
    let r = s.atom != null ? l.centres.get(s.atom) : l.bonds.get(s.bond!);
    // (r or s where the letter hangs on a place the name leaves open is said of the rest alone: "(1r,4r)-4-(butan-2-yl)cyclohexan-1-ol")
    if (s.atom != null && r && "why" in r && r.why === "open" && /^[rs]$/.test(label(s))) r = (without ??= labels(true)).centres.get(s.atom);
    return !r || !("label" in r) || r.label !== label(s);
  });
}

/** The finished structure, each letter settled in it, or a letter that cannot be had there. */
export function settledInWhole({ letters = [], ...m }: Lettered): IdentityInput | { cannot: Letter } {
  if (!letters.length) return m;
  const atoms = [...m.atoms];
  const bonds = [...m.bonds];
  const wrong = (anyWay: boolean) => () => notAsSaid({ ...m, atoms, bonds }, letters, (l) => l.label, anyWay);
  const left = turnedAsSaid(letters, wrong(false), ({ atom, bond }) => {
    if (atom != null) atoms[atom] = { ...atoms[atom], tetra: { ...atoms[atom].tetra!, volume: -atoms[atom].tetra!.volume as 1 | -1 } };
    else bonds[bond!] = { ...bonds[bond!], stereo: { ...bonds[bond!].stereo!, cis: !bonds[bond!].stereo!.cis } };
  }, wrong(true));
  return left.length ? { cannot: left[0] } : { ...m, atoms, bonds };
}
