import { anionOf, partsOf, VALENCE, type Part } from "./formula";
import { apartAnion, structureFormula, type GroupStructure, type StructureBond } from "./ligands";
import type { SmilesAtom } from "./smiles";
import { usualStates } from "./metalStates";
import { alwaysIonic } from "./perception/elements";
import { movedAtom, movedBond, OUTSIDE } from "./structureBonds";

/**
 * Simple formulas, read by rule as the molecules they are: Et3N, i-Pr2NEt,
 * n-BuLi, MeMgBr, Bu3SnH, TMSCl, TBSOTf, Ac2O, (Boc)2O, CH2Cl2, MeOH, NaOMe,
 * LiCl. A formula is read into groups (Me, TMS, OTf, CN, as Meno's
 * abbreviations have them) and elements, each with its count; and it is a
 * molecule where its parts make one whole, as written:
 *
 * - one element with a valence of two or more - the centre - and as many
 *   groups and univalent elements as that valence (Et3N, MeMgBr, CH2Cl2), or
 * - two groups or univalent elements and nothing else (n-BuLi, TMSCl, HCl).
 *
 * Its hydrogens are the centre's, or the other part's. Sodium, potassium,
 * rubidium and caesium are bound as ions, and lithium as one to anything
 * but carbon: NaOMe is Na⁺ and MeO⁻, and n-BuLi has its C-Li bond. So is a
 * metal of group 2, but beryllium, where halides alone are on it, two of them (CaCl2, Ca²⁺ and
 * two Cl⁻), or a group twice by an atom that is no carbon (Mg(OTf)2), two hydroxides (Ca(OH)2), or an oxide (MgO);
 * BeCl2 and MeMgBr have their bonds, and on a bond MgBr2 has (`anionsOnMetal`). Tin has two halides as
 * it has four (SnCl2), and so have germanium and lead (GeCl2, PbI2), or two groups by an O (Pb(OAc)2), or an oxide (PbO). A label
 * with a free valence (OMe, NMe2, CH2Br) makes no molecule, and is no such
 * formula: it stays the group it is.
 *
 * Or it is a salt: alkali metals, each a cation, and what is left an anion
 * of as many charges, as ./formula reads one - NaBH4, LiAlH4, NaBH(OAc)3,
 * NaIO4, NaClO2, K2CO3, NaHCO3, K3PO4.
 */

/**
 * A simple formula as the molecule it is, and its molecular formula as its
 * name - or null for a label that is no such formula. `labels` are the
 * groups' labels, longest first; `groupOf` gives each one's structure.
 */
export function condensedStructure(
  label: string,
  labels: readonly string[],
  groupOf: (label: string) => GroupStructure | null,
): (GroupStructure & { name: string }) | null {
  const parts = partsOf(label, (text, i) => labels.find((l) => text.startsWith(l, i)), groupOf);
  if (!parts || parts.length < 2) return null;
  return moleculeOf(parts) ?? groupTwoSalt(parts) ?? lowerOxide(parts) ?? saltOf(parts);
}

/**
 * An anion written alone, its charge last - PF6-, BF4-, SbF6-, AlCl4-,
 * ClO4- - as `anionOf` reads one in a salt (NaBF4), or null.
 */
export function anionStructure(
  label: string,
  labels: readonly string[],
  groupOf: (label: string) => GroupStructure | null,
): (GroupStructure & { name: string }) | null {
  const m = /^(.+?)[-\u2212]$/.exec(label);
  const parts = m && partsOf(m[1], (text, i) => labels.find((l) => text.startsWith(l, i)), groupOf);
  if (!parts || parts.length < 2) return null;
  const ion = anionOf(parts, 1);
  return ion && { ...ion, name: label };
}

/** The metals of group 2 that are ions beside their anions - beryllium, whose bonds are covalent, is none -; the halogens; and the elements an anion of two charges is of alone. */
const GROUP_2: ReadonlySet<string> = new Set(["Mg", "Ca", "Sr", "Ba"]);
const HALOGENS: ReadonlySet<string> = new Set(["F", "Cl", "Br", "I"]);
/** The elements of group 14 whose dihalides are compounds of their own, two bonds and a lone pair: GeCl2, SnCl2, PbCl2. */
const LOWER_VALENT: ReadonlySet<string> = new Set(["Ge", "Sn", "Pb"]);
const CHALCOGENS: ReadonlySet<string> = new Set(["O", "S", "Se", "Te"]);

/**
 * A group 2 metal's halide, or its salt of a group twice, read as its ions (`moleculeOf`), as it is where it takes a bond - MgBr2 or
 * Mg(OTf)2 on a ketone's O -: the metal with its two anions bonded to it, no charge on any. Null for any other structure.
 */
export function anionsOnMetal(s: GroupStructure): GroupStructure | null {
  const at = s.atoms.findIndex((a) => GROUP_2.has(a.el) && a.charge === 2);
  const anions = s.atoms.flatMap((a, i) => (a.charge && i !== at ? [i] : []));
  if (at < 0 || anions.length !== 2 || anions.some((i) => s.atoms[i].charge !== -1)) return null;
  return {
    ...s,
    atoms: s.atoms.map(({ charge: _charge, ...a }) => a),
    bonds: [...s.bonds, ...anions.map((i) => ({ a1: at, a2: i, order: 1 }))],
  };
}

/**
 * A group 2 metal with an oxide or a sulfide (MgO, CaS), or with two hydroxides (Mg(OH)2), as its ions - beryllium's hydroxide with its
 * bonds, as BeCl2 has; null for any other parts. Read as they are written, the metal first.
 */
function groupTwoSalt([metal, ...rest]: Part[]): (GroupStructure & { name: string }) | null {
  if (metal.kind !== "element") return null;
  const said = rest.map((p) => (p.kind === "element" ? p.el : "?"));
  if (metal.el === "Be" && said.join(" ") === "O H O H") {
    const s: GroupStructure = { atoms: [{ el: "Be", hs: 0 }, { el: "O", hs: 1 }, { el: "O", hs: 1 }], bonds: [1, 2].map((a2) => ({ a1: 0, a2, order: 1 })), attach: [] };
    return { ...s, name: structureFormula(s) };
  }
  if (!GROUP_2.has(metal.el)) return null;
  const anions: SmilesAtom[] | null =
    said.length === 1 && CHALCOGENS.has(said[0]) ? [{ el: said[0], hs: 0, charge: -2 }] : said.join(" ") === "O H O H" ? [0, 1].map(() => ({ el: "O", hs: 1, charge: -1 })) : null;
  if (!anions) return null;
  const s: GroupStructure = { atoms: [{ el: metal.el, hs: 0, charge: 2 }, ...anions], bonds: [], attach: [] };
  return { ...s, name: structureFormula(s) };
}

/** The oxide of a metal of group 14 with its pair, PbO or SnO, by the double bond zinc's has; null for any other parts. */
function lowerOxide(parts: Part[]): (GroupStructure & { name: string }) | null {
  const [metal, o] = parts;
  if (parts.length !== 2 || metal.kind !== "element" || o.kind !== "element" || !LOWER_VALENT.has(metal.el) || o.el !== "O") return null;
  const s: GroupStructure = { atoms: [{ el: metal.el, hs: 0 }, { el: "O", hs: 0 }], bonds: [{ a1: 0, a2: 1, order: 2 }], attach: [] };
  return { ...s, name: structureFormula(s) };
}

/** Parts as one molecule: a centre and its valence's parts, or two univalent parts. */
function moleculeOf(parts: Part[]): (GroupStructure & { name: string }) | null {
  const valence = (p: Part) => (p.kind === "element" ? VALENCE[p.el] : 1);
  const holdsTwo = (p: Part) => p.kind === "element" && LOWER_VALENT.has(p.el);
  const isHalide = (p: Part) => p.kind === "element" && HALOGENS.has(p.el);
  const centres = parts.filter((p) => valence(p) > 1);
  const others = parts.filter((p) => valence(p) === 1);
  if (centres.length > 1) return null;
  // (tin has two halides as well as four, SnCl2, and germanium and lead with it - or a group by an O twice, Pb(OAc)2)
  const [g, h] = others;
  const alikeByO = g?.kind === "group" && h?.kind === "group" && g.label === h.label && g.s.atoms[g.s.attach[0]].el === "O";
  const dihalide = centres.length === 1 && others.length === 2 && holdsTwo(centres[0]) && (others.every(isHalide) || alikeByO);
  if (centres.length === 1 ? others.length !== valence(centres[0]) && !dihalide : others.length !== 2) return null;

  const atoms: SmilesAtom[] = [];
  const bonds: StructureBond[] = [];
  /** Adds a part's atoms: the index of the one it is bound by. */
  const add = (p: Part): number => {
    if (p.kind === "element") {
      atoms.push({ el: p.el, hs: 0 });
      return atoms.length - 1;
    }
    const at = atoms.length;
    // (which atom is outside it, said once it is bonded: `on`)
    atoms.push(...p.s.atoms.map((a) => movedAtom(a, (i) => i + at, OUTSIDE)));
    bonds.push(...p.s.bonds.map((b) => movedBond(b, (i) => i + at, OUTSIDE)));
    return p.s.attach[0] + at;
  };
  /** The part bound by its atom `head`, on the atom `outside`: an H (-1), or none where it is an ion's - its centre there then states nothing. */
  const on = (head: number, outside?: number) => {
    atoms[head] = movedAtom(atoms[head], (i) => i, outside);
    // (and its double bond's cis or trans to that atom: none to an H, nor in an ion)
    const there = outside === -1 ? undefined : outside;
    bonds.forEach((b, k) => {
      if (b.a1 === head || b.a2 === head) bonds[k] = movedBond(b, (i) => (i === OUTSIDE ? there : i));
    });
  };
  const isH = (p: Part) => p.kind === "element" && p.el === "H";
  // (a metal bound as an ion: one of `alwaysIonic` to anything, lithium to anything but carbon)
  const isMetal = (p: Part) => p.kind === "element" && (alwaysIonic.has(p.el) || p.el === "Li");
  // the hub: the centre, or of two, the one that is not H (H2 and a hydride's H stay atoms)
  const [hub, ...rest] =
    centres.length === 1 ? [centres[0], ...others] : isH(others[0]) && !isMetal(others[1]) ? [others[1], others[0]] : others;
  // (a group 2 metal with halides alone, or with a group twice by an atom that is no carbon: their ions, as K2CO3 is its)
  const [one, two] = rest;
  const twice = one.kind === "group" && two?.kind === "group" && one.label === two.label && one.s.atoms[one.s.attach[0]].el !== "C";
  const ionsOfTwo = hub.kind === "element" && GROUP_2.has(hub.el) && (twice || rest.every(isHalide));
  const at = add(hub);
  // (a hub that is a hydrogen itself, HD's D, carries none: the H beside it is an atom)
  const carries = atoms[at].el !== "H";
  for (const p of rest) {
    if (isH(p) && !isMetal(hub) && carries) {
      // its hydrogens: the hub's own
      if (hub.kind === "element") atoms[at].hs = (atoms[at].hs ?? 0) + 1;
      else on(at, -1);
      continue;
    }
    const to = add(p);
    // an ion pair: the metal's charge and its partner's
    const [metal, other] = isMetal(p) ? [to, at] : isMetal(hub) || ionsOfTwo ? [at, to] : [-1, -1];
    const ions = metal >= 0 && (ionsOfTwo || alwaysIonic.has(atoms[metal].el) || atoms[other].el !== "C");
    on(at, ions ? undefined : to);
    on(to, ions ? undefined : at);
    if (ions) {
      atoms[metal].charge = (atoms[metal].charge ?? 0) + 1;
      atoms[other].charge = (atoms[other].charge ?? 0) - 1;
    } else bonds.push({ a1: at, a2: to, order: 1 });
  }
  const s: GroupStructure = { atoms, bonds, attach: [] };
  return { ...s, name: structureFormula(s) };
}

/** The metals a salt of an oxoanion is read for besides the alkali metals, which a condensed formula reads (`saltOf`): groups 2, 12 and 13, tin, lead, bismuth and the transition metals. */
const SALT_METALS: ReadonlySet<string> = new Set([
  ...["Be", "Mg", "Ca", "Sr", "Ba", "Zn", "Cd", "Hg", "Al", "Ga", "In", "Tl", "Sn", "Pb", "Bi"],
  ...["Sc", "Ti", "V", "Cr", "Mn", "Fe", "Co", "Ni", "Cu", "Y", "Zr", "Nb", "Mo", "Ru", "Rh", "Pd", "Ag", "La", "Ce", "Nd", "Sm", "Eu", "Gd", "Yb", "Lu", "Hf", "W", "Os", "Ir", "Pt", "Au", "U"],
]);

/**
 * A metal's salt of one oxoanion, as its formula writes it - the metal and its count, then the anion, in brackets with its count or bare:
 * AgNO3, Cu(NO3)2, Mg(ClO4)2, CuSO4, Ag2CO3, Fe2(SO4)3 - read as its ions: the anion of the least charge its formula makes (`anionOf`:
 * NO3 and ClO4 one, SO4 and CO3 two, PO4 three), and the metal's as many as balance them, one to four. So is its salt of an anion no
 * metal binds (./ligands `apartAnion`), its charge one the metal has: AgBF4, Cu(BF4)2, AgSbF6. Null for any other label: a
 * halide, a group by one bond (OTf, OAc) - a complex's - and the alkali metals' salts, which a condensed formula reads. "unread" for
 * a label no reader is to read: one Hg+ alone (HgNO3).
 */
export function metalSaltStructure(label: string, groupOf: (label: string) => GroupStructure | null): (GroupStructure & { name: string }) | "unread" | null {
  const m = /^([A-Z][a-z]?)(\d*)(?:\(([A-Za-z0-9]+)\)(\d+)|([A-Za-z0-9]+))$/.exec(label);
  if (!m || !SALT_METALS.has(m[1])) return null;
  const text = m[3] ?? m[5];
  const metals = m[2] ? Number(m[2]) : 1;
  const anions = m[4] ? Number(m[4]) : 1;
  // (an oxoanion's elements alone, read as elements: no group a complex binds by one bond)
  const apart = apartAnion(text, groupOf);
  const parts = apart ? [] : partsOf(text, () => undefined, groupOf);
  if (!apart && (!parts || parts.some((p) => p.kind !== "element") || !parts.some((p) => p.kind === "element" && p.el === "O"))) return null;
  for (let charge = 1; charge <= (apart ? 1 : 3); charge++) {
    const ion = apart ?? anionOf(parts!, charge);
    if (!ion) continue;
    const q = (anions * charge) / metals;
    if (!Number.isInteger(q) || q < 1 || q > 4 || (apart && !usualStates(m[1]).includes(q))) return null;
    // (one Hg+ alone is no ion: mercury(I) is the Hg2 2+ pair, and HgNO3, its empirical formula, does not say the pair - left unread, by
    // this reader and the readers after it)
    if (m[1] === "Hg" && metals === 1 && q === 1) return "unread";
    const atoms: SmilesAtom[] = Array.from({ length: metals }, () => ({ el: m[1], hs: 0, charge: q }));
    const bonds: StructureBond[] = [];
    // (mercury(I) is the Hg2 2+ ion, its two Hg bonded, each +1: Hg2(NO3)2, Hg2SO4)
    if (m[1] === "Hg" && metals === 2 && q === 1) bonds.push({ a1: 0, a2: 1, order: 1 });
    for (let k = 0; k < anions; k++) {
      const at = atoms.length;
      atoms.push(...ion.atoms.map((a) => movedAtom(a, (i) => i + at)));
      bonds.push(...ion.bonds.map((b) => movedBond(b, (i) => i + at)));
    }
    const s: GroupStructure = { atoms, bonds, attach: [] };
    return { ...s, name: structureFormula(s) };
  }
  return null;
}

/** Parts as a salt: its alkali metals, and the anion the rest makes. */
function saltOf(parts: Part[]): (GroupStructure & { name: string }) | null {
  const isMetal = (p: Part): p is Extract<Part, { kind: "element" }> => p.kind === "element" && (alwaysIonic.has(p.el) || p.el === "Li");
  const metals = parts.filter(isMetal);
  const ion = metals.length ? anionOf(parts.filter((p) => !isMetal(p)), metals.length) : null;
  if (!ion) return null;
  const atoms: SmilesAtom[] = [...metals.map((p) => ({ el: p.el, hs: 0, charge: 1 })), ...ion.atoms.map((a) => movedAtom(a, (i) => i + metals.length))];
  const bonds = ion.bonds.map((b) => movedBond(b, (i) => i + metals.length));
  const s: GroupStructure = { atoms, bonds, attach: [] };
  return { ...s, name: structureFormula(s) };
}
