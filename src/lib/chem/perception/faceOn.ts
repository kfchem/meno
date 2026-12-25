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
 * - two carbons joined by a double bond, both with a line to the same transition metal, where the drawing says it is an alkene. By its lines alone it
 *   may as well be a metallacyclopropene - an alkyne's complex, or a benzyne's - which keeps its carbons as they are drawn. It is an alkene
 *   where its lines are dative or coordination bonds; where a carbon of it would have more than four bonds otherwise; where it has no other
 *   group, ethylene, as in Zeise's anion; or where its ligand is bound to the metal face-on elsewhere as well, as cycloocta-1,5-diene is.
 *   Any other is left as it is drawn, and so are two atoms joined by a single bond, a metallacyclopropane, and a C=O or a C=N;
 * - the atoms of a multi-centre bond.
 *
 * What the metal takes (`faceOnValence`): of an atom with a double or a triple bond of its own, a charge or an unpaired electron, nothing -
 * its electrons are the ligand's own; nor of a boron, which has none left over: each of its three is in a bond (a borole's B-H). Of one with none of these - the fifth carbon of a cyclopentadienyl drawn with its two double bonds, an
 * allyl's end, each atom of a ring drawn with no double bonds - one, over all the metals it is so bound to: the ring's odd electron, shared
 * with the metal as a bond is.
 */
import { metal, transitionMetal } from "./elements";

/** An atom as this reads it: its element, its charge and its unpaired electrons. */
export type FaceOnAtom = { el: string; charge?: number; radical?: string };
/** A bond as this reads it: its atoms by index, its order (4 aromatic), its kind, and, of a multi-centre bond, the atoms it binds by index. */
export type FaceOnBond = { a: number; b: number; order: number; dative?: boolean; coordination?: boolean; hydrogen?: boolean; endpoints?: readonly number[]; attach?: "all" | "any" };
/** A ligand bound face-on: its metal, its atoms, and the lines from the metal to them, by the bonds' indices - none for a multi-centre bond's. */
export type FaceOnSystem = { metal: number; atoms: number[]; lines: number[] };

/** The atoms a multi-centre bond binds, by their index (`at`, by id), to hand on with its bond; nothing of any other bond. */
export function boundAt(b: { endpoints?: readonly number[]; attach?: "all" | "any" }, at: ReadonlyMap<number, number>): Pick<FaceOnBond, "endpoints" | "attach"> {
  return b.endpoints?.length ? { endpoints: b.endpoints.flatMap((id) => at.get(id) ?? []), ...(b.attach ? { attach: b.attach } : {}) } : {};
}

const lent = (b: FaceOnBond) => !!b.dative || !!b.coordination;
/** The elements with no pair of their own to keep a hydrogen by: an atom of one, bound through a multi-centre bond with no double bond of its own, shares an electron with the metal; a pyrrole's N-H does not. */
const GROUP_14 = new Set(["C", "Si", "Ge"]);

/** Each ligand bound face-on, by the metal's place among the atoms and the ligand's first atom. */
export function faceOnSystems(atoms: readonly FaceOnAtom[], bonds: readonly FaceOnBond[]): FaceOnSystem[] {
  const isMetal = atoms.map((a) => metal.has(a.el));
  if (!isMetal.includes(true)) return [];
  const out: FaceOnSystem[] = [];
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
  const metalsOf = (i: number) => [...lines].flatMap(([m, at]) => (at.has(i) ? [m] : []));
  for (const [m, at] of [...lines].sort((p, q) => p[0] - q[0])) {
    const found: number[][] = [];
    const pairs: { atoms: [number, number]; bond: number }[] = [];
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
    const said = pairs.filter(({ atoms: [p, q], bond }) => {
      if (bonds[bond].order === 3) return true;
      if (lent(bonds[at.get(p)!]) && lent(bonds[at.get(q)!])) return true;
      // (on two metals, a C=C is as good an alkyne's as an alkene's)
      if (metalsOf(p).length > 1 || metalsOf(q).length > 1) return false;
      const own = [p, q].map((i) => within.get(i)!);
      if (own.every((ks) => ks.length === 1)) return true;
      if (own.some((ks) => ks.reduce((sum, k) => sum + (bonds[k].order > 3 ? 1 : bonds[k].order), 1) > 4)) return true;
      const ligand = new Set(reached(p, () => true));
      return found.some((run) => ligand.has(run[0])) || pairs.some((o) => o.bond !== bond && ligand.has(o.atoms[0]));
    });
    for (const run of [...found, ...said.map((p) => p.atoms as number[])]) out.push({ metal: m, atoms: run, lines: run.map((i) => at.get(i)!) });
  }
  return out;
}

/**
 * What the metals take of the valence of the atoms bound to them face-on: by bond, of a line, in place of its order (`lines`: 0 or 1); and
 * by atom, of a multi-centre bond's (`held`: 1, or no entry). `orders` gives each bond's order, an aromatic one's as a Kekule structure has
 * it (./kekule `valenceOrders`). Null where nothing is bound so.
 */
export function faceOnValence(atoms: readonly FaceOnAtom[], bonds: readonly FaceOnBond[], orders: readonly number[]): { lines: ReadonlyMap<number, number>; held: ReadonlyMap<number, number> } | null {
  const systems = faceOnSystems(atoms, bonds);
  if (!systems.length) return null;
  // (an atom whose electrons are the ligand's own: a multiple bond within its ligand, a charge or an unpaired electron)
  const own = new Set(systems.flatMap((s) => s.atoms).filter((i) => atoms[i].charge || atoms[i].radical));
  bonds.forEach((b, k) => {
    if (b.hydrogen || lent(b) || orders[k] < 2 || orders[k] > 3 || metal.has(atoms[b.a]?.el ?? "") || metal.has(atoms[b.b]?.el ?? "")) return;
    own.add(b.a);
    own.add(b.b);
  });
  const lines = new Map<number, number>();
  const held = new Map<number, number>();
  const shared = new Set<number>();
  for (const s of systems)
    s.atoms.forEach((i, n) => {
      const line = s.lines[n] as number | undefined;
      const takes = !own.has(i) && !shared.has(i) && (GROUP_14.has(atoms[i].el) || (line != null && !lent(bonds[line]) && atoms[i].el !== "B")) ? 1 : 0;
      if (takes) shared.add(i);
      if (line != null) lines.set(line, takes);
      else if (takes) held.set(i, 1);
    });
  return { lines, held };
}
