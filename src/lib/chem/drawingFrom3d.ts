/**
 * A molecule in 3D read as the structure a drawing of it is laid out from (docs/WORKSPACE.md, *A drawing of a molecule in 3D*): its atoms,
 * its plain hydrogens counted on the atoms they are on, but the one that says the side of an imine's N-H; its bonds' orders and charges, as
 * the molecule has them, or - where every bond is single, as coordinates alone give them, and its hydrogens say that is not all - as its
 * shape gives them (./ordersFromGeometry); and its configuration, each centre's, double bond's and allene's read from where its atoms are (./cip/in3d `configuredIn3d`), with which donors of
 * a flat square or an octahedral metal stand across from each other. What a drawing does not say of it is told beside (`unsaid`). An order
 * its shape does not settle is left unknown, every bond single, and no charge given. Pure: no layout, no plugin.
 */
import { configuredIn3d, unreadIn3d } from "./cip/in3d";
import { electronsNear } from "./electronsNear";
import { elementOf } from "./elements";
import { arrangementsIn3d, shapedIn3d } from "./arrangement";
import { allylDoubles, allylSides } from "./perception/allylEnds";
import { ACROSS, boundThrough, degreesAt, facesOf, heldAxes, metalsIn, type Around, type Bound, type FaceApart } from "./heldIn3d";
import { identity, type IdentityInput } from "./identity";
import { oneQuestion, ranOut } from "./perception/symmetry";
import { disagreement, lengthsOff } from "./lengthsOff";
import { loneIons } from "./loneIons";
import { neutralCount, neutralState, nitrosylCation } from "./metalStates";
import { COORDINATION_BOND } from "./molecule";
import { ordersFromGeometry } from "./ordersFromGeometry";
import { rivalled } from "./orderRivals";
import { chargesPaired, dianionNear } from "./orderSettled";
import { AROMATIC, aromaticForm } from "./perception/aromatic";
import { metal } from "./perception/elements";
import { hydrogensFolded, plainHydrogenAtoms } from "./perception/fold";
import { isQuadruple } from "./perception/graph";
import { valenceCounts, valencesAt, type Radical } from "./perception/hydrogens";
import { kekuleOrders } from "./perception/kekule";
import { smallestRings } from "./perception/rings";
import { inSmallRing } from "./perception/stereo/candidates";
import { clearlyConfiguredFrom, type Place } from "./perception/stereo/from3d";
import { movingCN } from "./perception/stereo/movingCN";
import { heldOnMetals, tiesOf, withoutStanding } from "./perception/stereo/ties";
import { readsQuadruple } from "./quadrupleSgroup";
import { symmetryOrbits } from "../layout/canonical";
import { lacksHydrogens } from "./skeleton";

export type SolidAtom = { el: string; charge?: number; isotope?: number; radical?: Radical };
/** A bond in 3D: `quadruple`, one of order 3 that is said to be a quadruple one (./perception/graph `isQuadruple`). No places are read as one: it is the molecule's own word, and of two metals' bond alone (./quadrupleSgroup `readsQuadruple`). */
export type SolidBond = { a1: number; a2: number; order: number; quadruple?: boolean };

/** An atom of the drawing: which of the molecule's it is, and `valence` where its hydrogens are not those its bonds leave room for. */
export type ReadAtom = SolidAtom & { from: number; hs: number; valence?: number };
export type ReadBond = { a: number; b: number; order: 1 | 2 | 3; coordination?: true; quadruple?: true };

/** The charge and spin multiplicity a molecule's calculation was run at, where it has one that says them. */
export type Run = { charge?: number; multiplicity?: number };

/** What a molecule in 3D has that its drawing does not say: bonds that hold two rings turned, metals by element, metals on one face of a ring or chain whose two differ, metals whose charge no file of coordinates gives and the rest of the molecule asks for one, a net charge its reading needs and no file gives (`charge`), a molecule of oxygen, O=O, whose two unpaired electrons no bond's order says (`oxygen`: not where its calculation says its multiplicity), the charge and multiplicity its calculation was run at where it has not those. */
export type Unsaid = { axes: number; metals: string[]; hands: string[]; faces: FaceApart[]; ions: string[]; charge: NetCharge | null; oxygen: boolean; ran: Run | null; cut?: true };
/** The charge a molecule is read with (`read`) where the file gives another (`given`; 0, none); `radical`: with the file's, its electrons are odd. */
export type NetCharge = { read: number; given: number; radical: boolean };

/** The charge `read` has in all where its file's atoms (`given`) have another; null, where it is theirs. */
export function netCharge(given: readonly { charge?: number }[], read: readonly { charge?: number }[]): NetCharge | null {
  const [was, now] = [given, read].map((atoms) => atoms.reduce((sum, a) => sum + (a.charge ?? 0), 0));
  return now === was ? null : { read: now, given: was, radical: (now - was) % 2 !== 0 };
}

export type DrawingFrom3d = {
  atoms: ReadAtom[];
  bonds: ReadBond[];
  /** The same atoms and bonds, with their configuration, as the layout and the identity take them; one its places do not show clearly is not in it (`unread`). */
  input: IdentityInput & { arrangements?: { metal: number; pairs: [number, number][] }[] };
  /** The units its places give no sense clearly, open in the drawing, by the molecule's atoms: centres nearly flat; double bonds turned nearly a right angle, and allenes nearly flat, each by the two atoms of its (first) double bond. */
  unread: { centres: number[]; doubles: [number, number][]; axes: [number, number][] };
  /** The drawing's bonds, by their places in `bonds`, whose sides are drawn as they stand and are no configuration of its own: they move with a hydrogen (an amidine's C=N). */
  standing: number[];
  ordersUnknown: boolean;
  /** The molecule's bonds, by their numbers, that the reading takes for none (`heldBetween`). */
  unbonded: number[];
  /** The drawing's atoms where another compound, a double bond, a proton or two electrons away, fits the molecule's places about as well. */
  doubtful: number[];
  /** Whether its orders may be taken for the molecule's own: known, none doubtful, and no other compound near (`CLEAR`). */
  clear: boolean;
  unsaid: Unsaid;
};

const HYDROGEN_BOND = 10;
/** The atoms that hold a metal by a pair of theirs, two of them round one more. */
const HOLDS = new Set(["O", "N", "S", "Se"]);
/** A metal no further than this from the plane of an atom and the two beside it that hold the metal, in angstroms, is in their chelate's (0 in an acetate's); one on the face of an imidazolide's ring is 1.8 off it. */
const IN_PLANE = 0.8;
const ALKALI = new Set(["Li", "Na", "K", "Rb", "Cs"]);
/** The metals an anion's atoms hold as an ion: the alkali and alkaline earth metals, scandium, yttrium and the lanthanides. */
const IONIC = new Set([...ALKALI, ..."Mg Ca Sr Ba Sc Y La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu".split(" ")]);
/**
 * The single bonds, by their numbers, that a file's distances draw to a metal and that are none, the metal being as near as a bonded atom
 * may be to one so large:
 * - from a metal to the atom between two that hold it, all four in a plane: a carboxylate's carbon, a nitrate's nitrogen - sodium, 2.3
 *   angstroms from both oxygens of an acetate, is 2.6 from its carbon;
 * - from an ionic metal (`IONIC`) to the middle atom of an anion, however it stands to it, folded out of that plane or by one of its
 *   atoms alone: a carboxylate, a nitrate, a sulfate, a phosphate, a perchlorate, a tetrafluoroborate, a hexafluorophosphate. That atom
 *   has every bond it can without the metal's (`filled`), as no carbon of an alkyl, an aryl or a carbonyl has;
 * - from an alkali metal to another ionic metal, each held by an atom that is no metal: two sodiums across an alkoxide's oxygens.
 */
function heldBetween(atoms: readonly { el: string; x: number; y: number; z: number }[], bonds: readonly SolidBond[]): number[] {
  const isMetal = (i: number) => metal.has(atoms[i].el);
  const ofMetal = bonds.flatMap((b, k) => (b.order === 1 && isMetal(b.a1) !== isMetal(b.a2) ? [{ k, m: isMetal(b.a1) ? b.a1 : b.a2, i: isMetal(b.a1) ? b.a2 : b.a1 }] : []));
  if (!ofMetal.length) return [];
  const onMetal = new Set(ofMetal.map(({ m, i }) => `${m} ${i}`));
  const near: number[][] = atoms.map(() => []);
  for (const b of bonds) {
    if (b.order === HYDROGEN_BOND || isMetal(b.a1) || isMetal(b.a2)) continue;
    near[b.a1].push(b.a2);
    near[b.a2].push(b.a1);
  }
  // (whether an atom has every bond it can by those to atoms that are no metals: two atoms of an oxygen's kind bonded to it alone, and a third atom beside them; a boron's four; five or more)
  // (an atom with boron beside it may be a carborane's, which has more bonds than four and holds a metal over its open face)
  const inCage = (i: number) => near[i].some((j) => atoms[j].el === "B");
  const filled = (i: number) => (!inCage(i) && near[i].length > (atoms[i].el === "B" ? 3 : 4)) || (near[i].length > 2 && near[i].filter((j) => atoms[j].el !== "N" && HOLDS.has(atoms[j].el) && near[j].length === 1).length > 1);
  const held = new Set(ofMetal.map(({ m }) => m));
  const beside = bonds.flatMap((b, k) => (b.order === 1 && [b.a1, b.a2].every((i) => IONIC.has(atoms[i].el) && held.has(i)) && [b.a1, b.a2].some((i) => ALKALI.has(atoms[i].el)) ? [k] : []));
  const between = ofMetal.flatMap(({ k, m, i }) => {
    if (IONIC.has(atoms[m].el) && filled(i)) return [k];
    const [p, q, more] = near[i].filter((j) => HOLDS.has(atoms[j].el) && onMetal.has(`${m} ${j}`));
    if (q == null || more != null) return [];
    const [u, v, w] = [p, q, m].map((j) => [atoms[j].x - atoms[i].x, atoms[j].y - atoms[i].y, atoms[j].z - atoms[i].z]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    return Math.abs(n[0] * w[0] + n[1] * w[1] + n[2] * w[2]) <= IN_PLANE * Math.hypot(...n) ? [k] : [];
  });
  return [...beside, ...between].sort((p, q) => p - q);
}
/**
 * How much better than the nearest compound beside it a reading must fit to be taken for the molecule's own orders, where the hydrogens on
 * its carbons are not there: twice what a drawing asks, which is looked at, and these go on into files (`orderRivals`, `margin`).
 */
const CLEAR = 10;
/** An atom of two double bonds, or of a triple one, has its two neighbours at an angle of at least this, in degrees: 180, and little less in a ring - 163 of cyclonona-1,2-diene's allene, 156 of cyclooctyne's; a carbene's is 100 to 115. */
const STRAIGHT = 150;
/** The three angles about a carbon of three neighbours, in degrees all together: 360 where it is flat, 328 where it lacks a fourth; under this it is not flat (./ordersFromGeometry). */
const PYRAMID_SUM = 340;
/** A hydrogen bond from a cation to an anion this short, in angstroms, or shorter, is a proton that either may have (1.55 and up where it is the cation's, 1.2 where it is half way). */
const PROTON_NEAR = 1.5;
/** A chloride, bromide or iodide has its hydrogen further off by so much, in angstroms: by its radius more than an oxygen's. */
const FURTHER: Record<string, number> = { Cl: 0.36, Br: 0.51, I: 0.7 };
/** How many steps the search for one conjugated part's orders may take: it is asked where a molecule comes in, unasked, and a sheet of a hundred fused carbons has no end (54 take 27,000, phthalocyanine 11,000; other molecules under 4,000). */
const MOST_NODES = 30_000;
/** The longest C-O bond of a metal's carbonyl, in angstroms (1.13 of carbon monoxide's own to 1.18 where two metals share it), where its hydrogens are not there to say that it has none. */
const CARBONYL = 1.2;

/** The molecule read (see above): `marked`, said by the chemist to have every hydrogen it has; `run`, what its calculation says of it. */
export function drawingFrom3d(given: readonly SolidAtom[], bondsIn: readonly SolidBond[], xyz: readonly number[], marked = false, run: Run = {}): DrawingFrom3d {
  return oneQuestion(() => readNow(given, bondsIn, xyz, marked, run));
}

function readNow(given: readonly SolidAtom[], bondsIn: readonly SolidBond[], xyz: readonly number[], marked: boolean, run: Run): DrawingFrom3d {
  // (deuterium and tritium, D and T in 3D, are H's of their masses, as a drawing and a SMILES have them)
  const all = given.map((a) => (a.el === "D" || a.el === "T" ? { ...a, el: "H", isotope: a.el === "D" ? 2 : 3 } : a));
  const place = (i: number): Place => [xyz[3 * i], xyz[3 * i + 1], xyz[3 * i + 2]];
  const atoms = all.map((a, i) => ({ ...a, x: xyz[3 * i], y: xyz[3 * i + 1], z: xyz[3 * i + 2] }));
  const unbonded = heldBetween(atoms, bondsIn);
  const kept = bondsIn.filter((b, k) => b.order !== HYDROGEN_BOND && b.a1 !== b.a2 && !unbonded.includes(k));
  // (one of no hydrogen whose atoms would bear none has all it has, as if marked so: a triiodide's valences say that it has a charge)
  const single = kept.every((b) => b.order === 1 || b.order === COORDINATION_BOND);
  const whole = marked || (!all.some((a) => a.el === "H") && !lacksHydrogens(atoms, kept, single));
  const isMetal = (i: number) => metal.has(all[i].el);
  const near: number[][] = all.map(() => []);
  const toMetal: number[][] = all.map(() => []);
  for (const b of kept) {
    for (const [p, q] of [[b.a1, b.a2], [b.a2, b.a1]]) (isMetal(q) && !isMetal(p) ? toMetal : near)[p].push(q);
  }
  const hs = all.map((_, i) => near[i].filter((j) => all[j].el === "H" && near[j].length === 1).length);
  // (a molecule with hydrogens, but none on a carbon - one that has room for some, where its bonds' orders are given: its polar ones
  //  alone, the carbons' counted by their valence)
  const ordered = kept.some((b) => b.order > 1);
  const roomy = (i: number) => !all[i].radical && kept.reduce((sum, b) => sum + (b.a1 === i || b.a2 === i ? (b.order === 4 ? 1.5 : b.order) : 0), 0) + Math.abs(all[i].charge ?? 0) < 4;
  const plainH = (i: number) => all[i].el === "H" && near[i].length === 1 && all[near[i][0]].el !== "H";
  const carbons = all.flatMap((a, i) => (a.el === "C" ? [i] : []));
  const polarOnly = !whole && hs.some((h) => h > 0) && carbons.every((i) => !hs[i]) && (ordered ? carbons.some(roomy) : carbons.length > 0);
  // (a molecule of no hydrogen at all beside such ones may be one that has none - carbon monoxide beside water - and is read so first)
  const { part, parts } = partsOf(all.length, kept);
  const bearing = parts.map((p) => p.some(plainH));
  const polar = all.map((_, i) => polarOnly && (ordered || bearing[part[i]]));
  const someH = whole || all.some((a) => a.el === "H");
  const complete = (i: number) => !polar[i] && someH;

  const bound = boundThrough(all, kept);
  const toRun = new Set(bound.flatMap((r) => r.bonds));
  const lone = new Set(bound.flatMap((r) => r.lone ?? []));
  // (a carbonyl on a metal, its carbon with no other bond: written as Meno writes a complex's CO, [C-]#[O+], its metal's bond a pair it lends)
  const carbonyls = kept.flatMap(({ a1, a2 }, k) => {
    const [c, o] = all[a1].el === "C" ? [a1, a2] : [a2, a1];
    const one = all[c].el === "C" && all[o].el === "O" && near[c].length === 1 && near[o].length === 1 && toMetal[c].length > 0 && !toMetal[o].length && !all[c].charge && !all[o].charge;
    return one && kept[k].order === 1 && (complete(c) || Math.hypot(...place(c).map((x, d) => x - place(o)[d])) < CARBONYL) ? [{ bond: k, c, o }] : [];
  });
  const inCarbonyl = new Set(carbonyls.flatMap(({ c, o }) => [c, o]));
  /** Whether a bond takes none of its atoms' valence: a metal's to a carbonyl, or to one atom of a ring or chain bound as one. */
  const lent = (k: number) => toRun.has(k) || (inCarbonyl.size > 0 && isMetal(kept[k].a1) !== isMetal(kept[k].a2) && (inCarbonyl.has(kept[k].a1) || inCarbonyl.has(kept[k].a2)));
  const radicalOf = (i: number): Radical | undefined => all[i].radical ?? (lone.has(i) ? "doublet" : undefined);

  /** The bonds as `orders` has them, a metal's to a donor that is whole without it a coordination bond; and each atom's H's by them. */
  const counted = (orders: readonly number[], charges: readonly number[]) => {
    const kekule = kekuleOrders(all.map((a, i) => ({ el: a.el, charge: charges[i] })), kept.map((b, k) => ({ a1: b.a1, a2: b.a2, order: orders[k] === COORDINATION_BOND ? 1 : orders[k] })));
    const told = all.map((a, i) => ({ el: a.el, ...(charges[i] ? { charge: charges[i] } : {}), ...(radicalOf(i) ? { radical: radicalOf(i) } : {}) }));
    const inner = kept.map((b, k) => ({ a: b.a1, b: b.a2, order: kekule[k], ...(isMetal(b.a1) !== isMetal(b.a2) ? { coordination: true } : {}) }));
    const alone = valenceCounts(told, inner.filter((_, k) => !lent(k)));
    // (a donor that has every bond its valence asks without the metal lends it a pair: NH3's N, water's O - a chloride's bond stays a bond)
    const lends = kept.map((b, k) => {
      if (lent(k)) return true;
      if (isMetal(b.a1) === isMetal(b.a2)) return orders[k] === COORDINATION_BOND;
      const donor = isMetal(b.a1) ? b.a2 : b.a1;
      return orders[k] === COORDINATION_BOND || (orders[k] === 1 && all[donor].el !== "H" && all[donor].el !== "C" && alone.hs[donor] === 0);
    });
    const list: ReadBond[] = kept.map((b, k) => ({ a: b.a1, b: b.a2, order: kekule[k], ...(lends[k] ? { coordination: true as const } : {}), ...(kekule[k] === 3 && isQuadruple(b) && readsQuadruple(all[b.a1].el, all[b.a2].el) ? { quadruple: true as const } : {}) }));
    return { list, count: valenceCounts(told, list.filter((_, k) => !lent(k))) };
  };
  // (a salt's chloride, or its hexafluorophosphate, beside its cation: read as what it is, and its charge as if the file gave it)
  const ionsIn = single ? loneIons(atoms, kept, parts) : { charges: new Map<number, number>(), double: new Set<number>(), parts: new Set<number>() };
  const stated = all.map((a, i) => ionsIn.charges.get(i) ?? a.charge ?? 0);
  const orderOf = kept.map((b, k) => (ionsIn.double.has(k) ? 2 : b.order));
  const checked = (i: number) => !isMetal(i) && !(all[i].el === "H");
  const electrons = { singlet: 2, doublet: 1, triplet: 2 } as const;
  /** Whether an atom's bonds, its hydrogens' among them, are a valence it has with its charge, none left open - or, where the carbons' hydrogens are left out, whether a carbon has no more than its highest. */
  const fits = (c: ReturnType<typeof counted>, of: readonly number[]) => (i: number) => {
    const valences = checked(i) ? valencesAt(all[i].el, of[i]) : [];
    if (!valences.length) return true;
    // (a boron's fourth bond, an adduct's, counted as a pair lent by a plain line (perception/plainPair): its two are read with their charges)
    if (c.count.pairs.some(({ donor, taker }) => checked(taker) && (donor === i || taker === i))) return false;
    const sum = Math.round(c.count.sum[i]) + (radicalOf(i) ? electrons[radicalOf(i)!] : 0);
    // (two bonds more at a time: an iodine of two bonds, a sulfur of three, is no neutral atom's)
    const most = Math.max(...valences);
    if (polar[i] && all[i].el !== "C") return true;
    return sum <= most && (!complete(i) || (c.count.hs[i] === 0 && (most - sum) % 2 === 0));
  };

  // (one molecule with every hydrogen, whose calculation says its charge and no unpaired electron: how many electrons it has is known, and
  //  its lengths are not asked whether it has two more or fewer, nor a hydrogen less. Read with another charge, it is held to the calculation's: `ran`)
  const counts = run.charge != null && (run.multiplicity ?? 1) === 1 && parts.length === 1 && someH && !polarOnly;
  let charges = stated;
  let read = counted(orderOf, charges);
  let ordersUnknown = false;
  // (null, where its orders are the file's own, or its valences' with every hydrogen there to say them)
  let doubtful: number[] | null = single && (whole || ionsIn.parts.size) ? [] : null;
  let margin = Infinity;
  const whollySingle = fits(read, charges);
  const open = parts.map((p, k) => single && !ionsIn.parts.has(k) && !(p.every(complete) && p.every(whollySingle)));
  if (kept.length && open.some(Boolean)) {
    /** The orders its shape gives, with its hydrogens' word (`hydrogens`; `neutral`, none of its atoms charged; `ions`, an ion's that no neutral compound has among them; `oxonium`, an oxygen of three bonds, one of them double, too) or by its heavy atoms alone; `off`, the molecules of it that is no reading of. */
    const estimated = (how: "hydrogens" | "neutral" | "ions" | "oxonium" | "heavy", of: (p: number) => boolean) => {
      const among = all.flatMap((_, i) => (!open[part[i]] || !of(part[i]) || (how === "heavy" && plainH(i)) || inCarbonyl.has(i) ? [] : [i]));
      const at = new Map(among.map((i, k) => [i, k]));
      const on = kept.flatMap((b, k) => (at.has(b.a1) && at.has(b.a2) ? [k] : []));
      // (a bound ring's or chain's odd atom has no double bond: held by a bond to where the metal is)
      const held = bound.flatMap((r) => (r.lone == null || !at.has(r.lone) ? [] : [{ a1: at.get(r.lone)!, metal: r.metal }]));
      const est = ordersFromGeometry(
        [...among.map((i) => atoms[i]), ...held.map((h) => ({ ...atoms[h.metal], el: "F", charge: 0 }))],
        [...on.map((k) => ({ a1: at.get(kept[k].a1)!, a2: at.get(kept[k].a2)! })), ...held.map((h, k) => ({ a1: h.a1, a2: among.length + k }))],
        // (read by its heavy atoms and held to its hydrogens after: they say what its groups are, not the groups)
        { hydrogens: how !== "heavy", bare: false, ions: how === "ions" || how === "oxonium", oxonium: how === "oxonium", neutral: how === "neutral", most: MOST_NODES },
      );
      const orders = [...orderOf];
      on.forEach((k, j) => { if (kept[k].order === 1) orders[k] = est.orders[j]; });
      const found = all.map((_, i) => stated[i] || (at.has(i) ? est.charges[at.get(i)!] : 0));
      for (const { bond, c, o } of carbonyls) [orders[bond], found[c], found[o]] = [3, -1, 1];
      const paired = chargesPaired(all, kept.map((b) => ({ a: b.a1, b: b.a2 })), orders, found, stated);
      const next = counted(paired.orders, paired.charges);
      const dianion = counts ? { open: [], doubtful: [] } : dianionNear(atoms, next.list, paired.charges);
      const fit = fits(next, paired.charges);
      // (a neutral molecule whose lengths are those of another number of electrons is not taken for one before the ion they say: a viologen)
      const others = how === "neutral" && !counts ? electronsNear(atoms, next.list, paired.charges, (i) => open[part[i]] && of(part[i]) && !isMetal(i)) : [];
      const off = new Set([...est.open.flatMap((k) => (k < among.length ? [among[k]] : [])), ...paired.open, ...dianion.open, ...bentAcross(atoms, next.list, isMetal), ...others, ...among.filter((i) => !fit(i))].map((i) => part[i]));
      est.tired.forEach((k) => k < among.length && tired.add(part[among[k]]));
      return { charges: paired.charges, orders: paired.orders, doubtful: dianion.doubtful, off };
    };
    // (the molecules a search gave up on: not searched again another way)
    const tired = new Set<number>();
    type Estimate = ReturnType<typeof estimated>;
    const net = (e: Estimate, p: number) => parts[p].reduce((sum, i) => sum + e.charges[i], 0);
    const besides = [...ionsIn.charges.values()].reduce((sum, c) => sum + c, 0);
    const chosen: (Estimate | null)[] = parts.map(() => null);
    /**
     * Its hydrogens' word first, which say each valence; with a charge in that, or no answer, its heavy atoms alone, whose groups of a
     * charge each way - an azide, a diazo group - are told as they are written: held to the same hydrogens, `fits`; then as an ion's. One of
     * no net charge before any that has one.
     */
    const choose = (among: readonly number[]) => {
      const of = new Set(among);
      const by: Estimate[] = [];
      const left = () => among.filter((p) => open[p] && !chosen[p] && !tired.has(p));
      const take = (p: number, right: (e: Estimate) => boolean) => { chosen[p] ??= by.find((e) => !e.off.has(p) && right(e)) ?? null; };
      if (!left().length) return;
      by.push(estimated("hydrogens", (p) => of.has(p)));
      for (const p of left()) take(p, (e) => parts[p].every((i) => !e.charges[i] || inCarbonyl.has(i)));
      if (!left().length) return;
      // (where lengths give charges: is there one without? Each atom's valence is known, and no ion is read where a neutral molecule has
      //  the same atoms and hydrogens - a nitrosamine, N-N=O, whose lengths lie as near N=N-O; a porphine; a flavin)
      const neutral = estimated("neutral", (p) => of.has(p) && !chosen[p] && !tired.has(p));
      by.push(neutral);
      for (const p of left()) take(p, (e) => e === neutral && parts[p].every((i) => !e.charges[i]));
      if (!left().length) return;
      by.unshift(estimated("heavy", (p) => of.has(p) && !chosen[p] && !tired.has(p)));
      for (const p of left()) take(p, (e) => !net(e, p));
      if (!left().length) return;
      by.splice(1, 0, estimated("ions", (p) => of.has(p) && !chosen[p] && !tired.has(p)));
      for (const p of left()) take(p, (e) => !net(e, p));
      // (beside a salt's anion, one of the charge that goes with it: a dye's cation is of the same atoms as the anion two electrons on)
      for (const p of left()) take(p, (e) => net(e, p) * besides < 0 && !parts[p].some(isMetal));
      for (const p of left()) take(p, () => true);
      if (!left().length) return;
      // (none of these: a ketone with a proton or a methyl on its oxygen, a pyrylium - asked last, so that no ion that has its charge on an N is read with it on an O)
      by.push(estimated("oxonium", (p) => of.has(p) && !chosen[p] && !tired.has(p)));
      for (const p of left()) take(p, () => true);
    };
    const lacking = parts.flatMap((p, k) => (p.some((i) => polar[i]) ? [k] : []));
    choose(parts.flatMap((_, k) => (lacking.includes(k) ? [] : [k])));
    // (one of no hydrogen that is no neutral molecule without: its carbons' are left out too, where another molecule's are - else not known)
    if (polarOnly && someH) for (const [k, p] of parts.entries()) {
      if (!open[k] || polar[p[0]] || (chosen[k] && !net(chosen[k]!, k))) continue;
      chosen[k] = null;
      if (!lacking.some((q) => parts[q].some((i) => all[i].el === "C"))) continue;
      for (const i of p) polar[i] = true;
      lacking.push(k);
    }
    if (lacking.some((k) => open[k])) {
      const heavy = estimated("heavy", (p) => lacking.includes(p));
      for (const k of lacking) if (open[k] && !heavy.off.has(k)) chosen[k] = heavy;
    }
    ordersUnknown = parts.some((_, k) => open[k] && !chosen[k]);
    doubtful = [];
    // (what stands beside the ion is not read, and may be what it came from: nothing is said of either, no charge)
    if (ordersUnknown) {
      charges = all.map((a) => a.charge ?? 0);
      read = counted(kept.map((b) => b.order), charges);
    } else {
      charges = all.map((_, i) => (chosen[part[i]]?.charges ?? stated)[i]);
      read = counted(kept.map((b, k) => (chosen[part[b.a1]]?.orders[k] ?? orderOf[k])), charges);
      doubtful = [...new Set(chosen)].flatMap((e) => e?.doubtful.filter((i) => chosen[part[i]] === e) ?? []);
    }
    if (polarOnly && !ordersUnknown) {
      // (its carbons' hydrogens are not there to say a reading from the compounds near it: its places do, or it is told where they do not)
      const on = read.list.flatMap((b, k) => (isMetal(b.a) || isMetal(b.b) ? [] : [k]));
      const inRun = new Set(bound.flatMap((r) => r.atoms));
      const rival = rivalled(atoms, on.map((k) => read.list[k]), charges, read.count.hs, all.map((a, i) => a.el === "C" && polar[i] && !inRun.has(i)));
      const orders = read.list.map((b) => b.order as number);
      on.forEach((k, j) => (orders[k] = rival.orders[j]));
      charges = rival.charges;
      read = counted(orders, charges);
      // (an oxygen with no hydrogen left alone on a saturated carbon, no metal on it: no crystal has that ion free, a carbonyl drawn long has it)
      const double = new Set(read.list.flatMap((b) => (b.order === 2 ? [b.a, b.b] : [])));
      const alone = all.flatMap((a, i) => (a.el === "O" && !stated[i] && charges[i] < 0 && !toMetal[i].length && near[i].length === 1 && all[near[i][0]].el === "C" && !double.has(near[i][0]) ? [near[i][0], i] : []));
      doubtful.push(...rival.doubtful, ...alone);
      margin = rival.margin;
    }
  }

  if (polarOnly && !ordersUnknown) {
    // (its carbons' hydrogens put on, as many as these orders leave room for, each across from its carbon's other bonds - then read as a
    //  molecule with all its hydrogens is: its orders again, with the charges its O's and N's hydrogens say, and each centre's sense)
    const atomsWith: SolidAtom[] = [...all];
    const bondsWith: SolidBond[] = [...bondsIn];
    const placesWith = [...xyz.slice(0, 3 * all.length)];
    for (const c of carbons) {
      if (!polar[c]) continue;
      const away = [0, 1, 2].map((d) => near[c].reduce((sum, n) => sum - (place(n)[d] - place(c)[d]) / Math.hypot(...[0, 1, 2].map((e) => place(n)[e] - place(c)[e])), 0));
      const length = Math.hypot(...away) || 1;
      for (let h = 0; h < read.count.hs[c]; h++) {
        bondsWith.push({ a1: c, a2: atomsWith.length, order: 1 });
        atomsWith.push({ el: "H" });
        placesWith.push(...[0, 1, 2].map((d) => place(c)[d] + away[d] / length));
      }
    }
    const again = drawingFrom3d(atomsWith, bondsWith, placesWith, true, run);
    if (!doubtful) return again;
    const told = again.atoms.flatMap((a, k) => (doubtful!.includes(a.from) || again.doubtful.includes(k) ? [k] : []));
    return { ...again, doubtful: told, clear: again.clear && !told.length && margin >= CLEAR };
  }

  // (a metal's charge, which no file of coordinates gives: what is left of the one its calculation was run at, where it is the only metal;
  //  else none, and that is said where one is likely: it has no bond, or only pairs lent it, its anions are beside it, its electrons are odd,
  //  its bonds are not as many as a neutral compound of it has)
  const metals = single && !ordersUnknown && all.every((a) => !a.charge) ? all.flatMap((_, i) => (isMetal(i) ? [i] : [])) : [];
  const total = () => charges.reduce((p, q) => p + q, 0);
  if (metals.length === 1 && run.charge != null) charges = charges.map((c, i) => (i === metals[0] ? run.charge! - total() : c));
  const odd = someH && !polarOnly && (all.reduce((sum, a) => sum + (elementOf(a.el)?.number ?? 0), 0) - total()) % 2 !== 0;
  const pairsAlone = (i: number) => read.list.every((b, k) => (b.a !== i && b.b !== i) || (!!b.coordination && !lent(k)));
  /** Whether a metal's bonds are a neutral compound's (./metalStates): its state by them - one for each atom's own, by its order, and for a ring's or chain's odd atom - and, bound to carbon, its count of electrons. */
  const neutralIn = (i: number) => {
    const rings = bound.filter((r) => r.metal === i);
    const own = read.list.flatMap((b, k) => ((b.a === i || b.b === i) && !toRun.has(k) && !(isMetal(b.a) && isMetal(b.b)) ? [{ to: b.a === i ? b.b : b.a, ones: b.coordination ? 0 : b.order }] : []));
    const carbon = rings.length > 0 || own.some(({ to }) => all[to].el === "C");
    const state = own.reduce((sum, b) => sum + b.ones, 0) + rings.filter((r) => r.lone != null).length;
    const across = own.flatMap((b, k) => own.filter((c, l) => l > k && degreesAt(place(i), place(b.to), place(c.to)) >= ACROSS)).length;
    if (!neutralState(all[i].el, state, own.length + rings.length, carbon, own.length === 4 && across === 2)) return false;
    // (a nitrosyl in a line with its metal, which gives it three electrons)
    const nitrosyl = (j: number) => all[j].el === "N" && near[j].length === 1 && all[near[j][0]].el === "O" && near[near[j][0]].length === 1 && degreesAt(place(j), place(i), place(near[j][0])) >= STRAIGHT;
    // (one bonded to another metal, or by a group of both: the two are counted together, which no rule here does)
    if ((!carbon && !own.some((b) => nitrosyl(b.to))) || near[i].some(isMetal) || [...own.map((b) => b.to), ...rings.flatMap((r) => r.atoms)].some((j) => toMetal[j].length > 1)) return true;
    const has = (j: number, order: number) => read.list.some((b) => b.order === order && (b.a === j || b.b === j));
    // (of a ring or chain each atom gives one electron, but one with a pair in it two - a thiophene's S - and a boron none)
    const inRing = (r: Bound, j: number) => (j === r.lone || all[j].el === "C" || has(j, 2) ? 1 : all[j].el === "B" ? 0 : 2);
    // (another atom gives one for each order of its bond, a pair where it lends one)
    const given = own.reduce((sum, b) => sum + (nitrosyl(b.to) ? 3 : b.ones || 2), 0) + rings.reduce((sum, r) => sum + r.atoms.reduce((of, j) => of + inRing(r, j), 0), 0);
    // (two bonded to each other are one donor: an alkene's)
    const donors = own.filter((b, k) => !own.some((c, l) => l < k && near[b.to].includes(c.to))).length + rings.length;
    if (!carbon) return !nitrosylCation(all[i].el, given);
    const held = own.filter(({ to }) => all[to].el === "C" && near[to].length === 1 && has(to, 3));
    return neutralCount(all[i].el, state, given, donors, held.length > 0, held.filter(({ to }) => all[near[to][0]].el === "O").length);
  };
  const ions = run.charge != null ? [] : metals.filter((i) => odd || total() !== 0 || pairsAlone(i) || !neutralIn(i)).map((i) => all[i].el);
  // (a net charge its reading needs, which the file does not give: said, a common ion's too - a file of coordinates may as well be a radical's)
  const charge = !ordersUnknown && doubtful && run.charge == null && !all.some((_, i) => isMetal(i)) ? netCharge(all, charges.map((c) => ({ charge: c }))) : null;
  const ran = !ordersUnknown && ((run.charge != null && run.charge !== total()) || ((run.multiplicity ?? 1) > 1 && !all.some((a, i) => isMetal(i) || a.radical))) ? run : null;

  // its configuration, read from its places with its orders known
  const solid = configuredIn3d({ atoms: all.map((a, i) => ({ el: a.el, charge: charges[i], isotope: a.isotope })), bonds: read.list.map((b) => ({ a1: b.a, a2: b.b, order: b.order })), xyz });
  const alone = (i: number) => all[i].el === "O" && near[i].length === 1 && !toMetal[i].length && !charges[i] && !all[i].radical;
  const oxygen = run.multiplicity == null && read.list.some((b) => b.order === 2 && alone(b.a) && alone(b.b));
  const arranged = metalsIn(solid.input, near, toMetal, place);
  // (and how the donors of a centre of five or six stand, whole: places always say the hand - by every metal's pairs across, those too that
  //  the structure leaves no choice of, as three chelates do: `arranged` has only the others)
  const [bondsRead, xyzs] = [read.list.map((b) => ({ a1: b.a, a2: b.b, order: b.order })), all.flatMap((_, i) => [...place(i)])];
  const { shaped } = shapedIn3d(all, bondsRead, xyzs, arrangementsIn3d(all, bondsRead, xyzs));
  const { centres, doubles, axes } = unreadIn3d({ ...solid, exchanging: [] });
  const ends = (ks: number[]) => ks.map((k): [number, number] => [read.list[k].a, read.list[k].b]);
  // (a double bond that moves with a hydrogen beside it has no configuration of its own - an amidine's, an amidoxime's - nor one whose N
  //  carries a hydrogen, but a drawing puts its groups on one side or the other: theirs, as they stand - but in a small ring, which leaves
  //  them one way. Of an N with no other group its hydrogen says the side, and is drawn: an imine's N-H, an amidine's)
  const bearsMore = (i: number, but: number) => near[i].some((j) => j !== but && !plainH(j));
  let orbit: number[] | null = null;
  const alike = (i: number, but: number) => {
    const [p, q] = near[i].filter((j) => j !== but);
    return q != null && (orbit ??= symmetryOrbits({ atoms: solid.input.atoms, bonds: read.list }).orbit)[p] === orbit[q];
  };
  const byH = new Map<number, number>();
  const moving = [...movingCN(solid.input.atoms.map((a) => ({ el: a.el, charge: a.charge ?? 0 })), read.list).keys()].flatMap((k) => {
    if (inSmallRing(solid.input, k)) return [];
    const { a, b } = read.list[k];
    if (bearsMore(a, b) && bearsMore(b, a)) return [k];
    const [c, n] = all[a].el === "N" ? [b, a] : [a, b];
    const others = near[n].filter((j) => j !== c);
    if (others.length !== 1 || !plainH(others[0]) || toMetal[n].length || !bearsMore(c, n) || alike(c, n)) return [];
    byH.set(k, others[0]);
    return [k];
  });
  const standing = new Map(clearlyConfiguredFrom(read.list, all.map((_, i) => place(i)), [], moving).doubles.map((d) => [d.bond, { refs: d.ends, cis: d.cis }]));
  const saying = new Set([...byH].flatMap(([k, h]) => (standing.has(k) ? [h] : [])));
  const asItStands = new Set(standing.keys());
  // (and the side of each group on an allyl's end: perception/allylEnds)
  const allylGraph = { atoms: all, bonds: read.list };
  const allylEnds = allylSides(allylGraph, (i) => ({ x: xyz[3 * i], y: xyz[3 * i + 1], z: xyz[3 * i + 2] }));
  for (const [k, ct] of allylDoubles(allylGraph, allylEnds)) standing.set(k, { refs: [ct.refs[0], ct.refs[1]], cis: ct.cis });
  const told: IdentityInput = { ...solid.input, bonds: solid.input.bonds.map((b, k) => ({ ...b, ...(allylEnds.has(k) ? { allyl: allylEnds.get(k)! } : {}), ...(standing.has(k) ? { stereo: standing.get(k)! } : {}), ...(read.list[k].quadruple ? { quadruple: true as const } : {}) })), ...(arranged.pairs.length ? { arrangements: arranged.pairs } : {}), ...(shaped.length ? { shaped } : {}) } as IdentityInput;
  // (each hydrogen an atom of the drawing's own where it is no plain one, or says such a side: kept by the fold as a mapped one is, the mark then taken off)
  const own = { ...told, atoms: told.atoms.map((a, i) => ({ ...a, ...(all[i].radical ? { radical: all[i].radical } : {}), ...(saying.has(i) ? { mapped: true as const } : {}) })) };
  const plain = plainHydrogenAtoms(own);
  const from = all.flatMap((_, i) => (plain[i] ? [] : [i]));
  const to = new Map(from.map((i, k) => [i, k]));
  const foldedOwn = hydrogensFolded(own);
  const folded = { ...foldedOwn, atoms: foldedOwn.atoms.map(({ mapped: _mapped, ...a }) => a) } as DrawingFrom3d["input"];
  const shown = read.list.flatMap((b, k) => (plain[b.a] || plain[b.b] ? [] : [k]));
  const bonds = shown.map((k) => ({ ...read.list[k], a: to.get(read.list[k].a)!, b: to.get(read.list[k].b)! }));
  // (the page's own count of each drawn atom's hydrogens; where the molecule's are not that many, said by a valence, never by another H)
  const drawn = from.map((i) => ({ el: all[i].el, ...(charges[i] ? { charge: charges[i] } : {}), ...(all[i].radical ? { radical: all[i].radical } : {}) }));
  const count = valenceCounts(drawn, bonds.filter((_, j) => !lent(shown[j])));
  const hydrogens = from.map((i, k) => (complete(i) || !checked(i) ? (folded.atoms[k].hs ?? 0) : count.hs[k]));
  const out: ReadAtom[] = from.map((i, k) => ({
    from: i,
    ...drawn[k],
    ...(all[i].isotope ? { isotope: all[i].isotope } : {}),
    hs: hydrogens[k],
    ...(hydrogens[k] !== count.hs[k] ? { valence: Math.round(count.sum[k]) + hydrogens[k] } : {}),
  }));
  // (a hydrogen on no atom, or one that two may have: said whether or not its bonds were to be read)
  const loose = single && !ordersUnknown ? looseHydrogens(atoms.map((a, i) => ({ ...a, charge: charges[i] })), near, toMetal) : [];
  if (loose.length) (doubtful ??= []).push(...loose);
  // (the same atoms with an electron or two more or fewer)
  if (doubtful && !ordersUnknown && !polarOnly && !counts) doubtful.push(...electronsNear(atoms, read.list, charges, (i) => !isMetal(i) && !inCarbonyl.has(i)));
  // (and its bonds held to the lengths of their orders: places so poor that some are another's do not tell its compound for certain)
  // (but where its calculation says how many electrons it has: every atom is there, and each has its valence - the places are only poor)
  if (doubtful && !ordersUnknown && counts) doubtful.push(...looseOxygens(atoms, read.list));
  else if (doubtful && !ordersUnknown) {
    const { bonds: kinds } = aromaticForm({ atoms: out, bonds });
    // (a ring of four with its double bonds in turn has them in their places: they are not shared round it)
    const fours = new Set(smallestRings(out.length, bonds.map((b) => [b.a, b.b] as const)).filter((ring) => ring.length === 4).flat());
    const held = kinds.map((b, k) => (b.order === AROMATIC && fours.has(b.a) && fours.has(b.b) ? bonds[k] : b));
    const lengths = lengthsOff(out.map((a) => ({ ...atoms[a.from], charge: a.charge })), held);
    // (a bond to a carbon of four neighbours, its hydrogens the file's own, is single, however short: no other compound has them all)
    const full = (i: number) => !marked && all[i].el === "C" && near[i].length > 3;
    const off = disagreement({ ...lengths, off: lengths.off.filter(({ bond }) => !full(out[bonds[bond].a].from) && !full(out[bonds[bond].b].from)) });
    // (a carbon read flat that stands as one of four bonds does: hydrogens are missing in the file)
    const pyramid = (i: number) => all[i].el === "C" && !polar[i] && near[i].length === 3 && !toMetal[i].length && near[i].reduce((sum, p, k) => sum + degreesAt(place(i), place(p), place(near[i][(k + 1) % 3])), 0) < PYRAMID_SUM;
    // (not one doubly bonded to sulfur or phosphorus, an ylide's)
    const bent = read.list.flatMap(({ a, b, order }) => (order === 2 ? [[a, b], [b, a]].flatMap(([i, to]) => (["C", "N", "O"].includes(all[to].el) && pyramid(i) ? [i] : [])) : []));
    doubtful.push(...(off?.bonds.flatMap(({ bond }) => [out[bonds[bond].a].from, out[bonds[bond].b].from]) ?? []), ...bent, ...looseOxygens(atoms, read.list));
  }
  const input = tiedDropped(alikeDropped({ ...folded, atoms: folded.atoms.map((a, k) => ({ ...a, hs: hydrogens[k] })) }));
  let untold = 0;
  const faces = facesOf(input, bound.map((r) => ({ metal: to.get(r.metal)!, atoms: r.atoms.map((i) => to.get(i)!) })), from.map(place), () => void untold++);
  return {
    atoms: out,
    bonds,
    input,
    unread: { centres, doubles: ends(doubles), axes: ends(axes) },
    standing: shown.flatMap((k, j) => (asItStands.has(k) ? [j] : [])),
    ordersUnknown,
    unbonded,
    doubtful: ordersUnknown ? [] : from.flatMap((i, k) => (doubtful?.includes(i) ? [k] : [])),
    clear: !ordersUnknown && !doubtful?.length,
    unsaid: { axes: heldAxes(input, from.map(place)).length, metals: arranged.unsaid, hands: arranged.hands, faces, ions, charge, oxygen, ran, ...(untold || ranOut() ? { cut: true as const } : {}) },
  };
}

/** The atoms of each molecule of a file, held together by its bonds; and each atom's by its place there. */
function partsOf(n: number, bonds: readonly SolidBond[]): { part: number[]; parts: number[][] } {
  const around: number[][] = Array.from({ length: n }, () => []);
  for (const { a1, a2 } of bonds) { around[a1].push(a2); around[a2].push(a1); }
  const part: number[] = new Array(n).fill(-1);
  const parts: number[][] = [];
  for (let s = 0; s < n; s++) {
    if (part[s] >= 0) continue;
    const own = [s];
    part[s] = parts.length;
    for (const i of own) for (const j of around[i]) if (part[j] < 0) { part[j] = parts.length; own.push(j); }
    parts.push(own);
  }
  return { part, parts };
}

/** The atoms with a triple bond, or two double ones, whose two neighbours do not stand across from each other (`STRAIGHT`): no reading of theirs - a carbene, an ion - but in a sulfur's, which has its double bonds at an angle. */
function bentAcross(atoms: readonly { el: string; x: number; y: number; z: number }[], bonds: readonly { a: number; b: number; order: number }[], isMetal: (i: number) => boolean): number[] {
  const around: number[][] = atoms.map(() => []);
  const more = atoms.map(() => 0);
  for (const { a, b, order } of bonds) {
    if (isMetal(a) || isMetal(b)) continue;
    around[a].push(b); around[b].push(a);
    more[a] += order - 1; more[b] += order - 1;
  }
  return atoms.flatMap((o, i) => {
    if (more[i] < 2 || around[i].length !== 2 || (o.el !== "C" && o.el !== "N" && o.el !== "Si")) return [];
    const [p, q] = around[i].map((j): Place => [atoms[j].x, atoms[j].y, atoms[j].z]);
    return degreesAt([o.x, o.y, o.z], p, q) < STRAIGHT ? [i] : [];
  });
}

/** A sulfur's or phosphorus's single bond to oxygen longer than this, in angstroms, is hardly one (1.57 to 1.66; 1.75 at a phosphorane's axis): two molecules side by side - sulfur trioxide and water - whose places read as one. */
const LOOSE_OXYGEN = 1.8;
/** The atoms of such bonds; not of a sulfurane's, four single bonds on its sulfur, which are as long (1.8 to 1.95). */
function looseOxygens(atoms: readonly { el: string; x: number; y: number; z: number }[], bonds: readonly { a: number; b: number; order: number }[]): number[] {
  const many = new Set(bonds.flatMap((b) => (b.order > 1 ? [b.a, b.b] : [])));
  const on = atoms.map(() => 0);
  for (const b of bonds) { on[b.a]++; on[b.b]++; }
  return bonds.flatMap(({ a, b, order }) => {
    const [x, o] = atoms[a].el === "O" ? [b, a] : [a, b];
    if (order !== 1 || atoms[o].el !== "O" || (atoms[x].el !== "S" && atoms[x].el !== "P") || (on[x] > 3 && !many.has(x))) return [];
    return Math.hypot(atoms[a].x - atoms[b].x, atoms[a].y - atoms[b].y, atoms[a].z - atoms[b].z) > LOOSE_OXYGEN ? [a, b] : [];
  });
}

/**
 * The hydrogens the bonds as found by distance do not say an atom of: one on none, with the atom nearest it; one between two, but two borons,
 * which share it; and one of a cation's that an anion's atom stands as near as `PROTON_NEAR` to. A bare hydrogen the file gives a charge is
 * one it means.
 */
function looseHydrogens(atoms: readonly { el: string; x: number; y: number; z: number; charge: number }[], near: Around, toMetal: Around): number[] {
  return atoms.flatMap((h, i) => {
    if (h.el !== "H" || h.charge || toMetal[i].length) return [];
    if (near[i].length > 1) return near[i].every((j) => atoms[j].el === "B") ? [] : [i, ...near[i]];
    const own = near[i][0] ?? -1;
    if (own >= 0 && atoms[own].charge <= 0) return [];
    let [least, to] = [own < 0 ? Infinity : PROTON_NEAR, -1];
    atoms.forEach((a, j) => {
      if (j === i || j === own || (own >= 0 && a.charge >= 0)) return;
      const d = Math.hypot(a.x - h.x, a.y - h.y, a.z - h.z) - (own < 0 ? 0 : (FURTHER[a.el] ?? 0));
      if (d < least) [least, to] = [d, j];
    });
    return own < 0 ? [i, ...(to < 0 ? [] : [to])] : to < 0 ? [] : [i, own, to];
  });
}

/** `input` without a sense at an atom of two groups of one atom each that are the same - an isopropyl's, a tert-butyl's - which has none: places give every atom of four one. */
function alikeDropped<I extends DrawingFrom3d["input"]>(input: I): I {
  const around = input.atoms.map(() => 0);
  for (const b of input.bonds) { around[b.a]++; around[b.b]++; }
  const leaf = (i: number) => {
    const { tetra: _t, ...a } = input.atoms[i];
    return JSON.stringify([a, input.bonds.find((b) => b.a === i || b.b === i)!.order]);
  };
  const alike = (near: readonly number[]) => {
    const leaves = near.filter((n) => n >= 0 && around[n] === 1).map(leaf);
    return new Set(leaves).size < leaves.length;
  };
  return { ...input, atoms: input.atoms.map((a) => (a.tetra && alike(a.tetra.neighbours) ? (({ tetra: _t, ...rest }) => rest)(a) : a)) } as I;
}

/**
 * `input` without the senses its rings leave no choice of (perception/stereo/ties `tiesOf`: a cage's bridgeheads, a small fused bicycle's
 * junctions): of centres tied to each other, all of them, where the structure is the same with every one turned - cubane's, adamantane's,
 * norbornane's, which nobody marks; and an N's among them, which follows from the carbon it is tied to - quinine's.
 */
function tiedDropped<I extends IdentityInput>(input: I): I {
  const set = (i: number) => !!input.atoms[i].tetra;
  const all = tiesOf(input);
  const ties = all.filter((t) => set(t.a) && set(t.b));
  if (!ties.length) return input;
  const onMetal = heldOnMetals(input, all);
  const group = new Map<number, Set<number>>();
  for (const { a, b } of ties) {
    const both = new Set([...(group.get(a) ?? [a]), ...(group.get(b) ?? [b])]);
    for (const x of both) group.set(x, both);
  }
  const turned = (of: ReadonlySet<number>) => ({ ...input, atoms: input.atoms.map((a, i) => (of.has(i) && a.tetra ? { ...a, tetra: { ...a.tetra, volume: -a.tetra.volume as 1 | -1 } } : a)) });
  const gone = new Set<number>();
  // (the structure as it is, written once for all the groups on no metal)
  let drawn: string | undefined;
  for (const g of new Set(group.values())) {
    // (the donors of a small ring on a metal: their hands say nothing the metal's own does not, perception/stereo/open)
    const by = new Set([...g].flatMap((x) => (onMetal.has(x) ? [onMetal.get(x)!] : [])));
    const text = (of: I) => identity(by.size ? withoutStanding(of, by) : of).text;
    if (text(turned(g)) === (by.size ? text(input) : (drawn ??= text(input)))) g.forEach((x) => gone.add(x));
    else if ([...g].some((x) => input.atoms[x].el !== "N")) g.forEach((x) => input.atoms[x].el === "N" && !input.atoms[x].charge && gone.add(x));
  }
  return gone.size ? { ...input, atoms: input.atoms.map((a, i) => { const { tetra, ...rest } = a; return gone.has(i) || !tetra ? rest : a; }) } : input;
}
