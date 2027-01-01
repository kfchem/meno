/**
 * The atom types of MMFF94: a symbolic type for each atom by what it is bonded to (T. A. Halgren, J. Comput. Chem. 1996, 17, 490, table 3),
 * then, in an aromatic ring, the type that ring makes of it, then each hydrogen's by the atom it is on, and the numeric type of each, by which
 * every number of the field is looked up. An atom the table has nothing for is told, in words; none is given the nearest one.
 *
 * Where two of the table's descriptions fit one atom, the first here is taken; the order is the one the bonds of the field's own tables leave
 * open. A nitrogen of an amide and a sulfonamide at once is a sulfonamide's: there are bonds from a sulfonamide's nitrogen to a carbonyl
 * carbon, and none from an amide's to a sulfone's sulfur.
 */
import type { FieldMolecule, Refused } from "../field";
import { bondOrders, oneForm, type Drawn } from "./molecule";
import { typingRings, type TypingRings } from "./rings";
import { elementOf } from "../../elements";
import { aromaticTypes, hydrogenTypes, numericTypes } from "./tables";

export type Typed = {
  /** The symbolic type of each atom, as the field's table names it. */
  symbols: readonly string[];
  /** The numeric type of each atom. */
  types: readonly number[];
  rings: TypingRings;
  /** The nitrogens that share each amidinium's or guanidinium's charge. */
  cations: readonly (readonly number[])[];
  drawn: Drawn;
};

const HALOGENS = new Map([["F", "F"], ["Cl", "CL"], ["Br", "BR"], ["I", "I"]]);
const IONS = new Map([
  ["F-1", "F-"], ["Cl-1", "CL-"], ["Br-1", "BR-"], ["Li1", "LI+"], ["Na1", "NA+"], ["K1", "K+"], ["Fe2", "FE+2"], ["Fe3", "FE+3"],
  ["Zn2", "ZN+2"], ["Ca2", "CA+2"], ["Cu1", "CU+1"], ["Cu2", "CU+2"], ["Mg2", "MG+2"],
]);

/** What the rules ask of an atom's surroundings. */
class Around {
  constructor(readonly d: Drawn, readonly rings: TypingRings) {}
  el = (i: number) => this.d.el[i];
  near = (i: number) => this.d.links[i];
  count = (i: number) => this.d.links[i].length;
  /** The atoms bonded to `i` that are `el`, by a bond of `order` where one is asked. */
  bonded = (i: number, el: string, order?: number) => this.near(i).filter((l) => this.el(l.to) === el && (order === undefined || l.order === order)).map((l) => l.to);
  /** The end atoms of `el` on `i`: with no other neighbour. */
  ends = (i: number, el: string) => this.bonded(i, el).filter((j) => this.count(j) === 1);
  double = (i: number) => this.near(i).find((l) => l.order === 2)?.to;
  triple = (i: number) => this.near(i).find((l) => l.order === 3)?.to;
  /** The nitrogens on a sulfur or phosphorus in place of an end oxygen: of two neighbours, no double bond but to it. */
  imides = (i: number) => this.bonded(i, "N").filter((j) => this.count(j) === 2 && this.near(j).every((l) => l.to === i || l.order === 1) && (this.d.charge[j] < 0 || this.near(j).some((l) => l.to === i && l.order === 2)));
  /** The charge of a sulfur, phosphorus or chlorine with its end atoms and imide nitrogens: the same however their bonds are drawn. */
  groupCharge = (i: number) => [i, ...this.ends(i, "O"), ...this.ends(i, "S"), ...this.imides(i)].reduce((s, j) => s + this.d.charge[j], 0);
  /** Whether two atoms are in one aromatic ring of six. */
  inOneOfSix = (i: number, j: number) => this.rings.aromatic.some((r) => r.length === 6 && r.includes(i) && r.includes(j));
}

/**
 * The nitrogens that share the charge of a cation drawn on one of them, at the carbon between: those of three neighbours, an amidinium's two or a
 * guanidinium's three, in a ring of five or out of it. A pyridinium's nitrogen keeps its charge whole (table 3 gives its type 1, an amidinium's
 * 1/2), so an amine on the ring has none of it.
 */
export function sharedCation(a: Around, c: number): number[] {
  const n = a.bonded(c, "N", 2).find((j) => a.count(j) === 3 && !a.ends(j, "O").length);
  if (n === undefined || a.count(c) !== 3) return [];
  if (a.inOneOfSix(c, n)) return [n];
  const rest = a.bonded(c, "N", 1).filter((j) => a.count(j) === 3 && a.d.charge[j] === 0 && a.double(j) === undefined);
  return [n, ...rest];
}

function carbon(a: Around, i: number): string | null {
  const { smallest, inFour } = a.rings;
  const n = a.count(i);
  if (n === 4) return smallest[i] === 3 ? "CR3R" : inFour[i] ? "CR4R" : "CR";
  if (n === 2) return a.triple(i) !== undefined ? "CSP" : a.near(i).every((l) => l.order === 2) ? "=C=" : null;
  if (n === 1) return a.bonded(i, "N", 3).length && a.count(a.triple(i)!) === 2 ? "C%" : null;
  if (n !== 3) return null;
  const [o, s] = [a.ends(i, "O"), a.ends(i, "S")];
  const charge = [...o, ...s].reduce((sum, j) => sum + a.d.charge[j], 0);
  if (charge === -1 && o.length === 2) return "CO2M";
  if (charge === -1 && s.length === 2) return "CS2M";
  const j = a.double(i);
  if (j === undefined) return null;
  const others = (el: string) => a.bonded(i, el, 1).length;
  const amines = a.bonded(i, "N", 1).filter((k) => a.count(k) === 3).length;
  switch (a.el(j)) {
    case "C":
      return inFour[i] ? "CE4R" : "C=C";
    case "N": {
      const shared = sharedCation(a, i).length;
      return shared === 3 ? "CGD+" : shared === 2 ? "CNN+" : amines === 2 ? "CGD" : "C=N";
    }
    case "O":
      if (others("N")) return others("N") === 2 ? "CONN" : "C=ON";
      if (others("O")) return others("O") === 2 ? "COOO" : "COO";
      return others("S") ? "C=OS" : others("C") + others("H") === 2 ? "C=OR" : "C=O";
    case "S":
      if (a.count(j) > 1) return a.ends(j, "O").length > 1 ? "CSO2" : "CS=O";
      return amines ? "C=SN" : others("S") ? "CSS" : "C=S";
    case "P":
      return "C=P";
    default:
      return null;
  }
}

/** A nitrogen of three neighbours and no double bond. */
function amine(a: Around, i: number): string {
  const { near, el, count, ends, double, triple } = a;
  const on = (el: string) => a.bonded(i, el);
  const allOxygens = (j: number) => a.bonded(j, "O").length;
  const sulfone = on("S").find((j) => count(j) === 4 && ends(j, "O").length + a.imides(j).length >= 2);
  if (sulfone !== undefined) return allOxygens(sulfone) >= 3 ? "NSO3" : "NSO2";
  const doubled = (centre: string, to: string) => on(centre).some((j) => near(j).some((l) => l.order === 2 && el(l.to) === to));
  if (doubled("C", "O")) return "NC=O";
  if (doubled("C", "S")) return "NC=S";
  const phosphorus = on("P").find((j) => count(j) === 4 && ends(j, "O").length >= 2);
  if (phosphorus !== undefined) return allOxygens(phosphorus) >= 3 ? "NPO3" : "NPO2";
  if (on("C").some((j) => triple(j) !== undefined && el(triple(j)!) === "N")) return "NC%N";
  if (doubled("C", "N")) return "NC=N";
  if (doubled("C", "C")) return "NC=C";
  if (doubled("C", "P")) return "NC=P";
  if (on("C").some((j) => triple(j) !== undefined)) return "NC%C";
  if (on("N").some((j) => count(j) === 2 && double(j) !== undefined && el(double(j)!) === "N")) return "NN=N";
  // A hydrazone's (N-N=C) is an amine's: table 3 has a type for it, NN=C, but the field's bonds hold an amine's nitrogen on a doubly bonded one (types 8 and 9), which no other structure has.
  return "NR";
}

function nitrogen(a: Around, i: number): string | null {
  const { near, el, count, d } = a;
  const oxygens = a.ends(i, "O");
  const j = a.double(i);
  switch (count(i)) {
    case 4:
      return oxygens.length ? "N3OX" : "NR+";
    case 3:
      if (oxygens.length >= 2) return a.bonded(i, "O").length === 3 ? "NO3" : "NO2";
      if (oxygens.length && j !== undefined) return "N2OX";
      if (j === undefined) {
        if (d.charge[i] !== 0) return null;
        const cation = a.bonded(i, "C").map((c) => sharedCation(a, c)).filter((all) => all.includes(i)).map((all) => all.length);
        return cation.length ? (cation.includes(3) ? "NGD+" : "NCN+") : amine(a, i);
      }
      if (el(j) === "N") return "N+=N";
      if (el(j) !== "C") return null;
      return [null, "N+=C", "NCN+", "NGD+"][sharedCation(a, j).length] ?? null;
    case 2:
      if (near(i).every((l) => l.order === 2)) return near(i).some((l) => el(l.to) === "N" && count(l.to) === 1) ? "=N=" : null;
      if (a.triple(i) !== undefined) return ["C", "N"].includes(el(a.triple(i)!)) && count(a.triple(i)!) === 1 ? "NR%" : null;
      if (near(i).some((l) => (el(l.to) === "S" || el(l.to) === "P") && a.imides(l.to).includes(i))) {
        const s = near(i).find((l) => a.imides(l.to).includes(i))!.to;
        if (a.groupCharge(s) < 0) return "NM";
        if (el(s) === "S" && count(s) === 4) return "NSO";
        // a sulfilimine's nitrogen on a sulfone is a sulfonamide's (the field's bonds hold one doubly bonded to such a sulfur); on anything else it has no type
        return near(i).some((l) => l.to !== s && el(l.to) === "S" && count(l.to) === 4 && a.ends(l.to, "O").length === 2) ? "NSO2" : null;
      }
      if (j === undefined) return d.charge[i] === -1 ? "NM" : null;
      return el(j) === "O" ? "N=O" : el(j) === "N" ? "N=N" : el(j) === "C" ? "N=C" : null;
    case 1:
      return a.triple(i) !== undefined ? "NSP" : j !== undefined && el(j) === "N" ? "NAZT" : null;
    default:
      return null;
  }
}

function oxygen(a: Around, i: number): string | null {
  const { el, count, d } = a;
  const j = a.double(i);
  if (count(i) === 3) return "O+";
  if (count(i) === 2) {
    if (j !== undefined) return "O=+";
    const on = a.near(i).map((l) => l.to);
    if (on.every((k) => el(k) === "H")) return "OH2";
    const doubled = (centre: string, to: string) => on.some((k) => el(k) === centre && a.near(k).some((l) => l.order === 2 && el(l.to) === to));
    const [n, p, s] = ["N", "P", "S"].map((e) => on.find((k) => el(k) === e));
    const others = (k: number) => a.bonded(k, "O").length - 1;
    if (p !== undefined) return ["-OP", "OPO", "OPO2", "OPO3"][others(p)] ?? null;
    if (doubled("C", "O")) return "OC=O";
    if (doubled("C", "S")) return "OC=S";
    if (n !== undefined && a.ends(n, "O").length) return a.ends(n, "O").length === 2 ? "ONO2" : "ON=O";
    if (s !== undefined) return count(s) === 3 && a.ends(s, "O").length ? "OS=O" : (["-OS", "OSO", "OSO2", "OSO3"][others(s)] ?? null);
    if (doubled("C", "C")) return "OC=C";
    if (doubled("C", "N")) return "OC=N";
    return on.some((k) => el(k) === "C") ? "OR" : "-O-";
  }
  if (count(i) !== 1) return null;
  const c = a.near(i)[0].to;
  const ends = a.ends(c, "O").length;
  switch (el(c)) {
    case "H":
      return d.charge[i] === -1 ? "OM" : null;
    case "C": {
      const type = carbon(a, c);
      if (type === "CO2M") return "O2CM";
      if (d.charge[i] === -1) return count(c) === 4 ? "OM" : "OM2";
      if (type === "C=ON" || type === "CONN") return "O=CN";
      return type === "COO" || type === "COOO" ? "O=CO" : type === "C=OR" ? "O=CR" : "O=C";
    }
    case "N":
      if (nitrogen(a, c) === "NO3") return ends === 3 ? "O3N" : "O2NO";
      if (nitrogen(a, c) === "NO2") return "O2N";
      return j !== undefined ? "O=N" : d.charge[c] === 1 ? "OXN" : a.double(c) !== undefined ? "OM2" : "OM";
    case "P":
      return count(c) === 4 ? ["OP", "O2P", "O3P", "O4P"][ends - 1] : null;
    case "S":
      if (count(c) === 4) return ["O-S", "O2S", "O3S", "O4S"][ends - 1];
      switch (sulfur(a, c)) {
        case "SO2M":
        case "=SO2":
          return "O2S";
        case "SSOM":
          return "OSMS";
        case "=S=O":
          return "O=S=";
        case "S=O":
          return "O=S";
        default:
          return null;
      }
    case "Cl":
      return ends === 4 ? "O4CL" : null;
    default:
      return null;
  }
}

function sulfur(a: Around, i: number): string | null {
  const { el, count } = a;
  const ends = a.ends(i, "O").length;
  const j = a.double(i);
  switch (count(i)) {
    case 4: {
      const oxygens = a.bonded(i, "O").length;
      if (oxygens >= 3) return oxygens === 4 ? "SO4" : "SO3";
      if (a.imides(i).length && ends < 2) return "SNO";
      return ends === 2 ? (a.bonded(i, "N").length ? "SO2N" : "SO2") : null;
    }
    case 3:
      if (a.groupCharge(i) === -1 && ends === 2) return "SO2M";
      if (a.groupCharge(i) === -1 && ends === 1 && a.ends(i, "S").length === 1) return "SSOM";
      if (a.bonded(i, "C", 2).length && ends === 2) return "=SO2";
      if (a.imides(i).length || (j !== undefined && el(j) === "N")) return ">S=N";
      return ends === 1 && a.groupCharge(i) === 0 ? "S=O" : null;
    case 2:
      if (bondOrders(a.d, i) === 2 && a.d.charge[i] === 0) return "S";
      return ends === 1 && j !== undefined ? "=S=O" : null;
    case 1: {
      const c = a.near(i)[0].to;
      if (el(c) === "P") return "S-P";
      if (el(c) === "S" && count(c) === 3) return "SSMO";
      if (el(c) === "C" && carbon(a, c) === "CS2M") return "S2CM";
      return a.d.charge[i] === -1 ? "SM" : el(c) === "C" && j !== undefined ? "S=C" : null;
    }
    default:
      return null;
  }
}

function phosphorus(a: Around, i: number): string | null {
  if (a.count(i) === 4) return ["PTET", "PO", "PO2", "PO3", "PO4"][a.bonded(i, "O").length];
  if (a.count(i) === 3) return a.double(i) === undefined ? "P" : null;
  const j = a.double(i);
  return a.count(i) === 2 && j !== undefined && a.el(j) === "C" ? "-P=C" : null;
}

/** The type of an atom other than hydrogen by its own surroundings alone. */
function byBonds(a: Around, i: number): string | null {
  if (!a.count(i)) return IONS.get(a.el(i) + a.d.charge[i]) ?? null;
  switch (a.el(i)) {
    case "C":
      return carbon(a, i);
    case "N":
      return nitrogen(a, i);
    case "O":
      return oxygen(a, i);
    case "S":
      return sulfur(a, i);
    case "P":
      return phosphorus(a, i);
    case "Si":
      return a.count(i) === 4 ? "SI" : null;
    case "Cl":
      if (a.count(i) === 4) return a.ends(i, "O").length === 4 ? "CLO4" : null;
  }
  return a.count(i) === 1 ? (HALOGENS.get(a.el(i)) ?? null) : null;
}

/**
 * An atom's place in an aromatic ring of five: 1 for the one atom that gives a lone pair, 2 beside it, 3 beyond; 4 where no one atom does,
 * as in an imidazolium, whose two nitrogens are alike, and in an anion.
 */
function placeInFive(a: Around, ring: readonly number[], at: number, alike: ReadonlySet<number>, anion: boolean): number {
  const pair = ring.findIndex((i) => a.double(i) === undefined);
  if (anion || alike.has(ring[pair])) return 4;
  const apart = Math.abs(ring.indexOf(at) - pair);
  return 1 + Math.min(apart, 5 - apart);
}

/** The aromatic rings' types, put over the first ones by the field's table of them: the rings of six, then those of five, whose rows take up what a ring of six made. */
function inRings(a: Around, symbols: (string | null)[]): void {
  const table = aromaticTypes();
  const numberOf: Record<string, number> = { C: 6, N: 7, O: 8, S: 16 };
  for (const size of [6, 5])
    for (const ring of a.rings.aromatic) {
      if (ring.length !== size) continue;
      const alike = new Set(size === 5 ? ring.filter((c) => a.el(c) === "C").map((c) => sharedCation(a, c)).filter((all) => all.length > 1).flat().filter((n) => ring.includes(n)) : []);
      const anion = size === 5 && ring.some((n) => a.el(n) === "N" && a.d.charge[n] === -1 && a.count(n) === 2);
      for (const i of ring) {
        const place = size === 5 ? placeInFive(a, ring, i, alike, anion) : 0;
        const row = (was: string) =>
          table.filter((r) => r.was === was && r.number === numberOf[a.el(i)] && r.size === size && r.place === place);
        // an anion's charge is on every nitrogen of two neighbours in the ring alike, whichever it is drawn on
        const was = anion && a.el(i) === "N" && a.count(i) === 2 ? "NM" : symbols[i];
        if (was === null) continue;
        const found = row(was)[0] ?? row(a.el(i) + "*")[0];
        symbols[i] = found ? found.is : null;
      }
    }
}

const ORDER_WORDS = ["", "", "doubly ", "triply "];
const listed = (words: readonly string[]) => (words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}` : words.join(""));
const nameOf = (el: string) => elementOf(el)?.name.toLowerCase() ?? el;
const aName = (el: string) => `${/^[aeiou]/.test(nameOf(el)) ? "an" : "a"} ${nameOf(el)}`;
const charged = (q: number) => (q ? ` with a charge of ${q > 0 ? "+" : "-"}${Math.abs(q)}` : "");

/** Whether an atom has the bonds its element and charge allow, in the form of ./molecule: where not, no type is looked for. */
function soundBonds(a: Around, i: number): boolean {
  const [bonds, q] = [bondOrders(a.d, i), a.d.charge[i]];
  switch (a.el(i)) {
    case "C":
      return q === 0 ? bonds === 4 || (bonds === 3 && a.count(i) === 1) : q === -1 && bonds === 3 && a.count(i) === 1;
    case "N":
      return bonds - q === 3;
    case "O":
      return bonds - q === 2;
    case "S":
      return (q < 0 && bonds - q === 2) || [2, 4, 6].includes(bonds + q);
    case "P":
      return [3, 5].includes(bonds + q);
    case "Cl":
      return bonds - q === 1 || bonds + q === 7;
    case "Si":
      return q === 0 && bonds === 4;
    default:
      return q === 0 ? bonds === 1 : !a.count(i);
  }
}

/** The elements that have a type with a bond. */
const BONDED = new Set(["H", "C", "N", "O", "F", "Si", "P", "S", "Cl", "Br", "I"]);

/** Why atom `i` has no type, in words. */
function reason(a: Around, i: number): string {
  const [el, q] = [a.el(i), a.d.charge[i]];
  const to = a.near(i).map((l) => `${ORDER_WORDS[l.order]}to ${a.el(l.to)}`);
  if (!a.count(i)) return `MMFF94 has no atom type for ${aName(el)} atom alone${charged(q)}.`;
  if (!BONDED.has(el)) return `MMFF94 has no atom type for ${nameOf(el)} with a bond.`;
  if (el === "H" && a.el(a.near(i)[0].to) === "H") return "MMFF94 as published does not say which type the atoms of molecular hydrogen have.";
  if (el === "H" && a.count(i) === 1) {
    const on = a.near(i)[0].to;
    return `MMFF94 has no atom type for a hydrogen on ${aName(a.el(on))} bonded ${listed(a.near(on).filter((l) => l.to !== i).map((l) => `${ORDER_WORDS[l.order]}to ${a.el(l.to)}`))}.`;
  }
  return `MMFF94 has no atom type for ${aName(el)}${charged(q)} bonded ${listed(to)}.`;
}

/** Reasons, each with the atoms it is for. */
function refusedFor(why: ReadonlyMap<string, readonly number[]>): Refused {
  const inOrder = (atoms: readonly number[]) => [...new Set(atoms)].sort((i, j) => i - j);
  return { refused: [...why.keys()], atoms: inOrder([...why.values()].flat()), each: [...why.values()].map(inOrder) };
}

/** What the field has nothing for, whatever the atoms, and where: told before any type is looked for. */
function outside(m: FieldMolecule): Map<string, number[]> {
  const told = new Map<string, number[]>();
  const add = (why: string, ...at: number[]) => told.set(why, [...(told.get(why) ?? []), ...at]);
  for (const b of m.bonds) {
    if (b.endpoints?.length) add("MMFF94 has nothing for a ring or chain bound through all its atoms.", m.atoms[b.a].el === "*" ? b.b : b.a);
    else if (b.dative) add(`MMFF94 has nothing for a bond made by a lone pair, as ${m.atoms[b.a].el} to ${m.atoms[b.b].el} here.`, b.a, b.b);
    else if (![1, 2, 3].includes(b.order)) add(`MMFF94 has no bond of order ${b.order}: a ring is asked with its single and double bonds.`, b.a, b.b);
  }
  m.atoms.forEach((x, i) => {
    if (x.radical) add("MMFF94 has nothing for an atom with an unpaired electron or an open shell.", i);
  });
  return told;
}

/** The types of a molecule's atoms, every hydrogen one of them; or why it has none. */
export function mmffTypes(molecule: FieldMolecule): Typed | Refused {
  const told = outside(molecule);
  if (told.size) return refusedFor(told);
  const drawn = oneForm(molecule);
  const rings = typingRings(drawn);
  const a = new Around(drawn, rings);
  const sound = drawn.el.map((el, i) => IONS.has(el + drawn.charge[i]) && !a.count(i) || soundBonds(a, i));
  const symbols = drawn.el.map((el, i) => (el === "H" || !sound[i] ? null : byBonds(a, i)));
  inRings(a, symbols);
  drawn.el.forEach((el, i) => {
    if (el === "H" && sound[i]) symbols[i] = hydrogenTypes().get(symbols[a.near(i)[0]?.to ?? -1] ?? "") ?? null;
  });
  const types = symbols.map((s) => (s === null ? undefined : numericTypes().get(s)));
  // (a hydrogen has none where the atom it is on has none: that atom's reason says it)
  const without = types.flatMap((t, i) => (t === undefined && !(drawn.el[i] === "H" && a.count(i) === 1 && a.el(a.near(i)[0].to) !== "H" && types[a.near(i)[0].to] === undefined) ? [i] : []));
  if (without.length) {
    const why = new Map<string, number[]>();
    for (const i of without) why.set(reason(a, i), [...(why.get(reason(a, i)) ?? []), i]);
    return refusedFor(why);
  }
  const cations = drawn.el.flatMap((el, c) => (el === "C" ? [sharedCation(a, c)] : [])).filter((all) => all.length > 1);
  return { symbols: symbols as string[], types: types as number[], rings, cations, drawn };
}
