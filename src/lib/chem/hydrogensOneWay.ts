/**
 * Whether a molecule without its hydrogens can take them in one way only
 * (docs/WORKSPACE.md, *Hydrogens that can go on in one way only*): toluene
 * can, acetic acid, triethylamine and 2-pyridone cannot - each has two
 * forms or more, which differ in a hydrogen's place or in charge.
 *
 * A list of what is known to have one, never of what has two: an atom or a
 * group that is not in it leaves the molecule to be asked about, or
 * refused, as every skeleton is (./skeleton). So a molecule that would take
 * them in one way may still be refused; one that might not is never given
 * any. The hydrogens go on carbon, on silicon, on an alcohol's O, on an
 * amide's N and on a pyrrole's, and nowhere else; and every atom that takes
 * none has to be one whose lone pairs are no base to speak of.
 *
 * Pure: over atoms and bonds, the orders known.
 */
import { mostBonds } from "./perception/hydrogens";
import { orderFromLength } from "./ordersFromGeometry";
import { aromaticIn } from "./perception/flatRings";
import { smallestRings } from "./perception/rings";
import { SINGLE_MOST, wantsHydrogens, type SkeletonAtom, type SkeletonBond } from "./skeleton";

const HALOGEN: ReadonlySet<string> = new Set(["F", "Cl", "Br", "I"]);
/** The elements it may hold, no metal among them. */
const KNOWN: ReadonlySet<string> = new Set(["C", "N", "O", "S", "Se", "P", "Si", "B", ...HALOGEN]);

/**
 * Whether `atoms`, joined by `bonds` - single, double and triple, an aromatic ring's drawn so - can take the hydrogens their valences
 * leave room for (`hydrogens`, of each) in that one way only. `aromatic`, whether the file gave its rings' bonds as aromatic: which of a
 * ring's nitrogens has the hydrogen is then not said.
 */
export function oneWayOnly(atoms: readonly SkeletonAtom[], bonds: readonly SkeletonBond[], hydrogens: readonly number[], aromatic = false): boolean {
  if (!hydrogens.some((h) => h > 0) || bonds.some((b) => ![1, 2, 3].includes(b.order))) return false;
  const near: { to: number; order: number }[][] = atoms.map(() => []);
  for (const b of bonds) {
    near[b.a1].push({ to: b.a2, order: b.order });
    near[b.a2].push({ to: b.a1, order: b.order });
  }
  const el = (i: number) => atoms[i].el;
  const charge = (i: number) => atoms[i].charge ?? 0;
  const single = (i: number) => near[i].every((b) => b.order === 1);
  const doubleTo = (i: number, ...els: string[]) => near[i].some((b) => b.order === 2 && els.includes(el(b.to)));
  const to = (i: number, ok: (j: number) => boolean) => near[i].filter((b) => ok(b.to)).map((b) => b.to);
  const allTo = (i: number, ...els: string[]) => near[i].every((b) => els.includes(el(b.to)));

  const rings = smallestRings(atoms.length, bonds.map((b) => [b.a1, b.a2] as const));
  const onAromatic = aromaticIn(atoms, bonds.map((b) => ({ a: b.a1, b: b.a2, order: b.order })), rings);
  const aryl = (i: number) => el(i) === "C" && onAromatic.has(i);
  /** A pyrrole's N: the one atom but carbon of an aromatic ring of five. */
  const pyrroles = (i: number) => onAromatic.has(i) && rings.some((r) => r.length === 5 && r.includes(i) && r.every((j) => (j === i ? true : aryl(j) && !doubleTo(j, "O", "N", "S"))));
  const acyl = (i: number) => el(i) === "C" && doubleTo(i, "O");
  /** How strongly an atom makes the hydrogen beside it an acid's: two of these together, and it may be gone. */
  const pull = (i: number): number => {
    if (el(i) === "C") return acyl(i) || doubleTo(i, "N", "S") || near[i].some((b) => b.order === 3 && el(b.to) === "N") ? 1 : 0;
    if (el(i) === "S" || el(i) === "P") return doubleTo(i, "O") ? 1 : 0;
    // (a nitro's or a nitroso's: one is enough)
    return el(i) === "N" && doubleTo(i, "O") ? 2 : 0;
  };
  const halogenated = (i: number) => el(i) === "C" && to(i, (j) => HALOGEN.has(el(j))).length > 1;
  const cyano = (i: number) => el(i) === "C" && near[i].some((b) => b.order === 3 && el(b.to) === "N");
  const pulls = (of: readonly number[], by: (j: number) => number) => of.reduce((n, j) => n + by(j), 0);
  const length = (i: number, j: number) => Math.hypot(atoms[i].x - atoms[j].x, atoms[i].y - atoms[j].y, atoms[i].z - atoms[j].z);
  /** Its neighbours stand as a saturated atom's do: not flat, not in a line, no bond to C, N or O as short as a double one - a benzene ring whose file calls each of its bonds single. */
  const standsSaturated = (i: number) =>
    wantsHydrogens(atoms, i, near[i].map((b) => b.to)) && near[i].every((b) => !["C", "N", "O"].includes(el(b.to)) || (orderFromLength(el(i), el(b.to), length(i, b.to)) ?? 1) < SINGLE_MOST);

  /** One that has a charge: a nitro's, an N-oxide's of a ring's, an azide's or an isocyanide's, or an onium's or a borate's with four bonds. */
  const chargedAsKnown = (i: number): boolean => {
    if (hydrogens[i]) return false;
    const four = near[i].length === 4 && single(i);
    if (charge(i) === 1) {
      const beside = to(i, (j) => charge(j) === -1).length === 1;
      return (el(i) === "N" && ((four && allTo(i, "C")) || (beside && !single(i)))) || (el(i) === "P" && four && allTo(i, "C")) || (el(i) === "S" && beside && single(i) && near[i].length === 3);
    }
    if (charge(i) !== -1) return false;
    if (el(i) === "B") return four;
    const paired = near[i].length === 1 && charge(near[i][0].to) === 1;
    return paired && (el(i) === "O" || (el(i) === "N" && near[i][0].order === 2) || (el(i) === "C" && near[i][0].order === 3));
  };

  const carbon = (i: number): boolean => {
    if (!hydrogens[i]) return true;
    // (alone at the end of a bond more than single, to O, N or S: carbon monoxide or formaldehyde, a cyanide or hydrogen cyanide)
    if (near[i].length === 1 && near[i][0].order > 1 && el(near[i][0].to) !== "C") return false;
    if (!single(i)) return wantsHydrogens(atoms, i, near[i].map((b) => b.to));
    if (!standsSaturated(i)) return false;
    // (between two atoms with a pair each, one of them N: a carbene's as well as a CH2)
    if (to(i, (j) => el(j) === "N").length && to(i, (j) => !["C", "Si", "B"].includes(el(j))).length > 1) return false;
    return pulls(near[i].map((b) => b.to), pull) < 2;
  };
  const nitrogen = (i: number): boolean => {
    if (!single(i)) {
      if (hydrogens[i]) return false;
      // (a nitrile's; an azide's)
      return near[i].some((b) => (b.order === 3 && el(b.to) === "C") || (b.order === 2 && el(b.to) === "N" && charge(b.to) === 1));
    }
    if (!allTo(i, "C")) return false;
    if (pyrroles(i)) {
      // (which N has the hydrogen, where another could take it)
      return !hydrogens[i] || (!aromatic && atoms.every((a, j) => a.el !== "N" || single(j)));
    }
    const acyls = to(i, acyl);
    if (!hydrogens[i]) return acyls.length > 0;
    // (an imide's, an isatin's and a trifluoroacetamide's are acids)
    const others = to(i, (j) => !acyl(j));
    return acyls.length === 1 && others.every((j) => aryl(j) || single(j)) && near[acyls[0]].every((b) => b.to === i || !(acyl(b.to) || cyano(b.to) || halogenated(b.to)));
  };
  const oxygen = (i: number): boolean => {
    if (!hydrogens[i]) return !single(i) || (near[i].length === 2 && allTo(i, "C", "Si", "B", "P", "S"));
    const c = near[i][0].to;
    if (near[i].length !== 1 || el(c) !== "C" || charge(c) || !single(c)) return false;
    // (a chloral hydrate's, a cyanohydrin's and a perfluorinated alcohol's are acids near a phenol)
    return !to(c, (j) => HALOGEN.has(el(j))).length && pulls(to(c, (j) => j !== i), (j) => (cyano(j) ? 2 : el(j) === "O" || halogenated(j) ? 1 : pull(j))) < 2;
  };
  /** A triarylphosphine's; or one with a double bond to O or S. */
  const phosphorus = (i: number) => (single(i) ? near[i].length === 3 && near[i].every((b) => aryl(b.to)) : near[i].length === 4 && doubleTo(i, "O", "S"));

  return atoms.every((a, i) => {
    if (!KNOWN.has(a.el) || a.radical || !near[i].length) return false;
    // (more bonds than it can have: a bond or a charge of its file's is not as it should be)
    if (near[i].reduce((n, b) => n + b.order, hydrogens[i]) > (mostBonds(a.el, charge(i)) ?? 0)) return false;
    if (charge(i)) return chargedAsKnown(i);
    if (a.el === "C") return carbon(i);
    if (a.el === "Si") return single(i) && (!hydrogens[i] || standsSaturated(i));
    if (a.el === "N") return nitrogen(i);
    if (a.el === "O") return oxygen(i);
    if (hydrogens[i]) return false;
    if (a.el === "P") return phosphorus(i);
    if (a.el === "B") return single(i) && near[i].length === 3;
    return !HALOGEN.has(a.el) || (near[i].length === 1 && !["N", "O"].includes(el(near[i][0].to)));
  });
}
