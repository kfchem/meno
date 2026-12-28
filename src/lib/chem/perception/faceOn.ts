/**
 * A ring, a chain or a C=C bound to a metal face-on - a cyclopentadienyl, a benzene, a cyclooctatetraene, an allyl, a diene, an alkene -
 * and what the metal takes of its atoms' valence. Drawn by hand, such a ligand has a line from the metal to each of its atoms (ferrocene's
 * ten), or one multi-centre bond to its centre (the CTfile's, its `endpoints` the ligand's atoms). Neither is a bond to each atom: the metal
 * is bound to the pi electrons, so ferrocene is C10H10Fe, its ten carbons each with their hydrogen, and no carbon of it has a bond too many.
 *
 * Which atoms are so bound (`faceOnSystems`):
 * - three atoms or more joined to one another, each with a line to the same metal. No sigma-bound ligand is drawn so: an aryl, an alkyl, a
 *   cyclopropyl has one line, a metallacycle one to each of its two ends, which are not joined;
 * - two carbons joined by a triple bond, both with a line to the same transition metal: an alkyne;
 * - two carbons joined by a double bond, both with a line to the same transition metal, where the drawing says it is an alkene. By its valences
 *   alone it is a metallacyclopropene, the complex of an alkyne, a cyclohexyne or a benzyne, and keeps its carbons as they are drawn:
 *   (Ph3P)2Pt(PhCCPh) gains no hydrogen. It is an alkene
 *   - where its lines are dative or coordination bonds;
 *   - where a carbon of it would have more than four bonds otherwise, its hydrogens drawn or stated counted with them: two groups, or a group
 *     and a hydrogen;
 *   - where its two groups lie on opposite sides of it (`across`: trans-stilbene), or a wedge or a hash starts at a carbon of it: an alkyne's
 *     two groups both bend away from the metal, in one plane with it;
 *   - where it has no other group, ethylene, as in Zeise's anion; or where its ligand is bound to the metal face-on elsewhere as well, as
 *     cycloocta-1,5-diene is by its other C=C.
 *   On two metals it is a vinyl's where one of its carbons is on the other metal too (mu-CH=CH2: a bond to the one, the C=C on the other), and
 *   where both are on both, an alkyne across them, as in Co2(CO)6(HCCH): each carbon has one bond to the two metals together (`bridging`), and
 *   so its hydrogen or its group - or an alkene where a carbon has no room for that one.
 *   Any other is left as it is drawn, and told of where it may be either (`faceOnAsAlkyne`). So are two atoms joined by a single bond, a
 *   metallacyclopropane, and a C=O or a C=N;
 * - the atoms of a multi-centre bond.
 *
 * What the metal takes (`faceOnValence`): of an atom with a double or a triple bond of its own, a charge or an unpaired electron, nothing -
 * its electrons are the ligand's own (but of the two ends of a chain of four or more with cumulated double bonds, a plain line each, one: a
 * metallacyclocumulene's, `endsInPlane`); nor of a boron, which has none left over: each of its three is in a bond (a borole's B-H). Of one with none of these - the fifth carbon of a cyclopentadienyl drawn with its two double bonds, an
 * allyl's end, each atom of a ring drawn with no double bonds - one, over all the metals it is so bound to: the ring's odd electron, shared
 * with the metal as a bond is.
 *
 * So too of the N, P, As or Sb of a five-membered ring bound by all five of its atoms, however the bond is drawn - a pyrrolyl, a phospholyl,
 * an imidazolyl, the ring of an indolyl or a carbazolyl (`azolyl`): azaferrocene's nitrogen has no hydrogen. One whose three bonds are drawn
 * or stated already - N-methylpyrrole's, a pyrrole's with its H drawn - lends its pair with the ring's electrons: nothing. One drawn with a plus
 * for a borane or a proton on it (`onium`) has a bond more, and gives the metal one as the neutral one does. A pyrrole bound by
 * its four carbons alone keeps its N-H, its nitrogen no atom of the ligand's face. In a ring of another size (1H-azepine, 1,2-dihydro-1,2-azaborine)
 * the drawing does not say which it is: a plain line to the atom takes one, a bond to the centre or a lent line none, and it is told of.
 */
import * as ownMath from "../../ownMath";
import { metal, transitionMetal } from "./elements";

/** An atom as this reads it: its element, its charge, its unpaired electrons, its hydrogens where they are given, and where it is drawn. */
export type FaceOnAtom = { el: string; charge?: number; radical?: string; hs?: number; x?: number; y?: number };
/** A bond as this reads it: its atoms by index, its order (4 aromatic), its kind, of a multi-centre bond, the atoms it binds by index; and of a wedge or a hash the atom it starts at (`wedgeAt`). */
export type FaceOnBond = { a: number; b: number; order: number; dative?: boolean; coordination?: boolean; hydrogen?: boolean; endpoints?: readonly number[]; attach?: "all" | "any"; wedgeAt?: number };
/** A ligand bound face-on: its metal, its atoms, and the lines from the metal to them, by the bonds' indices - none for a multi-centre bond's; and whether it is an alkyne across two metals, drawn as a double bond (`bridging`). */
export type FaceOnSystem = { metal: number; atoms: number[]; lines: number[]; bridging?: true };

/** The atoms a multi-centre bond binds, and the atom a wedge or a hash starts at, by their index (`at`, by id), to hand on with the bond; nothing of any other bond. */
export function boundAt(b: { a: number; endpoints?: readonly number[]; attach?: "all" | "any"; stereo?: string; narrow?: number }, at: ReadonlyMap<number, number>): Pick<FaceOnBond, "endpoints" | "attach" | "wedgeAt"> {
  const wedge = b.stereo === "up" || b.stereo === "down" ? at.get(b.narrow ?? b.a) : undefined;
  return {
    ...(b.endpoints?.length ? { endpoints: b.endpoints.flatMap((id) => at.get(id) ?? []), ...(b.attach ? { attach: b.attach } : {}) } : {}),
    ...(wedge != null ? { wedgeAt: wedge } : {}),
  };
}

const lent = (b: FaceOnBond) => !!b.dative || !!b.coordination;
/** The elements with no pair of their own to keep a hydrogen by: an atom of one, bound through a multi-centre bond with no double bond of its own, shares an electron with the metal; a pyrrole's N-H does not. */
const GROUP_14 = new Set(["C", "Si", "Ge"]);
/** The elements of three bonds and a pair: a ring's atom of one gives the ring's electrons that pair, or, its third bond the metal's, one electron. */
const GROUP_15 = new Set(["N", "P", "As", "Sb"]);
/** How far off the line of a C=C, as a sine, a group has to lie to be on a side of it. */
const ASIDE = 0.2;

/** Each ligand bound face-on, by the metal's place among the atoms and the ligand's first atom. */
export function faceOnSystems(atoms: readonly FaceOnAtom[], bonds: readonly FaceOnBond[]): FaceOnSystem[] {
  return systemsOf(atoms, bonds).systems;
}

/** `faceOnSystems`, and the C=C with plain lines left as they are drawn, metallacyclopropenes, that a chemist may have meant for an alkene (`either`). */
function systemsOf(atoms: readonly FaceOnAtom[], bonds: readonly FaceOnBond[]): { systems: FaceOnSystem[]; either: (readonly [number, number])[] } {
  const isMetal = atoms.map((a) => metal.has(a.el));
  if (!isMetal.includes(true)) return { systems: [], either: [] };
  const out: FaceOnSystem[] = [];
  const either: (readonly [number, number])[] = [];
  // (each metal's lines to a ligand's atoms, and each such atom's own bonds within its ligand)
  const lines = new Map<number, Map<number, number>>();
  const within = new Map<number, number[]>();
  const add = (i: number, k: number) => void (within.get(i)?.push(k) ?? within.set(i, [k]));
  bonds.forEach((b, k) => {
    if (b.hydrogen || b.a === b.b || !atoms[b.a] || !atoms[b.b]) return;
    if (b.endpoints?.length) {
      const m = isMetal[b.a] ? b.a : isMetal[b.b] ? b.b : -1;
      if (m >= 0 && b.attach !== "any") out.push({ metal: m, atoms: b.endpoints.filter((i) => atoms[i]), lines: [] });
      return;
    }
    if (isMetal[b.a] && isMetal[b.b]) return;
    if (!isMetal[b.a] && !isMetal[b.b]) {
      if (lent(b)) return;
      add(b.a, k);
      add(b.b, k);
      return;
    }
    const [m, x] = isMetal[b.a] ? [b.a, b.b] : [b.b, b.a];
    if (b.order !== 1 || atoms[x].el === "H" || atoms[x].el === "*") return;
    if (!lines.has(m)) lines.set(m, new Map());
    lines.get(m)!.set(x, k);
  });
  const other = (k: number, i: number) => (bonds[k].a === i ? bonds[k].b : bonds[k].a);
  /** The atoms reached from `from` along a ligand's own bonds, staying among those `among` holds. */
  const reached = (from: number, among: (i: number) => boolean): number[] => {
    const seen = new Set([from]);
    for (const i of seen) for (const k of within.get(i) ?? []) if (among(other(k, i))) seen.add(other(k, i));
    return [...seen];
  };
  /**
   * Whether the double bond `k` may as well be drawn elsewhere: a ring of six atoms or of ten through it, double and single bonds by turns,
   * an aromatic one - a phenylene's, a naphthalene's.
   */
  const resonant = (k: number): boolean => {
    const { a: start, b: next } = bonds[k];
    const on = (i: number, seen: readonly number[]): boolean =>
      (within.get(i) ?? []).some((s) => {
        const x = other(s, i);
        if (bonds[s].order !== 1) return false;
        if (x === start) return seen.length % 4 === 2;
        if (seen.includes(x) || seen.length > 8) return false;
        return within.get(x)!.some((d) => bonds[d].order === 2 && !seen.includes(other(d, x)) && on(other(d, x), [...seen, x, other(d, x)]));
      });
    return on(next, [start, next]);
  };
  /** Whether the groups of a C=C, one on each of its carbons, are drawn on opposite sides of it. */
  const across = (p: number, q: number): boolean => {
    const [o, d] = [atoms[p], atoms[q]];
    const side = (i: number): number => {
      const groups = within.get(i)!.map((k) => atoms[other(k, i)]).filter((x) => x !== o && x !== d);
      const [g] = groups;
      const at = atoms[i];
      if (groups.length !== 1 || [o, d, g].some((x) => x.x == null || x.y == null)) return 0;
      const [ux, uy, vx, vy] = [d.x! - o.x!, d.y! - o.y!, g.x! - at.x!, g.y! - at.y!];
      const sine = (ux * vy - uy * vx) / (ownMath.hypot(ux, uy) * ownMath.hypot(vx, vy));
      return Math.abs(sine) > ASIDE ? Math.sign(sine) : 0;
    };
    return side(p) * side(q) < 0;
  };
  const wedged = new Set(bonds.flatMap((b) => b.wedgeAt ?? []));
  const metalsOf = (i: number) => [...lines].flatMap(([m, at]) => (at.has(i) ? [m] : []));
  for (const [m, at] of [...lines].sort((p, q) => p[0] - q[0])) {
    const found: number[][] = [];
    const pairs: { atoms: [number, number]; bond: number; bridging?: true }[] = [];
    const seen = new Set<number>();
    for (const i of [...at.keys()].sort((p, q) => p - q)) {
      if (seen.has(i)) continue;
      const run = reached(i, (j) => at.has(j)).sort((p, q) => p - q);
      for (const j of run) seen.add(j);
      if (run.length > 2) found.push(run);
      else if (run.length === 2) {
        const bond = within.get(i)!.find((k) => other(k, i) === run[1])!;
        if (transitionMetal.has(atoms[m].el) && (bonds[bond].order === 2 || bonds[bond].order === 3) && run.every((j) => atoms[j].el === "C")) pairs.push({ atoms: [i, run[1]], bond });
      }
    }
    const said = pairs.filter((pair) => {
      const { atoms: [p, q], bond } = pair;
      if (bonds[bond].order === 3) return true;
      if (lent(bonds[at.get(p)!]) && lent(bonds[at.get(q)!])) return true;
      const own = [p, q].map((i) => within.get(i)!);
      const past = own.some((ks, n) => ks.reduce((sum, k) => sum + (bonds[k].order > 3 ? 1 : bonds[k].order), 1 + (atoms[[p, q][n]].hs ?? 0)) > 4);
      // (on two metals: both carbons on both, an alkyne's, unless one has no room for it; one of them on another metal alone, a vinyl's)
      const others = metalsOf(p).filter((x) => x !== m);
      if (others.length || metalsOf(q).length > 1) {
        if (!past && others.some((x) => lines.get(x)!.has(q))) pair.bridging = true;
        return true;
      }
      if (own.every((ks) => ks.length === 1) || past) return true;
      if (wedged.has(p) || wedged.has(q) || across(p, q)) return true;
      const ligand = new Set(reached(p, () => true));
      if (found.some((run) => ligand.has(run[0])) || pairs.some((o) => o.bond !== bond && ligand.has(o.atoms[0]))) return true;
      if (!resonant(bond) && atoms[p].hs == null && atoms[q].hs == null) either.push([p, q]);
      return false;
    });
    for (const run of found) out.push({ metal: m, atoms: run, lines: run.map((i) => at.get(i)!) });
    for (const { atoms: run, bridging } of said) out.push({ metal: m, atoms: run, lines: run.map((i) => at.get(i)!), ...(bridging ? { bridging } : {}) });
  }
  return { systems: out, either };
}

/** The atoms of each system that are joined to two others of it, where it is a ring of five: every one of them; none of any other system. */
function ringOfFive(s: FaceOnSystem, bonds: readonly FaceOnBond[]): boolean {
  if (s.atoms.length !== 5) return false;
  const near = new Map(s.atoms.map((i) => [i, 0]));
  for (const b of bonds) if (!b.endpoints?.length && !b.hydrogen && near.has(b.a) && near.has(b.b)) for (const i of [b.a, b.b]) near.set(i, near.get(i)! + 1);
  return [...near.values()].every((n) => n === 2);
}

/**
 * Each C=C with two plain lines to a transition metal that is read as an alkyne's complex, its two carbons by index, where it may have been
 * meant for an alkene: none of an aromatic ring's (a benzyne's), nor on two metals, nor with its hydrogens stated.
 */
export const faceOnAsAlkyne = (atoms: readonly FaceOnAtom[], bonds: readonly FaceOnBond[]): (readonly [number, number])[] => systemsOf(atoms, bonds).either;

/**
 * The atoms of the ligands bound face-on whose hydrogens the drawing leaves open, by index: the N, P, As or Sb of two bonds in a ring that is
 * no azolyl's, which may have its hydrogen or the metal in its place. None that states its hydrogens. Each is counted as the head of this file
 * says; this is what is told with the count.
 */
export function faceOnOpen(atoms: readonly FaceOnAtom[], bonds: readonly FaceOnBond[], orders: readonly number[]): number[] {
  const { systems } = systemsOf(atoms, bonds);
  const open = new Set<number>();
  const { own, bonded } = ownElectrons(atoms, bonds, orders, systems);
  for (const s of systems) if (s.atoms.length > 2) for (const i of s.atoms) if (GROUP_15.has(atoms[i].el) && !own.has(i) && bonded(i) === 2 && !azolyl(s, atoms, bonds, own)) open.add(i);
  return [...open].filter((i) => atoms[i].hs == null).sort((p, q) => p - q);
}

/** Whether a system is a five-membered ring whose odd electron is on its N, P, As or Sb: one atom of it alone with no double bond, or, drawn with none, each; no boron in it, which has room for the pair. */
function azolyl(s: FaceOnSystem, atoms: readonly FaceOnAtom[], bonds: readonly FaceOnBond[], own: ReadonlySet<number>): boolean {
  const without = s.atoms.filter((i) => !own.has(i)).length;
  return (without === 1 || without === 5) && !s.atoms.some((i) => atoms[i].el === "B") && ringOfFive(s, bonds);
}

/** Whether atom `i` of `s` is the cation of a ring of five's N, P, As or Sb with no double bond of its own - azaferrocene's nitrogen on a borane or a proton, drawn with its charge: it has one bond more than the neutral one, and that is all its charge says. */
const onium = (i: number, s: FaceOnSystem, atoms: readonly FaceOnAtom[], bonds: readonly FaceOnBond[]): boolean => GROUP_15.has(atoms[i].el) && atoms[i].charge === 1 && !atoms[i].radical && ringOfFive(s, bonds);

/** Of a chain of four atoms or more with a line to each, one of its atoms between two double bonds, the two at its ends: the metal is in the chain's plane, on them as in the ring they make (a metallacyclocumulene), and over none of it. */
function endsInPlane(s: FaceOnSystem, bonds: readonly FaceOnBond[], orders: readonly number[]): ReadonlySet<number> {
  if (s.atoms.length < 4 || !s.lines.length) return new Set();
  const near = new Map(s.atoms.map((i) => [i, [] as number[]]));
  bonds.forEach((b, k) => {
    if (!b.endpoints?.length && near.has(b.a) && near.has(b.b)) for (const i of [b.a, b.b]) near.get(i)!.push(orders[k]);
  });
  if (![...near.values()].some((of) => of.length === 2 && of.every((o) => o === 2))) return new Set();
  return new Set([...near].flatMap(([i, of]) => (of.length === 1 ? [i] : [])));
}

/** The atoms of `systems` whose electrons are the ligand's own (`own`): a multiple bond within the ligand, a charge or an unpaired electron; and the bonds an atom has but those to metals, its hydrogens stated with them (`bonded`). */
function ownElectrons(atoms: readonly FaceOnAtom[], bonds: readonly FaceOnBond[], orders: readonly number[], systems: readonly FaceOnSystem[]): { own: Set<number>; bonded: (i: number) => number } {
  const own = new Set(systems.flatMap((s) => s.atoms.filter((i) => (atoms[i].charge || atoms[i].radical) && !onium(i, s, atoms, bonds))));
  const taken = atoms.map((a) => a.hs ?? 0);
  bonds.forEach((b, k) => {
    if (b.hydrogen || lent(b) || metal.has(atoms[b.a]?.el ?? "") || metal.has(atoms[b.b]?.el ?? "")) return;
    for (const i of [b.a, b.b]) {
      taken[i] += orders[k] <= 3 ? orders[k] : 0;
      if (orders[k] >= 2 && orders[k] <= 3) own.add(i);
    }
  });
  return { own, bonded: (i) => taken[i] };
}

/**
 * What the metals take of the valence of the atoms bound to them face-on: by bond, of a line, in place of its order (`lines`: 0 or 1); and
 * by atom, of a multi-centre bond's (`held`: 1, or no entry). `orders` gives each bond's order, an aromatic one's as a Kekule structure has
 * it (./kekule `valenceOrders`). Null where nothing is bound so.
 */
export function faceOnValence(atoms: readonly FaceOnAtom[], bonds: readonly FaceOnBond[], orders: readonly number[]): { lines: ReadonlyMap<number, number>; held: ReadonlyMap<number, number> } | null {
  const systems = faceOnSystems(atoms, bonds);
  if (!systems.length) return null;
  const { own, bonded } = ownElectrons(atoms, bonds, orders, systems);
  const lines = new Map<number, number>();
  const held = new Map<number, number>();
  const shared = new Set<number>();
  for (const s of systems) {
    const ofAzolyl = azolyl(s, atoms, bonds, own);
    const ends = endsInPlane(s, bonds, orders);
    /** Whether the metal has an electron of atom `i`, its line `line`, where it is not the ligand's own. */
    const gives = (i: number, line: number | undefined): boolean => {
      const { el } = atoms[i];
      if (GROUP_14.has(el)) return true;
      if (GROUP_15.has(el) && bonded(i) > 2 + (atoms[i].charge ?? 0)) return false;
      return (ofAzolyl && GROUP_15.has(el)) || (line != null && !lent(bonds[line]) && el !== "B");
    };
    s.atoms.forEach((i, n) => {
      const line = s.lines[n] as number | undefined;
      const bondOfItsOwn = s.bridging || (ends.has(i) && !lent(bonds[line!]) && bonded(i) < 4);
      const takes = !shared.has(i) && (bondOfItsOwn || (!own.has(i) && gives(i, line))) ? 1 : 0;
      if (takes) shared.add(i);
      if (line != null) lines.set(line, takes);
      else if (takes) held.set(i, 1);
    });
  }
  return { lines, held };
}
