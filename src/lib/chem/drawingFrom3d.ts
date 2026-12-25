/**
 * A molecule in 3D read as the structure a drawing of it is laid out from (docs/WORKSPACE.md, *A drawing of a molecule in 3D*): its atoms,
 * its plain hydrogens counted on the atoms they are on; its bonds' orders and charges, as the molecule has them, or - where every bond is
 * single, as coordinates alone give them, and its hydrogens say that is not all - as its shape gives them (./ordersFromGeometry); and its
 * configuration, each centre's, double bond's and allene's read from where its atoms are (./cip/in3d `configuredIn3d`), with which donors of
 * a flat square or an octahedral metal stand across from each other. What a drawing does not say of it is told beside (`unsaid`). An order
 * its shape does not settle is left unknown, every bond single, and no charge given. Pure: no layout, no plugin.
 */
import { etaBondedAtomByAtom, type LayoutInput } from "../layout/perceive";
import { configuredIn3d, unreadIn3d } from "./cip/in3d";
import { electronsNear } from "./electronsNear";
import { elementOf } from "./elements";
import { arrangementOpen, identity, type IdentityInput } from "./identity";
import { disagreement, lengthsOff } from "./lengthsOff";
import { neutralCount, neutralState, nitrosylCation } from "./metalStates";
import { COORDINATION_BOND } from "./molecule";
import { ordersFromGeometry } from "./ordersFromGeometry";
import { rivalled } from "./orderRivals";
import { chargesPaired, dianionNear } from "./orderSettled";
import { aromaticForm } from "./perception/aromatic";
import { metal } from "./perception/elements";
import { hydrogensFolded, plainHydrogenAtoms } from "./perception/fold";
import { isQuadruple } from "./perception/graph";
import { valenceCounts, valencesAt, type Radical } from "./perception/hydrogens";
import { kekuleOrders } from "./perception/kekule";
import { inSmallRing } from "./perception/stereo/candidates";
import { clearlyConfiguredFrom, clearTurnAt, type Place } from "./perception/stereo/from3d";
import { movingCN } from "./perception/stereo/movingCN";
import { tiesOf } from "./perception/stereo/ties";
import type { Axial } from "./perception/stereo/types";
import { readsQuadruple } from "./quadrupleSgroup";
import { lacksHydrogens } from "./skeleton";

export type SolidAtom = { el: string; charge?: number; isotope?: number; radical?: Radical };
/** A bond in 3D: `quadruple`, one of order 3 that is said to be a quadruple one (./perception/graph `isQuadruple`). No places are read as one: it is the molecule's own word, and of two metals' bond alone (./quadrupleSgroup `readsQuadruple`). */
export type SolidBond = { a1: number; a2: number; order: number; quadruple?: boolean };

/** An atom of the drawing: which of the molecule's it is, and `valence` where its hydrogens are not those its bonds leave room for. */
export type ReadAtom = SolidAtom & { from: number; hs: number; valence?: number };
export type ReadBond = { a: number; b: number; order: 1 | 2 | 3; coordination?: true; quadruple?: true };

/** The charge and spin multiplicity a molecule's calculation was run at, where it has one that says them. */
export type Run = { charge?: number; multiplicity?: number };

/** What a molecule in 3D has that its drawing does not say: bonds that hold two rings turned, metals by element, metals on one face of a ring or chain whose two differ, metals whose charge no file of coordinates gives and the rest of the molecule asks for one, a net charge its reading needs and no file gives (`charge`), the charge and multiplicity its calculation was run at where it has not those. */
export type Unsaid = { axes: number; metals: string[]; hands: string[]; faces: string[]; ions: string[]; charge: NetCharge | null; ran: Run | null };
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
  ordersUnknown: boolean;
  /** The drawing's atoms where another compound, a double bond, a proton or two electrons away, fits the molecule's places about as well. */
  doubtful: number[];
  /** Whether its orders may be taken for the molecule's own: known, none doubtful, and no other compound near (`CLEAR`). */
  clear: boolean;
  unsaid: Unsaid;
};

const HYDROGEN_BOND = 10;
/**
 * How much better than the nearest compound beside it a reading must fit to be taken for the molecule's own orders, where the hydrogens on
 * its carbons are not there: twice what a drawing asks, which is looked at, and these go on into files (`orderRivals`, `margin`).
 */
const CLEAR = 10;
/** Two donors across from each other: their angle at the metal at least this, in degrees (180 across, 90 beside; 109.5 at a tetrahedron's corner). */
const ACROSS = 150;
/** An atom of two double bonds, or of a triple one, has its two neighbours at an angle of at least this, in degrees: 180, and little less in a ring - 163 of cyclonona-1,2-diene's allene, 156 of cyclooctyne's; a carbene's is 100 to 115. */
const STRAIGHT = 150;
/** A hydrogen bond from a cation to an anion this short, in angstroms, or shorter, is a proton that either may have (1.55 and up where it is the cation's, 1.2 where it is half way). */
const PROTON_NEAR = 1.5;
/** How many steps the search for one conjugated part's orders may take: it is asked where a molecule comes in, unasked, and a sheet of a hundred fused carbons has no end (54 take 27,000, phthalocyanine 11,000; other molecules under 4,000). */
const MOST_NODES = 30_000;
/** The longest C-O bond of a metal's carbonyl, in angstroms (1.13 of carbon monoxide's own to 1.18 where two metals share it), where its hydrogens are not there to say that it has none. */
const CARBONYL = 1.2;

/** The molecule read (see above): `marked`, said by the chemist to have every hydrogen it has; `run`, what its calculation says of it. */
export function drawingFrom3d(given: readonly SolidAtom[], bondsIn: readonly SolidBond[], xyz: readonly number[], marked = false, run: Run = {}): DrawingFrom3d {
  // (deuterium and tritium, D and T in 3D, are H's of their masses, as a drawing and a SMILES have them)
  const all = given.map((a) => (a.el === "D" || a.el === "T" ? { ...a, el: "H", isotope: a.el === "D" ? 2 : 3 } : a));
  const place = (i: number): Place => [xyz[3 * i], xyz[3 * i + 1], xyz[3 * i + 2]];
  const atoms = all.map((a, i) => ({ ...a, x: xyz[3 * i], y: xyz[3 * i + 1], z: xyz[3 * i + 2] }));
  const kept = bondsIn.filter((b) => b.order !== HYDROGEN_BOND && b.a1 !== b.a2);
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

  const bound = boundThrough(all, kept, near);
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
  const stated = all.map((a) => a.charge ?? 0);
  const checked = (i: number) => !isMetal(i) && !(all[i].el === "H");
  const electrons = { singlet: 2, doublet: 1, triplet: 2 } as const;
  /** Whether an atom's bonds, its hydrogens' among them, are a valence it has with its charge, none left open - or, where the carbons' hydrogens are left out, whether a carbon has no more than its highest. */
  const fits = (c: ReturnType<typeof counted>, of: readonly number[]) => (i: number) => {
    const valences = checked(i) ? valencesAt(all[i].el, of[i]) : [];
    if (!valences.length) return true;
    const sum = Math.round(c.count.sum[i]) + (radicalOf(i) ? electrons[radicalOf(i)!] : 0);
    // (two bonds more at a time: an iodine of two bonds, a sulfur of three, is no neutral atom's)
    const most = Math.max(...valences);
    if (polar[i] && all[i].el !== "C") return true;
    return sum <= most && (!complete(i) || (c.count.hs[i] === 0 && (most - sum) % 2 === 0));
  };

  let charges = stated;
  let read = counted(kept.map((b) => b.order), charges);
  let ordersUnknown = false;
  // (null, where its orders are the file's own, or its valences' with every hydrogen there to say them)
  let doubtful: number[] | null = single && whole ? [] : null;
  let margin = Infinity;
  const whollySingle = fits(read, charges);
  const open = parts.map((p) => single && !(p.every(complete) && p.every(whollySingle)));
  if (kept.length && open.some(Boolean)) {
    /** The orders its shape gives, with its hydrogens' word (`hydrogens`; `ions`, an ion's that no neutral compound has among them) or by its heavy atoms alone; `off`, the molecules of it that is no reading of. */
    const estimated = (how: "hydrogens" | "ions" | "heavy", of: (p: number) => boolean) => {
      const among = all.flatMap((_, i) => (!open[part[i]] || !of(part[i]) || (how === "heavy" && plainH(i)) || inCarbonyl.has(i) ? [] : [i]));
      const at = new Map(among.map((i, k) => [i, k]));
      const on = kept.flatMap((b, k) => (at.has(b.a1) && at.has(b.a2) ? [k] : []));
      // (a bound ring's or chain's odd atom has no double bond: held by a bond to where the metal is)
      const held = bound.flatMap((r) => (r.lone == null || !at.has(r.lone) ? [] : [{ a1: at.get(r.lone)!, metal: r.metal }]));
      const est = ordersFromGeometry(
        [...among.map((i) => atoms[i]), ...held.map((h) => ({ ...atoms[h.metal], el: "F", charge: 0 }))],
        [...on.map((k) => ({ a1: at.get(kept[k].a1)!, a2: at.get(kept[k].a2)! })), ...held.map((h, k) => ({ a1: h.a1, a2: among.length + k }))],
        { hydrogens: how !== "heavy", ions: how === "ions", most: MOST_NODES },
      );
      const orders = kept.map((b) => b.order);
      on.forEach((k, j) => { if (kept[k].order === 1) orders[k] = est.orders[j]; });
      const found = all.map((_, i) => stated[i] || (at.has(i) ? est.charges[at.get(i)!] : 0));
      for (const { bond, c, o } of carbonyls) [orders[bond], found[c], found[o]] = [3, -1, 1];
      const paired = chargesPaired(all, kept.map((b) => ({ a: b.a1, b: b.a2 })), orders, found, stated);
      const next = counted(paired.orders, paired.charges);
      const dianion = dianionNear(atoms, next.list, paired.charges);
      const fit = fits(next, paired.charges);
      const off = new Set([...est.open.flatMap((k) => (k < among.length ? [among[k]] : [])), ...paired.open, ...dianion.open, ...bentAcross(atoms, next.list, isMetal), ...among.filter((i) => !fit(i))].map((i) => part[i]));
      est.tired.forEach((k) => k < among.length && tired.add(part[among[k]]));
      return { charges: paired.charges, orders: paired.orders, doubtful: dianion.doubtful, off };
    };
    // (the molecules a search gave up on: not searched again another way)
    const tired = new Set<number>();
    type Estimate = ReturnType<typeof estimated>;
    const net = (e: Estimate, p: number) => parts[p].reduce((sum, i) => sum + e.charges[i], 0);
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
      by.unshift(estimated("heavy", (p) => of.has(p) && !chosen[p] && !tired.has(p)));
      for (const p of left()) take(p, (e) => !net(e, p));
      if (!left().length) return;
      by.splice(1, 0, estimated("ions", (p) => of.has(p) && !chosen[p] && !tired.has(p)));
      for (const p of left()) take(p, (e) => !net(e, p));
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
    if (!ordersUnknown) {
      charges = all.map((_, i) => (chosen[part[i]]?.charges ?? stated)[i]);
      read = counted(kept.map((b, k) => (chosen[part[b.a1]]?.orders[k] ?? b.order)), charges);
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
  const metals = single && !ordersUnknown && stated.every((c) => !c) ? all.flatMap((_, i) => (isMetal(i) ? [i] : [])) : [];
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
  // (a bond to an atom of a ring or chain bound through all of them is none of that atom's four, nor beside its double bond)
  const own = read.list.flatMap((_, k) => (toRun.has(k) ? [] : [k]));
  const configured = configuredIn3d({ atoms: all.map((a, i) => ({ el: a.el, charge: charges[i], isotope: a.isotope })), bonds: own.map((k) => ({ a1: read.list[k].a, a2: read.list[k].b, order: read.list[k].order })), xyz });
  const its = new Map(own.map((k, j) => [k, configured.input.bonds[j]]));
  const solid = toRun.size ? { ...configured, input: { ...configured.input, bonds: read.list.map((b, k) => its.get(k) ?? { a: b.a, b: b.b, order: 1 as const }) } } : configured;
  const arranged = metalsIn(solid.input, near, toMetal, place);
  const { centres, doubles, axes } = unreadIn3d({ ...configured, exchanging: [] });
  const ends = (ks: number[]) => ks.map((k): [number, number] => [read.list[own[k]].a, read.list[own[k]].b]);
  // (a double bond that moves with a hydrogen beside it has no configuration of its own - an amidine's, an amidoxime's - but a drawing
  //  puts its groups on one side or the other: theirs, as they stand - but in a small ring, which leaves them one way)
  const bearsMore = (i: number, but: number) => near[i].some((j) => j !== but && !plainH(j));
  const moving = [...movingCN(solid.input.atoms.map((a) => ({ el: a.el, charge: a.charge ?? 0 })), read.list)].flatMap(([k, why]) =>
    why === "shift" && !inSmallRing(solid.input, k) && bearsMore(read.list[k].a, read.list[k].b) && bearsMore(read.list[k].b, read.list[k].a) ? [k] : [],
  );
  const standing = new Map(clearlyConfiguredFrom(read.list, all.map((_, i) => place(i)), [], moving).doubles.map((d) => [d.bond, { refs: d.ends, cis: d.cis }]));
  const told: IdentityInput = { ...solid.input, bonds: solid.input.bonds.map((b, k) => ({ ...b, ...(standing.has(k) ? { stereo: standing.get(k)! } : {}), ...(read.list[k].quadruple ? { quadruple: true as const } : {}) })), ...(arranged.pairs.length ? { arrangements: arranged.pairs } : {}) } as IdentityInput;
  const plain = plainHydrogenAtoms({ ...solid.input, atoms: solid.input.atoms.map((a, i) => ({ ...a, ...(all[i].radical ? { radical: all[i].radical } : {}) })) });
  const from = all.flatMap((_, i) => (plain[i] ? [] : [i]));
  const to = new Map(from.map((i, k) => [i, k]));
  const folded = hydrogensFolded({ ...told, atoms: told.atoms.map((a, i) => ({ ...a, ...(all[i].radical ? { radical: all[i].radical } : {}) })) }) as DrawingFrom3d["input"];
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
  if (doubtful && !ordersUnknown && !polarOnly) doubtful.push(...electronsNear(atoms, read.list, charges, (i) => !isMetal(i) && !inCarbonyl.has(i)));
  // (and its bonds held to the lengths of their orders: places so poor that some are another's do not tell its compound for certain)
  if (doubtful && !ordersUnknown) {
    const { bonds: kinds } = aromaticForm({ atoms: out, bonds });
    const off = disagreement(lengthsOff(out.map((a) => ({ ...atoms[a.from], charge: a.charge })), kinds));
    doubtful.push(...(off?.bonds.flatMap(({ bond }) => [out[bonds[bond].a].from, out[bonds[bond].b].from]) ?? []), ...looseOxygens(atoms, read.list));
  }
  const input = tiedDropped(alikeDropped({ ...folded, atoms: folded.atoms.map((a, k) => ({ ...a, hs: hydrogens[k] })) }));
  return {
    atoms: out,
    bonds,
    input,
    unread: { centres, doubles: ends(doubles), axes: ends(axes) },
    ordersUnknown,
    doubtful: ordersUnknown ? [] : from.flatMap((i, k) => (doubtful?.includes(i) ? [k] : [])),
    clear: !ordersUnknown && !doubtful?.length,
    unsaid: { axes: heldAxes(input, from.map(place)), metals: arranged.unsaid, hands: arranged.hands, faces: facesOf(input, bound.map((r) => ({ metal: to.get(r.metal)!, atoms: r.atoms.map((i) => to.get(i)!) })), from.map(place)), ions, charge, ran },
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

/** The angle at `o` between two places, in degrees. */
function degreesAt(o: Place, p: Place, q: Place): number {
  const [u, v] = [p, q].map((x) => x.map((c, k) => c - o[k]));
  return (Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (Math.hypot(...u) * Math.hypot(...v))))) * 180) / Math.PI;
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
      const d = Math.hypot(a.x - h.x, a.y - h.y, a.z - h.z);
      if (d < least) [least, to] = [d, j];
    });
    return own < 0 ? [i, ...(to < 0 ? [] : [to])] : to < 0 ? [] : [i, own, to];
  });
}

/** A ring or chain bound to a metal through all its atoms: those, the bonds to them by index, and the one of an odd number of them that no double bond of theirs reaches. */
type Bound = { metal: number; atoms: number[]; bonds: number[]; lone?: number };

/**
 * The rings and chains of three atoms or more each bonded to one metal - ferrocene's rings, an allyl - every atom of them with a bond to spare
 * for another beside it: bound as one, at their middle, as the page draws them (chem/eta). No bond of any one atom's, then: a five-ring's
 * odd carbon has three bonds, and no charge is given for it.
 */
function boundThrough(all: readonly SolidAtom[], kept: readonly SolidBond[], near: Around): Bound[] {
  if (!all.some((a) => metal.has(a.el))) return [];
  const spare = (i: number) => (valencesAt(all[i].el, all[i].charge ?? 0)[0] ?? 0) - near[i].length;
  const found = etaBondedAtomByAtom({ atoms: all.map((a) => ({ el: a.el })), bonds: kept.map((b) => ({ a: b.a1, b: b.a2, order: 1 })) } as LayoutInput);
  return found.filter((r) => r.ring.every((i) => (all[i].el === "C" ? near[i].length <= 3 : near[i].length <= 3 && !metal.has(all[i].el)))).map(({ metal: m, ring, bonds }) => {
    const open = ring.filter((i) => spare(i) > 0);
    if (open.length % 2 === 0) return { metal: m, atoms: ring, bonds };
    // (a chain's odd one at an end or every other from it; an N before a carbon, and one with the fewest others on it)
    const round = near[ring[0]].includes(ring[ring.length - 1]);
    const heavy = (i: number) => near[i].filter((j) => all[j].el !== "H").length;
    const rank = (i: number) => (all[i].el === "C" ? 10 : 0) + heavy(i);
    return { metal: m, atoms: ring, bonds, lone: open.filter((_, k) => round || k % 2 === 0).sort((p, q) => rank(p) - rank(q))[0] };
  });
}

/** Of each metal bound to a ring or chain through all its atoms (`bound`), on one face of it: its element, where the other face would be another molecule (`identity`, its double bonds left out: they may stand either way round) - a ferrocene of two unlike groups side by side. */
function facesOf(input: IdentityInput, bound: readonly Pick<Bound, "metal" | "atoms">[], places: readonly Place[]): string[] {
  if (!bound.length) return [];
  const around: number[][] = input.atoms.map(() => []);
  for (const b of input.bonds) { around[b.a].push(b.b); around[b.b].push(b.a); }
  const metals = new Set(bound.map((r) => r.metal));
  const seen = ({ metal: m, atoms }: Pick<Bound, "metal" | "atoms">, way: 1 | -1) => atoms.flatMap((c) => {
    const others = around[c].filter((x) => !metals.has(x));
    const [p, q] = others;
    if (q == null || others.length > 3) return [];
    const [u, v, w] = [p, q, m].map((x) => places[x].map((e, d) => e - places[c][d]));
    const volume = u[0] * (v[1] * w[2] - v[2] * w[1]) + u[1] * (v[2] * w[0] - v[0] * w[2]) + u[2] * (v[0] * w[1] - v[1] * w[0]);
    return [[c, { neighbours: [p, q, others[2] ?? -1, m], volume: (volume > 0 ? way : -way) as 1 | -1 }] as const];
  });
  const text = (turned: number) => {
    const faces = new Map(bound.flatMap((r, k) => seen(r, k === turned ? -1 : 1)));
    return identity({ atoms: input.atoms.map((a, i) => (faces.has(i) ? { ...a, tetra: faces.get(i)! } : a)), bonds: input.bonds.map((b) => ({ a: b.a, b: b.b, order: 1 as const })) }).text;
  };
  const as = text(-1);
  return bound.flatMap((r, k) => (text(k) === as ? [] : [input.atoms[r.metal].el]));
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
  const ties = tiesOf(input).filter((t) => set(t.a) && set(t.b));
  if (!ties.length) return input;
  const group = new Map<number, Set<number>>();
  for (const { a, b } of ties) {
    const both = new Set([...(group.get(a) ?? [a]), ...(group.get(b) ?? [b])]);
    for (const x of both) group.set(x, both);
  }
  const turned = (of: ReadonlySet<number>) => ({ ...input, atoms: input.atoms.map((a, i) => (of.has(i) && a.tetra ? { ...a, tetra: { ...a.tetra, volume: -a.tetra.volume as 1 | -1 } } : a)) });
  const own = identity(input).text;
  const gone = new Set<number>();
  for (const g of new Set(group.values())) {
    if (identity(turned(g)).text === own) g.forEach((x) => gone.add(x));
    else if ([...g].some((x) => input.atoms[x].el !== "N")) g.forEach((x) => input.atoms[x].el === "N" && !input.atoms[x].charge && gone.add(x));
  }
  return gone.size ? { ...input, atoms: input.atoms.map((a, i) => { const { tetra, ...rest } = a; return gone.has(i) || !tetra ? rest : a; }) } : input;
}

type Around = readonly (readonly number[])[];

/**
 * Of each metal with four donors or six or more, none of them bonded to another: which stand across from each other, where they show it - a
 * flat square's two pairs, an octahedron's three - and it could be otherwise (`arrangementOpen`); else, not all its donors alike, its
 * element, for the drawing does not say how they stand. An octahedron two or more chelates turn round has a hand, which a drawing does not say.
 */
function metalsIn(input: IdentityInput, near: Around, toMetal: Around, place: (i: number) => Place) {
  const donors: number[][] = near.map(() => []);
  toMetal.forEach((ms, i) => ms.forEach((m) => donors[m].push(i)));
  const out = { pairs: [] as { metal: number; pairs: [number, number][] }[], unsaid: [] as string[], hands: [] as string[] };
  donors.forEach((ds, m) => {
    if (ds.length < 4 || ds.some((d) => near[d].some((x) => ds.includes(x)))) return;
    const [o, way] = [place(m), ds.map(place)];
    const pairs: [number, number][] = [];
    ds.forEach((d, i) => ds.forEach((e, j) => { if (j > i && degreesAt(o, way[i], way[j]) >= ACROSS) pairs.push([d, e]); }));
    const paired = (ds.length === 4 || ds.length === 6) && pairs.length === ds.length / 2 && new Set(pairs.flat()).size === ds.length;
    const el = input.atoms[m].el;
    if (!paired) {
      if (new Set(ds.map((d) => `${input.atoms[d].el} ${near[d].length}`)).size > 1) out.unsaid.push(el);
      return;
    }
    if (arrangementOpen(input, m)) out.pairs.push({ metal: m, pairs });
    if (ds.length === 6) {
      const joined = chelates(ds, near);
      const beside = joined.filter((g) => g.length > 1 && !pairs.some((p) => g.includes(p[0]) && g.includes(p[1])));
      // (two chelates in one plane, the two donors left across from each other: no hand)
      const left = ds.filter((d) => !beside.some((g) => g.includes(d)));
      const flat = beside.length === 2 && left.length === 2 && pairs.some((p) => p.every((x) => left.includes(x)));
      if (beside.length >= 2 && !flat) out.hands.push(el);
    }
  });
  return out;
}

/** The donors grouped by the ligand each is of: those joined by bonds that do not go through a metal. */
function chelates(ds: readonly number[], near: Around): number[][] {
  const seen = new Map<number, number>();
  return ds.flatMap((d) => {
    if (seen.has(d)) return [];
    const [walk, group] = [[d], [] as number[]];
    seen.set(d, d);
    for (const x of walk) {
      if (ds.includes(x)) group.push(x);
      for (const y of near[x]) if (!seen.has(y)) { seen.set(y, d); walk.push(y); }
    }
    return [group];
  });
}

/**
 * How many single bonds join two rings that their neighbours hold turned: each end a flat ring atom - one of a double bond, or an N of three
 * bonds beside one, methaqualone's - three or more of the four places beside the bond bearing more than a hydrogen or a fluorine, which is
 * hardly larger and holds none, and the molecule with one turn another than with the other (`identity`).
 */
function heldAxes(input: IdentityInput, places: readonly Place[]): number {
  const around: { to: number; order: number }[][] = input.atoms.map(() => []);
  for (const b of input.bonds) {
    around[b.a].push({ to: b.b, order: b.order });
    around[b.b].push({ to: b.a, order: b.order });
  }
  const bonded = (i: number) => around[i].some((n) => n.order === 2);
  const flat = (i: number, other: number) => around[i].length === 3 && (bonded(i) || (input.atoms[i].el === "N" && around[i].some((n) => n.to !== other && bonded(n.to))));
  const bears = (x: number) => around[x].length > 2 && !around[x].some((n) => input.atoms[n.to].el === "F");
  const joined = (p: number, q: number) => {
    const seen = new Set([p]);
    const walk = around[p].filter((n) => n.to !== q).map((n) => n.to);
    for (const x of walk) {
      if (x === q) return true;
      if (!seen.has(x)) { seen.add(x); walk.push(...around[x].map((n) => n.to)); }
    }
    return false;
  };
  const text = (x: Axial) => identity({ ...input, axes: [...(input.axes ?? []), x] }).text;
  return input.bonds.filter(({ a, b, order }) => {
    if (order !== 1 || !flat(a, b) || !flat(b, a)) return false;
    const [p, q] = [a, b].map((e) => around[e].map((n) => n.to).filter((x) => x !== a && x !== b));
    if ([...p, ...q].filter(bears).length < 3 || joined(a, b)) return false;
    if (!ringOf(around, a, p[0], p[1]) || !ringOf(around, b, q[0], q[1])) return false;
    if (!clearTurnAt(places[a], places[b], places[p[0]], places[q[0]]).sense) return false;
    const one = (sense: 1 | -1) => text({ atoms: [a, b], refs: [p[0], q[0]], sense });
    return one(1) !== one(-1);
  }).length;
}

/** Whether `x` and `y`, both on `e`, are joined by a way of their own: `e` in a ring with them. */
function ringOf(around: readonly (readonly { to: number }[])[], e: number, x: number, y: number): boolean {
  const seen = new Set([e, x]);
  const walk = [x];
  for (const i of walk) {
    if (i === y) return true;
    for (const n of around[i]) if (!seen.has(n.to)) { seen.add(n.to); walk.push(n.to); }
  }
  return false;
}
