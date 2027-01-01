/**
 * A label drawn on its bond's left is written from the bond outward, unit by
 * unit, and nothing in a picture says where one unit ends and the next
 * begins: CltBuP is PtBuCl, its units Cl, tBu and P, and PBuClt, its units
 * Clt, Bu and P; and MeO2SiPrN, whose units Me, O2, Si, Pr and N are no
 * group's, is N(iPr)SO2Me by S and iPr. Here, every way such a text can
 * be split (docs/PDF.md, *A label shown one way and read another*).
 */
import { abbreviationStructure, bondedAbbreviationStructure, labelUnitNames } from "../chem/abbreviations";
import { ELEMENTS } from "../chem/elements";
import { constitutionKey } from "../chem/identity";
import { hydrogenCounts } from "../chem/perception/hydrogens";
import { HELD_NAME } from "../layout/names";

/** The most ways one text is split: far more than any label has. */
const MOST = 200;

/** The names a unit can be - the groups', the user's own among them, and the elements' symbols - by their first character; made again as the user's own change. */
let named: { of: readonly string[]; at: Map<string, string[]> } | null = null;
function namesAt(c: string): readonly string[] {
  const of = labelUnitNames();
  if (named?.of !== of) {
    named = { of, at: new Map() };
    for (const name of new Set([...of, ...ELEMENTS.map((e) => e.symbol)])) named.at.set(name[0], [...(named.at.get(name[0]) ?? []), name]);
  }
  return named.at.get(c) ?? [];
}

/** Where the bracket that opens at `i` closes, past it; or null, where it does not. */
function bracketEnd(text: string, i: number): number | null {
  let deep = 0;
  for (let j = i; j < text.length; j++) {
    if (text[j] === "(") deep++;
    else if (text[j] === ")" && --deep === 0) return j + 1;
  }
  return null;
}

/**
 * Every way `text` can be split into units: a group's name, an element's
 * symbol or a bracket, each with its count, and a hyphen. (A count may be
 * followed by a name that begins with a digit, 2-Naph, so it is taken at
 * each of its lengths.)
 */
export function labelSplits(text: string): string[][] {
  const from = new Map<number, string[][]>([[text.length, [[]]]]);
  const ways = (i: number): string[][] => {
    const known = from.get(i);
    if (known) return known;
    const ends = new Set<number>();
    const unit = (end: number) => {
      ends.add(end);
      for (let j = end; /\d/.test(text[j] ?? ""); ) ends.add(++j);
    };
    for (const name of namesAt(text[i])) if (text.startsWith(name, i)) unit(i + name.length);
    if (text[i] === "-") ends.add(i + 1);
    const close = text[i] === "(" ? bracketEnd(text, i) : null;
    if (close != null) unit(close);
    const out: string[][] = [];
    for (const end of ends) {
      for (const rest of ways(end)) {
        if (out.length >= MOST) break;
        out.push([text.slice(i, end), ...rest]);
      }
    }
    from.set(i, out);
    return out;
  };
  return ways(0);
}

/** What a label names where one bond holds it, as a key that two labels of one compound share; or null, where it names no group bonded so. */
function groupKey(label: string): string | null {
  const g = bondedAbbreviationStructure(label) ?? abbreviationStructure(label);
  if (g?.attach.length !== 1) return null;
  // (where its bond is: a group is the same only bonded by the same atom)
  const atoms = [...g.atoms.map((a) => ({ el: a.el, ...(a.charge ? { charge: a.charge } : {}), ...(a.hs != null ? { hs: a.hs } : {}) })), { el: "*" }];
  const bonds = [...g.bonds.map((b) => ({ a: b.a1, b: b.a2, order: b.order })), { a: g.attach[0], b: g.atoms.length, order: 1 }];
  // (each atom's hydrogens counted where the label leaves them open: one writing of a group may state them, another not)
  const hydrogens = hydrogenCounts(atoms, bonds);
  return constitutionKey({ atoms: atoms.map((a, i) => ({ ...a, el: g.atoms[i]?.isotope ? `${g.atoms[i].isotope}${a.el}` : a.el, hs: hydrogens[i] })), bonds });
}

/**
 * The labels `drawn`, written on its bond's left, may be as well as `read`,
 * the one it is read as: each a group Meno knows and another compound, one
 * label for each compound. None for nearly every label there is.
 */
export function otherReadings(drawn: string, read: string): string[] {
  const label = read.replace(HELD_NAME, "");
  // (a name written whole is no text turned round)
  const others = [...new Set(labelSplits(drawn).flatMap((units) => (units.length > 1 ? [[...units].reverse().join("")] : [])))].filter((l) => l !== label);
  if (!others.length) return [];
  const seen = new Set([groupKey(label)]);
  return others.filter((l) => {
    const key = groupKey(l);
    if (key == null || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
