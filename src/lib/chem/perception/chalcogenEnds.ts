/**
 * End chalcogens on P, As, Sb, S, Se and Te, as identity compares them (part 13, U2; docs/WORKFLOWS-FOUNDATION.md,
 * *Which structures are the same is judged by Meno's identity*):
 * - an X+ with an O-, S-, Se-, Te- or N(-)-R on it, X one of those six with room for one more bond by its higher valence (5 for
 *   P, As, Sb; 6 for S, Se, Te), is written X=O (X=S, X=N-R): the uncharged form - a phosphine oxide drawn R3P=O and drawn
 *   R3P(+)-O(-), a sulfoxide drawn S=O and S(+)-O(-), are one structure (IUPAC 2013 P-93.2.3: the kind of bond to that oxygen does
 *   not matter). Never at N or any other atom of the second period: an amine N-oxide has no N=O form, a nitro group keeps its
 *   charges. A configuration at X is kept: the bond changes, not its neighbours. So too a phosphorus ylide: a P+ with a C- of
 *   three groups, its H's counted, is written P=C - Ph3P=CH2 drawn so and drawn Ph3P(+)-CH2(-) are one
 *   structure (Meno's own extension: no text names it; the chemistry check's known answers);
 * - the end chalcogens on such a centre - each with no other atom, its bond single or double, at most its one negative charge -
 *   share their double bonds and charges between them: each is written with the same bond, uncharged, and the centre carries
 *   how many there were. So a phosphate diester anion drawn with its charge on one oxygen or on the other is one structure, and
 *   its two oxygens alike leave its P no centre (P-93.2.4); a phosphorothioate anion drawn with its charge on O or on S is one
 *   structure, its O and S still two elements - its P a centre (the text's own example);
 * - an end O-H (S-H, Se-H, Te-H) shares its hydrogen with the other ends of its own element on the centre, never with another
 *   element's: a phosphinic acid's =O and O-H are alike - its P no centre, as its anion's is - while a thio acid drawn P(=S)(O-H)
 *   and drawn P(=O)(S-H) stay two tautomers as drawn (IUPAC 2008 GR-10). Meno's own reading of P-93.2.4's one example of an acid
 *   whose oxygens differ only by isotope (the chemistry check's ruling): an isotope or an unpaired electron keeps an end apart.
 * An iodine or a xenon of six bonds shares its ends so too (a perxenate's six oxygens, two of them drawn =O and four O-), and at any
 * main-group atom of six bonds the ends are not numbered: which lies across from which is part of what the structure is.
 * Se and Te are named by the text (P-93.2.5); As and Sb are Meno's own extension, from P-93.2.2's "treated in the same manner".
 */
import { arrangedCentre, drawnRoundMetal } from "./elements";
import type { ChemAtom, ChemBond } from "./graph";

/** The centres whose end chalcogens are alike, by the most bonds each has room for. */
const CENTRES: ReadonlyMap<string, number> = new Map([
  ["P", 5],
  ["As", 5],
  ["Sb", 5],
  ["S", 6],
  ["Se", 6],
  ["Te", 6],
]);
/** The others whose end chalcogens share where they have six bonds. */
const SIX_CENTRES: ReadonlySet<string> = new Set(["I", "Xe"]);
const CHALCOGENS: ReadonlySet<string> = new Set(["O", "S", "Se", "Te"]);

/** The bond of an end chalcogen whose double bonds and charges its centre's ends share (`chalcogenEnds`): no other bond's. */
export const SHARED_END = 6;

/** An element as written, identity's own marks taken off: a mass number (`^`), an unpaired electron (`.`), a centre's shared ends (`~`). */
export const elementOf = (el: string): string => el.replace(/[\^.~].*$/, "");

/** Whether an atom written `el` is a centre whose end chalcogens share (see the file's header): a P, As, Sb, S, Se or Te. */
export const endsCentre = (el: string): boolean => CENTRES.has(elementOf(el));

/**
 * Whether an atom bonded to such a centre by a bond of `order`, and to `degree` atoms in all, is one of the centre's ends that share
 * its double bonds, charges and - within one element - hydrogens (see the file's header): a chalcogen bonded to nothing else, with no
 * configuration of its own, single-bonded with no charge and at most one hydrogen or with one negative charge and none, or
 * double-bonded with neither; or one `endsShared` has written so already (its bond `SHARED_END`).
 */
export function sharingEnd(y: ChemAtom, order: number, degree: number): boolean {
  if (!CHALCOGENS.has(elementOf(y.el)) || degree !== 1 || y.tetra || y.pi) return false;
  if (order === SHARED_END) return true;
  const q = y.charge ?? 0;
  const hs = y.hs ?? 0;
  if (order === 1) return (q === 0 && hs <= 1) || (q === -1 && !hs);
  return order === 2 && q === 0 && !hs;
}

/**
 * The element two sharing ends of one centre must both be to be alike: as written - a mass number or an unpaired electron keeps an
 * end apart - less the number `endsShared` gives each end of one element, and less a mark a search puts on an atom (after `^\u0001`).
 */
export function endElement(el: string): string {
  const mark = el.indexOf("^\u0001");
  return (mark < 0 ? el : el.slice(0, mark)).replace(/\^#\d+$/, "");
}

/** Whether two ends of the centre `at` are alike, so that it is none: a phosphate diester's =O and O-H (see the file's header). */
export function endsAlike(g: { atoms: readonly ChemAtom[]; bonds: readonly ChemBond[] }, at: number): boolean {
  if (!endsCentre(g.atoms[at].el)) return false;
  const degree = (i: number) => g.bonds.filter((b) => b.a === i || b.b === i).length;
  const ends = g.bonds.flatMap((b) => {
    const i = b.a === at ? b.b : b.b === at ? b.a : null;
    return i != null && sharingEnd(g.atoms[i], b.order, degree(i)) ? [endElement(g.atoms[i].el)] : [];
  });
  return new Set(ends).size < ends.length;
}

type Graph<A extends ChemAtom, B extends ChemBond> = { atoms: readonly A[]; bonds: readonly B[] };

/**
 * The structure with its end chalcogens on P, As, Sb, S, Se and Te written as identity compares them (see the file's header):
 * the uncharged form, then each centre's ends sharing their double bonds, charges and - within one element - hydrogens. The
 * same for every drawing of one structure, whatever the order of its atoms; `g` itself where nothing changes.
 */
export function chalcogenEnds<A extends ChemAtom, B extends ChemBond, G extends Graph<A, B>>(g: G): G {
  return endsShared(unchargedEnds(g));
}

/** Where each pass of `chalcogenEnds` starts: the structure's atoms and bonds copied to change, what is around each atom, and how each reads. */
function opened<A extends ChemAtom, B extends ChemBond>(g: Graph<A, B>) {
  const atoms: A[] = g.atoms.map((a) => ({ ...a }));
  const bonds: B[] = g.bonds.map((b) => ({ ...b }));
  const around: { to: number; bond: number }[][] = atoms.map(() => []);
  bonds.forEach((b, k) => {
    around[b.a].push({ to: b.b, bond: k });
    around[b.b].push({ to: b.a, bond: k });
  });
  const el = (i: number) => elementOf(atoms[i].el);
  // (already written so: not again)
  const shared = (i: number) => atoms[i].el.includes("~");
  const charge = (i: number) => atoms[i].charge ?? 0;
  const hs = (i: number) => atoms[i].hs ?? 0;
  const lone = (i: number) => !atoms[i].tetra && !atoms[i].pi;
  return { atoms, bonds, around, el, shared, charge, hs, lone };
}

/**
 * The uncharged form: X+ - Y(-) written X=Y, X one of the six centres with room for one more bond, Y an end chalcogen, an N
 * with one other atom, or, X a P, a carbanion of three groups (an ylide; see the file's header). Before the aromatic form is worked out, which then reads one form.
 */
export function unchargedEnds<A extends ChemAtom, B extends ChemBond, G extends Graph<A, B>>(g: G): G {
  const { atoms, bonds, around, el, shared, charge, hs, lone } = opened<A, B>(g);
  let changed = false;
  // (the uncharged form: X+ - Y(-) written X=Y while X has room. Where X has more than one such Y and they are not all end
  //  chalcogens - which the sharing below makes alike, whichever is taken - none is taken: the choice would follow the order
  //  of the atoms)
  for (let x = 0; x < atoms.length; x++) {
    const most = CENTRES.get(el(x));
    if (most == null || shared(x)) continue;
    for (;;) {
      if (charge(x) <= 0) break;
      const orders = around[x].map((e) => bonds[e.bond].order);
      if (orders.some((o) => o < 1 || o > 3)) break;
      if (orders.reduce((s, o) => s + o, 0) + hs(x) + 1 > most) break;
      const all = around[x].filter(({ to: y, bond }) => {
        if (bonds[bond].order !== 1 || charge(y) !== -1 || !lone(y)) return false;
        // (a phosphorus ylide's carbanion, three groups round it, its H's counted, and its lone pair: Ph3P(+)-CH2(-) is Ph3P=CH2)
        if (el(y) === "C") return el(x) === "P" && around[y].length + hs(y) === 3;
        if (hs(y)) return false;
        return (CHALCOGENS.has(el(y)) && around[y].length === 1) || (el(y) === "N" && around[y].length === 2);
      });
      // (a carbanion taken only where no chalcogen or N end is: a phosphonate's carbanion drawn P=O or P(+)-O(-) is the O's to
      //  take, as before - found in review)
      const ends = all.filter(({ to }) => el(to) !== "C");
      const ys = ends.length ? ends : all;
      if (!ys.length) break;
      const end = (e: { to: number }) => CHALCOGENS.has(el(e.to)) && around[e.to].length === 1;
      if (ys.length > 1 && !ys.every(end)) break;
      const { to: y, bond } = ys[0];
      bonds[bond] = { ...bonds[bond], order: 2 };
      atoms[x] = { ...atoms[x], charge: charge(x) - 1 };
      atoms[y] = { ...atoms[y], charge: 0 };
      changed = true;
    }
  }

  return changed ? { ...g, atoms, bonds } : g;
}

/**
 * Each centre's end chalcogens sharing their double bonds and charges, and within one element their hydrogens (see the file's header);
 * with `before`, an atom of six bonds as any other, as an older file's structures were compared (lib/chem/identity `identityBefore`).
 */
export function endsShared<A extends ChemAtom, B extends ChemBond, G extends Graph<A, B>>(g: G, before = false): G {
  const { atoms, bonds, around, el, shared, charge, hs } = opened<A, B>(g);
  let changed = false;
  // (each centre's ends: double bonds and charges shared by all of them, hydrogens within one element)
  for (let x = 0; x < atoms.length; x++) {
    const six = !before && arrangedCentre(el(x), around[x].length) && !drawnRoundMetal.has(el(x));
    if (!(CENTRES.has(el(x)) || (six && SIX_CENTRES.has(el(x)))) || shared(x)) continue;
    const kept = around[x].filter(({ to: y, bond }) => sharingEnd(atoms[y], bonds[bond].order, around[y].length));
    if (kept.length < 2) continue;
    const said = (y: number, bond: number) => `${atoms[y].el}|${bonds[bond].order}|${charge(y)}|${hs(y)}`;
    if (new Set(kept.map(({ to, bond }) => said(to, bond))).size === 1) continue;
    const order = kept.reduce((s, { bond }) => s + bonds[bond].order, 0);
    const h = new Map<string, number>();
    for (const { to } of kept) if (hs(to)) h.set(atoms[to].el, (h.get(atoms[to].el) ?? 0) + hs(to));
    const hText = [...h].sort(([p], [r]) => (p < r ? -1 : p > r ? 1 : 0)).map(([e, n]) => `,h${e}${n}`).join("");
    // (how many ends, their double bonds, and their hydrogens by element: their charge follows, each end's bonds, charge and
    //  hydrogens making up its valence)
    atoms[x] = { ...atoms[x], el: `${atoms[x].el}~${kept.length},${order}${hText}` };
    for (const { to, bond } of kept) {
      bonds[bond] = { ...bonds[bond], order: SHARED_END };
      atoms[to] = { ...atoms[to], charge: 0, hs: 0 };
    }
    // (ends now alike - one element, written the same - are leaves of one centre that any order of them takes onto each other:
    //  numbered here in the order they come (`^#1`, `^#2`), so that the canonical search need not find their swaps, one centre
    //  after another - a phytic acid's six phosphates, an oligonucleotide's backbone - each order writing one text, since every
    //  numbering of them is the same structure (found in review). A configuration at such a centre sets nothing - its two alike
    //  ends swapped turn it over and leave all else - so it is written with none. Not at a centre of six bonds: which of its ends
    //  lies across from which is told by the pairs, and a number would tell them apart)
    const alike = new Map<string, number[]>();
    if (!six) for (const { to } of kept) alike.set(atoms[to].el, [...(alike.get(atoms[to].el) ?? []), to]);
    let numbered = false;
    for (const ends of alike.values()) {
      if (ends.length < 2) continue;
      ends.forEach((y, k) => (atoms[y] = { ...atoms[y], el: `${atoms[y].el}^#${k + 1}` }));
      numbered = true;
    }
    if (numbered && atoms[x].tetra) {
      const { tetra: _tetra, ...plain } = atoms[x];
      atoms[x] = plain as A;
    }
    changed = true;
  }
  return changed ? { ...g, atoms, bonds } : g;
}

/**
 * The bonds of a structure whose ends share (`endsShared`) as a drawing of it would have them, for what asks only the centre: on
 * each centre, as many of its shared bonds double as its ends had double bonds, the rest single. Which of them is double is not
 * said by the structure and is not asked: the lone-pair rule reads a centre by its own bonds' orders and charge.
 */
export function endsAsDrawn<B extends ChemBond>(atoms: readonly ChemAtom[], bonds: readonly B[]): B[] {
  const doubles = atoms.map((a) => {
    const m = /~(\d+),(\d+)/.exec(a.el);
    return m ? Number(m[2]) - Number(m[1]) : 0;
  });
  return bonds.map((b) => {
    if (b.order !== SHARED_END) return b;
    const centre = atoms[b.a].el.includes("~") ? b.a : b.b;
    if (doubles[centre] > 0) {
      doubles[centre]--;
      return { ...b, order: 2 };
    }
    return { ...b, order: 1 };
  });
}
