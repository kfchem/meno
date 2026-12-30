/**
 * A molecule in 3D's bond orders and hydrogens, where its file leaves them
 * out (docs/WORKSPACE.md, *Hydrogens and bond orders*). Given from a SMILES,
 * they are Meno's own reading of it, laid on the molecule's atoms
 * (lib/chem/ordersFromSmiles): no plugin is asked. Found from its shape, they
 * are asked of the plugin that draws a molecule in 3D as a formula (the
 * "drawing" role: RDKit's) where it is at hand already, by the request the
 * formula's bond orders are found by (`drawing_of`, `perceive`) - nothing is
 * set up because a file was opened - and with none, or where the plugin
 * does not find them, they are Meno's own reading, the one its formula is
 * drawn from (lib/chem/drawingFrom3d). Orders that need a charge the file
 * does not give are not taken by themselves: the molecule's mark says them,
 * and its press takes them (./ordersOffered).
 *
 * Found from its shape, the orders are learnt of the molecule rather than
 * done to it: no undo step of their own. Given from a
 * SMILES or from the wwPDB's Chemical Component Dictionary, or hydrogens
 * added, they are the chemist's edits, and undone.
 */
import { useEffect, useRef } from "react";
import { chemAtHand, chemWorker } from "../../../../lib/roles/worker";
import type { ChemClient } from "../../../../lib/roles/client";
import { useEditor, useEditorStore, type EditorStore } from "../store";
import type { Molecule3D } from "../store/types";
import { blockOf, bondsAmong, hasHydrogens, ligandGroups, MOST_PERCEIVED, partOf, stillUnknown, withComponents, withOrders, withPartOrders } from "../utils/completeness";
import { idle } from "../../../../lib/core/idle";
import { drawingFrom3d } from "../../../../lib/chem/drawingFrom3d";
import { COORDINATION_BOND } from "../../../../lib/chem/molecule";
import { ordersFromGeometry } from "../../../../lib/chem/ordersFromGeometry";
import { isQuadruple } from "../../../../lib/chem/perception/graph";
import { metal } from "../../../../lib/chem/perception/elements";
import { NO_BOND, ordersFromSmiles as ordersOfSmiles, SmilesNotIts } from "../../../../lib/chem/ordersFromSmiles";
import { endedOnce, SmilesNotRead } from "../../../../lib/chem/smilesWhy";
import { lacksHydrogens } from "../../../../lib/chem/skeleton";
import { componentsNamed } from "../../../../lib/net/components";
import { isWater } from "../../../../lib/chem/biopolymer";
import { standardName } from "../../../../lib/chem/chainResidues";
import { atomCalled, bondedOut, calledIn } from "./bondedOut";
import { chargeWords } from "./formulaSaid";
import { offerOrders, type Offer } from "./ordersOffered";
import { frameBondsOf } from "../utils/molecule3d";
import { guessedSaid, ordersSaid } from "./ordersSaid";

/** What is asked of the plugin, and how long it may take, in ms. */
const ORDERS_MS = 30_000;

/** The bond orders found for some of a molecule's atoms, given to it: null where they are another molecule's. `own`: read by Meno, of the molecule as it was. */
type Found = { atoms: number[]; own?: true; give: (m: Molecule3D) => Molecule3D | null };

/** Meno's own reading of some of a molecule's atoms (`atoms`: all of it, or a PDB entry's ligand), where it is settled and the molecule can hold it - with the charge it needs that the file does not give (`charge`), if any; null, where it is not. */
function ordersRead(m: Molecule3D, atoms: number[]): (Found & { charge?: Offer["charge"] }) | null {
  if (!m.wholeWithoutH && lacksHydrogens(m.atoms, m.bonds, true, atoms)) return null;
  // (a ligand bonded to a chain is not whole without it: its atom there would be read as an ion's, or a double bond's)
  if (m.biopolymer && bondedOut(m, atoms).some((b) => !metal.has(m.atoms[b.atom].el))) return null;
  const part = atoms.map((i) => m.atoms[i]);
  const bonds = bondsAmong(m, atoms);
  const read = drawingFrom3d(part, bonds, part.flatMap((a) => [a.x, a.y, a.z]), m.wholeWithoutH, m.biopolymer ? undefined : m.calc);
  // (an atom whose hydrogens its bonds do not say - one of a ring on a metal, ferrocene's - would be another's in a file, which has no word for it)
  if (!read.clear || read.atoms.some((a) => a.valence != null)) return null;
  const charges = part.map((a) => a.charge ?? 0);
  for (const a of read.atoms) charges[a.from] = a.charge ?? 0;
  // (held to the charge and spin its calculation was run at; and a metal whose own charge the file does not give, but should, leaves it unknown)
  if (read.unsaid.ran || read.unsaid.ions.length) return null;
  const key = (p: number, q: number) => (p < q ? `${p} ${q}` : `${q} ${p}`);
  const orders = new Map(read.bonds.map((b) => [key(read.atoms[b.a].from, read.atoms[b.b].from), b.coordination ? COORDINATION_BOND : b.order]));
  const given = bonds.map((b, k) => (read.unbonded.includes(k) ? NO_BOND : (orders.get(key(b.a1, b.a2)) ?? b.order)));
  // (a metal's coordination bond from the atom that lends the pair, as everywhere)
  const first = bonds.map((b, k) => (given[k] === COORDINATION_BOND && metal.has(part[b.a1].el) && !metal.has(part[b.a2].el) ? b.a2 : b.a1));
  return { atoms, own: true, give: (cur) => withPartOrders(cur, atoms, given, charges, first), ...(read.unsaid.charge ? { charge: read.unsaid.charge } : {}) };
}

/** What some of a molecule's atoms are charged in all, as it says it. */
const chargeOf = (m: Molecule3D, atoms: readonly number[]) => atoms.reduce((sum, i) => sum + (m.atoms[i].charge ?? 0), 0);

/** Whether a molecule's frames have not all the same bonds - a reaction's path, a bond made or broken in a scan: then no one set of orders is all of its frames'. */
const bondsChange = (m: Molecule3D) => frameBondsOf(m)?.present.some((there) => there.includes(0)) ?? false;

/** How many ligands' charges a mark says, each in a line of its own. */
const LINES = 3;
/** What a molecule's mark says of the orders read with a charge: a PDB entry's ligands each by its name. */
function offeredWordsOf(m: Molecule3D, of: readonly Offer[]): string[] {
  const bp = m.biopolymer;
  if (!of.length) return [];
  if (!bp) return [...of.map((o) => chargeWords(o.charge)), "Click to set its bond orders with this charge."];
  const name = (o: Offer) => { const r = bp.residues[bp.residueOf[o.atoms[0]]]; return `${r.name} ${r.seq}${r.iCode}${r.chain ? ` (${r.chain})` : ""}`; };
  const more = of.length - LINES;
  return [
    ...of.slice(0, LINES).map((o) => `${name(o)}: ${chargeWords(o.charge)}`),
    ...(more > 0 ? [`${more} more ${more === 1 ? "ligand" : "ligands"} read with a charge the file does not give.`] : []),
    `Click to set ${of.length === 1 ? "its bond orders with this charge" : "their bond orders with these charges"}.`,
  ];
}

/** The longest Meno's readings hold the page before it has its turn, in ms: a file may hold many molecules. */
const HELD_MS = 12;
let turnedAt = -Infinity;
async function pageTurn() {
  if (performance.now() - turnedAt < HELD_MS) return;
  await idle();
  turnedAt = performance.now();
}

/**
 * A molecule's bond orders found from where its atoms stand, as its first
 * frame has them: its ligands' still unknown, for a PDB entry, each alone;
 * else all of it - where it has not too many atoms. By the plugin
 * (`chem`), whose method works from its hydrogens; with none, or where the
 * plugin leaves them unknown, by Meno, where they are settled
 * (`ordersRead`). What is found is learnt of the molecule; what is not
 * stays unknown, and it says so. What is found with another charge than the
 * file gives is not learnt: Meno's reading of it is said (./ordersOffered).
 * Of frames that have not all the same bonds nothing is sought.
 */
export async function perceiveOrders(store: EditorStore, m: Molecule3D, chem: ChemClient | null): Promise<void> {
  // (a ligand's given from a SMILES, or found before, stay as they are)
  const open = new Set(stillUnknown(m));
  const parts = m.biopolymer ? ligandGroups(m).filter((g) => open.has(g[0])) : [m.atoms.map((_, i) => i)];
  // (none it could be asked of: nothing learnt - unknown, as it was)
  const small = (atoms: number[]) => atoms.length <= MOST_PERCEIVED;
  if (!open.size || !parts.some(small) || bondsChange(m)) return;
  const found: Found[] = [];
  const offered: Offer[] = [];
  const unknown: number[] = [];
  for (const atoms of parts) {
    if (!small(atoms)) {
      unknown.push(...atoms);
      continue;
    }
    if (chem && hasHydrogens(m, atoms)) {
      const block = blockOf(m, atoms);
      const r = await chem.request("drawing_of", { molblock: block.molblock, perceive: true }, ORDERS_MS).catch(() => null);
      const its = r?.perceived ? withOrders(m, block.atoms, r.molblock, true) : null;
      const given = (m.biopolymer ? undefined : m.calc?.charge) ?? chargeOf(m, block.atoms);
      if (its && chargeOf(its, block.atoms) === given) {
        found.push({ atoms: block.atoms, give: (cur) => withOrders(cur, block.atoms, r!.molblock, true) });
        continue;
      }
    }
    await pageTurn();
    const read = ordersRead(m, atoms);
    if (read && !read.charge) found.push(read);
    else unknown.push(...atoms);
    if (read?.charge) offered.push({ atoms, charge: read.charge, give: read.give });
  }
  const now = () => store.getState().molecules3d.find((x) => x.id === m.id);
  const before = now();
  store.getState().learnMolecule3d(m.id, (cur) => {
    // (edited while it was read: Meno's readings are of it as it was, and it is asked again as it is now)
    const edited = cur.atoms !== m.atoms || cur.bonds !== m.bonds;
    const its = edited ? found.filter((f) => !f.own) : found;
    if (!its.length) return cur;
    let next = cur;
    const left = [...unknown, ...found.flatMap((f) => (its.includes(f) ? [] : f.atoms))];
    // (heavy atoms back, in their order: drawing_of leaves the hydrogens out -
    // an answer of other atoms is none)
    for (const f of its) {
      const given = f.give(next);
      if (given) next = given;
      else left.push(...f.atoms);
    }
    const { unknownOrders: _was, ...rest } = next;
    if (!left.length) return { ...rest, bondOrders: "perceived" };
    // (a PDB entry's ligands: those still unknown, by their atoms)
    return cur.biopolymer ? { ...rest, bondOrders: "unknown", unknownOrders: left.sort((p, q) => p - q) } : { ...rest, bondOrders: "unknown" };
  });
  // (of it as it is with the rest learnt; edited meanwhile, it is asked again)
  const after = now();
  if (after && before?.atoms === m.atoms && before.bonds === m.bonds) offerOrders(after, offered, offeredWordsOf(after, offered));
}

/**
 * Each molecule in 3D whose bond orders are unknown, its orders sought
 * once - as it comes into the workspace, opened or pasted: by the plugin
 * where it is at hand, else by Meno.
 */
export function useBondOrders() {
  const store = useEditorStore();
  const molecules = useEditor((s) => s.molecules3d);
  // (each molecule once, by its atoms: an edit of it makes it another - and once more as it is said to be whole without hydrogens)
  const asked = useRef(new WeakMap<object, boolean>());
  useEffect(() => {
    const wanted = molecules.filter((m) => m.bondOrders === "unknown" && asked.current.get(m.atoms) !== !!m.wholeWithoutH);
    if (!wanted.length) return;
    for (const m of wanted) asked.current.set(m.atoms, !!m.wholeWithoutH);
    void (async () => {
      const chem = (await chemAtHand("drawing").catch(() => false)) ? await chemWorker("drawing").catch(() => null) : null;
      for (const m of wanted) await perceiveOrders(store, m, chem);
    })();
  }, [molecules, store]);
}

/**
 * The bond orders of a molecule's ligand - the one `atom` is part of, for
 * a PDB entry; else all of it - and its atoms' charges and unpaired
 * electrons, given from a SMILES of it (lib/chem/ordersFromSmiles), as one
 * undo step. Answers with what the chemist is to know of them
 * (./ordersSaid), null where there is nothing.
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
      r.radicals,
      r.valences,
      r.bonds.map((b) => isQuadruple(b)),
    );
    const left = (cur.biopolymer ? stillUnknown(cur) : []).filter((i) => !atoms.includes(i));
    const { unknownOrders: _was, ...rest } = withOrdersBy(next, atoms, "assigned");
    // (all of it given, or every ligand's: known now)
    return left.length ? { ...rest, bondOrders: "unknown", unknownOrders: left } : { ...rest, bondOrders: "assigned" };
  });
  return ordersSaid(r, name, called, round?.out);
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
 * Answers with what the chemist is to know of them - where some rest on no
 * length, as atoms beside them stand where no bond has them (`guessedSaid`)
 * - null where there is nothing.
 */
export function estimateOrders(store: EditorStore, id: number, atom: number | null): string | null {
  const m = store.getState().molecules3d.find((x) => x.id === id);
  const atoms = m && partOf(m, atom);
  if (!m || !atoms) throw new Error("Point at the ligand whose bond orders these are.");
  const bonds = bondsAmong(m, atoms);
  const at = new Map(atoms.map((i, k) => [i, k]));
  const r = ordersFromGeometry(
    atoms.map((i) => m.atoms[i]),
    bonds,
    { held: new Set(bondedOut(m, atoms).flatMap((b) => (metal.has(m.atoms[b.to].el) ? [] : [at.get(b.atom)!]))) },
  );
  if (!r.decided) throw new Error("Some of these bond orders cannot be told from the distances: give them from a SMILES.");
  store.getState().changeMolecule3d("set bond orders", id, (cur) => {
    const next = withPartOrders(cur, atoms, r.orders, r.charges);
    const left = (cur.biopolymer ? stillUnknown(cur) : []).filter((i) => !atoms.includes(i));
    const { unknownOrders: _was, ...rest } = withOrdersBy(next, atoms, "estimated");
    return left.length ? { ...rest, bondOrders: "unknown", unknownOrders: left } : { ...rest, bondOrders: "estimated" };
  });
  if (!r.guessed.length) return null;
  const nameOf = calledIn(m, atoms);
  return guessedSaid(r.misread.map((k) => { const { a1, a2 } = bonds[k]; const [p, q] = [m.atoms[atoms[a1]], m.atoms[atoms[a2]]]; return { bond: `${nameOf(atoms[a1])}-${nameOf(atoms[a2])}`, length: Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) }; }));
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
  const looked = await componentsNamed(residues.map((r) => standardName(r.name)));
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

/** Whether a molecule's bond orders can be given from the dictionary: a PDB entry whose ligands' are unknown, or its chains' not given - from it, or with their hydrogens. */
export function canAskDictionary(m: Molecule3D): boolean {
  if (!m.biopolymer?.residues.some((r) => !isWater(r))) return false;
  return stillUnknown(m).length > 0 || !m.chainOrders;
}
