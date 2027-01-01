/**
 * A ring or chain bound to a metal through all its atoms (eta), as the
 * plugin that makes a structure in 3D is asked about it: by the CTfile's own
 * multi-centre bond - a bond from the metal to a star atom at the system's
 * centre, its ENDPTS the system's atoms, ATTACH=ALL ("CTfile Formats", the
 * V3000 bond block) - however the drawing says it:
 * - a haptic bond as drawn or read from a file, already one;
 * - a label that names a ligand bound so in a complex (Cp, allyl), bonded to
 *   a metal: written out as that ligand, not as the group the label names
 *   elsewhere (Cp as a group is cyclopentadienyl bound by one carbon) - as
 *   is any label that names a ligand only in a complex (CO, NH3, =CHPh),
 *   which is otherwise written as no element;
 * - a ring drawn with a bond from the metal to each of its atoms (ferrocene
 *   by hand), a chain of three or more so (an allyl), or an alkene's two
 *   carbons (lib/chem/perception/faceOn `faceOnSystems`): those bonds become
 *   one such bond, so that its atoms are not taken for carbons with a bond
 *   too many. Its atoms drawn with no double bond among them - a ring of
 *   single bonds, a line to each corner - are written with a Kekule
 *   structure's: the metal's lines gone, nothing else says they are not CH2.
 *
 * The drawing's own atoms keep their places in the block, the stars made
 * for it come after them, so that the 3D structure's atoms stay tied to the
 * drawing's by their place (make3d `moleculeOf`).
 */
import { boundLigandStructure } from "../../../../lib/chem/boundLigand";
import { elementBeside } from "../../../../lib/chem/labelOnBonds";
import { boundByName } from "../../../../lib/chem/ligands";
import { boundAt, faceOnSystems, type FaceOnBond } from "../../../../lib/chem/perception/faceOn";
import { AROMATIC_BOND, valenceOrders } from "../../../../lib/chem/perception/kekule";
import { setValenceOrder } from "../../../../lib/chem/molecule";
import { isMetal } from "../../../../lib/layout/perceive";
import { statedHydrogens } from "../../../../lib/layout/drawingOf";
import { readAs } from "./drawing";
import { valencesKept } from "./eta";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import type { Model } from "../store/types";

type Atom = Model["atoms"][number];
type Bond = Model["bonds"][number];

/** A label bonded to one metal that names a ligand only in a complex: written out as bound (lib/chem/boundLigand). */
function boundLigand(a: Atom, metal: Atom, { order, dative, coordination }: Bond): Atom["abbrev"] | null {
  return boundLigandStructure(a, { x: metal.x - a.x, y: metal.y - a.y, order, ...(dative ? { dative } : {}), ...(coordination ? { coordination } : {}) });
}

/**
 * The structure as the plugin is asked about it, with every eta system as
 * one multi-centre bond (above); the same structure where it has none.
 */
export function etaBound(part: Model): Model {
  return withoutStaleValence(etaBoundAsDrawn(part));
}

/**
 * A metal's valence as a drawing states it (`valence`: a SMILES's bracket
 * atom, a file's VAL - [Fe] in C[Fe]C is two) counts its bonds as drawn,
 * each a plain bond: where any of them binds a ligand written out (a label
 * bonded to it: Cp, cod, CO) or a ring or chain through all its atoms, they
 * are no such bonds, and the count no longer holds - left to the plugin,
 * it reads the metal as two-valent still and binds each Cp by one carbon,
 * an H on the metal. Left out, as for a metal drawn by hand; the drawing
 * keeps it. A label bound by one atom wherever it stands, PPh3, is written
 * out on the bond drawn: the count holds, and the metal's hydrides with it.
 */
function withoutStaleValence(m: Model): Model {
  const byId = new Map(m.atoms.map((a) => [a.id, a]));
  const ligandOf = (a: Atom | undefined, metal: Atom, b: Bond) => !!a && (a.el === "*" || !!a.abbrev || (!isElementSymbol(a.el) && !!boundLigand(a, metal, b)));
  const bound = new Set<number>();
  for (const b of m.bonds) {
    for (const [x, y] of [
      [b.a, b.b],
      [b.b, b.a],
    ]) {
      const metal = byId.get(x);
      if (metal?.valence != null && isMetal(readAs(metal)) && (b.endpoints?.length || ligandOf(byId.get(y), metal, b))) bound.add(x);
    }
  }
  if (!bound.size) return m;
  return { ...m, atoms: m.atoms.map((a) => (bound.has(a.id) ? (({ valence: _valence, ...rest }) => rest)(a) : a)) };
}

/**
 * The bonds' orders with a Kekule structure's double bonds between the atoms of each ligand bound face-on (`ligands`, by index) that have
 * none of their own: a cyclopentadienyl of single bonds given its two, an allyl its one. An atom with a charge, an unpaired electron or a
 * valence it states keeps its bonds as they are drawn.
 */
function withKekule(part: Model, bonds: readonly FaceOnBond[], ligands: readonly number[][]): Bond["order"][] {
  const open = new Set(ligands.flat().filter((i) => !part.atoms[i].charge && !part.atoms[i].radical && part.atoms[i].valence == null));
  const own = (b: FaceOnBond) => b.order !== 1 && !b.dative && !b.coordination && !b.hydrogen;
  for (const b of bonds) if (own(b)) [b.a, b.b].forEach((i) => open.delete(i));
  if (!open.size) return part.bonds.map((b) => b.order);
  const among = (b: FaceOnBond) => b.order === 1 && !b.dative && !b.coordination && !b.hydrogen && !b.endpoints?.length && open.has(b.a) && open.has(b.b);
  const orders = valenceOrders(
    part.atoms.map((a) => ({ el: readAs(a), ...(a.charge ? { charge: a.charge } : {}) })),
    bonds.map((b) => ({ a: b.a, b: b.b, order: among(b) ? AROMATIC_BOND : b.order })),
  );
  return part.bonds.map((b, k) => (among(bonds[k]) ? (orders[k] as Bond["order"]) : b.order));
}

function etaBoundAsDrawn(part: Model): Model {
  const byId = new Map(part.atoms.map((a) => [a.id, a]));
  const bondsAt = new Map<number, Bond[]>(part.atoms.map((a) => [a.id, []]));
  for (const b of part.bonds) for (const id of new Set([b.a, b.b])) bondsAt.get(id)?.push(b);
  // (a donor's bond to its metal written from the donor, as a coordination bond is read: from the atom that lends its pair)
  const fromDonor = new Map<number, number>();
  let atoms = part.atoms.map((a) => {
    if (a.abbrev || isMetal(a.el)) return a;
    const touching = bondsAt.get(a.id)!;
    if (touching.length !== 1) return a;
    const other = byId.get(touching[0].a === a.id ? touching[0].b : touching[0].a);
    if (!other || !boundByName(a.el, elementBeside({ to: other }) ?? "")) return a;
    const abbrev = boundLigand(a, other, touching[0]);
    if (abbrev?.lends?.[0]) fromDonor.set(touching[0].id, a.id);
    // (a charge set at the label is in the ligand written out, on the atom it is of)
    return abbrev ? { ...a, charge: undefined, abbrev } : a;
  });
  const flipped = (b: Bond): Bond => (fromDonor.get(b.id) === b.b ? { ...b, a: b.b, b: b.a } : b);
  // (rings, chains and alkenes bound face-on, drawn bond by bond to a metal or already by one bond)
  const index = new Map(part.atoms.map((a, i) => [a.id, i]));
  const input = part.bonds.map((b): FaceOnBond => ({ ...b, a: index.get(b.a)!, b: index.get(b.b)!, ...boundAt(b, index) }));
  const stated = statedHydrogens(part);
  const systems = faceOnSystems(part.atoms.map((a) => ({ el: readAs(a), x: a.x, y: a.y, ...(stated.has(a.id) ? { hs: stated.get(a.id) } : {}) })), input);
  if (!systems.length) return { ...part, atoms, bonds: part.bonds.map(flipped) };
  const orders = withKekule(part, input, systems.map((s) => s.atoms));
  const rings = systems.filter((s) => s.lines.length);
  const gone = new Set(rings.flatMap((r) => r.lines));
  // (a valence an atom states counts its bonds as drawn: less the lines gone from it)
  const less = new Map<number, number>();
  for (const k of gone) {
    const { a, b } = part.bonds[k];
    for (const id of [a, b]) less.set(id, (less.get(id) ?? 0) + setValenceOrder(part.bonds[k], readAs(byId.get(id)!)));
  }
  atoms = atoms.map((a) => (a.valence != null && less.has(a.id) && !isMetal(readAs(a)) ? { ...a, valence: Math.max(0, a.valence - less.get(a.id)!) } : a));
  const bonds: Bond[] = part.bonds.flatMap((b, k) => (gone.has(k) ? [] : [flipped(orders[k] === b.order ? b : { ...b, order: orders[k] })]));
  // (and one that would gain an H by its line going, a pyrrolyl's N or a phosphole's P, states the valence it has: the page's H are the block's)
  const kept = rings.length ? valencesKept(part, bonds, rings.map((r) => ({ metal: part.atoms[r.metal].id, atoms: r.atoms.map((i) => part.atoms[i].id) }))) : null;
  if (kept?.size) atoms = atoms.map((a) => (kept.has(a.id) ? { ...a, valence: kept.get(a.id)! } : a));
  let nextAtom = Math.max(...part.atoms.map((a) => a.id)) + 1;
  let nextBond = Math.max(0, ...part.bonds.map((b) => b.id)) + 1;
  const stars: Atom[] = [];
  for (const r of rings) {
    const ring = r.atoms.map((i) => part.atoms[i]);
    const star = {
      id: nextAtom++,
      el: "*",
      x: ring.reduce((s, a) => s + a.x, 0) / ring.length,
      y: ring.reduce((s, a) => s + a.y, 0) / ring.length,
    } as Atom;
    stars.push(star);
    bonds.push({
      id: nextBond++,
      a: part.atoms[r.metal].id,
      b: star.id,
      order: 1,
      coordination: true,
      endpoints: ring.map((a) => a.id),
      attach: "all",
    } as Bond);
  }
  atoms = [...atoms, ...stars];
  return { ...part, atoms, bonds };
}
