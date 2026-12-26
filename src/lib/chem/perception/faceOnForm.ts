/**
 * A ligand bound to a metal face-on (eta), as identity compares it: one form, however it is drawn. Ferrocene is drawn with a line from the
 * iron to each of its ten carbons, with one bond to the middle of each ring, with either set of double bonds in a ring or with none, or as
 * two Cp- and an Fe2+; it is one compound (docs/WORKFLOWS-FOUNDATION.md, *Identity*).
 *
 * - Which atoms (`faceOnStarred`): those ./faceOn `faceOnSystems` reads - three or more joined to one another, each with a line to one
 *   metal; an alkyne; the atoms of a multi-centre bond - and, drawn in two pieces, a carbon with a line beside the atoms of a multi-centre
 *   bond to the same metal. Their lines are gone for one star on the metal, which names them (`pi`). An alkene's two lines are read from the
 *   drawing (ui chem/identityOf), which gives its star: by its valences alone it is a metallacyclopropene.
 * - What each is written as (`faceOnShared`): its bonds of one kind (`AROMATIC`) where its double bonds may be drawn another way - round a
 *   ring, along a chain of an odd number - and with the double bonds of its one Kekule structure where it has one, a diene's, whose cis
 *   and trans stand; a ring fused to it, whose double bonds move with its own (an indenyl's benzo ring), likewise. Each atom keeps its
 *   hydrogens: a cyclopentadienyl and a cyclopentadiene are two ligands.
 * - Its atoms carry no charge: their sum is on the metal, or, of a ligand between two metals, which no drawing says it is of, on its
 *   stars. An unpaired electron drawn on one of them is on the star, not taken off.
 * - No configuration of a ring's own atoms: which face of it the metal is on, where its groups make the two unlike (./faceHands) and the
 *   marks at its atoms agree, is marked at each of them, by the two beside it, the star and its group; where nothing says it, not given.
 * - A chain with a configuration given at one of its atoms is left as it is drawn: that says which face its metal is on. So is one drawn in
 *   more than one multi-centre bond.
 */
import { AROMATIC } from "./aromatic";
import { elementOf } from "./chalcogenEnds";
import { metal } from "./elements";
import { likeRound, ringsUnlike, roundRing, senseMarked } from "./faceHands";
import { faceOnSystems, type FaceOnBond } from "./faceOn";
import type { ChemAtom, ChemBond } from "./graph";
import type { SymmetryInput } from "./symmetry";

type Graph = Pick<SymmetryInput, "atoms" | "bonds" | "arrangements" | "shaped">;

const isMetal = (a: ChemAtom) => metal.has(elementOf(a.el));
const other = (b: ChemBond, i: number) => (b.a === i ? b.b : b.b === i ? b.a : -1);
/** What each atom is bonded to. */
function besideOf(g: Graph): number[][] {
  const beside: number[][] = g.atoms.map(() => []);
  for (const b of g.bonds) {
    if (b.a === b.b) continue;
    beside[b.a].push(b.b);
    beside[b.b].push(b.a);
  }
  return beside;
}
/** Whether these atoms are bound with a configuration given at one of them that no ring's face is: a chain's, left as it is drawn. */
const leftAsDrawn = (g: Graph, atoms: readonly number[], beside: readonly number[][]): boolean => atoms.some((i) => g.atoms[i].tetra) && !roundRing(atoms, (i) => beside[i]);

/** `g` with each ligand bound face-on (see the file's header) on one star, its lines to the metal gone; `g` itself where none has one. A star made comes after the atoms there are. */
export function faceOnStarred<G extends Graph>(g: G): G {
  if (!g.atoms.some(isMetal)) return g;
  const beside = besideOf(g);
  const stars = g.atoms.flatMap((a, s) => (a.pi && beside[s].length === 1 && isMetal(g.atoms[beside[s][0]]) ? [{ metal: beside[s][0], atoms: a.pi, star: s }] : []));
  const lined = faceOnSystems(
    g.atoms.map((a) => ({ el: elementOf(a.el), hs: a.hs })),
    g.bonds.map((b): FaceOnBond => ({ a: b.a, b: b.b, order: b.order })),
  ).filter((s) => s.atoms.length > 2 || g.bonds.some((b) => b.order === 3 && s.atoms.includes(b.a) && s.atoms.includes(b.b)));
  let atoms = [...g.atoms];
  let bonds = [...g.bonds];
  let { arrangements, shaped } = g;
  const gone = new Set<ChemBond>();
  for (const m of new Set([...stars, ...lined].map((s) => s.metal))) {
    // (what the metal is on: by a star, by lines, and a carbon with a line of its own beside either)
    const by = new Set(beside[m].filter((i) => !isMetal(g.atoms[i]) && !g.atoms[i].pi));
    const own = stars.filter((s) => s.metal === m);
    const on = new Set([...own.flatMap((s) => [...s.atoms]), ...lined.flatMap((s) => (s.metal === m ? s.atoms : [])), ...[...by].filter((i) => elementOf(g.atoms[i].el) === "C")]);
    const seen = new Set<number>();
    for (const from of [...own.flatMap((s) => [...s.atoms]), ...lined.flatMap((s) => (s.metal === m ? s.atoms : []))]) {
      if (seen.has(from)) continue;
      const run = new Set([from]);
      for (const i of run) for (const j of beside[i]) if (on.has(j)) run.add(j);
      for (const i of run) seen.add(i);
      const whole = [...run];
      const drawn = own.filter((s) => s.atoms.some((i) => run.has(i)));
      const lines = g.bonds.filter((b) => run.has(other(b, m)) && by.has(other(b, m)));
      if (!lines.length || drawn.length > 1 || lines.some((b) => b.order !== 1) || leftAsDrawn(g, whole, beside)) continue;
      for (const b of lines) gone.add(b);
      if (drawn.length) atoms[drawn[0].star] = { ...atoms[drawn[0].star], pi: whole };
      else {
        bonds = [...bonds, { a: m, b: atoms.length, order: 1 }];
        atoms = [...atoms, { el: "*", hs: 0, pi: whole }];
      }
      // (which donors are across said of its atoms as donors each: nothing, of one)
      arrangements = arrangements?.filter((x) => x.metal !== m || !x.pairs.flat().some((d) => run.has(d)));
      shaped = shaped?.filter((x) => x.metal !== m || !x.sites.some((d) => run.has(d)));
    }
  }
  if (!gone.size) return g;
  return { ...g, atoms, bonds: bonds.filter((b) => !gone.has(b)), ...(arrangements ? { arrangements } : {}), ...(shaped ? { shaped } : {}) };
}

/** `g` (`faceOnStarred`, its aromatic rings in one form) with each ligand on a star written as the file's header says; `g` itself where there is none. */
export function faceOnShared<G extends Graph>(g: G): G {
  const beside = besideOf(g);
  const all = g.atoms.flatMap((a, star) => {
    const on = a.pi?.length ? beside[star].filter((m) => isMetal(g.atoms[m])) : [];
    return on.length === 1 && !leftAsDrawn(g, a.pi!, beside) ? [{ metal: on[0], star, atoms: a.pi! }] : [];
  });
  if (!all.length) return g;
  const atoms = [...g.atoms];
  const bonds = [...g.bonds];
  // (its charges and unpaired electrons; an atom on two metals' stars counted for each)
  const shares = (s: (typeof all)[number]) => all.some((t) => t !== s && t.atoms.some((i) => s.atoms.includes(i)));
  for (const s of all) {
    // (and one drawn at the star itself, a ligand's label's)
    const charge = s.atoms.reduce((q, i) => q + (g.atoms[i].charge ?? 0), g.atoms[s.star].charge ?? 0);
    const at = shares(s) ? s.star : s.metal;
    if (g.atoms[s.star].charge) atoms[s.star] = { ...atoms[s.star], charge: 0 };
    if (charge) atoms[at] = { ...atoms[at], charge: (atoms[at].charge ?? 0) + charge };
    const spins = s.atoms.flatMap((i) => UNPAIRED.exec(g.atoms[i].el)?.[0] ?? []).sort();
    if (spins.length) atoms[s.star] = { ...atoms[s.star], el: atoms[s.star].el + spins.join("") };
  }
  for (const i of new Set(all.flatMap((s) => [...s.atoms]))) {
    const { el } = atoms[i];
    if (atoms[i].charge || UNPAIRED.test(el)) atoms[i] = { ...atoms[i], charge: 0, el: el.replace(UNPAIRED, "") };
  }
  for (const s of all) for (const [k, order] of ordersOf(g, s.atoms, beside)) bonds[k] = order === bonds[k].order ? bonds[k] : (({ stereo: _side, ...b }) => ({ ...b, order }))(bonds[k]);
  facesMarked(g, all, beside, atoms);
  return { ...g, atoms, bonds };
}
const UNPAIRED = /\.(?:singlet|doublet|triplet)/;

/** The order each bond of a ligand bound by `on` is written with, by its place, where that is said here: none of two atoms, nor of a chain with a triple or two double bonds at an atom, which stay as drawn. */
function ordersOf(g: Graph, on: readonly number[], beside: readonly number[][]): Map<number, number> {
  const out = new Map<number, number>();
  const own = new Set(on);
  const among = g.bonds.flatMap((b, k) => (own.has(b.a) && own.has(b.b) ? [k] : []));
  const doubles = (i: number) => among.filter((k) => other(g.bonds[k], i) >= 0 && g.bonds[k].order === 2).length;
  if (on.length < 3 || among.some((k) => g.bonds[k].order === 3) || on.some((i) => doubles(i) > 1)) return out;
  // (an allyl's: ./allylEnds `allylsShared`, its groups' sides kept)
  if (on.length === 3 && among.length === 2 && on.every((i) => elementOf(g.atoms[i].el) === "C")) return out;
  const rounds = new Set(among.filter((k) => inRound(g, k, own, beside)));
  if (!rounds.size && !among.some((k) => g.bonds[k].order === AROMATIC)) {
    const pairs = pairedOff(on, among.map((k) => g.bonds[k]));
    if (pairs) {
      for (const k of among) out.set(k, pairs.get(g.bonds[k].a) === g.bonds[k].b ? 2 : 1);
      return out;
    }
  }
  // (a chain's cis or trans, said of a double bond as it is drawn, is not lost: its bonds stay so)
  const said = among.some((k) => !rounds.has(k) && g.bonds[k].stereo);
  for (const k of among) if (rounds.has(k) || !said) out.set(k, AROMATIC);
  // (a ring fused to it, each of its other atoms with a double bond to another of the ring)
  for (const k of rounds) for (const j of fusedTo(g, g.bonds[k], own, beside)) out.set(j, AROMATIC);
  return out;
}

/** Whether bond `k` lies in a ring of the atoms `own`. */
function inRound(g: Graph, k: number, own: ReadonlySet<number>, beside: readonly number[][]): boolean {
  const { a, b } = g.bonds[k];
  const seen = new Set([a]);
  for (const i of seen) for (const j of beside[i]) if (own.has(j) && !(i === a && j === b)) seen.add(j);
  return seen.has(b);
}

/** The atoms of a chain or a branched one each paired with the one beside it, all of them: the one way its double bonds can lie; null where they cannot. */
function pairedOff(on: readonly number[], bonds: readonly ChemBond[]): Map<number, number> | null {
  const out = new Map<number, number>();
  const left = new Set(on);
  while (left.size) {
    const free = (i: number) => bonds.map((b) => other(b, i)).filter((j) => left.has(j));
    const end = [...left].find((i) => free(i).length < 2);
    const next = end == null ? [] : free(end);
    if (end == null || !next.length) return null;
    out.set(end, next[0]).set(next[0], end);
    left.delete(end);
    left.delete(next[0]);
  }
  return out;
}

/** The bonds, by their places, of a ring of seven atoms or fewer that runs from `edge`, a bond of a ligand's own ring, over atoms outside it (`own`), each with its double bond to another atom of that ring. */
function fusedTo(g: Graph, edge: ChemBond, own: ReadonlySet<number>, beside: readonly number[][]): number[] {
  const between = (p: number, q: number) => g.bonds.findIndex((b) => other(b, p) === q);
  const doubled = (i: number, ring: readonly number[]) => ring.some((j) => [2, AROMATIC].includes(g.bonds[between(i, j)]?.order));
  const on = (path: readonly number[]): number[] => {
    for (const j of beside[path[path.length - 1]]) {
      if (j === edge.b && path.length > 2 && path.slice(1).every((i) => doubled(i, [...path, j]))) return [...path.slice(1), j].map((i, n) => between(path[n], i));
      if (own.has(j) || path.includes(j) || path.length > 5 || isMetal(g.atoms[j])) continue;
      const found = on([...path, j]);
      if (found.length) return found;
    }
    return [];
  };
  return on([edge.a]);
}

/** `atoms` with the configuration of each ring's atoms (`all`) that of the ring: the face its metal is on, marked at each, where its groups make the two unlike and the marks there were agree; none otherwise. */
function facesMarked(g: Graph, all: readonly { metal: number; star: number; atoms: readonly number[] }[], beside: readonly number[][], atoms: ChemAtom[]): void {
  const given = all.filter((s) => s.atoms.some((i) => g.atoms[i].tetra)).map((s) => ({ ...s, ring: roundRing(s.atoms, (i) => beside[i])! }));
  if (!given.length) return;
  for (const { ring } of given) for (const i of ring) atoms[i] = (({ tetra: _mark, ...a }) => a)(atoms[i]);
  const like = likeRound(g, given.map((s) => s.ring));
  // (a ring between two metals: said by the one that comes first by what it is, not by its number)
  const done = new Set<number>();
  for (const { metal: m, star, ring } of ringsUnlike(g, given).sort((p, q) => like[p.metal] - like[q.metal])) {
    const senses = new Set(ring.flatMap((i) => (g.atoms[i].tetra ? (senseMarked(ring, m, i, g.atoms[i].tetra!) ?? senseMarked(ring, star, i, g.atoms[i].tetra!) ?? []) : [])));
    if (senses.size !== 1 || ring.some((i) => done.has(i))) continue;
    ring.forEach((i, k) => {
      const [before, after] = [ring[(k + ring.length - 1) % ring.length], ring[(k + 1) % ring.length]];
      const out = beside[i].filter((j) => j !== before && j !== after && !isMetal(g.atoms[j]));
      if (out.length > 1) return;
      done.add(i);
      atoms[i] = { ...atoms[i], tetra: { neighbours: [before, after, star, out[0] ?? -1], volume: senses.has(1) ? -1 : 1 } };
    });
  }
}
