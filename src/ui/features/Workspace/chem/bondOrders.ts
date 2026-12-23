/**
 * A molecule in 3D's bond orders and hydrogens, where its file leaves them
 * out (docs/WORKSPACE.md, *Hydrogens and bond orders*). Given from a SMILES,
 * they are Meno's own reading of it, laid on the molecule's atoms
 * (lib/chem/ordersFromSmiles): no plugin is asked. Found from its shape, they
 * are asked of the plugin that draws a molecule in 3D as a formula (the
 * "drawing" role: RDKit's), by the request the formula's bond orders are
 * found by (`drawing_of`, `perceive`).
 *
 * Found from its shape, the orders are learnt of the molecule rather than
 * done to it: no undo step of their own, and only where the plugin is at
 * hand already - nothing is set up because a file was opened. Given from a
 * SMILES or from the wwPDB's Chemical Component Dictionary, or hydrogens
 * added, they are the chemist's edits, and undone.
 */
import { useEffect, useRef } from "react";
import { chemAtHand, chemWorker } from "../../../../lib/roles/worker";
import type { ChemClient } from "../../../../lib/roles/client";
import { useEditor, useEditorStore, type EditorStore } from "../store";
import type { Molecule3D } from "../store/types";
import { blockOf, bondsAmong, hasHydrogens, ligandGroups, MOST_PERCEIVED, partOf, stillUnknown, withComponents, withOrders, withPartOrders } from "../utils/completeness";
import { ordersFromGeometry } from "../../../../lib/chem/ordersFromGeometry";
import { ordersFromSmiles as ordersOfSmiles, SmilesNotIts, type Unclear } from "../../../../lib/chem/ordersFromSmiles";
import { endedOnce, SmilesNotRead } from "../../../../lib/chem/smilesWhy";
import { lacksHydrogens } from "../../../../lib/chem/skeleton";
import { componentsNamed } from "../../../../lib/net/components";
import { isWater } from "../../../../lib/chem/biopolymer";
import { atomCalled, bondedOut, calledIn } from "./bondedOut";

/** What is asked of the plugin, and how long it may take, in ms. */
const ORDERS_MS = 30_000;

/**
 * A molecule's bond orders found from where its atoms stand, as its first
 * frame has them: its ligands' still unknown, for a PDB entry, each alone;
 * else all of it - where it has hydrogens (the plugin's method works from
 * them) and not too many atoms. What is found is learnt of
 * the molecule; what is not stays unknown, and it says so.
 */
export async function perceiveOrders(store: EditorStore, m: Molecule3D, chem: ChemClient): Promise<void> {
  // (a ligand's given from a SMILES, or found before, stay as they are)
  const open = new Set(stillUnknown(m));
  const parts = m.biopolymer ? ligandGroups(m).filter((g) => open.has(g[0])) : [m.atoms.map((_, i) => i)];
  // (none it could be asked of: nothing learnt - unknown, as it was)
  const asked = (atoms: number[]) => atoms.length <= MOST_PERCEIVED && hasHydrogens(m, atoms);
  if (!open.size || !parts.some(asked)) return;
  const found: { atoms: number[]; molblock: string }[] = [];
  const unknown: number[] = [];
  for (const atoms of parts) {
    if (!asked(atoms)) {
      unknown.push(...atoms);
      continue;
    }
    const block = blockOf(m, atoms);
    try {
      const r = await chem.request("drawing_of", { molblock: block.molblock, perceive: true }, ORDERS_MS);
      if (r.perceived) found.push({ atoms: block.atoms, molblock: r.molblock });
      else unknown.push(...atoms);
    } catch {
      unknown.push(...atoms);
    }
  }
  store.getState().learnMolecule3d(m.id, (cur) => {
    let next = cur;
    const left = [...unknown];
    // (heavy atoms back, in their order: drawing_of leaves the hydrogens out -
    // an answer of other atoms is none)
    for (const f of found) {
      const given = withOrders(next, f.atoms, f.molblock, true);
      if (given) next = given;
      else left.push(...f.atoms);
    }
    const { unknownOrders: _was, ...rest } = next;
    if (!left.length) return { ...rest, bondOrders: "perceived" };
    // (a PDB entry's ligands: those still unknown, by their atoms)
    return cur.biopolymer ? { ...rest, bondOrders: "unknown", unknownOrders: left.sort((p, q) => p - q) } : { ...rest, bondOrders: "unknown" };
  });
}

/**
 * Each molecule in 3D whose bond orders are unknown, its orders sought
 * once - as it comes into the workspace, opened or pasted - where the
 * plugin is at hand.
 */
export function useBondOrders() {
  const store = useEditorStore();
  const molecules = useEditor((s) => s.molecules3d);
  // (each molecule once, by its atoms: an edit of it makes it another)
  const asked = useRef(new WeakSet<object>());
  useEffect(() => {
    const wanted = molecules.filter((m) => m.bondOrders === "unknown" && !asked.current.has(m.atoms));
    if (!wanted.length) return;
    for (const m of wanted) asked.current.add(m.atoms);
    void (async () => {
      if (!(await chemAtHand("drawing").catch(() => false))) return;
      const chem = await chemWorker("drawing").catch(() => null);
      if (!chem) return;
      for (const m of wanted) await perceiveOrders(store, m, chem);
    })();
  }, [molecules, store]);
}

/**
 * The bond orders of a molecule's ligand - the one `atom` is part of, for
 * a PDB entry; else all of it - and its atoms' charges, given from a SMILES
 * of it (lib/chem/ordersFromSmiles), as one undo step. Answers with what
 * the chemist is to know of them (`unclearSaid`: a configuration the
 * molecule's places do not show clearly), null where there is nothing.
 * Throws, changing nothing, where the SMILES cannot be read
 * (`SmilesNotRead`) or is not the ligand's (`SmilesNotIts`).
 */
export async function ordersFromSmiles(store: EditorStore, id: number, atom: number | null, smiles: string): Promise<string | null> {
  const m = store.getState().molecules3d.find((x) => x.id === id);
  const atoms = m && partOf(m, atom);
  if (!m || !atoms) throw new Error("Point at the ligand whose bond orders these are.");
  const called = m.biopolymer ? "the ligand" : "the molecule";
  const at = new Map(atoms.map((i, k) => [i, k]));
  const nameOf = calledIn(m, atoms);
  const name = (k: number) => nameOf(atoms[k]);
  const round = m.biopolymer && { out: bondedOut(m, atoms).map((b) => ({ atom: at.get(b.atom)!, to: atomCalled(m, b.to) })), name };
  const r = ordersOfSmiles(
    atoms.map((i) => m.atoms[i]),
    bondsAmong(m, atoms),
    smiles.trim(),
    called,
    round,
  );
  store.getState().changeMolecule3d("set bond orders", id, (cur) => {
    const next = withPartOrders(
      cur,
      atoms,
      r.bonds.map((b) => b.order),
      r.charges,
      r.bonds.map((b) => b.a1),
    );
    const left = (cur.biopolymer ? stillUnknown(cur) : []).filter((i) => !atoms.includes(i));
    const { unknownOrders: _was, ...rest } = withOrdersBy(next, atoms, "assigned");
    // (all of it given, or every ligand's: known now)
    return left.length ? { ...rest, bondOrders: "unknown", unknownOrders: left } : { ...rest, bondOrders: "assigned" };
  });
  return unclearSaid(r.unclear, name, called);
}

/** Names as a sentence lists them: "C4", "C4 and C7", "C4, C7 and C9". */
const listed = (names: readonly string[]) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0]);

/**
 * What is said of the configurations a SMILES writes that the molecule's places do not show clearly: the orders are given - a centre that
 * lies nearly flat is no reason to refuse them - but the molecule in 3D may be another stereoisomer than the SMILES's. First those that
 * lean to the opposite one, said as such. Null where there are none.
 */
export function unclearSaid(unclear: readonly Unclear[], name: (atom: number) => string, called: string): string | null {
  if (!unclear.length) return null;
  const bond = (x: Unclear) => x.kind === "double";
  const other = `the opposite configuration from the SMILES's: ${called} in 3D may be another stereoisomer.`;
  const taken = (many: boolean) => (many ? "they are taken as the SMILES writes them." : "it is taken as the SMILES writes it.");
  const turned = "turned about half way between cis and trans in the coordinates";
  const lines: [which: (x: Unclear) => boolean, said: (names: string, many: boolean) => string][] = [
    [(x) => x.leans === "opposite" && !bond(x), (n, many) => `${n} ${many ? "are" : "is"} nearly flat in the coordinates, and ${many ? "lean" : "leans"} to ${other}`],
    [(x) => x.leans === "opposite" && bond(x), (n, many) => `${n} ${many ? "are" : "is"} ${turned}, and ${many ? "lean" : "leans"} to ${other}`],
    [(x) => x.leans === "written" && !bond(x), (n, many) => `${n} ${many ? "are" : "is"} nearly flat in the coordinates, which do not show ${many ? "their configurations" : "its configuration"} clearly: ${taken(many)}`],
    [(x) => x.leans === "written" && bond(x), (n, many) => `${n} ${many ? "are" : "is"} ${turned}: ${taken(many)}`],
    [(x) => x.leans === "neither", (n, many) => `the coordinates do not show the ${many ? "configurations" : "configuration"} of ${n}: ${taken(many)}`],
  ];
  const sentences = lines.flatMap(([which, said]) => {
    const of = unclear.filter(which).map((x) => (bond(x) ? `the double bond ${x.atoms.map(name).join("=")}` : name(x.atoms[0])));
    return of.length ? [said(listed(of), of.length > 1)] : [];
  });
  return ["The bond orders are given.", ...sentences.map((x) => x[0].toUpperCase() + x.slice(1))].join(" ");
}

/**
 * Why no bond orders were given from a SMILES, as its card says it (../OrdersCard), and the characters of the SMILES that show it, where
 * some do (`place`: from `at`, `length` of them): a SMILES that cannot be read by the sentence it is given everywhere, one that is not
 * the molecule's by how it differs.
 */
export function ordersRefused(e: unknown): { error: string; place?: { at: number; length: number } } {
  if (e instanceof SmilesNotRead) return { error: e.message, place: { at: e.at, length: e.length } };
  const error = `No bond orders could be given: ${endedOnce(e instanceof Error ? e.message : String(e))}`;
  return e instanceof SmilesNotIts && e.at != null ? { error, place: { at: e.at, length: e.length ?? 0 } } : { error };
}

/**
 * The bond orders of a molecule's ligand - the one `atom` is part of, for
 * a PDB entry; else all of it - estimated from its atoms' distances and
 * shape (lib/chem/ordersFromGeometry), as one undo step. Throws, changing
 * nothing, where they cannot all be told so: they stay unknown, and say so.
 */
export function estimateOrders(store: EditorStore, id: number, atom: number | null): void {
  const m = store.getState().molecules3d.find((x) => x.id === id);
  const atoms = m && partOf(m, atom);
  if (!m || !atoms) throw new Error("Point at the ligand whose bond orders these are.");
  const r = ordersFromGeometry(
    atoms.map((i) => m.atoms[i]),
    bondsAmong(m, atoms),
  );
  if (!r.decided) throw new Error("Some of these bond orders cannot be told from the distances: give them from a SMILES.");
  store.getState().changeMolecule3d("set bond orders", id, (cur) => {
    const next = withPartOrders(cur, atoms, r.orders, r.charges);
    const left = (cur.biopolymer ? stillUnknown(cur) : []).filter((i) => !atoms.includes(i));
    const { unknownOrders: _was, ...rest } = withOrdersBy(next, atoms, "estimated");
    return left.length ? { ...rest, bondOrders: "unknown", unknownOrders: left } : { ...rest, bondOrders: "estimated" };
  });
}

/** Whether a part of a molecule (`atoms`) can be given its bond orders from a SMILES: they are unknown there. */
export function canGiveOrders(m: Molecule3D, atoms: readonly number[] | null): boolean {
  return !!atoms?.length && stillUnknown(m).includes(atoms[0]);
}

/**
 * A PDB entry's ligand's bond orders said to have come from where they did
 * (`by`), by its residues (Molecule3D `ligandOrders`): how its card starts
 * (chem/protonate). A molecule that is not an entry says it by its own
 * `bondOrders`.
 */
export function withOrdersBy(m: Molecule3D, atoms: readonly number[], by: "assigned" | "dictionary" | "estimated"): Molecule3D {
  const bp = m.biopolymer;
  if (!bp) return m;
  const residues = new Set(atoms.map((i) => bp.residueOf[i]));
  return { ...m, ligandOrders: { ...m.ligandOrders, ...Object.fromEntries([...residues].map((r) => [r, by])) } };
}

/** Whether a part of a molecule (`atoms`) can be given its hydrogens: its bond orders known, it has none yet, and the molecule has one frame. */
export function canAddHydrogens(m: Molecule3D, atoms: readonly number[] | null): boolean {
  if (!atoms?.length || m.frames?.length || hasHydrogens(m, atoms)) return false;
  return !stillUnknown(m).includes(atoms[0]);
}

/** Whether a part of a molecule (`atoms`) waits for its bond orders alone to be given its hydrogens: it is a skeleton (lib/chem/skeleton), its orders unknown, and the molecule has one frame. */
export function hydrogensWaitForOrders(m: Molecule3D, atoms: readonly number[] | null): boolean {
  if (!atoms?.length || m.frames?.length || m.wholeWithoutH) return false;
  return stillUnknown(m).includes(atoms[0]) && lacksHydrogens(m.atoms, m.bonds, true, atoms);
}

/**
 * A PDB entry's residues - its chains' and its ligands' - given their bond
 * orders and charges from the wwPDB's Chemical Component Dictionary, as
 * one undo step: each component fetched once, asking first the first time
 * (lib/net/components). Null where the chemist said no to the network; else how
 * many residues were given, of how many it has, and the names the
 * dictionary has no component for.
 */
export async function ordersFromDictionary(store: EditorStore, id: number): Promise<{ given: number; of: number; absent: string[] } | null> {
  const m = store.getState().molecules3d.find((x) => x.id === id);
  if (!m?.biopolymer) throw new Error("Only a PDB entry's residues are in the dictionary.");
  const residues = m.biopolymer.residues.filter((r) => !isWater(r));
  const looked = await componentsNamed(residues.map((r) => r.name));
  if (!looked) return null;
  let given = 0;
  store.getState().changeMolecule3d("set bond orders", id, (cur) => {
    const r = withComponents(cur, looked.components);
    if (!r?.given.length) return cur;
    given = r.given.length;
    // (its ligands' given so, each by its residues)
    const done = new Set(r.given);
    const ligands = ligandGroups(r.molecule).flat().filter((i) => done.has(cur.biopolymer!.residueOf[i]));
    return withOrdersBy(r.molecule, ligands, "dictionary");
  });
  return { given, of: residues.length, absent: looked.absent };
}

/** Whether a molecule's bond orders can be given from the dictionary: a PDB entry whose ligands' are unknown, or its chains' not given from it. */
export function canAskDictionary(m: Molecule3D): boolean {
  if (!m.biopolymer?.residues.some((r) => !isWater(r))) return false;
  return stillUnknown(m).length > 0 || m.chainOrders !== "dictionary";
}
