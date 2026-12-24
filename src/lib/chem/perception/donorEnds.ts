/**
 * The donors of a delocalised ligand, as identity compares them (docs/WORKFLOWS-FOUNDATION.md, *Which structures are the same is judged by
 * Meno's identity*): an acetylacetonate is drawn with one C-O and one C=O, and either oxygen may be the one drawn double. Two donors of one
 * element, each bonded to a metal or to a main-group atom of six bonds, one bonded to its ligand by a single and the other by a double bond,
 * change places where single and double bonds in turn lead from the one to the other: the same structure, its bonds drawn the other way.
 * Those bonds are then written as one kind (`AROMATIC`, as a ring's are whose bonds may be drawn either way), and those donors as one kind,
 * uncharged, each carrying how many of them there are, how many were drawn with the single bond, and their charge together. So
 * tris(acetylacetonato)cobalt has three like chelates and is one structure however each was drawn, and so with a dithiocarbamate, a
 * tropolonate, a chelating or bridging carboxylate, an amidinate, a porphyrin's four N.
 *
 * - Two elements never change places: an O and an N, joined so, stay as drawn, and a 3-aminoenone's two drawings stay two structures.
 * - A donor needs a lone pair to give when it is drawn with the double bond: an O, S, Se or Te has one group besides its metals, an N, P or
 *   As at most two, its hydrogens counted. So an alkoxide never takes part, nor a donor with an unpaired electron or a configuration.
 * - Each bond on the ways between them is a donor's own or lies in a ring of seven atoms or fewer, the metal counted: elsewhere a double
 *   bond can have a cis or trans, which one kind of bond does not say, and the drawings stay as they are.
 * - A charge or a double bond drawn on an atom that is bonded to no metal takes no part: a carbonate's third oxygen, a nitrate's.
 */
import { AROMATIC } from "./aromatic";
import { elementOf } from "./chalcogenEnds";
import { arrangedCentre, drawnRoundMetal } from "./elements";
import { factsOf, OPEN_RING } from "./facts";
import type { ChemAtom, ChemBond } from "./graph";
import type { SymmetryInput } from "./symmetry";

/** The donors that change places, by the most groups each may have besides its metals. */
const GROUPS_MOST: ReadonlyMap<string, number> = new Map([
  ["O", 1],
  ["S", 1],
  ["Se", 1],
  ["Te", 1],
  ["N", 2],
  ["P", 2],
  ["As", 2],
]);

type Graph = { atoms: readonly ChemAtom[]; bonds: readonly ChemBond[] };

/**
 * `form` - the aromatic form of `g`, atom for atom and bond for bond - with the donors of each delocalised ligand sharing their double bonds
 * and charges (see the file's header); `form` itself where there is none. `g` has its bonds as drawn, single and double. A complex written so has all
 * the symmetry it has (its donors not arranged, tris(hexafluoroacetylacetonato)cobalt goes onto itself in more than two million ways), and
 * its canonical search takes it by `alikeByFirst`.
 */
export function donorsShared<F extends Graph>(g: Graph, form: F): F & Pick<SymmetryInput, "alikeByFirst"> {
  if (!g.atoms.some((a) => arrangedCentre(elementOf(a.el), 6))) return form;
  const around: { to: number; bond: number }[][] = g.atoms.map(() => []);
  g.bonds.forEach((b, k) => {
    around[b.a].push({ to: b.b, bond: k });
    around[b.b].push({ to: b.a, bond: k });
  });
  const centre = g.atoms.map((a, i) => drawnRoundMetal.has(elementOf(a.el)) || arrangedCentre(elementOf(a.el), around[i].length));
  // (each donor, and whether it is drawn with the double bond)
  const doubled = new Map<number, boolean>();
  g.atoms.forEach((a, i) => {
    const most = GROUPS_MOST.get(elementOf(a.el));
    if (most == null || centre[i] || a.tetra || a.pi || a.el.includes(".")) return;
    const on = around[i].filter((e) => centre[e.to]);
    const groups = around[i].filter((e) => !centre[e.to]);
    if (!on.length || !groups.length || groups.length + (a.hs ?? 0) > most || on.some((e) => g.bonds[e.bond].order !== 1)) return;
    const doubles = groups.filter((e) => g.bonds[e.bond].order === 2).length;
    if (doubles + groups.filter((e) => g.bonds[e.bond].order === 1).length === groups.length && doubles <= 1) doubled.set(i, doubles === 1);
  });
  const elements = new Set([...doubled].flatMap(([i, two]) => (two ? [elementOf(g.atoms[i].el)] : [])));
  if (!elements.size || ![...doubled].some(([i, two]) => !two && elements.has(elementOf(g.atoms[i].el)))) return form;
  const facts = factsOf(g);
  // (a bond with no cis or trans to lose: a donor's own, or one in a small ring)
  const sideless = (k: number) => doubled.has(g.bonds[k].a) || doubled.has(g.bonds[k].b) || facts.inRingSmallerThan(k, OPEN_RING);
  const steps = (i: number, order: number) => around[i].filter((e) => !centre[i] && !centre[e.to] && g.bonds[e.bond].order === order);
  const shared = new Set<number>();
  const ends = new Map<number, string>();
  for (const el of elements) {
    const donors = [...doubled].flatMap(([i]) => (elementOf(g.atoms[i].el) === el ? [i] : []));
    // (from every donor drawn single: a single bond to an atom, its double bond on from there, and so on)
    const from = new Set(donors.filter((i) => !doubled.get(i)));
    for (const x of from) for (const { to: v } of steps(x, 1)) for (const { to: w } of steps(v, 2)) from.add(w);
    // (and back from every donor drawn double)
    const back = new Set(donors.filter((i) => doubled.get(i)));
    for (const w of back) for (const { to: v } of steps(w, 2)) for (const { to: x } of steps(v, 1)) back.add(x);
    // (each single bond and the double bond after it on a way from one of the first to one of the second: one system where they meet)
    const root = g.atoms.map((_, i) => i);
    const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i])));
    const ways: number[] = [];
    for (const x of from) {
      if (!back.has(x)) continue;
      for (const one of steps(x, 1))
        for (const two of steps(one.to, 2)) {
          if (!back.has(two.to)) continue;
          ways.push(one.bond, two.bond);
          root[find(one.to)] = find(x);
          root[find(two.to)] = find(x);
        }
    }
    // (a system is shared whole or not at all: how much of it is reached would turn on how it was drawn)
    const systems = new Map<number, number[]>();
    for (const k of ways) systems.set(find(g.bonds[k].a), [...(systems.get(find(g.bonds[k].a)) ?? []), k]);
    for (const [at, bonds] of systems) {
      if (!bonds.every(sideless)) continue;
      for (const k of bonds) shared.add(k);
      const own = donors.filter((i) => find(i) === at);
      const single = own.filter((i) => !doubled.get(i)).length;
      const charge = own.reduce((s, i) => s + (g.atoms[i].charge ?? 0), 0);
      for (const i of own) ends.set(i, `~d${own.length}s${single}q${charge}`);
    }
  }
  if (!shared.size) return form;
  return {
    ...form,
    alikeByFirst: true,
    atoms: form.atoms.map((a, i) => (ends.has(i) ? { ...a, el: a.el + ends.get(i), charge: 0 } : a)),
    bonds: form.bonds.map((b, k) => {
      if (!shared.has(k)) return b;
      const { stereo: _side, ...rest } = b;
      return { ...rest, order: AROMATIC };
    }),
  };
}
