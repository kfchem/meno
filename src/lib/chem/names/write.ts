/**
 * A structure's name written by the 2013 rules, its words from ./table and its units and numberings from ../perception/locants (level 3).
 * The one entry for writing. Only a name that ./read reads back to the one structure given, its configuration included, is ever given.
 */
import { cipLabels } from "../cip";
import { hydrogensFolded, identity, symmetryOrbits, type IdentityInput } from "../identity";
import { oxoBonding } from "../perception/bondingNumber";
import { valencesAt } from "../perception/hydrogens";
import { AROMATIC_BOND, kekuleOrders } from "../perception/kekule";
import { eitherWay, leastDoubles } from "../perception/leastDoubles";
import { joinedAlike, namingOf, type BridgedSystem, type Naming, type PartWord, type SystemAlone, type Way } from "../perception/locants";
import { CLASS, groupsOf, type Group } from "../perception/locantGroups";
import { HANDS_BEFORE, alphabetical } from "./alphabet";
import { readName } from "./read";
import { PHOSPHORUS_GROUPS } from "./table/others";
import { alikeAcids, alikeEsters, atomParents, withSulfonic, type Alike, type AtomParent } from "./writeAcids";
import { HELD_TWICE, KEPT_HYDROGEN, METHYLENE_WITH_GROUPS, PHOSPHANE_OXIDE, SULFONIC_ENDING } from "./table/others";
import { NUMBER_FIRST } from "./table/lipids";
import { ofSeniorAcid } from "./writeEsters";
import { hydrideUnsettled } from "./writeHydrides";
import { aminoAcidWritten, endOfAminoAcid, peptideWritten, type Groups } from "./writePeptides";
import { chargeElsewhereToo, drawingsOf, pickedHere, ringedOf, sameButForCharge } from "./amidinium";
import { beside, chargeOf } from "./salts";
import { flavyliumPlain, flavyliumWritten } from "./writeFlavylium";
import { TWO_ACIDS, forgetAsked, ofOneCharge, partsOf, wordOfCation, chargedFirst, discharged, ownHydrogen, drawnTwoWays, ionNamed, lettersUp, ionWritten, saltWritten, systemOf, type Charges, type Likeness } from "./writeSalts";
import { hasRows, withRows } from "./writeRowsReplaced";
import { aboutOneGroup, centreKey, likeParts, nearOf, stepInwards, type Link, type Split } from "./writeMultiplied";
import { JOINING } from "./table/centres";
import { numberAtHead, saidBis } from "./writeSeveral";
import { smallNames } from "./writeSimple";
import { HALIDES } from "./table/simple";
import { handsMeant, withTied } from "./writeHandsMeant";
import { inositolDrafted } from "./writeInositols";
import { lipidNamed } from "./writeLipids";
import { sugarDrafted } from "./writeSugars";
import { ON_OXYGEN } from "./table/sugars";
import { glycosylDrafted, type Whole } from "./writeGlycosyls";
import { nucleosideDrafted } from "./writeNucleosides";
import { naturalOf } from "./writeNaturalParents";
import { ofAminoAcid, onNamedSkeleton } from "./onNamedSkeleton";
import { MONO } from "./table/numbers";
import { ZWITTERION } from "./table/ions";
import { MIRROR } from "./table/naturalParents";
import { bracketed } from "./brackets";
import { SPIROBI } from "./table/fusion";
import { BRIDGES } from "./table/stereoparents";
import { steroidOf, type Steroid, type Way as Laying } from "./writeStereoparents";
import { chargeKind, endKind, onRoad, prefixKind } from "./writeRoads";
import { oneOfLike, placesNeeded, placesOf, SYMBOLS, symbols, wholly, withoutIsotopes, type Heavy, type Spot } from "./writeIsotopes";
import { oxideWritten } from "./writeOxides";
import { anhydrideWritten, dihalideWritten, oximeEsterWritten, imidoylHalideWritten, pseudohalideWritten } from "./acylPairs";
import { order as compare } from "./ordered";
import * as say from "./refusals";
import { fusedNumberings } from "../perception/locants";
import { openIn, type Places } from "../perception/stereo/open";
import { HYDRO, bondsOf, hydrogenOf, paired, replacing, ringWord, withNumbers } from "./rings";
import { fragmentOf, structuresOf, type Kind, type Row } from "./table";
import { cageWord } from "./cages";
import { bridgedOver } from "./writeBridgedFused";
import { fusionWord } from "./writeFusion";
import { benzoFurtherWord } from "./table/fused";
import { KEPT_PARENTS, KEPT_PREFIXES, type Kept } from "./table/kept";
import { TABLE } from "./table/index";

/** `preferred`: every choice in the name is one built from the rules, and every word of it a preferred one. */
export type NameWritten = { name: string; preferred: boolean } | { none: string };

/** A name that could not be put together: why, in words. */
class NoName extends Error {}

/** A piece of a name: `plain` where it is one word without groups or locants, `grouped` where groups are on it. */
type Part = { text: string; plain: boolean; grouped: boolean; sure: boolean; apart?: true; /** Isotopes are said in it. */ heavy?: boolean; /** The letter of the sulfur an acid's group is held by, and its name without it. */ hand?: { l: string; bare: string } };
type Item = { locant: string; part: Part; /** The locant is the letter of the element an ester's group is on. */ lettered?: boolean };
type Ending = { word: string; n: number; locants: string[] | null; added?: string[] | null; /** The symbols of its own isotopes, before its word (P-82.2.1). */ heavy?: string };

const ROWS = TABLE.filter((r) => r.status === "preferred");
/** The prefixes, one that two drawings of an ion have ("carbothioato", P-72.6.1) for each of them. */
const PREFIX_ROWS = ROWS.flatMap((r): Row[] => (r.kind !== "prefix" ? [] : [r, ...(r.swapped ?? []).map((s) => ({ ...r, ...s, swapped: undefined }))]));
/** Of those the ones that a group held by an atom of this element can be, and that are the N of an amide or not, in their order. */
const prefixesOn = new Map<string, readonly Row[]>();
function prefixRows(el: string, amide: boolean): readonly Row[] {
  const key = `${el} ${amide}`;
  if (!prefixesOn.has(key)) prefixesOn.set(key, PREFIX_ROWS.filter((row) => { const f = fragmentOf(row); return /amido$/.test(row.word) === amide && f.atoms[f.joins[0].atom].el === el; }));
  return prefixesOn.get(key)!;
}
/** How many atoms of each element there are. */
const countsOf = (atoms: readonly { el: string }[]): ReadonlyMap<string, number> => { const n = new Map<string, number>(); for (const { el } of atoms) n.set(el, (n.get(el) ?? 0) + 1); return n; };
const counted = new WeakMap<object, ReadonlyMap<string, number>>();
/** Whether a row's atoms can be among those of a structure and hold those of its unit, by the numbers of each element: most can not, and need not be laid. */
function canHold(f: { atoms: readonly { el: string }[] }, all: ReadonlyMap<string, number>, unit: ReadonlyMap<string, number>): boolean {
  if (!counted.has(f)) counted.set(f, countsOf(f.atoms));
  const own = counted.get(f)!;
  for (const [el, n] of unit) if ((own.get(el) ?? 0) < n) return false;
  for (const [el, n] of own) if ((all.get(el) ?? 0) < n) return false;
  return true;
}
/** The same, an ester's word once for each of its structures: which O is S its letters say. */
const PARENTS = ROWS.flatMap((r): Row[] => (r.kind === "functional" && r.ester && r.swapped ? [{ ...r, swapped: undefined }, ...r.swapped.map((s) => ({ ...r, ...s, swapped: undefined }))] : [r]));
const word = (kind: Kind, value?: number) => ROWS.find((r) => r.kind === kind && r.value === value && !r.structure)!.word;
/** A parent's word, where its atoms are, and the isomer it is ("1,2-xylene"). */
type Own = { row: Row; at: number[]; word: string };
const CYCLO = word("ring");
const PHENYL = TABLE.find((r) => r.kind === "prefix" && r.structure === "*C1=CC=CC=C1")!.word;
/** The word of a group that says its own place, used where the groups on it have theirs (P-14.3.4.4): "hydrazinyl", but "2-phenylhydrazin-1-yl". */
const placedWord = (row: Row) => TABLE.find((r) => r.kind === "prefix" && r.structure === row.structure && /-1-[a-z]*yl$/.test(r.word))?.word;
/** Hydrazine, a parent numbered 1 and 2 (P-68.3.1.2.1). */
const HYDRAZINE = TABLE.find((r) => r.structure === "NN" && r.rule === "P-68.3.1.2.1")!.word;
/** What makes, with a number before it, a row of like atoms: "az" of "triazane" (P-21.2.2). */
const ROW_STEMS: ReadonlyMap<string, string> = new Map(TABLE.filter((r) => r.kind === "atom stem" && r.rule === "P-21.2.2").map((r) => [r.structure!.replace(/[[\]]/g, ""), r.word]));
const places = (row: Row | Kept) => (row.locants ?? []).some((l) => /^\d/.test(l));
const bare = (w: string) => w.replace(/\(\w\)/, "");
const full = (w: string) => w.replace(/\(([a-z])\)/g, "$1");
const GUANIDINE = full(ROWS.find((r) => r.kind === "functional" && r.structure === "NC(=N)N")!.word);

/** A number's term, its smaller parts first (P-14.2.1.2); its last vowel in brackets where it can go. */
function numeral(n: number): string {
  const alone = ROWS.find((r) => r.kind === "numeral" && r.value === n && r.joined !== "only");
  if (alone) return alone.word;
  const digits = String(n).split("").reverse().flatMap((d, i) => (d === "0" ? [] : [Number(d) * 10 ** i]));
  // (eleven is a word of its own inside a larger number too)
  const parts = n % 100 === 11 ? [11, ...digits.slice(2)] : digits;
  return parts.reduce((text, value, i) => {
    const rows = ROWS.filter((r) => r.kind === "numeral" && r.value === value && r.joined !== (i < parts.length - 1 ? "never" : "only"));
    const all = ROWS.filter((r) => r.kind === "numeral" && r.value === value);
    const vowel = /[aeiou]$/.test(full(text));
    const row = i && value === 20 ? all.find((r) => /^[aeiou]/.test(r.word) !== vowel)! : (rows[0] ?? all[0]);
    return full(text) + row.word;
  }, "");
}

/** A fused system by its atoms and bonds in the order of its locants. */
const fusedKey = (els: readonly string[], bonds: readonly { a: number; b: number }[]) => `${els.join(" ")} ${bonds.map((b) => `${Math.min(b.a, b.b)}-${Math.max(b.a, b.b)}`).sort().join(" ")}`;
let fusedNames: Map<string, string> | null = null;
/** The word of each fused system there is a preferred one for, the places of its atoms before it: "1,3-benzothiazol(e)". */
function fusedWords(): ReadonlyMap<string, string> {
  if (fusedNames) return fusedNames;
  fusedNames = new Map();
  for (const row of ROWS)
    if (row.fused && !row.tautomers && !row.late)
      for (const [places, structure] of row.isomers ? Object.entries(row.isomers) : [["", row.structure ?? ""]]) {
        const f = fragmentOf(row, structure);
        fusedNames.set(fusedKey(f.atoms.map((a) => a.el), f.bonds), (places ? `${places}-` : "") + row.word);
      }
  return fusedNames;
}

const fusedWordOf = (els: readonly string[], bonds: readonly { a: number; b: number }[]): string | undefined => fusedWords().get(fusedKey(els, bonds)) ?? benzoFurtherWord(els, bonds) ?? undefined;

/** How many there are of a group (P-14.2, P-16.3): of one with groups on it, the other terms. */
function times(n: number, grouped: boolean): string {
  if (n === 1) return "";
  if (!grouped) return full(numeral(n));
  const own = ROWS.find((r) => r.kind === "times" && r.value === n);
  return own ? own.word : full(numeral(n)) + word("times");
}

/** The brackets round a row of like rings with an ending: they do not count among the others (P-16.5.4). */
const stemOf = (size: number) => word("stem", size);
/** A row's bonds by the order of its locants. */
const byLocants = (r: Row) => fragmentOf(r).bonds.map(({ a, b }) => ({ a: Number(r.locants![a]) - 1, b: Number(r.locants![b]) - 1 }));

/** What a group is put in order by (P-14.5), see `alphabetical`. */
const letters = (p: Part) => alphabetical(p.text);
const numbers = (p: Part) => (p.text.replace(HANDS_BEFORE, "").match(/\d+/g) ?? []).map(Number);

/** A letter before any number, N before N' and N1 before N2 (P-14.3.5). */
const rank = (l: string): number[] => (/^[A-Z]/.test(l) ? [0, l.charCodeAt(0), Number(/\d+/.exec(l)?.[0] ?? 0), l.length] : [1, ...(/^\d+(?:\^\d+)?/.exec(l)?.[0] ?? "0").split("^").map(Number), /[a-z]/.exec(l)?.[0].charCodeAt(0) ?? 0, /'*$/.exec(l)![0].length]);
/** The numbers of many, those of a group over two places ("4,5-epoxy") each for itself. */
const ranks = (locants: readonly string[]): number[][] => locants.flatMap((l) => l.split(",")).map(rank);
/** Of two lists of places the lower at the first difference, a list that ends before the other first. */
const lower = (p: readonly number[][], q: readonly number[][]): number => p.map((x, i) => (q[i] ? compare(x, q[i]) : 1)).find((d) => d) || p.length - q.length;
const byLocant = (p: string, q: string) => compare(rank(p), rank(q));
const byLetters = (p: Part, q: Part) => (letters(p) < letters(q) ? -1 : letters(p) > letters(q) ? 1 : Number(!!q.heavy) - Number(!!p.heavy) || compare(numbers(p), numbers(q)) || (p.text < q.text ? -1 : p.text > q.text ? 1 : 0));

/** The groups before a parent, alike ones together, in alphanumerical order (P-14.5); `told`: with their locants. */
function cited(items: readonly Item[], told: (locant: string) => boolean): { text: string; order: string[] } {
  const alike = new Map<string, Item[]>();
  for (const i of items) alike.set(i.part.text, [...(alike.get(i.part.text) ?? []), i]);
  const groups = [...alike.values()].sort((p, q) => byLetters(p[0].part, q[0].part));
  let text = "";
  const order: string[] = [];
  for (const g of groups) {
    const { part } = g[0];
    const at = g.map((i) => i.locant).sort(byLocant);
    order.push(...at);
    const locants = told(at[0]) ? `${at.join(",")}-` : "";
    // (a simple group right after another is told apart by its brackets, P-16.5.1)
    const apart = !!part.apart || saidBis(part.text);
    const body = part.plain && (locants || !text) && !((apart || part.heavy || numberAtHead(part.text)) && g.length > 1) ? part.text : bracketed(part.text);
    const many = times(g.length, part.grouped || apart);
    text += (text && locants ? "-" : "") + locants + many + (many && /^tert-/.test(body) ? "-" : "") + body;
  }
  return { text, order };
}

/** An ester's groups, words of their own before the acid's, in alphanumerical order (P-65.6.3.3); `placed`: with their locants where they differ, or always. */
function apart(items: readonly Item[], placed: boolean | "always"): string {
  const alike = new Map<string, Item[]>();
  for (const i of items) alike.set(i.part.text, [...(alike.get(i.part.text) ?? []), i]);
  const told = placed === "always" || (alike.size > 1 && placed);
  return [...alike.values()].sort((p, q) => byLetters(p[0].part, q[0].part)).map((g) => {
    const apart = saidBis(g[0].part.text);
    const many = times(g.length, g[0].part.grouped || apart);
    return (told ? `${g.map((i) => i.locant).sort(byLocant).join(",")}-` : "") + many + ((many && (!g[0].part.plain || apart || g[0].part.heavy || numberAtHead(g[0].part.text))) || (told && (placed === "always" ? g[0].part.grouped || (g[0].lettered && !g[0].part.plain) : !g[0].part.plain)) ? bracketed(g[0].part.text) : (many && /^tert-/.test(g[0].part.text) ? "-" : "") + g[0].part.text);
  }).join(" ");
}

/** "thioic s-acid" as it is written, "thioic S-acid", and on a ring with a letter for each of its `n` hydrogens: "dicarbothioic S,S-acid" (P-65.1.5.1, P-65.2.1.2). */
const withLetters = (word: string, n: number): string => lettersUp(word).replace(/ ([SO])(?=-acid$)/, (_, l: string) => ` ${Array.from({ length: n }, () => l).join()}`);

/** An ending with its number, both in its word where it has brackets: "bis(thioic acid)", "(dithioic acid)" (P-16.3.5 (b), P-13.2.2.2). */
const inItsBrackets = (row: Row, n: number): { word: string; n: number } =>
  (n > 1 ? row.apart : row.enclosed) ? { word: `${n > 1 ? times(n, true) : ""}(${row.word})`, n: 1 } : { word: row.word, n };

/** A parent's word with its endings, the vowels left out or put in (P-16.7, P-16.8.2). */
function joined(start: string, endings: readonly Ending[], stem: boolean): string {
  let text = start;
  let last = /\((\w)\)$/.exec(start)?.[1] ?? null;
  endings.forEach((e, i) => {
    const many = e.n > 1 ? numeral(e.n) : "";
    // (a number's "a" goes before a and o, P-16.7.1)
    const said = (many ? (/^[ao]/.test(e.word) ? bare(many) : full(many)) : "") + (e.heavy ? (many ? `[${e.heavy}${full(e.word)}]` : e.heavy + bare(e.word)) : bare(e.word));
    // (a vowel goes before that of an ending, not before that of its number: "-triene-1,2,3,4,5,6,7,8-octol", P-16.7.1 (a), P-93.5.5.2)
    const vowel = !many && /^[aeiouy]/.test(e.heavy ? bare(e.word) : said);
    // (only the last word of what stands before gives up its vowel)
    if (last) text = vowel ? text.replace(/\(\w\)$/, "") : full(text);
    else if (stem && i === 0 && (many || !vowel)) text += word("joiner");
    text += (e.locants ? `-${e.locants.join(",")}${e.added ? `(${e.added.join(",")})` : ""}-` : "") + said + (e.heavy && many ? "" : /\((\w)\)$/.exec(e.word)?.[0] ?? "");
    last = e.heavy && many ? null : /\((\w)\)$/.exec(e.word)?.[1] ?? null;
  });
  return full(text);
}

/** The letters of its centres. */
const centresOf = (p: Named) => p.marks.replace(/[EZ]/g, "");
/** Of two chains of a substituent the one with more isotopically modified atoms (P-46.2.1), heavier nuclides (P-46.2.2), more Z (P-46.3.1), more R (P-46.3.2); a whole name's parents are chosen before (perception/parentSeniority). */
const seniorChain = (p: Named, q: Named) => {
  const modified = (x: Named) => x.nuclides.slice(1).reduce((n, places) => n + places.length, 0);
  const many = (x: Named, letter: string) => x.marks.split(letter).length;
  return modified(q) - modified(p) || compare(q.masses, p.masses) || many(q, "Z") - many(p, "Z") || many(q, "R") - many(p, "R");
};
type Named = Part & { count: number; set: number[][]; order: number[][]; /** R before S, of the centres there are without isotopes, then of those they make (P-82.5.1). */ hands: number[][]; marks: string; chain: string; /** The places of its isotopes, and of the groups that have any (P-82.5.2). */ nuclides: number[][][]; /** The mass numbers of its isotopes, the highest first. */ masses: number[] };

/** More atoms than this are not named: every atom is held against every other to find the like ones. */
const MOST_ATOMS = 1000;

/** The elements whose centres have a letter in a name (P-93.2, P-93.3.4.1). */
const LETTERED = /^(C|S|P|N|Si)$/;
/** Whether a name has a place in it, of a number or of N, O or S (P-93.2.1). */
const PLACED = /\d|(?:^|[ ,([{])[NOPS]'*-/;

class Writer {
  private readonly near: { to: number; order: number; bond: number }[][];
  readonly centres = new Map<number, string>();
  private readonly sides = new Map<number, string>();
  /** The centres there would not be without the isotopes: numbered after these (P-82.5.1). */
  private readonly byIsotopes: ReadonlySet<number>;
  /** The bonds an aromatic ring may have single or double, once they are asked for. */
  private either?: ReadonlySet<string>;
  readonly naming: Naming;
  /** The atoms in place of carbon of a chain by replacement in the name, "tetraoxa"; null where it has none. */
  rowed: string | null = null;
  constructor(private readonly m: IdentityInput, turned = false, seen: Likeness = m, parented = false, private readonly whole?: Whole, private readonly heavy?: Heavy, apart = false, cage = false, rows: boolean | "cations" = false) {
    if (m.atoms.length > MOST_ATOMS) throw new NoName(say.tooLarge);
    this.near = m.atoms.map(() => []);
    m.bonds.forEach((b, i) => {
      this.near[b.a].push({ to: b.b, order: b.order, bond: i });
      this.near[b.b].push({ to: b.a, order: b.order, bond: i });
    });
    // (a centre of a racemic or relative group has its descriptor as it is drawn, or with the whole turned over)
    // (beside a sugar that is a leaf here a centre is what it is in the whole)
    // (an ion is put together without its charge, but its centres are asked of the ion: with an N of four bonds and no charge some are not known)
    const drawn = whole?.seen ?? heavy?.seen ?? m;
    const bonds = drawn.atoms.map((a) => a.hs ?? 0);
    for (const b of drawn.bonds) for (const x of [b.a, b.b]) bonds[x] += b.order;
    const labels = cipLabels({ ...drawn, atoms: drawn.atoms.map((a, i) => (!a.charge && ONE_MORE[a.el] === bonds[i] && !valencesAt(a.el, 0).includes(bonds[i]) ? { ...a, charge: 1 } : a)), groups: undefined });
    const other: Record<string, string> = turned ? { R: "S", S: "R" } : {};
    const stated = (r: { label?: string } | object) => ("label" in r && typeof r.label === "string" ? r.label : null);
    for (const [map, to, own] of [[labels.centres, this.centres, m.atoms.length - (whole?.words.size ?? 0)], [labels.bonds, this.sides, m.bonds.length]] as const)
      for (const [i, r] of map) {
        const l = stated(r);
        if (l && i < own) to.set(i, other[l] ?? l);
        // (a hand drawn whose letter hangs on one not drawn: a name without it would leave it out)
        if (i < own && "why" in r && r.why === "open") throw new NoName(say.noConfiguration);
      }
    const without = heavy && this.centres.size ? cipLabels({ ...m, groups: undefined }).centres : null;
    this.byIsotopes = new Set(without ? [...this.centres.keys()].filter((i) => !stated(without.get(i) ?? {})) : []);
    this.saidAt = seen.placed;
    if (seen.linked != null) this.mark = m.atoms.length - 1;
    const naming = namingOf({ atoms: seen.atoms, bonds: seen.bonds, within: seen.within, prefixed: seen.prefixed, only: seen.only, linked: seen.linked, charged: seen.low, apart, ...(heavy ? { nuclides: heavy.at } : {}), orbits: heavy ? symmetryOrbits(heavy.seen).orbit.slice(0, m.atoms.length) : symmetryOrbits(m).orbit, descriptors: { atoms: new Map([...this.centres].filter(([i]) => !this.byIsotopes.has(i))), bonds: this.sides } }, (atoms, locants) => this.spiroPart(atoms, locants), cage ? undefined : (atoms, number) => this.bridgedPart(atoms, number), cage ? (atoms, locants) => this.fusedName(atoms, locants) : undefined);
    const why = "stopped" in naming ? (typeof naming.stopped === "object" ? say.noClass(naming.stopped.name) : naming.stopped === "charge" ? say.noIons : naming.stopped === "not built" ? say.noRing : say.tooLarge) : null;
    // (on a parent of a class the rings need no name of their own, but a group's do)
    if (why && !parented) throw new NoName(why);
    // (an N of three bonds outside rings turns over by itself; a letter that no part of the name says is found where the name is read back)
    if ([...this.centres.keys()].some((i) => !LETTERED.test(m.atoms[i].el) || (m.atoms[i].el === "N" && !m.atoms[i].charge && this.near[i].length < 4 && !this.near[i].some((n) => this.inRing(i, n.to))))) throw new NoName(say.noConfiguration);
    this.naming = "stopped" in naming ? { parents: [], multiplied: false, top: 0, acids: 0, substituent: naming.substituent ?? (() => { throw new NoName(why!); }) } : naming;
    const rowed = rows ? withRows(m, this.near, m.atoms.map((_, i) => this.near[i].some((n) => this.inRing(i, n.to))), this.naming, rows === "cations") : null;
    if (rows && !rowed) throw new NoName(say.noName);
    if (rowed) this.naming = rowed;
  }

  /** The atoms a row's are, where it is there: from its first atom `x` on the atom it hangs on (`hub`), or by the locants of a unit. Groups more stand only where the row has a locant. */
  private laid(row: Row | Kept, hub: number | null, way: Way | null, x?: number, structure = row.structure, seed?: number, first?: number): number[] | null {
    const f = fragmentOf(row as Row, structure);
    // (most rows begin with another element: told before any atom is laid)
    if (x != null && this.m.atoms[x].el !== f.atoms[f.joins[0].atom].el) return null;
    const at: number[] = [];
    for (let i = 0; i < f.atoms.length; i++) {
      const l = f.atoms[i].locant;
      at.push(way && l >= "0" && l < ":" ? (way.atoms[way.locants.indexOf(l)] ?? -2) : -1);
      // (most rows of any size have a place the unit has not: no more of them is looked for)
      if (at[i] === -2 && i !== seed && !(first != null && i === 0)) return null;
    }
    if (x != null && at[f.joins[0].atom] === -1) at[f.joins[0].atom] = x;
    if (seed != null) at[seed] = way!.atoms[0];
    if (first != null) at[0] = first;
    if (at.includes(-2) || (x != null && at[f.joins[0].atom] !== x)) return null;
    const same = (i: number, x: number) => this.m.atoms[x].el === f.atoms[i].el && (this.m.atoms[x].charge ?? 0) === f.atoms[i].charge;
    // (carbonic acid has two groups as an ester, on either of its O or S: P-65.6.3.3.7.2.1)
    // (carbonic and dicarbonic acid: no carbon on another)
    const carbonic = f.atoms.some((a) => a.el === "C") && f.bonds.every((b) => f.atoms[b.a].el !== "C" || f.atoms[b.b].el !== "C");
    // (oxalic acid has a second: O with its hydrogen on a carbon with =O)
    const acidOH = (i: number) => f.atoms[i].el === "O" && f.atoms[i].h > 0 && f.bonds.some((b) => (b.a === i || b.b === i) && f.bonds.some((o) => o.order === 2 && f.atoms[o.a].el !== f.atoms[o.b].el && [o.a, o.b].includes(b.a === i ? b.b : b.a)));
    const go = (): boolean => {
      for (const b of [...f.joins.map((j) => ({ a: -1, b: j.atom, order: j.order })), ...f.bonds, ...f.bonds.map((b) => ({ a: b.b, b: b.a, order: b.order }))]) {
        const from = b.a < 0 ? hub : at[b.a] >= 0 ? at[b.a] : null;
        if (from == null || at[b.b] >= 0) continue;
        for (const n of this.near[from]) {
          if (at.includes(n.to) || n.to === hub || !same(b.b, n.to) || (n.order !== b.order && !this.ringed(from, n.to))) continue;
          at[b.b] = n.to;
          if (go()) return true;
          at[b.b] = -1;
        }
        return false;
      }
      return at.every((x, i) => x >= 0 && same(i, x) && ("ester" in row && row.ester && (i === 0 || acidOH(i) || (carbonic && /^[OS]$/.test(f.atoms[i].el) && f.atoms[i].h > 0)) ? carbonic || !this.m.atoms[x].hs : this.holds(f.atoms[i], x, at, hub, "substitution" in row && !!row.substitution)));
    };
    if (!go()) return null;
    // (and no bond among them that the row has not: a cage is not its ring)
    if (this.m.bonds.filter((b) => at.includes(b.a) && at.includes(b.b)).length !== f.bonds.length) return null;
    const bonded = f.bonds.every((b) => this.near[at[b.a]].some((n) => n.to === at[b.b] && (n.order === b.order || this.ringed(at[b.a], at[b.b]))));
    return bonded && f.joins.every((j) => hub != null && this.near[hub].some((n) => n.to === at[j.atom] && n.order === j.order)) ? at : null;
  }

  // (in a ring the double bonds may be drawn the other way round: each atom's own count of hydrogens says enough)
  private ringed(a: number, b: number): boolean {
    return this.m.atoms[a].el === "C" && this.near[a].length > 1 && this.inRing(a, b);
  }
  private readonly ringBonds = new Map<string, boolean>();
  private elements: ReadonlyMap<string, number> | null = null;
  private inRing(a: number, b: number): boolean {
    const key = a < b ? `${a} ${b}` : `${b} ${a}`;
    const known = this.ringBonds.get(key);
    if (known != null) return known;
    const seen = new Set([a]);
    for (const x of seen) for (const n of this.near[x]) if (!(x === a && n.to === b)) seen.add(n.to);
    this.ringBonds.set(key, seen.has(b));
    return seen.has(b);
  }

  private holds(f: { h: number; locant: string }, x: number, at: readonly number[], hub: number | null, whole: boolean): boolean {
    const more = this.near[x].filter((n) => !at.includes(n.to) && n.to !== hub);
    if (more.length && (whole || !f.locant)) return false;
    if (f.locant === "*" && (more.length !== 1 || more[0].order !== 1)) return false;
    // (an acyl group on a ring's N is no carbamoyl, and that N no amino: "(azetidin-1-yl)carbonyl")
    if (hub != null && f.h > 0 && !/^\d/.test(f.locant) && this.m.atoms[x].el === "N" && this.near[x].some((n) => this.inRing(x, n.to))) return false;
    return (this.m.atoms[x].hs ?? 0) + more.reduce((n, b) => n + b.order, 0) - (this.four(x) ? 1 : 0) === f.h;
  }

  /** An N with four bonds, or an S with three, which is drawn here without the charge it has in an ion: one more than a parent has room for. */
  private four(x: number): boolean {
    return !this.m.atoms[x].charge && (this.m.atoms[x].hs ?? 0) + this.near[x].reduce((n, b) => n + b.order, 0) === ONE_MORE[this.m.atoms[x].el];
  }

  /** The substituent held by `x`, on `from`. */
  private readonly parts = new Map<string, Part>();
  part(x: number, from: number): Part {
    // (a sugar, or the oxygen it is on: "beta-D-glucopyranosyloxy" in one bracket, P-102.6.1.2)
    const words = this.whole?.words;
    const sugar = words?.get(x) ?? (this.m.atoms[x].el === "O" ? this.near[x].map((n) => n.to !== from && words?.get(n.to)).find((w) => w) : undefined);
    if (sugar) return { text: words!.has(x) ? sugar : sugar + ON_OXYGEN, plain: false, grouped: true, sure: false };
    const key = `${x} ${from}`;
    const known = this.parts.get(key);
    if (known) return known;
    const order = this.near[x].find((n) => n.to === from)!.order;
    const made = this.partOf(x, from, order);
    const doubt = KEPT_PREFIXES.some((k) => this.laid(k, from, null, x)) || this.unread(x, from) ||
      // (an acyl group of a ring's N has a word of its own that is not written, "piperidine-1-carbonyl": P-65.1.7.4.2)
      (this.m.atoms[x].el === "C" && this.near[x].some((n) => n.order === 2 && this.m.atoms[n.to].el === "O") && this.near[x].some((n) => n.to !== from && this.m.atoms[n.to].el === "N" && this.near[n.to].some((r) => this.inRing(n.to, r.to))));
    // (two alike heteroatoms in a row, not in a ring, are a parent of their own, P-68, or joined as a centre: not built, but for a peroxide or disulfide of a hydrocarbon chain and a hydroperoxy group)
    const row = !this.peroxyOfChain(x, from) && this.m.atoms[x].el !== "C" && this.near[x].some((n) => this.m.atoms[n.to].el === this.m.atoms[x].el && !this.inRing(x, n.to) && !this.m.atoms[x].charge && !this.m.atoms[n.to].charge && !this.hydroperoxy(n.to, x));
    const twin = this.near[x].some((n) => n.to !== from && this.inRing(x, n.to)) && !this.inRing(x, from) && this.naming.substituent(x, from).some((w) => this.assembled(w, from));
    // (an ester of nitric, nitrous or a hypohalous acid has its acid's name, P-67.1.3: as a prefix not the preferred one)
    const ester = this.m.atoms[x].el === "O" && this.near[x].some((n) => /^(F|Cl|Br|I)$/.test(this.m.atoms[n.to].el) || (this.m.atoms[n.to].el === "N" && this.near[n.to].some((o) => o.order === 2 && this.m.atoms[o.to].el === "O")));
    // (held by a carbon with a double bond to N, it has the name of an imidic acid's acyl group, "ethanimidoyl", "benzenecarboximidoyl", P-65.1.7.2.2:
    // not built; only of an aldehyde's oxime on oxygen does the text show the other way, "(ethoxyimino)methyl", P-68.3.1.1.2)
    const imidic = this.m.atoms[x].el === "C" && order === 1 && !this.inRing(x, from) && /imino/.test(made.text) && this.near[x].some((n) => n.order === 2 && this.m.atoms[n.to].el === "N" && !this.inRing(x, n.to) && !(this.m.atoms[x].hs && this.m.atoms[from].el === "C" && this.near[n.to].some((o) => this.m.atoms[o.to].el === "O")));
    const road = onRoad("prefix", prefixKind(this.m.atoms, this.near, x, from, this.near[x].some((n) => n.to !== from && this.inRing(x, n.to))));
    const part = { ...made, sure: made.sure && road && !doubt && !imidic && !row && !twin && !ester && !hydrideUnsettled(this.m, x, false, (i) => this.near[i].some((n) => this.inRing(i, n.to))) };
    this.parts.set(key, part);
    return part;
  }

  /** The words of their own for the group held by `x`, those that say the most, or null. */
  private worded(x: number, from: number, ways: readonly Way[], amide = false): { size: number; named: Named[] } | null {
    let best: { size: number; named: Named[] } | null = null;
    const el0 = this.m.atoms[x].el;
    for (const row of prefixRows(el0, amide)) {
      const held = PHOSPHORUS_GROUPS[row.word];
      const on = this.near[x].filter((n) => n.to !== from && n.order === 1);
      if (held && ((row.filled ?? on.length) !== on.length || on.some((n) => this.m.atoms[n.to].el !== held))) continue;
      // (an atom of a ring is no "amino" or "oxy")
      if (ways.some((w) => w.atoms.includes(x)) && !/^\d/.test(row.locants?.[fragmentOf(row).joins[0].atom] ?? "")) continue;
      const numbered = places(row) && ways.length > 0;
      for (const way of numbered ? ways : [null]) {
        const at = this.laid(row, from, way, x);
        if (!at) continue;
        // (a group on the carbon of "formamido" makes the amide of another acid: cyclohexanecarboxamido, P-66.1.1.4.3)
        if (amide && at.some((a, i) => row.locants?.[i] === "C" && this.near[a].length > 2)) continue;
        // (an acyl group is no "carbonyl" with a group on it)
        if (row.needs && !row.locants?.includes("*")) continue;
        if (row.needs && this.m.atoms[x].el === "C" && this.near[x].some((n) => n.to !== from && !at.includes(n.to) && !/^[ONS]$/.test(this.m.atoms[n.to].el))) continue;
        if (best && best.size > at.length) continue;
        // (a word without a ring is not laid on a ring's carbon, nor "sulfamoyl" or "hydrazinyl" on a ring's N)
        const f = fragmentOf(row);
        const ofN = el0 === "S" || f.atoms.every((a) => a.el === "N");
        if (f.bonds.length < f.atoms.length && at.some((a) => (this.m.atoms[a].el === "C" || (this.m.atoms[a].el === "N" && ofN)) && this.near[a].some((n) => this.inRing(a, n.to)))) continue;
        // (a chain that goes on has its name by its length)
        if (places(row) && !ways.length && el0 === "C" && !this.naming.substituent(x, from).some((w) => w.atoms.every((a) => at.includes(a)))) continue;
        // (nor any word on a part of a ring: the group that the rest of the ring would be holds the word itself again, and so on without end)
        if (at.some((a) => this.near[a].some((n) => n.to !== from && !at.includes(n.to) && this.inRing(a, n.to)))) continue;
        const inside = new Set([...at, from]);
        // (two atoms of it that could each hold the groups: then their places are said, but not of one group by a double bond alone, which only the last can hold)
        const held = at.filter((_, i) => /^\d/.test(row.locants?.[i] ?? "")).map((a) => ({ hs: this.m.atoms[a].hs ?? 0, on: this.near[a].filter((n) => !inside.has(n.to)) }));
        const open = placedWord(row);
        // (the acid of a hydrazine has them for a double bond too, as its amide has: P-68.3.1.2.4)
        const placed = !!open && held.some((h) => h.on.some((n) => n.order === 1 || row.enclosed)) && held.filter((h) => h.hs || h.on.length).length > 1;
        // (the two N of "carbamimidoyl" are N and N', said but where every hydrogen of both is the same group: P-66.4.1.3.1, P-14.3.4.5)
        const ns = at.flatMap((a, i) => (/^N'*$/.test(row.locants?.[i] ?? "") ? [a] : []));
        const onNs = ns.flatMap((a) => this.near[a].filter((n) => !inside.has(n.to)).map((n) => ({ a, to: n.to })));
        const lettered = ns.length > 1 && (ns.some((a) => this.m.atoms[a].hs) || new Set(onNs.map((o) => this.part(o.to, o.a).text)).size > 1);
        const named = this.named(at.flatMap((a, i) => (row.locants?.[i] ? [{ atom: a, locant: numbered || amide || placed || lettered ? row.locants[i] : "" }] : [])), inside, placed ? open : full(row.word), (l) => l !== "", way, from, true);
        if (!best || best.size < at.length) best = { size: at.length, named: [] };
        best.named.push({ ...named, plain: named.plain && !row.enclosed, apart: row.apart });
      }
    }
    return best;
  }

  private partOf(x: number, from: number, order: number): Part {
    const on = this.near[x].filter((n) => n.to !== from);
    const ring = [{ x, from }, ...on.map((n) => ({ x: n.to, from: x }))].find((p) => this.near[p.x].some((n) => n.to !== p.from && this.inRing(p.x, n.to)));
    const ways = ring ? this.naming.substituent(ring.x, ring.from) : [];
    const el = this.m.atoms[x].el;
    const amide = el === "N" && order === 1 && !this.near[x].some((n) => this.inRing(x, n.to)) ? this.amido(x, from) : null;
    if (amide) return amide;
    const best = this.worded(x, from, ways);
    // (a small chain on oxygen is contracted with it: P-63.2.2.2)
    if (el === "O" && order === 1 && on.length === 1 && on[0].order === 1 && this.m.atoms[on[0].to].el === "C" && !(best && best.size > 1)) {
      const short = ROWS.find((r) => r.kind === "valence" && r.structure)!;
      const chain = this.naming.substituent(on[0].to, x);
      if (chain.length && chain.every((w) => w.kind === "chain" && w.atoms.length <= 4 && w.atoms[0] === on[0].to && !this.unsaturated(w).length) && !this.worded(on[0].to, x, []) && !this.acyl(on[0].to, x)) {
        const named = this.best(chain.map((w) => this.unit(w, x, short)));
        return { ...named, sure: named.sure && this.part(on[0].to, x).sure };
      }
    }
    if (best && best.size > 2) return this.best(best.named);
    const acyl = order === 1 ? this.acyl(x, from) : null;
    if (acyl) return acyl;
    if (best) return this.best(best.named);
    if (el !== "C" && !ways.some((w) => w.atoms.includes(x))) throw new NoName(say.noGroupOn(el));
    const units = this.naming.substituent(x, from);
    if (!units.length) throw new NoName(say.noRing);
    const valence = ROWS.find((r) => r.kind === "valence" && !r.structure && r.value === order)!;
    return this.best(units.map((w) => this.unit(w, from, valence)));
  }

  /** An acid's group without its OH: the chain that ends in it, or the parent it is on, with the ending of an acyl group (P-65.1.7.4.1, P-65.3.2.2.2). */
  private acyl(x: number, from: number, amide: number | null = null): Part | null {
    for (const row of ROWS) {
      if (row.kind !== "acyl") continue;
      const f = fragmentOf(row);
      // (the =NH of "methanesulfonimidoyl" is no amide's, P-65.3.2.2.2; with a group of its own it is not built, and with no class before a ketone's the sulfur is the parent, P-68.4.3.6)
      const imidic = f.bonds.some((b) => b.order === 2 && [b.a, b.b].some((a) => f.atoms[a].el === "N")) && this.m.atoms[x].el === "S";
      const all = this.near[x].filter((n) => n.to !== from);
      const on = imidic ? all.filter((n) => !(n.order === 2 && this.m.atoms[n.to].el === "N" && this.near[n.to].length === 1 && !this.m.atoms[n.to].charge)) : all;
      if (imidic ? amide != null || all.length - on.length !== 1 || (this.principal?.rank ?? Infinity) >= CLASS.ketone : f.atoms.some((a) => a.el === "N") !== (amide != null)) continue;
      const rest = on.filter((n) => n.order === 1);
      // (on carbon the acid may have S or Se for its O: "ethanethioyl", "benzenecarbothioyl", P-65.1.7.2.2)
      const twice = (this.m.atoms[x].el === "C" && f.atoms.find((a) => a.el === "S" || a.el === "Se")?.el) || "O";
      const oxygens = on.filter((n) => n.order === 2 && this.m.atoms[n.to].el === twice && this.near[n.to].length === 1).length;
      // (the group of one carbon, "methanethioyl", is the chain itself, as formyl has a word of its own)
      const alone = !rest.length && row.at === "end" && twice !== "O";
      if ((rest.length !== 1 && !alone) || oxygens !== on.length - rest.length || oxygens !== f.atoms.filter((a) => a.el === twice).length || (!alone && !/^[CN]$/.test(this.m.atoms[rest[0].to].el))) continue;
      const r = alone ? x : rest[0].to;
      const inRing = this.near[r].some((n) => this.inRing(r, n.to));
      // (the acid of a ring's N: "piperidine-1-sulfonyl")
      if (this.m.atoms[r].el === "N" && !(inRing && this.m.atoms[x].el === "S" && amide == null)) continue;
      const end = row.at === "end";
      if (end ? inRing || this.m.atoms[x].el !== "C" : f.atoms[f.joins[0].atom].el !== this.m.atoms[x].el || (this.m.atoms[x].el === "C" && !inRing)) continue;
      const units = end ? this.naming.substituent(x, from) : this.naming.substituent(r, x);
      if (!units.length) throw new NoName(say.noRing);
      const named = this.best(units.map((w) => this.unit(w, end ? from : x, row, amide == null ? null : { n: from, acyl: x, on: amide })));
      const l = end ? undefined : this.centres.get(x);
      // (in brackets, "4-(ethanethioyl)benzoic acid", P-65.1.5.1)
      if (!l) return { ...named, plain: named.plain && end && twice === "O", sure: named.sure && !imidic };
      // (the letter of the sulfur stands before its group, P-91.3; beside one of the group's own chain no rule shows the order)
      if (named.marks) throw new NoName(say.noConfiguration);
      return { ...named, text: `(${l})-${named.text}`, plain: false, sure: named.sure && !imidic, hand: { l, bare: named.text } };
    }
    return null;
  }

  /** The carbon or sulfur of an acid's group on the N `x`: one whose amide has a name (P-66.1.1.4.3), not a carbonic one. */
  private acyls(x: number, from?: number): number[] {
    return this.near[x].flatMap(({ to, order }) => {
      const on = this.near[to].filter((n) => n.to !== x);
      const rest = on.filter((n) => n.order === 1);
      const { el, hs } = this.m.atoms[to];
      // (on carbon S or Se for the O as well: "ethanethioamido", P-66.1.4.4)
      const oxygens = on.filter((n) => n.order === 2 && (el === "C" ? /^(?:O|S|Se)$/ : /^O$/).test(this.m.atoms[n.to].el)).length;
      return to !== from && order === 1 && oxygens && oxygens + rest.length === on.length && rest.every((n) => this.m.atoms[n.to].el === "C") && (el === "C" ? rest.length === 1 || !!hs : el === "S" && rest.length === 1) ? [to] : [];
    });
  }

  /** An amide held by its N (P-66.1.1.4.3): "acetamido", "N-methylpropanamido", "benzenesulfonamido". Two acids on the N, and which comes first is not settled here. */
  private amido(x: number, from: number): Part | null {
    // (an N with a charge is an azaniumyl with an acyl group on it, no amide)
    if (this.m.atoms[x].charge) return null;
    const acids = this.acyls(x, from);
    if (!acids.length) return null;
    const c = acids[0];
    const r = this.near[c].find((n) => n.to !== x && n.order === 1)?.to;
    const ring = r != null && this.near[r].some((n) => this.inRing(r, n.to));
    // (what is left of oxalic acid and of its amide is "oxalo" and "oxamoyl", "oxaloamino", and no amide of an acid of one carbon, P-65.1.2.2.3, P-66.1.1.4.5.1)
    const last = r != null && this.m.atoms[c].el === "C" && this.m.atoms[r].el === "C" && !ring && this.near[r].some((n) => n.order === 2 && this.m.atoms[n.to].el === "O") ? this.near[r].find((n) => n.order === 1 && n.to !== c)?.to : null;
    if (last != null && ((this.m.atoms[last].el === "O" && this.m.atoms[last].hs) || (this.m.atoms[last].el === "N" && !this.m.atoms[last].charge && !this.near[last].some((n) => this.inRing(last, n.to))))) return null;
    const chain = this.m.atoms[c].el === "C" && r != null && !ring ? this.naming.substituent(c, x) : [];
    const kept = chain.some((w) => w.atoms.length !== 2) ? null : this.worded(x, from, ring ? this.naming.substituent(r, c) : chain, true);
    const named = kept && kept.size > 2 ? this.best(kept.named) : this.acyl(c, x, from);
    return named && { ...named, sure: named.sure && acids.length === 1 };
  }

  /** Whether `x` is the outer and `y` the inner oxygen of a group -OOH on carbon or on a ring's nitrogen: it has an ending and a prefix of its own (P-63.4.1, P-65.1.4). */
  private hydroperoxy(x: number, y: number): boolean {
    const [outer, inner] = [this.m.atoms[x], this.m.atoms[y]];
    if (outer.el !== "O" || inner.el !== "O" || outer.hs !== 1 || this.near[x].length !== 1) return false;
    return this.near[y].some((n) => this.m.atoms[n.to].el === "C" || (this.m.atoms[n.to].el === "N" && this.near[n.to].some((o) => this.inRing(n.to, o.to))));
  }

  /** Whether the group at `x` is -OO-R or -SS-R on carbon, R a chain of carbon and hydrogen alone: then no multiplied name is there to be preferred (P-63.3.1). */
  private peroxyOfChain(x: number, from: number): boolean {
    const { el } = this.m.atoms[x];
    const far = this.near[x].find((n) => n.to !== from)?.to;
    if (!/^[OS]$/.test(el) || this.m.atoms[from].el !== "C" || far == null || this.near[x].length !== 2 || this.m.atoms[far].el !== el || this.near[far].length !== 2) return false;
    const seen = new Set([x, far]);
    const open = this.near[far].filter((n) => n.to !== x).map((n) => n.to);
    while (open.length) {
      const a = open.pop()!;
      if (seen.has(a)) continue;
      if (this.m.atoms[a].el !== "C" || this.near[a].some((n) => this.inRing(a, n.to))) return false;
      seen.add(a);
      for (const n of this.near[a]) open.push(n.to);
    }
    return true;
  }

  /** Whether the group at `x` is of a kind that is not built with its preferred name: a halide of an acid as a prefix, and sulfur, selenium and tellurium in place of an acid's oxygen. */
  private unread(x: number, from?: number): boolean {
    const { el, hs } = this.m.atoms[x];
    const twice = this.near[x].filter((n) => n.order === 2 && /^(O|S|Se|Te)$/.test(this.m.atoms[n.to].el));
    if (!twice.length || this.near[x].some((n) => this.inRing(x, n.to))) return false;
    const once = this.near[x].filter((n) => n.order === 1 && n.to !== from).map((n) => this.m.atoms[n.to]);
    const onN = this.near[x].some((n) => n.order === 1 && this.m.atoms[n.to].el === "N" && !this.m.atoms[n.to].charge);
    // (an ester of a selenoic or telluroic acid, P-65.6.3.3, from either side)
    if (el === "C" && [...once, ...(from == null ? [] : [this.m.atoms[from]])].some((a) => /^(Se|Te)$/.test(a.el))) return true;
    if (el === "C") return once.some((a) => /^(F|Cl|Br|I)$/.test(a.el)) || (twice.some((n) => this.m.atoms[n.to].el !== "O") && (onN || !!hs)) || (from != null && this.m.atoms[from].el === "N" && !once.every((a) => a.el === "C" || a.el === "N" && (a.hs ?? 0) > 0));
    return /^(S|Se|Te)$/.test(el) && onN && !(el === "S" && twice.length === 2);
  }

  /** Whether each atom of the ring with another bonding number is the one of its element there, so that no rule has to say which is first (P-25.6), and has O on it, not S. */
  private alone(w: Way, some: number): boolean {
    // (with a charge its place is that of the ending, P-14.4 (c); the hydrogen of fused rings comes before that)
    const settled = (a: number) => this.shared(a) && (!this.fused(w) || this.caged(w));
    return !some || w.atoms.every((a) => !this.raised(a) || settled(a) || (w.atoms.every((b) => b === a || this.m.atoms[b].el !== this.m.atoms[a].el) && (this.shared(a) || this.near[a].every((n) => n.order === 1 || this.m.atoms[n.to].el === "O"))));
  }
  /** The bonding number of a ring's atom that is not its usual one (P-14.1.3); 0 for any other atom. */
  private raised(a: number): number {
    return oxoBonding(this.m.atoms, a, this.near[a]) || (this.shared(a) ? bondsOf(this.m.atoms[a].el) + 2 : 0);
  }
  /** An N, P or As, drawn here without its charge, whose four bonds are all in rings, or an O or S with three, a double one of them: one more there than it has in the ring of a neutral compound (P-73.3.1). */
  private shared(a: number): boolean {
    const el = this.m.atoms[a].el;
    return (/^(N|P|As)$/.test(el) || (/^(O|S|Se)$/.test(el) && this.near[a].length === 2)) && this.four(a) && !this.m.atoms[a].hs && this.near[a].every((n) => this.inRing(a, n.to));
  }

  /** The word of a ring with atoms that are not carbon, its hydrogen with it, by ./rings. `held`: the ring's atoms with a suffix or free valence that a double bond has no room beside. */
  private ringOf(w: Way, held: ReadonlySet<number>, alone: boolean): { word: string; before: string; added: string[] | null; unsaturated: boolean; sure: boolean } {
    const els = w.atoms.map((a) => this.m.atoms[a].el);
    if (w.rings) return { ...this.assembly(w, held), unsaturated: false };
    if (w.spiro) return { ...this.spiroOf(w, held), unsaturated: false };
    if (this.fused(w)) return { ...this.fusedOf(w, held), unsaturated: false };
    if (this.caged(w)) return this.cageOf(w);
    const one = w.atoms.every((a, i) => w.locants[i] === String(i + 1) && this.near[a].some((n) => n.to === w.atoms[(i + 1) % els.length]) && this.near[a].filter((n) => w.atoms.includes(n.to)).length === 2);
    const high = new Map(w.atoms.flatMap((a, i): [number, number][] => (this.raised(a) ? [[i, this.raised(a)]] : [])));
    const usual = w.atoms.every((a, i) => high.has(i) || this.four(a) || !this.m.atoms[a].charge && (this.m.atoms[a].hs ?? 0) + this.near[a].reduce((n, b) => n + b.order, 0) === bondsOf(this.m.atoms[a].el));
    if (!one || !usual) throw new NoName(say.noRing);
    const single = w.atoms.flatMap((a, i) => ((bondsOf(els[i]) > 2 || high.has(i)) && !this.near[a].some((n) => n.order === 2 && w.atoms.includes(n.to)) ? [i] : []));
    const on = single.filter((i) => held.has(w.atoms[i]));
    if (high.size && els.length > 10) throw new NoName(say.noRing);
    const made = els.length > 10 ? { before: replacing(els, numeral, alone), word: word("ring") + bare(numeral(els.length)), added: null, sure: true } : ringWord(els, single, on, numeral, high);
    if (!made || this.unsaturated(w).some((u) => u.order > 2)) throw new NoName(say.noRing);
    // (which of several such atoms is numbered first is not settled here)
    return { ...made, sure: made.sure && this.alone(w, high.size), unsaturated: els.length > 10 };
  }

  /**
   * A row of like rings (P-28.2.1, P-28.3.1), its word without brackets before an ending: all of them without double bonds, or the row with
   * every double bond it can have and its hydrogen said before it, whichever ring that is in (P-31.2.3.3.5). A row of six-membered rings of
   * carbon keeps a benzene ring; without one, and of other rings of carbon, the double bonds are endings (P-31.1.7): not built.
   */
  private assembly(w: Way, held: ReadonlySet<number>): { word: string; before: string; added: string[] | null; sure: boolean } {
    const rings = w.rings!;
    const ringAt = (a: number) => rings.findIndex((r) => r.includes(a));
    const own = (a: number) => this.near[a].filter((n) => ringAt(n.to) === ringAt(a));
    const usual = w.atoms.every((a) => this.four(a) || !this.m.atoms[a].charge && (this.m.atoms[a].hs ?? 0) + this.near[a].reduce((n, b) => n + b.order, 0) === bondsOf(this.m.atoms[a].el));
    const between = rings.slice(1).map((r, k) => this.m.bonds.flatMap((b) => (ringAt(b.a) === k && r.includes(b.b) ? [[b.a, b.b]] : ringAt(b.b) === k && r.includes(b.a) ? [[b.b, b.a]] : []))[0]);
    const joints = new Set(between.flat());
    const saturated = w.atoms.every((a) => own(a).every((n) => n.order === 1));
    const ring = this.repeated(w, saturated);
    if (!usual || !ring) throw new NoName(say.noRing);
    const told = between.map((p) => p.map((a) => w.locants[w.atoms.indexOf(a)]).join(",")).join(":");
    const start = `${told}-${full(TABLE.find((r) => r.kind === "assembly" && r.value === rings.length)!.word)}`;
    const said = `${start}${/^\d/.test(ring) ? "-" : ""}${rings.length === 2 && ring.startsWith(CYCLO) ? `(${ring})` : ring}`;
    // (of a ring whose name begins with places the rules show no assembly: "2,2'-bi-1,3-thiazole", P-28.2.1)
    const shown = !/^\d/.test(ring);
    if (saturated) return { word: said, before: "", added: null, sure: shown };
    if (ring === PHENYL && !rings.some((r) => r.every((a) => own(a).some((n) => n.order === 2)))) throw new NoName(say.noRing);
    // (the places in the order they are cited, 1,2',3',4: P-31.2.3.3.5.2)
    const order = w.atoms.map((_, i) => i).sort((p, q) => byLocant(w.locants[p], w.locants[q]));
    const at = order.map((i) => w.atoms[i]);
    const able = at.flatMap((a, i) => (bondsOf(this.m.atoms[a].el) > own(a).length + (joints.has(a) ? this.near[a].filter((n) => w.atoms.includes(n.to) && ringAt(n.to) !== ringAt(a)).length : 0) ? [i] : []));
    const single = able.filter((i) => !own(at[i]).some((n) => n.order === 2));
    const bonds = this.inside(w).flatMap((b) => (ringAt(w.atoms[b.a]) === ringAt(w.atoms[b.b]) ? [{ a: order.indexOf(b.a), b: order.indexOf(b.b) }] : []));
    const made = hydrogenOf({ word: said, able, single, held: single.filter((i) => held.has(at[i])), many: numeral, locants: order.map((i) => w.locants[i]), bonds, fused: true });
    if (!made) throw new NoName(say.noRing);
    return { ...made, sure: made.sure && !made.added && shown };
  }

  /** The word of each ring of a row, without its hydrogen: `full`, without double bonds; or null. */
  private repeated(w: Way, full: boolean): string | null {
    const words = w.rings!.map((ring) => {
      const at = ring.map((a) => w.atoms.indexOf(a));
      const plain = (l: string) => l.replace(/^\d+\^/, "").replace(/'+$/, "");
      const one: Way = { kind: "ring", atoms: ring, locants: at.map((i) => plain(w.locants[i])), principal: [] };
      const els = ring.map((a) => this.m.atoms[a].el);
      if (this.fused(one)) return full ? null : (fusedWords().get(fusedKey(els, this.inside(one))) ?? null);
      if (els.every((el) => el === "C")) return full ? CYCLO + (els.length < 5 ? word("stem", els.length) : bare(numeral(els.length))) + word("saturated") : els.length === 6 ? PHENYL : null;
      // (a ring with all its double bonds has its word from its atoms alone: P-22.2)
      const able = els.flatMap((el, i) => (bondsOf(el) > 2 ? [i] : []));
      const round = ring.map((_, i) => ({ a: i, b: (i + 1) % ring.length }));
      const off = full ? able : [[], ...able.map((i) => [i])].find((s) => paired(new Set(able.filter((i) => !s.includes(i))), round));
      return (off && ringWord(els, off, [], numeral)?.word) ?? null;
    });
    return words.every((x) => x && x === words[0]) ? words[0] : null;
  }

  /** Whether the rings of `w` share bonds. */
  private fused(w: Way): boolean {
    return !this.caged(w) && w.kind === "ring" && w.atoms.some((a) => this.near[a].filter((n) => w.atoms.includes(n.to)).length > 2);
  }
  /** Whether its rings meet in single atoms only: each of its atoms has two or four neighbours in them, the first two (P-24.2.1). */
  private spiro(w: Way): boolean {
    const near = w.kind === "ring" && !w.rings && !w.spiro ? w.atoms.map((a) => this.near[a].filter((n) => w.atoms.includes(n.to)).length) : [];
    return near[0] === 2 && near.includes(4) && near.every((n) => n === 2 || n === 4);
  }
  /** Whether it is named by a descriptor: a spiro system, or numbered as a bridged ring - its first atom is a bridgehead (P-23.2.3), which no fused system's is (P-25.3.3.1.1). */
  private caged(w: Way): boolean {
    return this.spiro(w) || w.kind === "ring" && !w.rings && !w.spiro && !w.bridge && this.near[w.atoms[0]].filter((n) => w.atoms.includes(n.to)).length > 2;
  }
  /**
   * A bridged ring by its descriptor (P-23.2), or a spiro one (P-24.2), its atoms in place of carbon before it (P-23.3.1). Not said to be preferred: a skeleton with
   * a name of its own that has other atoms or double bonds, one with three double bonds or more, as a benzene ring has (a phane's name or a
   * fused one may come before it, P-52.2.4.1, P-52.2.5), a double bond that needs two locants, three rings or more with other atoms than carbon, and the skeletons of terpenes, tropanes,
   * penams and cephams (P-101.2.7); nor a spiro system without carbon (P-24.2.4.2, P-24.2.4.3); nor one that holds two rings of five atoms
   * or more with one bond in common, whose bridged fused name comes before it (P-25.4, P-52.2.4.1).
   */
  private cageOf(w: Way): { word: string; before: string; added: null; unsaturated: boolean; sure: boolean } {
    const size = w.atoms.length;
    const els = w.atoms.map((a) => this.m.atoms[a].el);
    const high = new Map(w.atoms.flatMap((a, i): [number, number][] => (this.raised(a) ? [[i, this.raised(a)]] : [])));
    const plain = w.atoms.every((a, i) => w.locants[i] === String(i + 1) && (high.has(i) || this.four(a) || !this.m.atoms[a].charge && (this.m.atoms[a].hs ?? 0) + this.near[a].reduce((n, b) => n + b.order, 0) === bondsOf(els[i])));
    const word = plain ? cageWord({ size, bonds: this.inside(w) }) : null;
    if (!word) throw new NoName(say.noRing);
    const double = this.unsaturated(w);
    const carbon = els.every((el) => el === "C");
    const methyls = (a: number) => this.near[a].filter((n) => !w.atoms.includes(n.to) && this.m.atoms[n.to].el === "C" && this.near[n.to].length === 1).length;
    const isopropyl = (a: number) => this.near[a].some((n) => !w.atoms.includes(n.to) && this.near[n.to].length === 3 && this.near[n.to].every((o) => o.to === a || (this.m.atoms[o.to].el === "C" && this.near[o.to].length === 1)));
    const terpene = w.atoms.some((a) => methyls(a) > 1 || isopropyl(a));
    const at = (el: string) => els.flatMap((e, i) => (e === el ? [i + 1] : [])).join();
    const alkaloid = (word === "bicyclo[3.2.1]" && at("N") === "8") || (word === "bicyclo[3.2.0]" && at("N") === "1") || (word === "bicyclo[4.2.0]" && at("N") === "1");
    const kept = TABLE.some((r) => r.rule === "P-23.7" && r.status === "preferred" && !r.attached && cageWord({ size: fragmentOf(r).atoms.length, bonds: byLocants(r) }) === word);
    const sure = this.spiro(w) ? els.includes("C") : !w.open && !terpene && !alkaloid && (carbon || this.inside(w).length === size + 1) && !kept && double.length < 3 && double.every((u) => !u.locant.includes("("));
    return { word: word + (size < 5 ? stemOf(size) : bare(numeral(size))), before: carbon ? "" : replacing(els, numeral, false, high), added: null, unsaturated: true, sure: sure && this.alone(w, high.size) };
  }
  private inside(w: Pick<Way, "atoms">): { a: number; b: number }[] {
    return this.m.bonds.flatMap((b) => (w.atoms.includes(b.a) && w.atoms.includes(b.b) ? [{ a: w.atoms.indexOf(b.a), b: w.atoms.indexOf(b.b) }] : []));
  }

  /** A bridged ring system as a fused one with its bridge (P-25.4), by the words of the fused ones. */
  private bridgedPart(atoms: readonly number[], number: (atoms: readonly number[]) => SystemAlone | null): BridgedSystem | null {
    const inside = this.m.bonds.filter((b) => atoms.includes(b.a) && atoms.includes(b.b));
    return bridgedOver(atoms, (a) => this.m.atoms[a].el, inside, number, (of) => {
      const els = of.map((a) => this.m.atoms[a].el);
      const bonds = this.inside({ atoms: of });
      const own = fusedWordOf(els, bonds);
      return own ? { word: own, sure: true } : fusionWord(els, bonds, fusedWordOf, numeral);
    });
  }

  /** Whether a fused system so numbered has a name as one, whatever hangs on it. */
  private fusedName(atoms: readonly number[], locants: readonly string[]): boolean {
    try { return !!this.fusedOf({ kind: "ring", atoms, locants, principal: [] }, new Set()); } catch (e) { if (e instanceof NoName) return false; throw e; }
  }

  /** The word of a fused system that has one (P-25.1, P-25.2), its hydrogen with it. */
  private fusedOf(w: Way, held: ReadonlySet<number>): { word: string; before: string; added: string[] | null; sure: boolean } {
    const els = w.atoms.map((a) => this.m.atoms[a].el);
    const bonds = this.inside(w);
    const whole = w.bridge?.word ?? fusedWordOf(els, bonds);
    const parts = whole ? null : fusionWord(els, bonds, fusedWordOf, numeral);
    const name = parts?.word ?? whole;
    const own = (a: number) => this.near[a].filter((n) => w.atoms.includes(n.to));
    const high = new Map(w.atoms.flatMap((a, i): [string, number][] => (this.raised(a) ? [[w.locants[i], this.raised(a)]] : [])));
    if (w.bridge && high.size) throw new NoName(say.noRing);
    const able = w.atoms.flatMap((a, i) => ((high.get(w.locants[i]) ?? bondsOf(els[i])) > own(a).length && (!w.bridge || w.bridge.of.includes(a)) ? [i] : []));
    const single = able.filter((i) => !own(w.atoms[i]).some((n) => n.order === 2));
    const usual = w.atoms.every((a, i) => high.has(w.locants[i]) || this.four(a) || !this.m.atoms[a].charge && (this.m.atoms[a].hs ?? 0) + this.near[a].reduce((n, b) => n + b.order, 0) === bondsOf(this.m.atoms[a].el)) && !w.atoms.some((a) => own(a).some((n) => n.order > 2));
    const made = name && usual ? hydrogenOf({ word: high.size ? withNumbers(name, high) : name, able, single, held: single.filter((i) => held.has(w.atoms[i])), many: numeral, locants: w.locants, bonds, fused: true }) : null;
    // (an atom inside, its place a superscript: not built)
    if (!made || /\^/.test(made.before + (made.added ?? []).join())) throw new NoName(say.noRing);
    // (which of several atoms of sulfur is numbered first is not settled here)
    return { ...made, sure: made.sure && !w.open && (parts?.sure ?? true) && this.alone(w, high.size) };
  }

  /**
   * The word of a ring or a ring system in a spiro name (P-24.5.1), its places in brackets (P-16.5.2.2): one with double bonds by its word with
   * all it can have, one without by its saturated one. The double bonds of a ring of carbon and of a bridged one are endings of the whole
   * (P-31.2.3.3.3), and the other atoms of a bridged ring and of one of more than ten atoms stand before it (P-24.5.2).
   */
  private spiroPart(atoms: readonly number[], locants: readonly string[]): PartWord | null {
    const w: Way = { kind: "ring", atoms, locants, principal: [] };
    const els = atoms.map((a) => this.m.atoms[a].el);
    const bonds = this.inside(w);
    const double = atoms.some((a) => this.near[a].some((n) => n.order > 1 && atoms.includes(n.to)));
    const carbon = els.every((el) => el === "C");
    const stem = (n: number) => (n < 5 ? stemOf(n) : bare(numeral(n)));
    const said = (text: string, mancude: boolean, sure: boolean): PartWord => ({ word: text.replace(/^(\d[\d,]*)-/, "[$1]"), mancude, sure });
    if (bonds.length > atoms.length) {
      if (this.caged(w)) {
        const cage = cageWord({ size: atoms.length, bonds });
        // (one that keeps a name has the places of its systematic one)
        const kept = carbon && TABLE.find((r) => r.rule === "P-23.7" && r.status === "preferred" && !r.attached && cageWord({ size: fragmentOf(r).atoms.length, bonds: byLocants(r) }) === cage);
        // (as in `cageOf`: three rings or more with other atoms than carbon are not said to be preferred)
        const sure = carbon || bonds.length === atoms.length + 1;
        // (an N that is the spiro atom is its part's own, whose word says it: "8-azabicyclo[3.2.1]octane-8", P-73.4)
        const others = atoms.filter((a) => this.m.atoms[a].el !== "C");
        if (cage && others.length === 1 && this.shared(others[0])) return { word: replacing(els, numeral, false) + cage + stem(atoms.length) + word("saturated"), mancude: false, sure };
        return cage ? { ...said(kept ? kept.word : cage + stem(atoms.length) + word("saturated"), false, sure), ...(carbon ? {} : { replaced: true as const }) } : null;
      }
      const own = fusedWordOf(els, bonds);
      const parts = own ? null : fusionWord(els, bonds, fusedWordOf, numeral);
      return own || parts ? said(own ?? parts!.word, true, parts?.sure ?? true) : null;
    }
    if (carbon || atoms.length > 10) return { ...said(CYCLO + stem(atoms.length) + word("saturated"), false, true), ...(carbon ? {} : { replaced: true as const }) };
    const able = els.flatMap((el, i) => (bondsOf(el) > 2 ? [i] : []));
    const off = double ? [[], ...able.map((i) => [i])].find((o) => paired(new Set(able.filter((i) => !o.includes(i))), bonds)) : able;
    const ring = off && atoms.length <= 10 ? ringWord(els, off, [], numeral) : null;
    return ring && said(ring.word, double, ring.sure);
  }

  /** Two rings or ring systems with one atom in common (P-24.3.1, P-24.5.1), the hydrogen of the whole before them (P-24.3.2). */
  private spiroOf(w: Way, held: ReadonlySet<number>): { word: string; before: string; added: string[] | null; sure: boolean } {
    const [p, q] = w.spiro!;
    const alike = p.word === q.word;
    const shared = p.atoms.find((a) => q.atoms.includes(a))!;
    const others = [p, q].flatMap((x) => (x.replaced ? x.atoms.filter((a) => this.m.atoms[a].el !== "C") : []));
    // (another atom than carbon that both share: not built)
    if (others.includes(shared)) throw new NoName(say.noRing);
    const front = others.length ? replacing(w.atoms.map((a) => (others.includes(a) ? this.m.atoms[a].el : "C")), numeral, false, undefined, w.locants) : "";
    const name = front + (alike ? `${front && "-"}${p.on},${q.on}'-${SPIROBI}[${p.word}]` : `${SPIROBI.replace(/bi$/, "")}[${full(p.word)}-${p.on},${q.on}'-${q.word}]`);
    const own = (a: number) => this.near[a].filter((n) => w.atoms.includes(n.to));
    const usual = w.atoms.every((a) => (this.four(a) || !this.m.atoms[a].charge && (this.m.atoms[a].hs ?? 0) + this.near[a].reduce((n, b) => n + b.order, 0) === bondsOf(this.m.atoms[a].el)) && own(a).every((n) => n.order < 3));
    const filled = new Set([p, q].flatMap((x) => (x.mancude ? x.atoms : [])));
    const able = w.atoms.flatMap((a, i) => (filled.has(a) && bondsOf(this.m.atoms[a].el) > own(a).length ? [i] : []));
    const single = able.filter((i) => !own(w.atoms[i]).some((n) => n.order === 2));
    // (the bonding number of a shared N before the whole: "8lambda5-spiro[...]", P-73.4)
    const high = new Map(this.raised(shared) ? [[w.locants[w.atoms.indexOf(shared)], this.raised(shared)]] : []);
    if (high.size && front) throw new NoName(say.noRing);
    const made = usual ? hydrogenOf({ word: high.size ? withNumbers(name, high) : name, able, single, held: single.filter((i) => held.has(w.atoms[i])), many: numeral, locants: w.locants, bonds: this.inside(w), fused: true }) : null;
    // (an atom inside a fused system, its place a superscript: not built; the superscripts of a descriptor are its own)
    if (!made || /\^/.test(made.before + (made.added ?? []).join())) throw new NoName(say.noRing);
    // (every place with hydrogen, whose places go away, hydrogen that is added beside hydro, and hydrogen beside atoms in place of carbon: not settled here)
    const open = (front && made.before) || (single.length > 0 && single.length === able.length) || (single.some((i) => held.has(w.atoms[i])) && made.before.includes(HYDRO) && /\dH-|\d'H-/.test(made.before));
    return { ...made, sure: made.sure && p.sure && q.sure && !w.open && !open };
  }

  /** The double bonds of a spiro name's parts that are named by their saturated words, each part's own way, with its primes. */
  private besideSpiro(w: Way): { order: number; locant: string }[] {
    return w.spiro!.flatMap((p, k) => (p.mancude ? [] : this.unsaturated({ kind: "ring", atoms: p.atoms, locants: p.atoms.map((a) => (a === this.spiroAtom(w) ? p.on : w.locants[w.atoms.indexOf(a)].replace(/'$/, ""))), principal: [] }).map((u) => ({ ...u, locant: u.locant.replace(/(?=\()|(?=\))|(?<!\))$/g, "'".repeat(k)) })))).sort((p, q) => byLocant(p.locant, q.locant));
  }
  private spiroAtom(w: Way): number {
    return w.spiro![0].atoms.find((a) => w.spiro![1].atoms.includes(a))!;
  }

  private unsaturated(w: Way): { order: number; locant: string }[] {
    // (a double bond to an atom that is not the next one has the other's locant too, P-31.1.4.2; an aromatic ring's are those its name says, however it is drawn)
    const caged = this.caged(w);
    const inside = caged || (w.kind === "ring" && !w.rings) ? this.inside(w) : [];
    if (caged || (inside.length && inside.length === w.atoms.length)) {
      this.either ??= eitherWay(this.m.atoms.length, this.m.bonds, (i) => this.sides.has(i));
      const placed = inside.map(({ a, b }) => ({ a, b, order: this.near[w.atoms[a]].find((n) => n.to === w.atoms[b])!.order, either: this.either!.has([w.atoms[a], w.atoms[b]].sort((p, q) => p - q).join()) }));
      return leastDoubles(placed).map(({ a, b, order }) => {
        const [low, high] = a < b ? [a, b] : [b, a];
        // (the last atom of one ring and its first: the last one's locant)
        return { order, locant: high === low + 1 ? w.locants[low] : caged ? `${w.locants[low]}(${w.locants[high]})` : w.locants[high] };
      }).sort((p, q) => byLocant(p.locant, q.locant));
    }
    return w.atoms.flatMap((a, i) => {
      const next = w.atoms[i + 1] ?? (w.kind === "ring" ? w.atoms[0] : -1);
      const order = this.near[a].find((n) => n.to === next)?.order ?? 1;
      return order > 1 ? [{ order, locant: w.locants[i] }] : [];
    });
  }

  /** An atom whose unit has the place of every group said: a diazene with an oxide (P-68.3.1.3.3.1). */
  private readonly saidAt?: number;
  /** The atom that is there for the middle between like parents: it takes a place, and is not said. */
  private readonly mark?: number;

  /** Groups on the atoms of `spots` put before `core`, and the configuration of what it holds before them (P-91.2.1.1). */
  private named(spots: { atom: number; locant: string }[], inside: ReadonlySet<number>, core: string, told: (l: string) => boolean, way: Way | null, from: number | null, prefix = false, ending: ReadonlySet<number> = new Set()): Named {
    const items = spots.flatMap(({ atom, locant }) => this.near[atom].filter((n) => !inside.has(n.to) && n.to !== this.mark).map((n): Item => ({ locant, part: this.part(n.to, atom) })));
    const placed = spots.some((s) => s.atom === this.saidAt) ? () => true : told;
    const made = cited(items, placed), { order } = made;
    let { text } = made;
    // (an N of its ending or of a word of its own stands outside the chain or ring, and holds its double bond to a group as well)
    const size = way?.atoms.length ?? 0;
    const at = [...(way?.atoms ?? []).map((a, i) => ({ a, locant: way!.locants[i] })), ...spots.filter((s) => !way?.atoms.includes(s.atom)).map((s) => ({ a: s.atom, locant: /^\d/.test(s.locant) ? s.locant : "" }))];
    const marks = at.flatMap(({ a, locant: place }, i) => {
      const locant = told(place) ? place : "";
      const own = this.centres.get(a);
      // (a double bond by its lower end, one to a group by the parent's own atom)
      const sides = this.near[a].flatMap((n) => {
        const l = this.sides.get(n.bond);
        const to = at.findIndex((p) => p.a === n.to);
        if (!l || n.to === from || (to >= 0 && to < i)) return [];
        return [{ locant: to > i + 1 && to < size && locant ? at[to].locant : locant, l, out: to < 0 || to >= size, late: false }];
      });
      return [...(own ? [{ locant, l: own, out: false, late: this.byIsotopes.has(a) }] : []), ...sides];
    }).sort((p, q) => byLocant(p.locant || "1", q.locant || "1"));
    // (a letter without a number could be taken for a double bond of the chain or ring itself: then there is no name, but for the rings that are aromatic by their word)
    const ofItsOwn = way?.atoms.some((a) => this.near[a].some((n) => n.order === 2 && way.atoms.includes(n.to)));
    if (size && marks.some((k) => !k.locant) && ofItsOwn && (way!.kind !== "ring" || /hydro|-en|ep|oc|on|ec/.test(core.replace(/carbo.*$/, ""))) && this.outside(at.slice(size))) throw new NoName(say.noConfiguration);
    const between = text && /^(?:[\d\u03bb]|a?s-)/.test(core) ? "-" : "";
    const own = this.heavy ? this.spotted(spots, inside, from, ending) : [];
    // (and all places are said where the part has any without its isotopes, P-82.6.2: "1,1,1-trifluoro(2-2H1)ethane")
    const needed = !!this.heavy && (/\d/.test(core.replace(SYMBOLS, "").replace(/\[[^\]]*\]/g, "")) || items.some((i) => /^\d/.test(i.locant) && placed(i.locant)) || (placesNeeded(this.heavy, own) && !(from == null && !items.length && !ending.size && !marks.length && oneOfLike(this.heavy, own))));
    const symbol = this.heavy ? symbols(this.heavy, own, needed, byLocant) : "";
    const heavyItems = items.filter((i) => i.part.heavy).map((i) => i.locant);
    const nuclides = (this.heavy ? placesOf(this.heavy, own) : [[]]).map((l, i) => (i ? l : [...l, ...heavyItems]).map(rank).sort(compare));
    let hand = marks.length ? `(${marks.map((k) => k.locant + k.l).join(",")})-` : "";
    const grouped = items.length > 0;
    let enclosed = false;
    // (the sulfur of its one group, in a name without any place, has its letter before the whole: "(S)-(methanesulfinyl)benzene", P-93.3.4.1)
    const lone = from == null && items.length === 1 && !marks.length ? items[0].part.hand : undefined;
    if (lone && !PLACED.test(lone.bare + core) && !placed(items[0].locant)) {
      text = bracketed(lone.bare);
      hand = `(${lone.l})-`;
    }
    // (the sulfur or phosphorus of the ending: before the name of the acid or its amide, in brackets where no place is in it, P-93.2.1, P-93.2.5, P-93.3.4.1)
    const ended = [...ending].flatMap((a) => (this.m.atoms[a].el !== "C" && this.centres.get(a)) || []);
    if (ended.length) {
      if (marks.length || ended.length > 1 || symbol) throw new NoName(say.noConfiguration);
      hand = `(${ended[0]})-`;
      enclosed = !PLACED.test(text + core);
    }
    return {
      text: enclosed ? hand + bracketed(text + between + core) : hand + text + (symbol ? symbol + (/^(?:[\d\u03bb]|a?s-)/.test(core) ? "-" : "") : between) + core,
      plain: !grouped && !hand && !/\d/.test(core) && (prefix || !/[\s-]/.test(core)),
      grouped,
      // (of an amide without a place no name of the text shows the brackets)
      sure: items.every((i) => i.part.sure) && !(enclosed && spots.some((s) => !way?.atoms.includes(s.atom))) && !marks.some((k) => k.out) && !/[(,]N/.test(symbol) && (!/[(,][OS]/.test(symbol) || /(?:^|\))acetic acid$/.test(core)) && !(/\(1-\d+H/.test(symbol) && /^form/.test(core)) && !(symbol && wholly(this.heavy!, own, needed)) && !(symbol && !needed && items.some((i) => placed(i.locant))) && !(symbol && /hydro|\[|-[\d,]*(?:[ab]\b|bi)/.test(core)),
      heavy: !!symbol || items.some((i) => i.part.heavy) || [...ending].some((a) => this.heavy?.at.has(a)),
      nuclides,
      masses: own.flatMap((s) => (this.heavy!.at.get(s.atom) ?? []).map((x) => x.mass)).sort((p, q) => q - p),
      count: items.length,
      set: items.map((i) => rank(i.locant)).sort(compare),
      order: order.map(rank),
      hands: [false, true].map((late) => marks.filter((k) => k.late === late).map((k) => (/[RrZ]/.test(k.l) ? 0 : 1))),
      marks: marks.map((k) => k.l).join(""),
      chain: way ? [...way.atoms].sort((p, q) => p - q).join() : "",
    };
  }

  /** E or Z of the double bond of two atoms, or null. */
  sideOf(a: number, b: number): string | null {
    return this.sides.get(this.near[a].find((n) => n.to === b)?.bond ?? -1) ?? null;
  }
  /** Whether a double bond of stated sides is at one of these atoms. */
  private outside(of: readonly { a: number }[]): boolean {
    return of.some(({ a }) => this.near[a].some((n) => this.sides.has(n.bond)));
  }

  /** The atoms a part's own word stands for, with their places: what its isotopes are said of. */
  private spotted(spots: readonly { atom: number; locant: string }[], inside: ReadonlySet<number>, from: number | null, ending: ReadonlySet<number>): Spot[] {
    const at = new Map(spots.map((s) => [s.atom, s.locant]));
    const own = [...new Set([...at.keys(), ...inside])].filter((a) => a !== from && inside.has(a) && !ending.has(a));
    // (the only O, S or N with hydrogen that a kept name has no place for has its letter: "(O-2H)acetic acid", P-82.2.4)
    const bare = own.filter((a) => !at.get(a) && /^(?:O|S|N)$/.test(this.m.atoms[a].el) && ownHydrogen(this.m.atoms[a]) > 0);
    // (and the only carbon of one is its 1, "(1-2H)formic acid", P-82.6.1.4)
    const carbons = own.filter((a) => this.m.atoms[a].el === "C");
    return own.map((atom): Spot => ({ atom, locant: at.get(atom) || (bare.length === 1 && bare[0] === atom ? this.m.atoms[atom].el : from == null && own.length > 1 && carbons.length === 1 && carbons[0] === atom ? "1" : ""), el: this.m.atoms[atom].el, room: ownHydrogen(this.m.atoms[atom]) }));
  }

  /** Of the ways left, the one the name settles: most groups, lowest locants, then in the order they are cited (P-45.2, P-46.1, P-14.4 (g)), then `seniorChain`, then R before S (P-14.4). */
  private best(all: Named[]): Named {
    const lists = (p: number[][], q: number[][]) => p.map((x, i) => (q[i] ? compare(x, q[i]) : 0)).find((d) => d) ?? 0;
    const by = (p: Named, q: Named) => q.count - p.count || lists(p.set, q.set) || lists(p.order, q.order);
    const nuclides = (p: Named, q: Named) => p.nuclides.map((n, i) => lists(n, q.nuclides[i] ?? [])).find((x) => x) ?? 0;
    const sorted = [...all].sort((p, q) => by(p, q) || (letters(p) < letters(q) ? -1 : letters(p) > letters(q) ? 1 : 0) || seniorChain(p, q) || compare(p.hands[0], q.hands[0]) || nuclides(p, q) || compare(p.hands[1], q.hands[1]) || (p.text < q.text ? -1 : 1));
    const first = sorted[0];
    // (chains that differ in configuration alone: built for double bonds, and for up to two centres each beside the same double bonds; not for a stated centre against one that is not, P-44.4.1.12)
    const built = (p: Named) => p.marks.length === first.marks.length && /^[RS]{0,2}$/.test(centresOf(p)) && (!centresOf(p) || p.marks.replace(/[^EZ]/g, "") === first.marks.replace(/[^EZ]/g, ""));
    const open = sorted.some((s) => by(first, s) === 0 && s.chain !== first.chain && s.text !== first.text && !(built(first) && built(s) && centresOf(s).length === centresOf(first).length));
    // (two ways that only the order of their names tells apart, P-45.5: right either way, and not said to be the preferred one)
    // (isotopes come last in choosing a numbering but for the hands they make, P-82.5.1: where the two choose differently none is said preferred)
    const crossed = sorted.some((s) => by(first, s) === 0 && letters(s) === letters(first) && nuclides(first, s) > 0);
    // (of two parents the one whose first group is on N has the lower row by P-14.3.5 and P-45.2.3; an example of P-73.4, "2-ethoxy-N-{2-[...]ethyl}-N,N-dimethylethanaminium", has the other, so none is said preferred)
    const onN = (s: Named) => { const i = first.order.findIndex((x, k) => s.order[k] && compare(x, s.order[k])); return i >= 0 && first.order[i][0] !== s.order[i][0]; };
    const byN = sorted.some((s) => s.chain !== first.chain && s.count === first.count && !lists(first.set, s.set) && onN(s));
    return { ...first, sure: first.sure && !open && !crossed && !byN && sorted.every((s) => by(first, s) !== 0 || letters(s) === letters(first)) };
  }

  /** A parent or a substituent's own: `end` its free valence (`from` the atom it is on), or none for the whole name. */
  private unit(w: Way, from: number | null, end: Row | null, amide: { n: number; acyl: number; on: number } | null = null): Named {
    const inside = new Set(w.atoms);
    if (w.replaced) this.rowed = replacing(w.atoms.map((a) => this.m.atoms[a].el), numeral, false);
    if (from != null) inside.add(from);
    const groups = end ? [] : w.principal;
    const principal = new Set(groups.flatMap((g) => g.atoms));
    const size = w.atoms.length;
    if (w.rings && from != null) this.hung = true;
    const fused = this.fused(w);
    const cage = this.caged(w);
    const hetero = w.atoms.some((a) => this.m.atoms[a].el !== "C");
    const mixed = fused || !!w.rings || cage || (w.kind === "ring" && hetero);
    // (a parent with a word of its own, its principal groups in it or not)
    let own: Own | null = null;
    this.elements ??= countsOf(this.m.atoms);
    const elements = countsOf(w.atoms.map((a) => this.m.atoms[a]));
    for (const row of (mixed && !(cage && !hetero)) || w.replaced ? [] : PARENTS) {
      if (row.late || !(row.kind === "parent" || (row.kind === "functional" && !end)) || (row.kind === "functional" && !!row.ester !== (groups[0]?.away != null))) continue;
      for (const structure of structuresOf(row)) {
        const f = fragmentOf(row, structure);
        if ((own && own.at.length >= f.atoms.length) || !canHold(f, this.elements, elements)) continue;
        for (const seed of places(row) ? [undefined] : f.atoms.map((_, i) => i)) {
          const at = this.laid(row, null, w, undefined, structure, seed);
          if (!at || !w.atoms.every((a) => at.includes(a)) || (own && own.at.length >= at.length)) continue;
          // (an N of a ring is no acid's amide: 1-(piperidin-1-yl)ethan-1-one, P-66.1.3)
          if (at.some((a) => !inside.has(a) && this.m.atoms[a].el === "N" && this.near[a].some((n) => this.inRing(a, n.to)))) continue;
          // (an N that is no amine, as an isocyanate's, makes no aniline)
          if (!groups.length && at.some((a) => !inside.has(a) && this.m.atoms[a].el === "N")) continue;
          if (at.some((a) => principal.has(a) && !inside.has(a)) ? ![...principal].every((a) => at.includes(a)) : row.kind === "functional" && groups.length > 0) continue;
          // (an atom without a place in a kept name is said by the systematic one: "benzene(13C)carboxylic acid", P-82.6.3.2)
          if (this.heavy && at.some((a, i) => !row.locants?.[i] && this.m.atoms[a].el === "C" && at.length > 1 && !w.atoms.includes(a) && this.heavy!.at.has(a))) continue;
          const isomer = Object.entries(row.isomers ?? {}).find(([k, v]) => v === structure && /^\d/.test(k))?.[0];
          own = { row, at, word: (isomer ? `${isomer}-` : "") + row.word };
        }
      }
    }
    const row = from == null && !own && !mixed && !w.replaced ? this.rowOfLike(w) : null;
    const hydrazine = row === HYDRAZINE;
    // (each N of a diazene has one place: none is said, P-68.3.1.3.2.2)
    const diazene = !!row && !hydrazine && size === 2 && this.m.atoms[w.atoms[0]].el === "N";
    if (!own && !mixed && !row && !w.replaced && (w.kind === "atom" || w.atoms.some((a) => this.m.atoms[a].el !== "C") || w.locants.some((l, i) => l !== String(i + 1)) || (w.kind === "ring" && w.atoms.some((a, i) => !this.near[a].some((n) => n.to === w.atoms[(i + 1) % size]) || this.near[a].filter((n) => w.atoms.includes(n.to)).length > 2))))
      throw new NoName(w.kind === "ring" ? say.noRing : say.noParent(this.m.atoms[w.atoms[0]].el));
    for (const a of own?.at ?? []) inside.add(a);
    // (urea, guanidine and oxamide the other way round, where that gives the groups on their two N the lower places, then the first cited: P-14.4 (f), (g))
    if (own) {
      const { at } = own;
      const ns = (own.row.locants ?? []).flatMap((l, i) => (l.startsWith("N") && l !== "N''" ? [i] : []));
      // (the two N of a hydrazide are not alike, nor those of carbamimidic acid, one with a double bond to the carbon: P-66.1.6.1.2.1)
      const order = (i: number) => this.near[at[i]].find((n) => at.includes(n.to))!.order;
      const alike = ns.length === 2 && !this.near[at[ns[0]]].some((n) => n.to === at[ns[1]]) && order(ns[0]) === order(ns[1]);
      const held = ns.map((i) => this.near[at[i]].filter((n) => !at.includes(n.to)).map((n) => this.part(n.to, at[i])).sort(byLetters));
      if (alike && (held[1].length - held[0].length || (held[0].map((p, i) => byLetters(p, held[1][i])).find((d) => d) ?? 0)) > 0) [at[ns[0]], at[ns[1]]] = [at[ns[1]], at[ns[0]]];
    }
    const spots = w.atoms.map((atom, i) => ({ atom, locant: w.locants[i] }));
    own?.at.forEach((atom, i) => /^[A-Z]/.test(own!.row.locants?.[i] ?? "") && !(own!.row.ester && /^[OS]$/.test(own!.row.locants![i])) && !w.atoms.includes(atom) && spots.push({ atom, locant: own!.row.locants![i] }));
    const taken = !!own && groups.length > 0 && [...principal].every((a) => own!.at.includes(a));
    const suffix = groups.length && !taken ? this.suffix(w, groups) : null;
    for (const s of suffix?.spots ?? []) spots.push(s);
    for (const a of suffix?.atoms ?? []) inside.add(a);
    // (an ending says the isotopes of its own atoms, but hydrogen on one with a place has it, "(N-2H1)acetamide", P-82.2.5)
    const ending = new Set((suffix?.atoms ?? []).filter((a) => !w.atoms.includes(a) && !spots.some((s) => s.atom === a)));
    const acyl = end?.kind === "acyl";
    // (the N an amide's group is held by may have a group more)
    if (amide) for (const a of [amide.n, amide.acyl, amide.on]) inside.add(a);
    if (amide) spots.push({ atom: amide.n, locant: "N" });
    // (the double bonded oxygen of an acyl group is in its ending)
    if (acyl && end.at === "end") for (const n of this.near[w.atoms[0]]) if (n.order === 2 && /^(?:O|S|Se)$/.test(this.m.atoms[n.to].el)) inside.add(n.to);
    const hung = (a: number) => (from != null ? this.near[a].find((n) => n.to === from) : groups.length ? this.near[a].find((n) => principal.has(n.to) && !w.atoms.includes(n.to)) : undefined);
    const held = new Set(w.atoms.filter((a) => { const n = hung(a); return !!n && (n.order > 1 || this.m.atoms[a].el !== "C" || (fused && this.near[a].filter((o) => w.atoms.includes(o.to)).length > 2)); }));
    const ring = mixed && !own ? this.ringOf(w, held, !end && !groups.length && !w.atoms.some((a) => this.near[a].some((n) => !w.atoms.includes(n.to))) && !this.unsaturated(w).length) : null;
    const marked = this.heavy ? this.spotted(spots, inside, from, ending) : [];
    const needed = !!this.heavy && placesNeeded(this.heavy, marked) && !(from == null && !groups.length && oneOfLike(this.heavy, marked) && !spots.some((s) => this.near[s.atom].some((n) => !inside.has(n.to))));
    const unsaturated = w.spiro ? this.besideSpiro(w) : own || (ring && !ring.unsaturated) ? [] : this.unsaturated(w);
    const on = spots.flatMap((s) => this.near[s.atom].filter((n) => !inside.has(n.to)).map((n) => ({ ...s, to: n.to })));
    const numbered = on.filter((o) => /^\d/.test(o.locant));
    // (a group on the N of an amide of diazene: the group on the far N has its place then, as in "N',2-diphenyldiazenecarbohydrazide", P-68.3.1.3.4, and two amides have theirs)
    const lettered = diazene && on.some((o) => /^N/.test(o.locant));
    const atEnd = suffix?.row.at === "end";
    const ends = suffix && !atEnd ? suffix.locants.length : 0;
    const first = end && from != null ? w.locants[w.atoms.findIndex((a) => this.near[a].some((n) => n.to === from))] : null;
    const all = numbered.length + unsaturated.length + ends + (end ? 1 : 0);
    // (every place of it alike: a chain of two, or a ring of one kind of atom)
    // (a ring of three has one place as a group too, "oxiranylmethoxy", P-44.1.2.1; of a larger one, "pyrazinyl" or "pyrazin-2-yl", the rule does not say, and no such name is said preferred)
    const even = needed || own?.row.kind === "functional" || w.rings || cage ? false : size <= 2 || (ring ? (fused ? !end && !w.spiro && !w.open && !/\dH-|hydro/.test(ring.before + ring.word) && this.oneKindFused(w) : (!end || size === 3) && this.oneKind(w)) : w.kind === "ring" && w.atoms.every((a) => this.m.atoms[a].el === this.m.atoms[w.atoms[0]].el && this.near[a].filter((n) => w.atoms.includes(n.to)).length === 2));
    const left = (a: number) => this.m.atoms[a].hs ?? 0;
    const free = w.atoms.filter((a) => (!own || !!own.row.locants?.[own.at.indexOf(a)]) && left(a) + numbered.filter((o) => o.atom === a).length > 0 && !((atEnd || acyl) && groups.some((g) => g.carbon === a)));
    const alike = numbered.length > 1 && w.atoms.every((a) => !left(a) || (atEnd && groups.some((g) => g.carbon === a))) && new Set(numbered.map((o) => this.part(o.to, o.atom).text)).size === 1 && !unsaturated.length;
    const onN = suffix?.spots.some((s) => left(s.atom) > 0 || on.some((o) => o.atom === s.atom)) ?? false;
    // (an amide's N has hydrogen still, or another group than the carbon: the places go with the groups on carbon, "2,2,2-trifluoroacetamide", P-14.3.4.5)
    const openN = groups[0]?.carbon != null && spots.some((s) => s.locant.startsWith("N") && (left(s.atom) > 0 || on.some((o) => o.atom === s.atom)));
    // (where no place can be mistaken none is given: P-14.3.4.2, .4, .5, .6)
    const silent = !needed && !w.replaced && (
      diazene ||
      // (both N held by a double bond: no group can be elsewhere, "(butan-2-ylidene)(cyclohexylidene)hydrazine", P-68.3.1.2.3.2)
      (hydrazine && on.length === 2 && on.every((o) => this.near[o.atom].some((n) => n.to === o.to && n.order === 2))) ||
      (own?.row.kind === "functional" && own.row.substitution == null && free.length === 1 && !own.row.locants?.some((l) => /^[A-Z]/.test(l))) ||
      // (a chain of three with one double or triple bond has it at 1)
      (size === 3 && w.kind === "chain" && unsaturated.length === 1 && all === 1 && on.length === 0 && !suffix) ||
      // (one carbon whose N has hydrogen too has two kinds of it: "1-hydrazinylmethanamine", P-14.3.4.3, P-68.3.1.2.1)
      (size === 1 && on.length === numbered.length && !onN && !(amide && left(amide.n) > 0)) ||
      (all <= 1 && even && !atEnd && on.length === numbered.length) ||
      (size === 2 && unsaturated.length === 1 && all === 2 && !atEnd && on.length === numbered.length) ||
      (alike && !ends && !ring && !openN) ||
      (size === 2 && ends === 2 && numbered.length === 2 && !unsaturated.length && new Set(numbered.map((o) => this.part(o.to, o.atom).text)).size === 1 && w.atoms.every((a) => !left(a))) ||
      (ends > 2 && ends === all && w.atoms.every((a) => !left(a))) ||
      (size === 2 && unsaturated.length === 1 && numbered.length === free.length * 1 && free.every((a) => !left(a)) && !ends && !end && numbered.length === 4 && new Set(numbered.map((o) => this.part(o.to, o.atom).text)).size === 1) ||
      // (one group on the far atom of a triple bond, or held there by a double one, can stand nowhere else: "phenylethynyl", "oxoethenyl", P-14.3.4.4)
      (size === 2 && w.kind === "chain" && !!end && !suffix && unsaturated.length === 1 && numbered.length === 1 && on.length === 1 && (unsaturated[0].order === 3 || this.near[numbered[0].atom].some((n) => n.to === numbered[0].to && n.order === 2))) ||
      // (the one CH2 of ethenone: "difluoroethenone", P-14.3.4.4, P-14.3.4.5)
      (size === 2 && w.kind === "chain" && !end && suffix?.n === 1 && !onN && groups.length === 1 && groups[0].rank === CLASS.ketone && this.near[groups[0].at].filter((n) => n.order === 2).length === 2) ||
      // (a triple bond keeps its place though there is no other: "prop-2-ynoic acid", P-14.3.4.4)
      (atEnd && !onN && !unsaturated.length && groups[0].rank !== CLASS.aldehyde && (free.length === 1 || (suffix!.n === 2 && size === 4 && all === 1))));
    const endings: Ending[] = [];
    for (const order of [2, 3]) {
      const these = unsaturated.filter((u) => u.order === order);
      if (these.length) endings.push({ word: word("unsaturated", order), n: these.length, locants: silent || (size === 2 && (!needed || diazene)) || (all === 1 && even) ? null : these.map((u) => u.locant) });
    }
    const contracted = end && !acyl && !own && !w.replaced && !ring?.word && !endings.length && first === "1";
    if (!endings.length && !own && !hydrazine && !contracted && !(ring && !ring.unsaturated)) endings.push({ word: word("saturated"), n: 1, locants: null });
    const heavy = suffix && this.endingIsotopes(ending, suffix.n);
    if (suffix) endings.push({ ...(heavy && "heavy" in heavy && heavy.heavy ? { word: suffix.row.word, n: suffix.n } : inItsBrackets(suffix.row, suffix.n)), locants: (atEnd && !w.replaced) || size === 1 || (silent && !(lettered && suffix.n > 1)) || (all === 1 && even) ? null : suffix.locants, added: ring?.added, ...heavy });
    if (end) endings.push({ word: end.word, n: 1, locants: contracted || size === 1 || silent || (acyl && (end.at === "end" || (all === 1 && even))) ? null : [first!], added: ring?.added });
    const stem = own ? lettersUp(own.word) : hydrazine ? HYDRAZINE : ring ? ring.before + ring.word : row ?? (w.replaced ? replacing(w.atoms.map((a) => this.m.atoms[a].el), numeral, false) : w.kind === "ring" ? word("ring") : "") + (size < 5 ? word("stem", size) : bare(numeral(size)));
    // (a free valence or a group of its own on a whole stem needs no vowel put in)
    const core = contracted ? stem + end!.word : w.spiro && endings.length ? this.inBrackets(ring!, endings) : w.rings && endings.length ? this.enclosed(ring!, endings) : joined(stem, endings, !own && !hydrazine && (!ring || ring.unsaturated));
    const spotsOn = spots.filter((s) => !end || s.atom !== from || s.locant === "N");
    // (every hydrogen there is to replace has the same group: dimethylformamide, P-66.1.1.3.1.1)
    const filled = !end && own?.row.kind === "functional" && !!own.row.locants?.some(Boolean) && own.row.locants.every((l) => !l || l.startsWith("N")) && on.length > 1 && spots.every((s) => !s.locant.startsWith("N") || !left(s.atom)) && new Set(on.map((o) => this.part(o.to, o.atom).text)).size === 1;
    // (carbamic acid has no other place than its N, and none is given: "(2-aminoethyl)carbamate", P-65.2.1.1; the =N of carbonimidic acid is said, P-65.2.1.3)
    const onlyN = !end && !!own && !own.row.structure?.includes("=N") && (own.row.ester || groups[0]?.rank === CLASS.carbonicAcid) && own.row.locants?.filter((l) => l && !/^[OS]$/.test(l)).join() === "N";
    // (one numbered place beside an N is said too: P-14.4)
    // (the one carbon of guanidine has no number that the name says)
    const unnumbered = core === GUANIDINE;
    const named = this.named(spotsOn, inside, core, (l) => (/^[A-Z]/.test(l) ? !filled && !onlyN : (!silent || lettered) && !unnumbered), w, from, false, ending);
    // (the prime of a fusion atom's place is before its letter, P-14.3.1: "4'a")
    const made = w.spiro || w.rings ? { ...named, text: named.text.replace(/(\d)([a-z])('+)(?=[,\-HRSrs(])/g, "$1$3$2") } : named;
    const kept = !end && KEPT_PARENTS.some((k) => {
      const at = this.laid(k, null, w);
      return at && groups.every((g) => g.atoms.every((a) => at.includes(a))) && (k.part || w.atoms.every((a) => at.includes(a)));
    });
    // (all places of a parent alike, and its suffix beside them: whether the places go is not settled here)
    // (the one place of a dialdehyde: P-14.3.4.1 and P-14.3.4.6 would leave it out, and no name of the text shows it)
    const dial = atEnd && groups[0].rank === CLASS.aldehyde && suffix.n === 2 && on.length > 0 && size < 5;
    // (one group on cubane, whose places are all alike: no name of the text shows whether it has one)
    // (one nuclide on a parent whose places are all alike, "(1-13C)ethane", or on the ring of toluene: no name of the text shows how it is said)
    const lone = !!this.heavy && ((needed && all === 0 && !groups.length && w.atoms.filter((a) => this.heavy!.at.has(a)).length === 1 && (size === 2 || (w.kind === "ring" && this.oneKind(w)))) || (!!own && !groups.length && own.at.some((a) => !w.atoms.includes(a) && this.m.atoms[a].el === "C")));
    // (a bridged fused ring with its indicated hydrogen at the suffix's own place: a lower place may have it, the suffix then with added hydrogen, and which is first is not settled here: P-14.4, P-14.7)
    const atSuffix = !!ring && /hydro/.test(ring.before) && /\dH-\d+[a-z]*,\d+[a-z]*-/.test(ring.before + ring.word) && groups.some((g) => { const place = w.locants[w.atoms.indexOf(g.at)]; return String(place) !== "1" && new RegExp(`(^|[^\\da-z])${place}H[-,]`).test(ring.before + ring.word); });
    // (beside hydro prefixes an indicated hydrogen stands where an ending or the free valence is, P-58.2.3.1.1, and else at no atom of two rings, P-58.2.1.2: written lowest here but for an oxo group's, and not said where that is another place)
    const indicated = ring && /hydro/.test(ring.before) ? [...(ring.before + ring.word).matchAll(/(?:^|[-,])(\d+[a-z]?)H(?=[-,])/g)].map((h) => h[1]) : [];
    const bearing = w.atoms.filter((a) => this.near[a].some((n) => n.to === from || groups.some((g) => (g.carbon === n.to || g.at === n.to || (g.at === a && g.atoms.includes(n.to))) && !w.atoms.includes(n.to))));
    const placeOf = (a: number) => String(w.locants[w.atoms.indexOf(a)]);
    const loose = indicated.filter((h) => !bearing.some((a) => placeOf(a) === h));
    const elsewhere = loose.some((h) => /[a-z]/.test(h)) || (loose.length > 0 && bearing.some((a) => !indicated.includes(placeOf(a)) && !this.near[a].some((n) => n.order === 2)));
    // (adamantane and cubane with one place taken: the same compound with its descriptors and without, and no name of the text shows which is said, P-93.5)
    const needless = cage && !!own && w.atoms.some((a) => this.centres.has(a)) && w.atoms.filter((a) => this.near[a].some((n) => !w.atoms.includes(n.to) && this.m.atoms[n.to].el !== "H")).length === 1;
    const doubt = atSuffix || elsewhere || needless || lone || dial || (!!end && !!ring && !fused && !w.rings && !cage && size > 3 && all === 1 && this.oneKind(w)) || (cage && !!own && size === 8 && all === 1) || (!!ring && groups.length > 0 && /hydro/.test(ring.before) && /\dH-/.test(ring.before + ring.word) && this.otherSide(w, groups)) || (fused && from != null && /hydro/.test(ring!.before) && /\dH-/.test(ring!.before));
    // (trimethylsilanol, dimethylsilanediol, 1,1,1-trimethylsilanamine: P-63.1.3, P-68.2.5, P-62.2.1.2; of several N no name of the text shows both ways of the numbers)
    const onSilicon = w.kind === "atom" && this.m.atoms[w.atoms[0]].el === "Si" && (groups.every((g) => g.rank === CLASS.hydroxy) || (groups.length === 1 && groups[0].rank === CLASS.amine));
    const other = w.kind === "atom" && this.m.atoms[w.atoms[0]].el !== "C" && (!(groups.length === 0 || onSilicon) || hydrideUnsettled(this.m, w.atoms[0], true, () => true));
    const kind = w.rings ? "rings in a row" : w.spiro ? "rings at one atom" : w.kind === "atom" ? `atom ${this.m.atoms[w.atoms[0]].el}` : fused ? (w.open ? "bridged fused" : "fused") : cage ? "cage" : w.kind;
    const road = (own?.row.rule ? true : onRoad("parent", `${kind}${hetero && w.kind !== "atom" ? " hetero" : ""}${w.kind === "ring" && !fused && !cage && !w.spiro && !w.rings && size > 10 ? " large" : ""}${ring && /hydro/.test(ring.before) ? " hydro" : ""}${ring?.added ? " added" : ""}`)) && groups.every((g) => onRoad("end", endKind(g.rank, w.kind === "ring")));
    return { ...made, sure: made.sure && road && !doubt && !other && !kept && !(alike && !onSilicon && (ring || (ends > 0 && !silent))) && (ring?.sure ?? true) && !(row && !hydrazine && this.rowUnsettled(w, diazene ? groups : [])) && !(lettered && (numbered.length > 0 || ends > 1)) && !(ring && !fused && even && silent && on.length + groups.length > 0) && !(ring?.added && silent) && !this.unsettled(groups, on.length) && !(w.kind === "chain" && w.atoms.some((x) => this.unread(x, from ?? undefined))) && !this.replaced(w, groups) };
  }

  /**
   * The word or stem of a row of like atoms that is a parent: "hydrazine", "diaz", "disil" (P-21.2.2, P-68.3.1). With carbon and hydrogen alone on them, and halogen on
   * those of group 14: with a nitroso or a sulfonyl group, or an OH, the compound has another name.
   */
  private rowOfLike(w: Way): string | null {
    const { el } = this.m.atoms[w.atoms[0]];
    const stem = ROW_STEMS.get(el);
    const four = /^(Si|Ge|Sn|Pb)$/.test(el);
    if (w.kind !== "chain" || w.atoms.length < 2 || !stem || !(four || /^(N|P|As|Sb)$/.test(el))) return null;
    // (a sulfonyl group beside a carbonic acid's amide or ester: that is the senior one, and the hydrazine its parent, P-68.3.1.2.4)
    const acid = el === "N" && this.principal?.carbon != null && this.principal.rank < CLASS.hydrazide;
    const plain = w.atoms.every((a) => {
      const { charge, hs } = this.m.atoms[a];
      const bonds = this.near[a].reduce((n, b) => n + b.order, 0) + (hs ?? 0);
      return this.m.atoms[a].el === el && !charge && !this.four(a) && bonds === bondsOf(el) && this.near[a].every((n) => (w.atoms.includes(n.to) ? n.order === 1 || (el === "N" && n.order === 2) : this.m.atoms[n.to].el === "C" || (acid && this.m.atoms[n.to].el === "S") || (four && /^(F|Cl|Br|I)$/.test(this.m.atoms[n.to].el))));
    });
    if (!plain) return null;
    const single = this.near[w.atoms[0]].every((n) => n.to !== w.atoms[1] || n.order === 1);
    return el === "N" && w.atoms.length === 2 && single ? HYDRAZINE : numeral(w.atoms.length) + stem;
  }

  /**
   * Whether another row of the same element is there, or another atom of it but N: which is the parent, or whether both are, is not settled here (P-51.3).
   * Nor is it where a carbon on the row, but one of its endings' (`groups`), has =O or its like: that may be the senior group (P-64.1.2.1).
   */
  private rowUnsettled(w: Way, groups: readonly Group[]): boolean {
    const { el } = this.m.atoms[w.atoms[0]];
    if (w.atoms.some((a) => this.near[a].some((n) => this.m.atoms[n.to].el === "C" && !groups.some((g) => g.carbon === n.to) && this.near[n.to].some((o) => o.order > 1 && this.m.atoms[o.to].el !== "C" && !w.atoms.includes(o.to))))) return true;
    return this.m.atoms.some((a, i) => a.el === el && !w.atoms.includes(i) && !this.near[i].some((n) => this.inRing(i, n.to)) && (el !== "N" || this.near[i].some((n) => !w.atoms.includes(n.to) && this.m.atoms[n.to].el === el)));
  }

  /** The symbols before an ending, where each of its groups has the same isotopes (P-82.2.2.2). */
  private endingIsotopes(ending: ReadonlySet<number>, n: number): { heavy?: string } {
    if (!this.heavy || ![...ending].some((a) => this.heavy!.at.has(a))) return {};
    let groups: number[][] = [];
    for (const a of ending) {
      const on = groups.find((g) => g.some((x) => this.near[x].some((y) => y.to === a)));
      if (on) on.push(a);
      else groups.push([a]);
    }
    // (the atoms of an acid at the end of a chain hang on a carbon that is the chain's: "pentan(3H)oic acid", P-82.2.4)
    if (groups.length > n) {
      const held = new Map<number, number[]>();
      for (const g of groups) { const at = g.flatMap((x) => this.near[x].map((y) => y.to)).find((x) => !ending.has(x)) ?? g[0]; held.set(at, [...(held.get(at) ?? []), ...g]); }
      groups = [...held.values()];
    }
    const said = new Set(groups.map((g) => symbols(this.heavy!, g.map((atom) => ({ atom, locant: "", el: this.m.atoms[atom].el, room: this.m.atoms[atom].hs ?? 0 })), false, byLocant)));
    if (groups.length !== n || said.size !== 1) throw new NoName(say.noIsotopes);
    return { heavy: [...said][0] };
  }

  /** A row of rings in its square brackets, then its endings; a vowel given up is given up inside them (P-14.4): "[1,1'-bi(cyclohexan)]-1-ol". */
  private enclosed(ring: { word: string; before: string }, endings: readonly Ending[]): string {
    const close = ring.word.includes(`(${CYCLO}`) ? ")]" : "]";
    const inner = ring.word.slice(0, ring.word.length + 1 - close.length);
    const text = joined(inner, endings, false);
    const at = full(inner);
    const cut = text.startsWith(at) ? at : bare(inner);
    // (no hyphen between "hydro" and the bracket, as between a group and it: P-16.2.4.1)
    const before = ring.before.endsWith(`${HYDRO}-`) ? ring.before.slice(0, -1) : ring.before;
    return `${before}[${cut}${close}${text.slice(cut.length)}`;
  }

  /** A spiro name's endings: the vowel given up is the last one in its brackets, "spirobi[fluoren]-2-amine". */
  private inBrackets(ring: { word: string; before: string }, endings: readonly Ending[]): string {
    const inner = ring.word.slice(0, -1);
    const text = joined(inner, endings, false);
    const cut = text.startsWith(full(inner)) ? full(inner) : bare(inner);
    return `${ring.before}${cut}]${text.slice(cut.length)}`;
  }

  /** Whether the ring of `w` could be numbered from another side with its heteroatoms at the same places and a suffix lower: where hydrogen is added too, which goes first is not settled here (P-14.4, P-58.2). */
  private otherSide(w: Way, groups: readonly Group[]): boolean {
    const n = w.atoms.length;
    const on = groups.map((g) => w.atoms.indexOf(g.at));
    if (this.fused(w)) {
      const ways = fusedNumberings({ atoms: w.atoms.map((a) => ({ el: this.m.atoms[a].el })), bonds: this.inside(w).map((b) => ({ ...b, order: 1 })) }, true) ?? [];
      const places = (way: readonly number[]) => on.map((i) => way.indexOf(i)).sort((a, b) => a - b);
      return ways.some((way) => compare(places(way.atoms), places(w.atoms.map((_, i) => i))) < 0);
    }
    const turns = w.atoms.flatMap((_, t) => [w.atoms.map((_, i) => (i + t) % n), w.atoms.map((_, i) => (t - i + n) % n)]);
    const alike = turns.filter((to) => to.every((k, i) => this.m.atoms[w.atoms[k]].el === this.m.atoms[w.atoms[i]].el));
    const sorted = (p: number[]) => [...p].sort((a, b) => a - b);
    return alike.some((to) => compare(sorted(on.map((i) => to[i])), sorted(on)) < 0);
  }

  /** The carbon of an isocyanate or its kin, or of carbon dioxide: two double bonds to other elements, not both to N. */
  private cumulated(x: number): boolean {
    const twice = this.near[x].filter((n) => n.order === 2 && this.m.atoms[n.to].el !== "C");
    return this.m.atoms[x].el === "C" && twice.length > 1 && twice.some((n) => this.m.atoms[n.to].el !== "N");
  }

  /** Whether the ring held by `from` is joined to another ring of the same kind that is not in its row: a branched assembly (P-28.6), not built. */
  private assembled(w: Way, from: number): boolean {
    const kind = (ring: readonly number[]) => ring.map((a) => this.m.atoms[a].el).sort().join() + this.m.bonds.filter((b) => b.order === 2 && ring.includes(b.a) && ring.includes(b.b)).length;
    return w.atoms.some((a) =>
      this.near[a].some((n) => {
        if (n.to === from || w.atoms.includes(n.to)) return false;
        const ring = [n.to];
        for (const x of ring) for (const o of this.near[x]) if (!ring.includes(o.to) && this.inRing(x, o.to)) ring.push(o.to);
        return ring.length === w.atoms.length && kind(ring) === kind(w.atoms);
      }),
    );
  }

  /** Every characteristic group of the structure, principal or not. */
  private get everyGroup(): Group[] {
    return (this.every ??= groupsOf(this.m.atoms.map((a) => ({ el: a.el, hs: a.hs ?? 0, charge: a.charge })), this.m.bonds, this.m.atoms.map((_, i) => this.near[i].some((n) => this.inRing(i, n.to)))));
  }
  private every?: Group[];

  /** Whether the preferred name of these principal groups is of a kind not built: an acyl cyanide (P-66.5.1.3.1), an N with two acids (P-66.2.1), groups on the N of two amides on one atom (P-66.1.1.3.1.2), and one group on urea, whose place the text gives in some names and not in others. */
  private unsettled(groups: readonly Group[], count: number): boolean {
    const ns = groups.flatMap((g) => g.atoms.filter((x) => this.m.atoms[x].el === "N"));
    const rank = groups[0]?.rank;
    const free = (g: Group) => g.atoms.slice(1).filter((x) => this.near[x].length > 1).length <= g.atoms.length - 3;
    return (
      (rank === CLASS.nitrile && groups.some((g) => this.near[g.carbon!].some((n) => n.order === 1 && this.near[n.to].some((o) => o.order === 2 && this.m.atoms[o.to].el === "O")))) ||
      ns.some((x) => this.acyls(x).length > 1) ||
      ((rank === CLASS.carboxamide || rank === CLASS.thioAmide) && new Set(groups.map((g) => g.at)).size < groups.length && ns.some((x) => (this.m.atoms[x].hs ?? 0) < 2)) ||
      (rank === CLASS.urea && count === 1) ||
      // (carbamic acid and urea with O, S or N on their N: the text has no such name)
      ((rank === CLASS.carbonicEster || rank === CLASS.carbonicAcid || rank === CLASS.urea) && ns.some((x) => this.near[x].some((n) => this.m.atoms[n.to].el !== "C" && this.m.atoms[n.to].el !== "H"))) ||
      // (the senior of two hydrazides on one N-N is not looked for: P-66.3.3.3)
      ((rank === CLASS.hydrazide || rank === CLASS.sulfonohydrazide || rank === CLASS.sulfinohydrazide) && groups.some((g) => this.acyls(g.atoms[g.atoms.length - 1]).some((x) => rank !== CLASS.hydrazide || this.m.atoms[x].el === "C"))) ||
      // (a double bond drawn to the N with a group, where hydrogen could have it the other way: P-66.4.1.2.1.2, P-66.4.1.4.1)
      ((rank === CLASS.amidine || rank === CLASS.guanidine) && groups.some((g) => this.near[g.atoms[1]].length > 1 && g.atoms.slice(2).some((x) => (this.m.atoms[x].hs ?? 0) > (g.atoms.length > 3 ? 0 : 1)))) ||
      // (as groups of a larger compound these have words of their own that are not written: P-66.3.2.3, P-66.4.1.3.5; but not an amidine with
      // nothing on its N, nor a guanidine held by one N, "carbamimidoyl", "carbamimidoylamino", P-66.4.1.3.1, P-66.4.1.2.1.3)
      this.everyGroup.some((g) => !groups.some((h) => h.carbon === g.carbon) && !g.built && g.carbon != null && (g.rank === CLASS.hydrazide || ((g.rank === CLASS.amidine || g.rank === CLASS.guanidine) && !free(g)))) ||
      // (two guanidines on one N are a diamide of a condensed acid, "imidodicarbonimidic diamide": P-66.4.1.2.2)
      (rank === CLASS.guanidine && this.everyGroup.some((g) => g.rank === CLASS.guanidine && !groups.some((h) => h.carbon === g.carbon) && g.atoms.some((x) => ns.includes(x))))
    );
  }

  /** Whether the hydrogens of a ring are all alike, so that one group needs no place (P-14.3.4.3): each place it can be turned or turned over to. */
  private oneKind(w: Way): boolean {
    const n = w.atoms.length;
    const els = w.atoms.map((a) => this.m.atoms[a].el);
    const bonds = w.atoms.map((a, i) => this.near[a].find((b) => b.to === w.atoms[(i + 1) % n])!.order);
    const full = bonds.every((o) => o === 1) || els.every((el, i) => bondsOf(el) < 3 || bonds[i] === 2 || bonds[(i + n - 1) % n] === 2);
    const open = els.flatMap((el, i) => (bondsOf(el) > (bonds.every((o) => o === 1) ? 2 : 3) ? [i] : []));
    const turns = els.flatMap((_, t) => [els.map((_, i) => (i + t) % n), els.map((_, i) => (t - i + n) % n)]).filter((to) => els.every((el, i) => els[to[i]] === el));
    return full && open.every((i) => turns.some((to) => to[open[0]] === i));
  }

  /** The same of a fused ring with as many double bonds as it holds ("bromocoronene", P-14.3.4.3): its CH alike by their neighbours, and these by theirs, all the way round; the name is read back besides. */
  private oneKindFused(w: Way): boolean {
    const near = w.atoms.map((a) => this.near[a].flatMap((n) => (w.atoms.includes(n.to) ? [w.atoms.indexOf(n.to)] : [])));
    let kinds = w.atoms.map((a, i) => `${this.m.atoms[a].el}${near[i].length}`);
    for (let round = 0; round < w.atoms.length; round++) {
      const next = kinds.map((k, i) => `${k}(${near[i].map((j) => kinds[j]).sort().join()})`);
      const order = [...new Set(next)].sort();
      kinds = next.map((k) => String(order.indexOf(k)));
    }
    return new Set(w.atoms.flatMap((a, i) => (bondsOf(this.m.atoms[a].el) > 3 && near[i].length === 2 ? [kinds[i]] : []))).size === 1;
  }

  /** Whether the rules take another parent than `w`, of a kind that is not built: then the name is right, and not the preferred one. */
  private otherParent(w: Way, name: string): boolean {
    const el = (i: number) => this.m.atoms[i].el;
    const held = (i: number) => el(i) === "C" && this.near[i].some((n) => n.order === 2 && /^(O|S|Se|Te)$/.test(el(n.to)));
    // (a parent with =O and no suffix: the group is one to be cited as a suffix, P-41, or the class of an ester not built)
    if (!w.principal.length && w.atoms.some(held)) return true;
    // (a condensed urea is an amide of an imidopolycarbonic acid, P-66.1.6.1.4)
    const urea = (i: number) => held(i) && this.near[i].filter((n) => el(n.to) === "N").length === 2;
    if (/urea$/.test(name) && this.m.atoms.some((a, i) => a.el === "N" && !this.near[i].some((n) => this.inRing(i, n.to)) && this.near[i].filter((n) => urea(n.to)).length > 1)) return true;
    return false;
  }

  /**
   * Whether an unbranched chain of the structure has four units of heteroatoms or more: then a name by replacement is the preferred one,
   * "3,6,9,12-tetraoxatetradecanedioic acid", which is not built (P-51.4.1.1). Two of one element side by side are one unit, and so is a
   * siloxane's Si-O-Si; what is the acid's, its ester's or its amide's own (`own`) is none. Rings are in no chain.
   */
  private byReplacement(own: readonly Group[], more: readonly number[] = []): boolean {
    const el = (i: number) => this.m.atoms[i].el;
    const out = new Set([...own.filter((g) => el(g.at) === "C" && g.rank < CLASS.amine).flatMap((g) => g.atoms.filter((x) => el(x) !== "C")), ...more]);
    const chain = (i: number) => el(i) !== "H" && !out.has(i) && !this.near[i].some((n) => this.inRing(i, n.to));
    // (at a ring it may end on the atom that the ring holds: whether that one is counted no example shows, and the name is not said preferred)
    const mayEnd = (i: number) => /^(C|P|As|Sb|Bi|Si|Ge|Sn|Pb|B)$/.test(el(i)) || this.near[i].some((n) => this.near[n.to].some((o) => this.inRing(n.to, o.to)));
    // (from each atom on, the most units there can be, `last` and `second` the two atoms it was come from; the chain ends on carbon or one of
    // phosphorus' or silicon's kin, P-51.4.1.4: an OH, an =O or an NH2 at the end is no unit)
    const along = (i: number, last?: number, second?: number): number => {
      const siloxane = last != null && second != null && el(i) === "Si" && el(second) === "Si" && el(last) !== "C";
      const own = el(i) === "C" || (last != null && el(last) === el(i)) || siloxane ? 0 : 1;
      const ends = mayEnd(i) ? 0 : Number.NEGATIVE_INFINITY;
      return own + Math.max(ends, ...this.near[i].filter((n) => n.to !== last && chain(n.to)).map((n) => along(n.to, i, last)));
    };
    // (the carbon of a urea or a carbamate may end such a chain as the carbon of its amide or ester, one of its N or O in the chain: an amide is senior to urea, P-51.4.1.3)
    const fromIt = (g: Group) => this.near[g.at].some((n) => {
      if (n.order !== 1 || !out.delete(n.to)) return false;
      const units = along(g.at);
      out.add(n.to);
      return units > 3;
    });
    return this.m.atoms.some((_, i) => chain(i) && mayEnd(i) && along(i) > 3) || own.some((g) => [CLASS.urea, CLASS.carbonicAcid, CLASS.carbonicEster].some((r) => r === g.rank) && fromIt(g));
  }

  /** Where the preferred name may be of a kind not built: every bond of a ring double, two amines on one carbon, and a methanediimine with one group, whose place the text does not show (P-62.3.1.4). */
  private replaced(w: Way, groups: readonly Group[]): boolean {
    return (w.kind === "ring" && !this.fused(w) && this.unsaturated(w).length === w.atoms.length) || (groups.length > 1 && groups[0].rank === CLASS.amine && w.atoms.length === 1) || (groups[0]?.rank === CLASS.imine && this.near[groups[0].at].filter((n) => n.order === 2).length > 1 && !(this.near[groups[0].at].every((n) => this.m.atoms[n.to].el === "N") && this.near[groups[0].at].filter((n) => this.m.atoms[n.to].hs).length !== 1));
  }

  /** The row of the principal groups on a unit: one that holds the chain's own end, or one that hangs on it (P-33.2.1). */
  private suffix(w: Way, groups: readonly Group[]): { row: Row; n: number; locants: string[]; atoms: number[]; spots: { atom: number; locant: string }[] } {
    const kind = groups[0].away != null ? "ester" : "suffix";
    const held = groups.map((g) => (g.carbon != null && w.atoms.includes(g.carbon) ? g.carbon : w.atoms.includes(g.at) ? g.at : w.atoms.find((a) => this.near[a].some((n) => g.atoms.includes(n.to)))!));
    const end = groups[0].carbon != null && w.atoms.includes(groups[0].carbon);
    const thio = groups[0].rank === CLASS.thioAcid || groups[0].rank === CLASS.thioEster;
    for (const r of ROWS) {
      // (an ester's row is for its group on either element; an acid's word without a letter does not say where the hydrogen is: P-65.1.5.1)
      if (r.kind !== kind || (r.at === "end") !== end || (thio && kind === "suffix" && r.swapped)) continue;
      const other = thio && groups[0].away != null && !this.placed(r, held[0], groups[0]) ? r.swapped?.[0].structure : undefined;
      const row: Row = { ...r, ...(other ? { structure: other } : {}), ...(thio ? { word: withLetters(r.word, r.apart ? 1 : groups.length) } : {}) };
      const f = fragmentOf(row);
      // (the row's own atoms laid on the group's: an N and an ester's oxygen may hold more)
      const laid = groups.map((g, i) => this.placed(row, held[i], g));
      if (laid.some((l) => !l)) continue;
      const locants = held.map((a) => w.locants[w.atoms.indexOf(a)]);
      // (of two on one carbon the nitrogen with more groups is N and the other N', then the one whose group is cited first, P-14.4 (f), (g))
      const on = (i: number) => laid[i]!.filter((a) => this.m.atoms[a].el === "N").flatMap((a) => this.near[a].filter((n) => n.to !== held[i] && !groups[i].atoms.includes(n.to)).map((n) => this.part(n.to, a))).sort(byLetters);
      const beside = (p: number, q: number) => {
        if (held[p] !== held[q]) return 0;
        const [x, y] = [on(p), on(q)];
        return y.length - x.length || (x.map((part, i) => byLetters(part, y[i])).find((d) => d) ?? 0);
      };
      const sorted = groups.map((_, i) => i).sort((p, q) => byLocant(locants[p], locants[q]) || beside(p, q));
      // (the second N of a hydrazide or an amidine has a prime: P-66.3.3.1, P-66.4.1.4.1)
      const ns = f.atoms.flatMap((a, k) => (a.el === "N" && a.h > 0 ? [k] : []));
      if (ns.length > 1 && groups.length > 1 && new Set(locants).size < groups.length) throw new NoName(say.noClass(groups[0].name));
      const spots = sorted.flatMap((i) => ns.map((k, second) => ({ atom: laid[i]![k], locant: `N${"'".repeat(second)}${groups.length === 1 ? "" : w.atoms.length > 1 ? locants[i] : "'".repeat(sorted.indexOf(i))}` })));
      return { row, n: groups.length, locants: sorted.map((i) => locants[i]), atoms: laid.flatMap((l) => l!), spots };
    }
    throw new NoName(say.noClass(groups[0].name));
  }

  private placed(row: Row, hub: number, g: Group): number[] | null {
    const f = fragmentOf(row);
    // (each of the group's atoms once: the group is small, and its atoms differ by element, order or hydrogens)
    const at = f.atoms.map(() => -1);
    const go = (i: number): boolean => {
      if (i === at.length) return true;
      for (const x of g.atoms) {
        const a = this.m.atoms[x];
        if (x === hub || at.includes(x) || a.el !== f.atoms[i].el || (a.charge ?? 0) !== f.atoms[i].charge) continue;
        at[i] = x;
        const bonds = [...f.joins.filter((j) => j.atom === i).map((j) => ({ to: hub, order: j.order })), ...f.bonds.flatMap((b) => (b.a === i && b.b < i ? [{ to: at[b.b], order: b.order }] : b.b === i && b.a < i ? [{ to: at[b.a], order: b.order }] : []))];
        const open = f.atoms[i].h > 0 && (a.el === "N" || row.kind === "ester");
        if (bonds.every((b) => this.near[x].some((n) => n.to === b.to && n.order === b.order)) && (open || (a.hs ?? 0) === f.atoms[i].h) && go(i + 1)) return true;
        at[i] = -1;
      }
      return false;
    };
    return go(0) && g.atoms.every((x) => x === hub || at.includes(x)) ? at : null;
  }

  /** The one ester of nitric or nitrous acid there is, where no acid, ester or acid halide of carbon is before it (P-67.1.3.2, P-41): its acid's row and the group on it. */
  private nitric(rank: number | undefined): { row: Row; part: Part } | null {
    if (rank != null && rank < CLASS.carboxamide) return null;
    const found = ROWS.filter((r) => r.kind === "functional" && r.ester && r.rule === "P-67.1.3.2").flatMap((row) =>
      this.m.atoms.flatMap((a, o) => {
        const on = this.near[o].find((n) => this.m.atoms[n.to].el === "C");
        return a.el === "O" && on && this.near[o].length === 2 && this.laid(row, null, null, undefined, row.structure, undefined, o) ? [{ row, o, c: on.to }] : [];
      }),
    );
    return found.length === 1 ? { row: found[0].row, part: this.part(found[0].c, found[0].o) } : null;
  }

  /** Whether the name rests on what is not built: O and S in a row in a chain (P-68.4.2) but a peroxide or disulfide of a hydrocarbon chain and a hydroperoxy group, an amide of nitric or nitrous acid that is not the parent (`own`: the atom that is), which is senior to amines and imines (P-67.1.2.6.3), a double bond of a ring stated E or Z that has no descriptor, or a centre whose two like branches are told apart only by one being stated and the other not. */
  unranked(own?: number): boolean {
    const chalcogen = (x: number) => /^(O|S|Se|Te)$/.test(this.m.atoms[x].el) && !this.near[x].some((n) => n.order > 1);
    const pair = (x: number, y: number) => this.near[x].some((n) => n.to !== y && this.peroxyOfChain(x, n.to));
    const large = (a: number, b: number) => {
      const far = new Map([[a, 0]]);
      for (const [x, d] of far) for (const n of this.near[x]) if (!(x === a && n.to === b) && !far.has(n.to)) far.set(n.to, d + 1);
      return (far.get(b) ?? 0) > 6;
    };
    if (this.m.bonds.some((b, i) => (chalcogen(b.a) && chalcogen(b.b) && !this.inRing(b.a, b.b) && !pair(b.a, b.b) && !pair(b.b, b.a) && !this.hydroperoxy(b.a, b.b) && !this.hydroperoxy(b.b, b.a)) || (b.order === 2 && b.stereo && !this.sides.has(i) && large(b.a, b.b)))) return true;
    const oxo = (x: number) => this.near[x].some((n) => n.order === 2 && this.m.atoms[n.to].el === "O");
    const nitramide = (x: number) => this.m.atoms[x].el === "N" && !oxo(x) && this.near[x].every((n) => !this.inRing(x, n.to)) && this.near[x].some((n) => this.m.atoms[n.to].el === "N" && oxo(n.to));
    if (this.m.atoms.some((_, x) => x !== own && nitramide(x))) return true;
    // (an isocyanate or isothiocyanate on the C=O of an ester or amide is a carbonic acid's, P-65.6.3.3.7.2, and no amine's group)
    const cumulated = (x: number) => this.m.atoms[x].el === "N" && this.near[x].some((n) => n.order === 2 && this.near[n.to].filter((y) => y.order === 2).length > 1) && this.near[x].some((n) => n.order === 1 && oxo(n.to));
    if (this.m.atoms.some((_, x) => cumulated(x))) return true;
    // (an N with two of O, S, Se and Te on it is azonous acid's, before every ester and amine: P-67.1.1.1)
    const azonous = (x: number) => this.m.atoms[x].el === "N" && !this.m.atoms[x].charge && !this.ringAtom(x) && this.near[x].filter((n) => chalcogen(n.to)).length > 1;
    if (this.m.atoms.some((_, x) => azonous(x))) return true;
    // (an acyl or sulfonyl group on the O of N-O outside a ring is no ester's, P-65.6.3.4.1, and where its class stands beside the others is not said)
    const onNO = (x: number) => this.m.atoms[x].el === "O" && this.near[x].some((n) => /^[CS]$/.test(this.m.atoms[n.to].el) && oxo(n.to)) && this.near[x].some((n) => this.m.atoms[n.to].el === "N" && !this.near[n.to].some((y) => this.inRing(n.to, y.to)));
    if (this.m.atoms.some((_, x) => onNO(x))) return true;
    const { orbit } = symmetryOrbits({ atoms: this.m.atoms.map((a) => ({ ...a, tetra: undefined })), bonds: this.m.bonds.map((b) => ({ ...b, stereo: undefined })) });
    const stated = [...this.centres.keys()];
    return stated.some((c) => orbit.some((o, x) => o === orbit[c] && !this.centres.has(x))) && stated.some((c) => new Set(this.near[c].map((n) => orbit[n.to])).size < this.near[c].length);
  }

  /** A sulfonyl group on an N of a ring. With no group above the ketones beside it, whether it is such a group itself (P-64.4.1) or stays a prefix is not said by the rules: its name is not said to be the preferred one. */
  private sulfonylOnRing(): boolean {
    return this.m.atoms.some((a, x) => a.el === "S" && !this.near[x].some((n) => this.inRing(x, n.to)) && this.near[x].filter((n) => n.order === 2 && this.m.atoms[n.to].el === "O").length === 2
      && this.near[x].some((n) => this.m.atoms[n.to].el === "N" && this.near[n.to].some((o) => this.inRing(n.to, o.to))));
  }

  /** A row of like rings is named as a substituent somewhere. */
  private hung = false;
  /** Whether four rings or ring systems or more stand in a row of seven members or more, atoms between them counted: the preferred name is a phane's then (P-52.2.5.1), which is not built. */
  private phaneLike(): boolean {
    const ringed = (a: number) => this.near[a].filter((n) => this.inRing(a, n.to)).map((n) => n.to);
    const system = new Map<number, number>();
    for (const a of this.m.atoms.keys()) if (!system.has(a) && ringed(a).length) for (const row = new Set([a]), all = [...row]; all.length; ) { const x = all.pop()!; system.set(x, a); for (const y of ringed(x)) if (!row.has(y)) { row.add(y); all.push(y); } }
    const member = (a: number) => system.get(a) ?? a;
    const beside = new Map<number, Set<number>>();
    for (const b of this.m.bonds) for (const [x, y] of [[member(b.a), member(b.b)], [member(b.b), member(b.a)]]) if (x !== y) beside.set(x, (beside.get(x) ?? new Set()).add(y));
    const rings = new Set(system.values());
    return rings.size > 3 && [...rings].some((from) => {
      const walk = [{ at: from, before: -1, rings: 1, members: 1 }];
      for (const s of walk) for (const to of beside.get(s.at) ?? []) if (to !== s.before) walk.push({ at: to, before: s.at, rings: s.rings + (rings.has(to) ? 1 : 0), members: s.members + 1 });
      return walk.some((s) => rings.has(s.at) && s.rings > 3 && s.members > 6);
    });
  }

  ringAtom(a: number): boolean {
    return this.near[a].some((n) => this.inRing(a, n.to));
  }

  /** Whether an atom is next to one that a middle hangs from. */
  beside(a: number, links: readonly Link[]): boolean {
    return this.near[a].some((n) => links.some((l) => l.x === n.to));
  }

  /** The other ring systems with as many atoms of each element as these. */
  ringsLike(atoms: readonly number[]): number[][] {
    const key = (of: readonly number[]) => of.map((a) => this.m.atoms[a].el).sort().join();
    const out: number[][] = [], seen = new Set(atoms);
    for (const a of this.m.atoms.keys()) {
      if (seen.has(a) || !this.ringAtom(a)) continue;
      const system = [a];
      for (const x of system) for (const n of this.near[x]) if (!system.includes(n.to) && this.inRing(x, n.to)) system.push(n.to);
      for (const x of system) seen.add(x);
      if (key(system) === key(atoms)) out.push(system);
    }
    return out;
  }

  /** Whether a name by replacement or a phane's may be the preferred one (P-51.3.1, P-51.3.2). */
  otherKind(own: readonly Group[]): boolean {
    return this.byReplacement(own) || this.phaneLike();
  }

  name(): { name: string; sure: boolean; way?: Way; bare?: boolean } {
    const { parents, multiplied } = this.naming;
    const halides = parents[0].principal.filter((g) => g.atoms.some((x) => /^(F|Cl|Br|I)$/.test(this.m.atoms[x].el)));
    if (halides.length) {
      // (an acid's halide: the acyl group, then the halide as a word of its own, P-65.5)
      const x = halides[0].atoms.find((a) => /^(F|Cl|Br|I)$/.test(this.m.atoms[a].el))!;
      const named = halides.length === 1 && parents.every((w) => w.principal.length === 1) && !multiplied ? this.part(this.near[x][0].to, x) : null;
      const halide = TABLE.find((r) => r.kind === "class" && fragmentOf(r).atoms.length === 1 && fragmentOf(r).atoms[0].el === this.m.atoms[x].el)!;
      if (!named || !/yl$/.test(named.text)) throw new NoName(say.noClass(halides[0].name));
      return { name: `${named.text} ${halide.word}`, sure: named.sure };
    }
    // (atoms other than carbon between carbons: four in a chain may ask for a name by replacement, P-51.4.1.1; those of a ring are in no chain)
    const nitric = this.nitric(parents[0].principal[0]?.rank);
    if (nitric) return { name: `${nitric.part.text} ${full(nitric.row.word)}`, sure: nitric.part.sure && !this.byReplacement([]) };
    // (the carbon of an isocyanate is in that group's word, P-61.8, and no parent beside another)
    const mine = parents.filter((w) => !(w.atoms.length === 1 && this.cumulated(w.atoms[0])));
    // (every chain is of one carbon then, and the others are the parents there are)
    if (!mine.length) for (const [i, a] of this.m.atoms.entries()) if (a.el === "C" && !this.cumulated(i)) mine.push({ ...parents[0], atoms: [i] });
    const named = (mine.length ? mine : parents).map((w) => ({ w, n: this.unit(w, null, null) }));
    const best = this.best(named.map((n) => n.n));
    const ways = named.flatMap((n) => (n.n.text === best.text ? [n.w] : []));
    const [w] = ways;
    // (of several acids the one with the most acid groups is the parent, P-44.1.1, and it is this one where the others have fewer left between them: P-65.6.3.3.4.2)
    const acids = this.naming.acids;
    // (which of a row of like rings and another ring is the parent is not settled here: P-44.2.2.2.7)
    const inRings = this.m.atoms.some((_, a) => !w.atoms.includes(a) && this.near[a].some((n) => this.inRing(a, n.to)));
    // (of two thio acids each with its letter the text has no example)
    const lettersTwice = w.principal.length > 1 && w.principal[0].rank === CLASS.thioAcid && w.principal[0].atoms.some((x) => this.m.atoms[x].el === "O");
    // (an imidic acid of one carbon with a group on it too is one of carbonic acid's family, P-65.2.1.4, whose word this is not)
    const carbonic = w.atoms.length === 1 && this.near[w.atoms[0]].length > 2 && w.principal.some((g) => g.rank === CLASS.imidicAcid || g.rank === CLASS.imidicEster);
    // (where the ending has a number the N has it raised in the one name of the text, N2-hydroxy-1H-pyrrole-2-carboximidic acid, P-65.1.3.3.1)
    const raised = /\d[a-z']*-[a-z ]+$/.test(best.text) && w.principal.some((g) => (g.rank === CLASS.imidicAcid || g.rank === CLASS.imidicEster) && g.carbon != null && !w.atoms.includes(g.carbon) && g.atoms.some((x) => this.m.atoms[x].el === "N" && this.near[x].length > 1));
    const sure = best.sure && !carbonic && !raised && !((w.rings && inRings) || (this.hung && w.kind === "ring")) && !multiplied && !this.naming.parentOpen && !this.byReplacement(w.principal) && !this.otherParent(w, best.text) && !this.phaneLike() && !(acids > 1 && w.principal.length < acids && acids >= 2 * w.principal.length) && !lettersTwice && !(this.sulfonylOnRing() && (w.principal[0]?.rank ?? CLASS.ketone) >= CLASS.ketone);
    if (!w.principal.some((g) => g.away != null)) return { name: best.text, sure, way: w, bare: !best.count };
    // (an ester's groups are words of their own before the acid's, in alphanumerical order: P-65.6.3.3)
    const itemsOf = (way: Way) => way.principal.flatMap((g): Item[] => {
      if (g.away == null) return [];
      const held = g.carbon != null && way.atoms.includes(g.carbon) ? g.carbon : way.atoms.find((a) => a === g.at)!;
      // (carbonic acid has two of them)
      const two = g.rank === CLASS.carbonicEster || g.rank === CLASS.carbonicAcid;
      const links = g.atoms.filter((x) => x !== g.carbon && this.m.atoms[x].el !== "N" && this.near[x].some((n) => (two ? !g.atoms.includes(n.to) : n.to === g.away)));
      // (S in place of one O: a letter says which of the two the group is on, P-65.6.3.3.7.1, P-65.6.3.3.7.2.1)
      const lettered = (g.rank === CLASS.thioEster || two) && new Set(g.atoms.flatMap((x) => (/^[CN]$/.test(this.m.atoms[x].el) ? [] : [this.m.atoms[x].el]))).size > 1;
      const place = way.locants[way.atoms.indexOf(held)];
      // (of several such acids the letter and the place, "S1")
      return links.map((link) => ({ locant: lettered ? this.m.atoms[link].el + (way.principal.length > 1 ? place : "") : place, part: this.part(this.near[link].find((n) => !g.atoms.includes(n.to))!.to, link), lettered }));
    });
    // (an acid numbered alike from either end: the low locant goes to the group cited first, as with prefixes, P-14.4 (g); of two acids alike, the
    // one whose group is the earlier in alphanumerical order, as of two parents, P-45.5)
    const cited = (way: readonly Item[]) => way.slice().sort((p, q) => byLetters(p.part, q.part) || byLocant(p.locant, q.locant));
    const each = ways.map(itemsOf).map(cited);
    const items = each.reduce((p, q) => {
      const by = [(i: number) => byLocant(q[i].locant, p[i].locant), (i: number) => byLetters(q[i].part, p[i].part)];
      return (by.map((f) => p.map((_, i) => (q[i] ? f(i) : 0)).find((d) => d)).find((d) => d) ?? 0) < 0 ? q : p;
    });
    const unlike = each.some((way) => way.some((x, i) => x.part.text !== items[i]?.part.text));
    const esters = w.principal.filter((g) => g.away != null);
    // (two places that are alike in the acid need not be told apart: "ethyl methyl benzene-1,3-dicarboxylate", P-15.2.1.2)
    const lettered = items.some((i) => i.lettered);
    const alike = esters.length === 2 && items.length === 2 && items[0].part.text !== items[1].part.text && this.alikeIn(w, esters);
    // (the two groups of one carbonic acid are on its own O, and no number is theirs: P-65.6.3.3.7.2.1)
    const placed = (best.count > 0 || w.kind === "ring" || /\d/.test(best.text)) && alike !== true && !(w.principal.length === 1 && items.length > 1);
    // (one hydrogen of carbonic acid left is a word of its own, P-65.6.3.3.5; not said to be preferred)
    const kept = esters.some((g) => g.rank === CLASS.carbonicAcid && g.atoms.some((x) => /^[OS]$/.test(this.m.atoms[x].el) && !!this.m.atoms[x].hs));
    // (two acids with S for one O: the letters alone say where each group is, unless the groups and their places both differ)
    const unlikeS = lettered && esters.length > 1 && items.some((i) => i.part.text !== items[0].part.text);
    const said = lettered && esters.length > 1 && !(unlikeS && alike !== true) ? items.map((i) => ({ ...i, locant: i.locant.charAt(0) })) : items;
    return { name: `${apart(said, lettered ? "always" : placed)} ${kept ? `${KEPT_HYDROGEN} ` : ""}${best.text}`, sure: sure && !unlike && alike !== "open" && !kept && !unlikeS && items.every((i) => i.part.sure), way: w, bare: !best.count };
  }

  /** Whether two esters of an acid stand in places that are alike: the acid with one of them marked is the acid with the other marked. With centres in the acid that is not settled here. */
  private alikeIn(w: Way, [p, q]: Way["principal"]): boolean | "open" {
    const reached = new Set(w.atoms);
    for (const a of reached) for (const n of this.near[a]) if (n.to !== p.away && n.to !== q.away) reached.add(n.to);
    const kept = [...reached];
    const marked = (on: number, other: number) => {
      const all = [...kept, on];
      const atoms = all.map((a): IdentityInput["atoms"][number] => (a === on ? { el: "F", charge: 0, hs: 0 } : { el: this.m.atoms[a].el, charge: this.m.atoms[a].charge, hs: (this.m.atoms[a].hs ?? 0) + this.near[a].filter((n) => !all.includes(n.to)).length }));
      const bonds = this.m.bonds.filter((b) => all.includes(b.a) && all.includes(b.b) && !(b.a === other || b.b === other)).map((b) => ({ a: all.indexOf(b.a), b: all.indexOf(b.b), order: b.order }));
      return identity({ atoms, bonds }).text;
    };
    return marked(p.away!, q.away!) === marked(q.away!, p.away!) && (!kept.some((a) => this.centres.has(a)) || "open");
  }

  /** The first principal group of the parent. */
  get principal(): Way["principal"][number] | undefined {
    return this.naming.parents[0].principal[0];
  }

  /** The semisystematic name on a steroid's parent (./writeStereoparents): its groups, endings and hands, and an ester's words before or after it. */
  /** Its name on a parent of a class laid one way, and the numbers by which that way is held against another. */
  onSteroid(s: Steroid): { name: string; by: number[][][] } {
    const on = new Set(s.atoms);
    const inRings = this.m.atoms.map((_, a) => this.near[a].some((n) => this.inRing(a, n.to)));
    const all = groupsOf(this.m.atoms.map((a) => ({ el: a.el, hs: a.hs ?? 0, charge: a.charge })), this.m.bonds, inRings).filter((g) => !g.atoms.every((a) => on.has(a)));
    const held = all.filter((g) => on.has(g.carbon ?? g.at) || on.has(g.at));
    const senior = (gs: readonly Group[]) => Math.min(Infinity, ...gs.map((g) => g.rank));
    // (an acid's ester of the steroid's own hydroxy group: the steroid is the word before the acid's, 3S-4.3; in a lactone it is a group)
    const every = s.tail === "olide" ? [] : all.filter((g) => g.away != null && on.has(g.away) && !held.includes(g) && g.rank < senior(held));
    const link = (g: Group) => g.atoms.find((x) => this.near[x].some((n) => n.to === g.away))!;
    const acids = every.map((g) => this.acidOf(link(g), g.away!));
    const esters = ofSeniorAcid(this.m, inRings, every, acids);
    if (!esters) throw new NoName(say.severalAcids);
    const rank = senior(held);
    const principal = esters.length || s.tail === "olide" ? [] : held.filter((g) => g.rank === rank);
    const rest = all.filter((g) => !held.includes(g) && !esters.includes(g));
    if (esters.length ? senior(rest) < senior(esters) : s.tail === "olide" ? senior(all) < CLASS.carboxylicEster : senior(rest) < rank) throw new NoName(say.offSteroid);

    const inside = new Set(s.atoms);
    const linked = esters.map(link);
    const first = (g: Group) => this.near[g.at].find((n) => g.atoms.includes(n.to) && !on.has(n.to))?.to;
    const places = s.atoms.map((a, i) => {
      const g = principal.find((p) => (p.carbon ?? p.at) === a || p.at === a);
      const to = g && first(g);
      return to != null ? s.place(a, to) : s.locants[i];
    });
    const way: Way = { kind: "chain", atoms: s.atoms, locants: places, principal };
    const suffix = principal.length ? this.suffix(way, principal) : null;
    for (const a of [...(suffix?.atoms ?? []), ...linked]) inside.add(a);
    // (an oxygen between two places of a terpene or an alkaloid, or two and the CH2 between them)
    const alone = (a: number, el: string) => !on.has(a) && this.m.atoms[a].el === el && this.near[a].length === 2;
    const bridges = !s.natural ? [] : this.m.atoms.flatMap((_, x): { at: number; word: string; ends: [number, number][] }[] => {
      const out = this.near[x].map((n) => n.to);
      if (alone(x, "O") && out.every((a) => on.has(a))) return [{ at: x, word: EPOXY, ends: [[out[0], x], [out[1], x]] }];
      if (!alone(x, "C") || !out.every((o) => alone(o, "O"))) return [];
      const ends = out.map((o): [number, number] => [this.near[o].find((n) => n.to !== x)!.to, o]);
      return ends.every(([a]) => on.has(a)) && ends[0][0] !== ends[1][0] ? [{ at: x, word: METHYLENEDIOXY, ends: [ends[0], ends[1]] }] : [];
    });
    for (const b of bridges) for (const x of [b.at, ...b.ends.map(([, o]) => o)]) inside.add(x);
    const spots = [...s.atoms.map((atom) => ({ atom, locant: null as string | null })), ...(suffix?.spots ?? [])];
    const items = spots.flatMap(({ atom, locant }) => this.near[atom].filter((n) => !inside.has(n.to)).map((n): Item => ({ locant: locant ?? s.place(atom, n.to), part: this.part(n.to, atom) })));
    for (const b of bridges) items.push({ locant: b.ends.map(([a, o]) => s.place(a, o)).sort(byLocant).join(), part: { text: b.word, plain: true, grouped: false, sure: true } });

    const number = (a: number) => s.locants[s.atoms.indexOf(a)];
    const endings: Ending[] = [];
    for (const order of s.dehydro ? [] : [2, 3]) {
      const at = this.m.bonds.filter((b) => b.order === order && on.has(b.a) && on.has(b.b) && number(b.a) && number(b.b)).map((b) => {
        const [low, high] = [number(b.a), number(b.b)].sort(byLocant);
        return Number(high) === Number(low) + 1 ? low : `${low}(${high})`;
      }).sort(byLocant);
      if (at.length) endings.push({ word: word("unsaturated", order), n: at.length, locants: at });
    }
    const hydro = endings.flatMap((e) => e.locants ?? []);
    if (!endings.length && !(s.dehydro && s.tail)) endings.push({ word: s.tail === "" ? bare(word("saturated")) : word("saturated"), n: 1, locants: null });
    // (strychnidin-10-one, aporphine-10,11-diol)
    if (s.tail && !(s.dehydro && suffix?.n === 1 && /^[aeio]/.test(suffix.row.word))) endings.push({ word: s.tail, n: 1, locants: null });
    if (suffix) endings.push({ word: suffix.row.word, n: suffix.n, locants: suffix.locants });
    if (esters.length) endings.push({ word: word("valence", 1), n: esters.length, locants: esters.map((g, i) => s.place(g.away!, linked[i])).sort(byLocant) });

    const marks = [
      ...s.spoken.flatMap((a) => (this.centres.get(a) ? [{ locant: number(a), l: this.centres.get(a)! }] : [])),
      ...this.m.bonds.flatMap((b, i) => {
        const l = this.sides.get(i);
        const locant = [b.a, b.b].filter((a) => on.has(a)).map(number).sort(byLocant)[0];
        return l && locant ? [{ locant, l }] : [];
      }),
    ].sort((p, q) => byLocant(p.locant, q.locant));
    const { text, order } = cited(items, () => true);
    const core = s.before + joined(s.word, endings, true);
    const name = (marks.length ? `(${marks.map((k) => k.locant + k.l).join(",")})-` : "") + text + (text && /^(?:\d|a?s-)/.test(core) ? "-" : "") + core;
    // (P-31.1.4.2, P-31.1.4.3: most principal groups and these low; double bonds said before or after the word; all groups together; then in the order they are cited, P-14.4 (g))
    const ending = [...(esters.length ? esters.map((g, i) => s.place(g.away!, linked[i])).sort(byLocant) : suffix?.locants ?? [])];
    const by = [[[-Math.max(principal.length, esters.length)]], ranks(ending), [[hydro.filter((l) => l.includes("(")).length], ...ranks([...hydro, ...(s.more ?? [])]).sort(compare)], ranks(items.map((i) => i.locant!)).sort(compare), ranks(order)];
    if (esters.length) {
      const acid = acids[every.indexOf(esters[0])];
      const grouped = !/^[a-z]+$/.test(acid);
      return { name: `${name} ${times(esters.length, grouped)}${esters.length > 1 && grouped ? bracketed(acid) : acid}`, by };
    }
    const away = principal.filter((g) => g.away != null).map((g): Item => ({ locant: number(g.carbon ?? g.at) || number(g.at), part: this.part(g.away!, g.atoms.find((x) => this.near[x].some((n) => n.to === g.away))!) }));
    return { name: away.length ? `${apart(away, true)} ${name}` : name, by };
  }

  /** The word of the acid whose oxygen `o` is on `away`: its methyl ester's name, without the methyl. */
  private acidOf(o: number, away: number): string {
    const kept = [o];
    for (const x of kept) for (const n of this.near[x]) if (!(x === o && n.to === away) && !kept.includes(n.to)) kept.push(n.to);
    if (kept.includes(away)) throw new NoName(say.offSteroid);
    const to = (x: number) => (x < 0 ? x : x === away ? kept.length : kept.indexOf(x));
    const made = drafted({
      atoms: [...kept.map((x) => { const a = this.m.atoms[x]; return a.tetra ? { ...a, tetra: { ...a.tetra, neighbours: a.tetra.neighbours.map(to) } } : a; }), { el: "C", hs: 3 }],
      bonds: [...this.m.bonds.filter((b) => kept.includes(b.a) && kept.includes(b.b)).map((b) => ({ ...b, a: to(b.a), b: to(b.b), ...(b.stereo ? { stereo: { ...b.stereo, refs: [to(b.stereo.refs[0]), to(b.stereo.refs[1])] as [number, number] } } : {}) })), { a: 0, b: kept.length, order: 1 }],
    });
    if ("none" in made || !made.name.startsWith(METHYL_GROUP)) throw new NoName(say.offSteroid);
    return made.name.slice(METHYL_GROUP.length);
  }

  /** The name on a parent of ./writeAcids: its groups, and an ester's words before them. */
  onAtoms(p: AtomParent): { name: string; sure: boolean } {
    const first = this.principal;
    if (first && first.rank <= p.after) throw new NoName(p.hydride ? say.noGroupOn("S") : say.noClass("oxoacid"));
    // (the acid and its esters' atoms are no units of a chain, P-51.4.1.1)
    const acid = new Set(p.on.map(({ atom }) => atom));
    for (const x of acid) for (const n of this.near[x]) if (this.m.atoms[n.to].el !== "C") acid.add(n.to);
    const rowed = this.byReplacement([], [...acid]);
    // (the nitrogens of an amide take N, N' and N'' in every way, as the two ends of a row take its numbers)
    const turns = p.letters ? inEveryOrder(p.on.slice(1)).map((rest) => [p.on[0], ...rest]) : p.on.length > 1 ? [p.on, [...p.on].reverse()] : [p.on];
    const ways = turns.map((on) => {
      const items = on.flatMap(({ atom, groups }, k): Item[] => groups.map((g) => ({ locant: p.letters ? this.m.atoms[atom].el + "'".repeat(Math.max(0, k - 1)) : String(2 * k + 1), part: this.part(g, atom) })));
      const told = (p.letters || (p.room > 0 && items.length > 1)) && !(items.length === p.room && items.every((i) => i.part.text === items[0].part.text));
      return { items, ...cited(items, () => told) };
    });
    // (a letter by its primes: how many stand on phosphorus is the same in every way)
    const rank = (locant: string) => (p.letters ? locant.length : Number(locant));
    const set = (w: (typeof ways)[number]) => w.items.map((i) => rank(i.locant)).sort((a, b) => a - b);
    const { items, text } = ways.sort((a, b) => compare(set(a), set(b)) || compare(a.order.map(rank), b.order.map(rank)))[0];
    const row = p.row ?? 0;
    // (a row is numbered from the end that gives the lower places, and then the group named first the lowest)
    const [esters] = (row ? [0, 1] : [0]).map((end) => p.esters.map(({ o, r, at = 0 }): Item => ({ locant: p.onOxygen ? this.m.atoms[o].el : row ? `O${2 * (end ? row - 1 - at : at) + 1}` : "", part: this.part(r, o) })))
      .map((its) => ({ its, set: its.map((i) => Number(i.locant.slice(1))).sort((a, b) => a - b), order: [...its].sort((a, b) => byLetters(a.part, b.part) || byLocant(a.locant, b.locant)).map((i) => Number(i.locant.slice(1))) }))
      .sort((a, b) => (row ? compare(a.set, b.set) || compare(a.order, b.order) : 0)).map((w) => w.its);
    const placed = p.onOxygen || (row > 0 && !(p.kept === 0 && esters.every((e) => e.part.text === esters[0].part.text)));
    const symbol = this.onHub(p, acid, esters.map((_, i) => p.esters[i].o));
    const own = text + (text && /^\W/.test(p.word) ? "-" : "") + symbol + p.word;
    // (the letter of phosphorus: before the oxide's name, P-93.2.3, and before the whole of an acid's own words, which are in brackets, P-93.2.4)
    const hydride = p.hydride || p.word === PHOSPHANE_OXIDE;
    const letter = row || !(p.hydride || this.m.atoms[p.on[0].atom].el === "P") ? undefined : this.centres.get(p.on[0].atom);
    const said = !letter ? own : `(${letter})-${hydride ? own : bracketed(own)}`;
    // (the rules show it of an ester whose acid has groups of carbon alone)
    // (and no example has a sulfur with =N- and a letter)
    const shown = !letter || p.word === PHOSPHANE_OXIDE || (esters.length > 0 && items.length > 0 && !p.letters && !p.onOxygen);
    return { name: (esters.length ? `${apart(esters, placed ? "always" : false)} ` : "") + (p.kept ? `${times(p.kept, false)}${KEPT_HYDROGEN} ` : "") + said, sure: !this.heavy && !p.unsure && !rowed && shown && [...items, ...esters].every((i) => i.part.sure) };
  }

  /** The symbols of the isotopes on the atom that the whole is built on and on the O of its acid, before its word: "methyl(2H2)phosphonic acid", and by its letter one of several, "(O-2H)" (P-82.2.1, P-82.6.2). */
  private onHub(p: AtomParent, acid: ReadonlySet<number>, esters: readonly number[]): string {
    const at = this.heavy?.at, marked = at ? [...acid].filter((a) => at.has(a)) : [];
    if (!marked.length) return "";
    const named = new Set([...esters, ...p.on.flatMap(({ groups }) => groups)]);
    if (p.on.length > 1 || p.kept || marked.some((a) => named.has(a))) throw new NoName(say.noIsotopes);
    const spots = [...acid].filter((a) => !named.has(a)).map((atom): Spot => ({ atom, locant: this.m.atoms[atom].el, el: this.m.atoms[atom].el, room: ownHydrogen(this.m.atoms[atom]) }));
    return symbols(this.heavy!, spots, placesNeeded(this.heavy!, spots), byLocant);
  }
}

const inEveryOrder = <T>(all: readonly T[]): T[][] => (all.length < 2 ? [[...all]] : all.flatMap((x, i) => inEveryOrder(all.filter((_, k) => k !== i)).map((rest) => [x, ...rest])));

/** An oxygen between two places of a parent (P-101.5.2), from the words of ./table/stereoparents. */
const EPOXY = Object.keys(BRIDGES)[0];
const METHYLENEDIOXY = Object.keys(BRIDGES).find((w) => BRIDGES[w] === "*OCO*")!;
/** How many rings there are. */
const rings = (m: IdentityInput) => m.bonds.length - m.atoms.length + 1;
/** Whether an N-oxide outside a ring is said as a prefix: as the parent the oxide is senior to every suffix, and as a prefix it is "oxo-lambda5-azanyl" (P-62.5), and neither is built. */
const oxideBeside = (m: IdentityInput, name: string) => /oxido/.test(name) && m.atoms.some((a, i) => {
  if (a.el !== "N" || a.charge !== 1) return false;
  const on = m.bonds.flatMap((b) => (b.a === i ? [{ to: b.b, order: b.order }] : b.b === i ? [{ to: b.a, order: b.order }] : []));
  return on.some((n) => n.order === 1 && m.atoms[n.to].el === "O" && m.atoms[n.to].charge === -1) && !on.some((n) => n.order === 2 && m.atoms[n.to].el === "O");
});

/** Whether it is a sugar of four carbons or more, its alcohol or its acids, a phospholipid, a peptide, in a chain or a ring, or has the skeleton of a steroid or terpene: the chapter on natural products gives them names of their own and says none preferred (P-100, P-102.1.2, P-103.3). */
function natural(m: IdentityInput): boolean {
  const near = m.atoms.map((_, i) => m.bonds.flatMap((b) => (b.a === i ? [{ to: b.b, order: b.order }] : b.b === i ? [{ to: b.a, order: b.order }] : [])));
  const el = (i: number) => m.atoms[i].el;
  const acyl = (i: number) => el(i) === "C" && near[i].some((n) => n.order === 2 && el(n.to) === "O");
  // (a carbon with one oxygen or nitrogen by a single bond: what each carbon of a sugar has)
  const held = (i: number) => el(i) === "C" && near[i].every((n) => n.order === 1) && near[i].some((n) => /^[ON]$/.test(el(n.to)));
  const carbons = (i: number) => near[i].filter((n) => el(n.to) === "C");
  // (whether an atom is in a ring of carbon atoms)
  const ringed = (x: number) => carbons(x).some((n) => {
    const seen = new Set([n.to]);
    for (const y of seen) for (const o of carbons(y)) if (o.to !== x) seen.add(o.to);
    return carbons(x).some((o) => o !== n && seen.has(o.to));
  });
  const sugar = (i: number) => {
    // (its carbonyl, free or closed to a ring by an oxygen of its own, and the carbons after it)
    const closed = held(i) && near[i].filter((n) => /^[ON]$/.test(el(n.to))).length === 2 && near[i].some((n) => el(n.to) === "O" && near[n.to].filter((o) => el(o.to) === "C").length === 2);
    const open = acyl(i) && near[i].every((n) => el(n.to) === "C" || n.order === 2);
    if (!closed && !open) return false;
    const row = new Set([i]);
    // (in a ring a carbon without one may stand between: a deoxy sugar)
    for (const x of row) for (const n of near[x]) for (const y of closed && el(n.to) === "C" ? [n.to, ...near[n.to].map((o) => o.to)] : [n.to]) if (held(y) && near[y].filter((o) => el(o.to) === "C").length < 3) row.add(y);
    return row.size > 3;
  };
  // (a sugar's alcohol, acid or acid of a ketose, with or without a branch: a chain of four carbons or more from end to end, an O on each, one N or one CH2 in place of one at the most, or a carbon with a sulfo group or a halogen for its O, and one end bare, P-102.5.3, P-102.5.6)
  const chainOfSugar = (start: number) => {
    const onward = (row: number[]): boolean => {
      const x = row[row.length - 1];
      if (!near[x].every((n) => (el(n.to) === "C" && n.order === 1) || /^(?:[ONSFI]|Cl|Br)$/.test(el(n.to)))) return false;
      if (carbons(x).length > 2 && ringed(x)) return false;
      if (row.slice(1).filter((y) => !near[y].some((n) => /^[ON]$/.test(el(n.to)))).length > 1 || row.filter((y) => near[y].some((n) => el(n.to) === "N") && !acyl(y)).length > 1) return false;
      if (row.length > 1 && carbons(x).length === 1) return row.length > 3 && row.filter((y) => held(y) || (acyl(y) && carbons(y).length > 1)).length > (acyl(start) || acyl(x) ? 2 : 3);
      return carbons(x).some((n) => !row.includes(n.to) && onward([...row, n.to]));
    };
    return el(start) === "C" && carbons(start).length === 1 && onward([start]);
  };
  // (a chain with OH, N and OH on its first three carbons and nine or more after them: a sphinganine, P-107.4.3.1)
  const sphingoid = (i: number) => {
    const sides = near[i].filter((n) => el(n.to) === "C").map((n) => n.to);
    if (!held(i) || !near[i].some((n) => el(n.to) === "N") || sides.length !== 2 || !sides.every((x) => near[x].some((n) => el(n.to) === "O") && held(x))) return false;
    const seen = new Set([i]);
    for (const x of seen) for (const n of near[x]) if (el(n.to) === "C") seen.add(n.to);
    return sides.some((x) => near[x].filter((n) => el(n.to) === "C").length === 1) && seen.size > 11;
  };
  // (a glycerol with a phosphate on one oxygen and a group of carbon on another: a phospholipid, P-107.3)
  const phospholipid = (i: number) => {
    const ends = near[i].filter((n) => el(n.to) === "C").map((n) => n.to);
    if (ends.length !== 2 || ![i, ...ends].every(held) || ends.some((x) => near[x].filter((n) => el(n.to) === "C").length !== 1)) return false;
    const over = [i, ...ends].flatMap((x) => near[x].filter((n) => el(n.to) === "O").flatMap((n) => near[n.to].filter((o) => o.to !== x).map((o) => el(o.to))));
    return over.includes("P") && over.includes("C");
  };
  const residue = (n: number, from: number) => near[n].some((a) => a.to !== from && el(a.to) === "C" && near[a.to].some((c) => acyl(c.to) && near[c.to].some((x) => x.order === 1 && /^[ON]$/.test(el(x.to)))));
  // (a methyl on a carbon that three rings' bonds meet in: the skeleton of a steroid or a terpene, P-101.2)
  const angular = (i: number) => {
    const on = near[i].map((n) => n.to).filter((x) => near[x].length > 1);
    if (el(i) !== "C" || on.length !== 3 || !near[i].some((n) => near[n.to].length === 1 && el(n.to) === "C")) return false;
    const seen = new Set([on[0]]);
    for (const x of seen) for (const n of near[x]) if (n.to !== i) seen.add(n.to);
    return on.every((x) => seen.has(x));
  };
  // (a ring of amino and hydroxy acids joined end to end, an amino acid among them: its name is under study yet, P-103.3.6)
  const cyclic = (start: number) => {
    const onward = (x: number) => near[x].flatMap((a) => (el(a.to) === "C" && !acyl(a.to) ? near[a.to] : [])).filter((c) => acyl(c.to)).flatMap((c) => near[c.to].filter((n) => n.order === 1 && /^[ON]$/.test(el(n.to)))).map((n) => n.to);
    const seen = new Set<number>();
    for (let next = onward(start); next.length; next = next.flatMap(onward)) {
      if (next.includes(start)) return true;
      next = next.filter((x) => !seen.has(x));
      for (const x of next) seen.add(x);
    }
    return false;
  };
  // (the nitrogen of an amino acid's carbon: not a pyridine's, whose bond may be drawn single as well as double)
  let either: ReadonlySet<string> | undefined;
  const amino = (c: number) => near[c].some((n) => n.order === 1 && el(n.to) === "N" && !(either ??= eitherWay(m.atoms.length, m.bonds)).has([c, n.to].sort((p, q) => p - q).join()));
  return m.atoms.some((a, i) => (a.el === "N" && cyclic(i)) || (rings(m) > 2 && angular(i)) || sugar(i) || chainOfSugar(i) || sphingoid(i) || phospholipid(i) || (acyl(i) && near[i].some((n) => el(n.to) === "N" && residue(n.to, i)) && near[i].some((a) => el(a.to) === "C" && amino(a.to))));
}

/** The bonds of an atom whose charge is said at the end of the name and left off while the rest is written. */
const ONE_MORE: Readonly<Record<string, number>> = { N: 4, P: 4, As: 4, O: 3, S: 3, Se: 3 };
const HALOGENS = Object.values(HALIDES);
/** A silane or a germane with halogens and no carbon, or disiloxane with halogens or none, "trichlorosilane" (P-61.3.1), "chlorodisiloxane" (P-14.3.4.3): its atoms of silicon or of germanium in a row, or two of silicon with O between, without a charge. */
const haloHydride = (m: IdentityInput): boolean => {
  const own = m.atoms.filter((a) => !HALOGENS.includes(a.el));
  const between = m.atoms.findIndex((a) => a.el === "O");
  const siloxane = own.length === 3 && own.filter((a) => a.el === "Si").length === 2 && between >= 0 && m.bonds.filter((b) => [b.a, b.b].includes(between) && m.atoms[b.a === between ? b.b : b.a].el === "Si").length === 2;
  return own.length > 0 && (siloxane || (own.length < m.atoms.length && /^(?:Si|Ge)$/.test(own[0].el) && own.every((a) => a.el === own[0].el))) && m.bonds.length === m.atoms.length - 1 && m.bonds.every((b) => b.order === 1) && m.atoms.every((a) => !a.charge);
};

/** What a name cannot say here, told before any is sought. */
function unsaid(m: IdentityInput, fourOnN: Charges = false): string | null {
  if (!m.atoms.length) return say.noStructure;
  const seen = new Set([0]);
  for (const x of seen) for (const b of m.bonds) if (b.a === x || b.b === x) seen.add(b.a === x ? b.b : b.a);
  if (seen.size < m.atoms.length) return say.noSeveral;
  if (m.atoms.some((a) => a.isotope)) return say.noIsotopes;
  if (m.unstated) return say.noRepeats;
  if (m.atoms.some((a) => !/^[A-Z][a-z]?$/.test(a.el) || a.el === "R")) return say.noOpen;
  // (a charge and its opposite side by side are one neutral group: nitro)
  // (two O- on one N+ leave one over: a nitronate, which is no neutral group either)
  if (fourOnN !== "cations" && (m.atoms.reduce((n, a) => n + (a.charge ?? 0), 0) || m.atoms.some((a, i) => a.charge && !m.bonds.some((b) => (b.a === i || b.b === i) && m.atoms[b.a === i ? b.b : b.a].charge === -a.charge!)))) return say.noIons;
  if (!m.atoms.some((a) => a.el === "C") && !haloHydride(m)) {
    // (the atom that the compound is built on, not a halogen or an O on it)
    const hub = m.atoms.find((a) => a.el !== "O" && !HALOGENS.includes(a.el)) ?? m.atoms.find((a) => !HALOGENS.includes(a.el)) ?? m.atoms[0];
    return say.noParent(hub.el);
  }
  const bonds = m.atoms.map((a) => a.hs ?? 0);
  for (const b of m.bonds) for (const x of [b.a, b.b]) bonds[x] += b.order;
  const wide = (i: number) => /^(S|Se|Te)$/.test(m.atoms[i].el) && !m.atoms[i].charge && bonds[i] === 4;
  if (m.atoms.some((a, i) => a.radical || !wide(i) && !(fourOnN && ONE_MORE[a.el] === bonds[i]) && valencesAt(a.el, a.charge ?? 0).length && !valencesAt(a.el, a.charge ?? 0).includes(bonds[i]))) return say.noRadicals;
  return m.axes?.length || m.cumulated?.length || m.arrangements?.length || m.shaped?.length ? say.noConfiguration : null;
}

/** The name as it is put together, before it is read back: `written` is what there is to give. Where a row of like rings has none, each ring has its own. */
export function drafted(input: IdentityInput, fourOnN: Charges = false, seen?: Likeness, whole?: Whole, cage = false): { name: string; sure: boolean; way?: Way; bare?: boolean } | { none: string } {
  const small = fourOnN || seen || whole || cage ? null : smallNames(input);
  if (small?.name) return { name: small.name, sure: !!small.preferred };
  const made = draftedByRule(input, fourOnN, seen, whole, cage);
  // (heavy water: there is a name, and no way to say the isotopes in it)
  const light = "none" in made && !fourOnN && !seen ? withoutIsotopes(hydrogensFolded(input)) : null;
  return light && smallNames(light.plain)?.name ? { none: say.noIsotopes } : made;
}

const drawingsFound = new WeakMap<IdentityInput, ReturnType<typeof drawingsOf>>();
/** The drawings of a structure's ions, found once: its name by rows asks for them and the usual one again. */
function drawingsIn(input: IdentityInput): ReturnType<typeof drawingsOf> {
  const known = drawingsFound.get(input) ?? drawingsOf(doublesDrawn(hydrogensFolded(input)));
  drawingsFound.set(input, known);
  return known;
}
/** The same by rule alone, where the compound has a name of its own too. */
function draftedByRule(input: IdentityInput, fourOnN: Charges = false, seen?: Likeness, whole?: Whole, cage = false): { name: string; sure: boolean; way?: Way; bare?: boolean } | { none: string } {
  const alone = !fourOnN && !seen && !whole && !cage && input.atoms.some((a) => a.charge === 1);
  const drawings = alone ? drawingsIn(input) : { named: [], others: [] };
  const ways = drawings.named;
  const ofAll = (all: readonly IdentityInput[]) => ofDrawings(all.slice(0, all.length > MOST_DRAWINGS ? 1 : all.length).map((w) => draftedAsDrawn(w)));
  // (one charge outside rings is settled where the ion is named, writeSalts.ts)
  const made = ways.length ? ofAll(ways) : draftedAsDrawn(input, fourOnN, seen, whole, cage);
  // (an ion that has no name from the drawings it is to be named from has one from the others)
  if ("none" in made && drawings.others.length) { const next = ofAll(drawings.others); return "none" in next ? made : { ...next, sure: false }; }
  if ("none" in made || !made.sure || !alone) return made;
  return ways.length > MOST_DRAWINGS || chargeElsewhereToo(ways) || pickedHere(ways[0], drawings.others) ? { ...made, sure: false } : made;
}

/** How many drawings of one ion are named. */
const MOST_DRAWINGS = 8;
/** The places of a name outside its brackets in the order in which they are to be low (P-14.4): indicated hydrogen, the cation, "hydro", all together, then as they are cited; behind them those of free valences and of all. */
function outerPlaces(name: string): number[][] {
  let depth = 0;
  const outer = [...name].map((c) => { if (/[([{]/.test(c)) depth++; const at = depth; if (/[)\]}]/.test(c)) depth--; return at ? "" : c; }).join("");
  const numbers = (w: string) => (w.match(/\d+/g) ?? []).map(Number);
  const before = (ending: string, w = outer) => [...w.matchAll(new RegExp(`((?:\\d+[a-z]?'*,)*\\d+[a-z]?'*)-?${ending}`, "g"))].flatMap((x) => numbers(x[1]));
  const all = numbers(outer);
  return [before("H-"), before("(?:di|bis\\()?(?:yl)?ium"), before("(?:di|tetra|hexa|octa|deca)hydro"), [...all].sort((a, b) => a - b), all, before("yl(?![a-z])", name), numbers(name)];
}
/**
 * Of the names that the drawings of one ion have, the one with the lowest places (P-14.4). Where the drawings have parents of several kinds, one with the ending of an imine or amidine
 * comes before a ring (P-73.7 (d)), then the shortest name, as that with like parents multiplied is; which of them is the preferred one is not said.
 */
function ofDrawings(all: readonly ReturnType<typeof draftedOnce>[]): ReturnType<typeof draftedOnce> {
  const made = all.flatMap((d) => ("name" in d ? [{ ...d, words: d.name.replace(/[^a-z]/g, ""), places: outerPlaces(d.name) }] : []));
  if (!made.length) return all[0];
  const rank = (d: (typeof made)[number]) => [/(?:imin|amidin|guanidin)ium\)*(?: |$)/.test(d.name) ? 0 : 1, d.words.length];
  const [first] = [...made].sort((p, q) => lowest([rank(p)], [rank(q)]) || (p.words < q.words ? -1 : p.words > q.words ? 1 : 0) || lowest(p.places, q.places));
  const { words: _words, places: _places, ...own } = first;
  return { ...own, sure: own.sure && made.length === all.length && made.every((d) => d.words === first.words) };
}
/** Which of two lists of rows of numbers is the lower, at the first place where they differ. */
function lowest(p: readonly number[][], q: readonly number[][]): number {
  for (const [k, row] of p.entries()) { const i = row.findIndex((x, n) => x !== q[k][n]); if (i >= 0) return row[i] - (q[k][i] ?? 0); }
  return 0;
}

function draftedAsDrawn(input: IdentityInput, fourOnN: Charges = false, seen?: Likeness, whole?: Whole, cage = false): { name: string; sure: boolean; way?: Way; bare?: boolean } | { none: string } {
  const made = draftedOnce(input, false, fourOnN, seen, whole, cage);
  const apart = "none" in made ? draftedApart(input, fourOnN, seen, whole, cage) : null;
  if (apart && "name" in apart) return apart;
  // (a fused system, with a bridge or without, has von Baeyer's name too: where the one is not built, the other)
  const other = "none" in made && !cage && rings(input) > 2 ? draftedOnce(input, false, fourOnN, seen, whole, true) : null;
  return other && "name" in other ? { ...other, sure: false } : made;
}

/** The same with like rings named one on the other, "2-(piperidin-2-yl)pyridine": correct, but not the preferred name (P-54.3). Null where no such rings are joined. */
function draftedApart(input: IdentityInput, fourOnN: Charges = false, seen?: Likeness, whole?: Whole, cage = false): { name: string; sure: boolean } | { none: string } | null {
  if (!joinedAlike(hydrogensFolded(input))) return null;
  const made = draftedOnce(input, true, fourOnN, seen, whole, cage);
  return "name" in made ? { ...made, sure: false } : made;
}

/** What the choice of a parent sees without its isotopes, the atoms it names in their new order. */
function likenessFolded(seen: Likeness): Likeness {
  const light = withoutIsotopes(seen);
  if (!light) return seen;
  const { within, low, only, placed, linked } = seen, to = (x?: number) => (x == null ? undefined : light.moved(x));
  return { ...light.plain, prefixed: seen.prefixed, within: within?.map(light.moved), low: to(low), only: to(only), placed: to(placed), linked: to(linked) };
}

function draftedOnce(input: IdentityInput, apart: boolean, fourOnN: Charges, seen?: Likeness, whole?: Whole, cage = false): { name: string; sure: boolean; way?: Way; bare?: boolean } | { none: string } {
  const light = withoutIsotopes(hydrogensFolded(input));
  // (what the choice of a parent sees has its hydrogen isotopes folded as the structure has)
  if (light && seen) seen = likenessFolded(seen);
  const folded = light?.plain ?? hydrogensFolded(input);
  const m = doublesDrawn(folded);
  const none = unsaid(m, fourOnN);
  // (von Baeyer's name of a bridged fused system is that of its ions and salts too)
  const part: typeof drafted = (of, four, like, all, caged = cage) => drafted(of, four, like, all, caged);
  const alike = (ion: IdentityInput) => (light || fourOnN || cage ? null : cationsAlike(ion));
  // (each ion by itself with its isotopes, those of hydrogen last; one on the atom with the charge has no way built, P-82.2.1)
  const marked = light && (none === say.noSeveral || none === say.noIons) ? doublesDrawn(light.heavy.seen) : null;
  if (marked) {
    if (fourOnN) return { none: say.noIsotopes };
    const made = (none === say.noSeveral ? saltWritten : ionWritten)(marked, part, (n, grouped = false) => times(n, grouped));
    return "none" in made ? made : { name: made.name, sure: false };
  }
  if (none === say.noSeveral) return byRoad("salt", saltWritten(m, part, (n, grouped = false) => times(n, grouped), alike));
  const ions = none === say.noIons ? alike(m) : null;
  if (ions) return byRoad("ion", ions);
  if (none === say.noIons && !fourOnN) return byRoad("ion", ionWritten(m, part, (n, grouped = false) => times(n, grouped)));
  if (none) return { none };
  const oxide = light || fourOnN || seen || whole ? null : oxideWritten(m, (rest, within, only) => draftedOnce(rest, apart, false, only != null ? { ...rest, only } : within && { ...rest, within, prefixed: true, ...(within.length === 2 ? { placed: within[0] } : {}) }), (n) => full(numeral(n)), byLocant);
  if (oxide) return byRoad("oxide of the whole", oxide);
  const acyls = light || fourOnN || seen || whole || m.groups?.length ? null : (byRoad("anhydride of acids", anhydrideWritten(m, drafted, (p, q) => byLetters({ text: p } as Part, { text: q } as Part))) ?? byRoad("two halides", dihalideWritten(m, drafted)) ?? byRoad("pseudohalide", pseudohalideWritten(m, drafted)) ?? byRoad("imidoyl halide", imidoylHalideWritten(m, drafted)) ?? byRoad("oxime ester", oximeEsterWritten(m, drafted, bracketed)));
  if (acyls) return acyls;
  const hands = m.atoms.flatMap((a, i) => (a.tetra ? [i] : []));
  const groups = m.groups ?? [];
  if (groups.length > 1 || (groups.length && hands.some((i) => !groups[0].atoms.includes(i)))) return { none: say.noConfiguration };
  // (beside an acid of phosphorus the cations of a zwitterion stay out of sight too: "2-azaniumylethyl ... phosphate" with esters of carboxylic acids in it)
  const cations = fourOnN === "cations" ? seen : undefined;
  const beside = (own: IdentityInput): IdentityInput => (cations ? { ...own, atoms: own.atoms.map((a, i) => (a.el === m.atoms[i].el && a.hs === m.atoms[i].hs ? cations.atoms[i] : a)), bonds: cations.bonds } : own);
  const onParent = (p: AtomParent) => {
    const writer = new Writer(m, false, beside(p.seen), false, whole, light?.heavy, apart, cage);
    if (p.group && (writer.principal?.rank ?? Infinity) < p.group.before) return null;
    return writer.onAtoms(p);
  };
  try {
    const parents = groups.length ? [] : atomParents(m);
    const alike = parents[0]?.unsure && !light && !cations && !seen ? severalAlike(m) : null;
    if (alike) return byRoad("several esters of an oxoacid", alike);
    // (of several acids none of which comes first each gives a name, and the shortest is written, then the first by the alphabet)
    const made = parents.length > 1 ? parents.flatMap((p) => { const w = onParent(p); return w ? [w] : []; }) : [];
    if (made.length) return byRoad("one of several oxoacids", made.sort((p, q) => p.name.length - q.name.length || (p.name < q.name ? -1 : 1))[0]);
    let own: AtomParent | null = parents[0] ?? null;
    let writer = new Writer(m, false, own ? beside(own.seen) : seen, false, whole, light?.heavy, apart, cage);
    if (own?.group && seen?.onCarbon && parents.length === 1) {
      writer = new Writer(m, false, overlaid(m, seen, own.group.seen), false, undefined, undefined, apart, cage);
      own = null;
    } else if (own?.group && (writer.principal?.rank ?? Infinity) < own.group.before) {
      writer = new Writer(m, false, beside(own.group.seen), false, own.group.whole && whole, undefined, apart, cage);
      own = null;
    }
    const first = parents.length || groups.length || light || fourOnN || seen || whole ? undefined : writer.principal;
    const many = first?.away != null && ESTERS.includes(first.rank) ? byRoad("esters of one diol", estersAlike(m)) ?? byRoad("different esters of one diol", estersMixed(m)) : null;
    if (many) return many;
    const several = parents.length || groups.length || light || fourOnN || seen || whole || apart || cage || ofOneParent ? null : orNull(() => multipliedName(m, writer));
    if (several) return byRoad("multiplied", several);
    let { name, sure, way, bare }: { name: string; sure: boolean; way?: Way; bare?: boolean } = own ? writer.onAtoms(own) : writer.name();
    // (of its two hands the one whose first centre is R is written, P-93.1.3)
    if (groups.length && /[RS]/.exec(name.replace(/\b[A-QT-Z]\w*/g, ""))?.[0] === "S") ({ name, sure, way, bare } = new Writer(m, true, undefined, false, undefined, light?.heavy, apart, cage).name());
    const kind = groups[0] && ROWS.filter((r) => r.kind === "stereo")[groups[0].kind === "and" ? 0 : 1].word;
    const road = own ? `atom parent ${own.word}` : groups.length ? "racemate" : !first ? "no suffix" : first.away != null ? `ester ${first.name}` : / (?:fluoride|chloride|bromide|iodide)$/.test(name) ? "halide" : "suffix";
    return byRoad(road, { name: (kind ?? "") + name, sure: sure && !writer.unranked(own?.on[0].atom) && !multipliedElse(m, writer), way, bare });
  } catch (e) {
    if (e instanceof NoName) return { none: e.message };
    throw e;
  }
}

/** One likeness of a structure over another: each atom and bond as the one of them has it that changes it. */
const overlaid = (m: IdentityInput, under: IdentityInput, over: IdentityInput): IdentityInput => ({
  ...under, atoms: under.atoms.map((a, i) => (over.atoms[i].el === m.atoms[i].el && over.atoms[i].hs === m.atoms[i].hs ? a : over.atoms[i])), bonds: under.bonds.map((b, i) => (over.bonds[i].order === m.bonds[i].order ? b : over.bonds[i])),
});

/** The name of a structure with several acids all alike on one group: that group's word is the start of the name its likeness with sulfonic acids has. Null where that is no name of one parent with all of them. */
function severalAlike(m: IdentityInput): { name: string; sure: boolean } | null {
  const alike = alikeAcids(m);
  const made = alike && drafted(lettered(m, alike.seen));
  if (!alike || !made || "none" in made) return null;
  const held = heldWord(made.name, alike.count);
  if (!held) return null;
  const name = `${alike.ester ? `${held} ` : held === HELD_TWICE[0][1] ? held : bracketed(held)}${times(alike.count, true)}(${alike.word})`;
  return m.atoms.some((a) => a.tetra) && !readsBack(name, m) ? null : { name, sure: made.sure && alike.ester };
}

/** A likeness whose centres have the letters they have in the whole: beside sulfur one may be R that is S beside oxygen, and is then turned over. */
function lettered(m: IdentityInput, seen: Alike): IdentityInput {
  if (!seen.atoms.some((a) => a.tetra)) return seen;
  const letterOf = (of: IdentityInput) => { const { centres } = cipLabels(of); return (i: number) => { const c = centres.get(i); return c && "label" in c ? c.label : undefined; }; };
  const whole = letterOf(m), here = letterOf(seen);
  return { ...seen, atoms: seen.atoms.map((a, i) => {
    if (!a.tetra || [whole(seen.from[i]), here(i)].sort().join("") !== "RS") return a;
    const [p, q, ...others] = a.tetra.neighbours;
    return { ...a, tetra: { ...a.tetra, neighbours: [q, p, ...others] } };
  }) };
}

/** The word of a group held `count` times, by the name its likeness with sulfonic acids has; null where that is no name of one parent with all of them. */
function heldWord(name: string, count: number): string | null {
  if (!name.endsWith(times(count, false) + SULFONIC_ENDING)) return null;
  return HELD_TWICE.reduce((text, [at, as]) => text.replace(at, as), `${name.slice(0, -SULFONIC_ENDING.length)}yl`);
}

/** Words that "di" and "tri" would make another parent's: "disilane" is H3Si-SiH3 (P-15.3.2.3). */
const ROW_WORDS = new RegExp(`^(?:${TABLE.filter((r) => r.kind === "atom stem").map((r) => `${bare(r.word)}ane`).join("|")}|disilane|phosphonic acid)$`);

/** A ring by replacement: "bis(1-azacyclododecane)", where "diaza" would be two atoms of one ring (P-15.3.2.1, P-16.3.6). */
const REPLACED_RING = /^(?:[\d,]+-)?[a-z]*(?:aza|oxa|thia)[a-z]*cyclo/;

/** The classes of the esters that are multiplied. */
const ESTERS: readonly number[] = [CLASS.carboxylicEster, CLASS.sulfonateEster, CLASS.carbonicEster];

/** The alcohol's word of the ester each acid is named as, "methyl ". */
const METHYL_GROUP = `${stemOf(1)}${word("valence", 1)} `;
/** The places that a group with two or three free valences says, "propane-1,2-diyl"; none where it has none to say. */
const placesOfGroup = (group: string): string[] => /(?:^|-)(\d+(?:,\d+)+)-(?:di|tri)yl$/.exec(group)?.[1].split(",") ?? [];

/** The name of an ester of one alcohol with several acids that are all the same (P-65.6.3.3.3.1): the alcohol's group, and the anion as often as it is there. Null where the alcohol's group has no word for all its places. */
function estersAlike(m: IdentityInput): { name: string; sure: boolean } | null {
  const alike = alikeEsters(m);
  const acid = alike && drafted(alike.acid);
  if (!alike || !acid || "none" in acid || !acid.name.startsWith(METHYL_GROUP)) return null;
  const anion = acid.name.slice(METHYL_GROUP.length);
  if (/ /.test(anion)) return null;
  // (with groups of its own "bis"; with places, brackets or a number at its head "di" and brackets, P-16.3.4, P-16.3.5)
  const acids = severalOf(anion, alike.count, !!acid.bare);
  for (const { seen, arms, hub } of alike.ways) {
    const made = seen && drafted(lettered(m, seen));
    if (made && "none" in made) continue;
    const middle = made ? heldWord(made.name, alike.count)?.replace(...METHYLENE_WITH_GROUPS) : TABLE.find((r) => r.rule === "P-15.3.1.2.1" && r.structure === `*${hub}*`)?.word;
    if (!middle) continue;
    const held = arms ? (made && !made.bare ? bracketed(middle) : middle) + armsWord([chainWord(arms)], alike.count) : middle;
    const name = `${held} ${acids}`;
    // (on arms: the middle a ring by itself or one atom, as in the rule's examples; of others it is not settled here)
    const settled = !arms || !made || (!!made.bare && rings(seen!) > 0);
    return readsBack(name, m) ? { name, sure: acid.sure && (made ? made.sure : true) && settled } : null;
  }
  return null;
}

/**
 * The name of an ester of one alcohol with acids that differ (P-65.6.3.3.3.2, method (1)): the alcohol's group, then the anions by the alphabet, with the
 * group's places where the compound is another without them, the lower ones to the anion said first (P-14.4 (g)). Null where the group has no word for all its places.
 */
function estersMixed(m: IdentityInput): { name: string; sure: boolean } | null {
  const esters = alikeEsters(m, true);
  const { seen, hub } = esters?.ways[0] ?? {};
  if (!esters || hub || !seen || esters.count > 3) return null;
  const made = drafted(lettered(m, seen));
  const middle = "none" in made ? null : heldWord(made.name, esters.count)?.replace(...METHYLENE_WITH_GROUPS);
  if (!middle || "none" in made) return null;
  const anions = new Map<string, { n: number; bare: boolean }>();
  let sure = made.sure;
  for (const a of esters.acids) {
    const acid = drafted(a);
    if ("none" in acid || !acid.name.startsWith(METHYL_GROUP) || / /.test(acid.name.slice(METHYL_GROUP.length))) return null;
    const text = acid.name.slice(METHYL_GROUP.length);
    anions.set(text, { n: (anions.get(text)?.n ?? 0) + 1, bare: !!acid.bare });
    sure &&= acid.sure;
  }
  const cited = [...anions].sort(([p], [q]) => byLetters({ text: p } as Part, { text: q } as Part));
  const said = (places?: readonly string[]): string => {
    const left = [...(places ?? [])];
    return cited.map(([text, { n, bare }]) => (places ? `${left.splice(0, n).sort(byLocant).join(",")}-` : "") + (n > 1 ? severalOf(text, n, bare) : places && !bare ? bracketed(text) : text)).join(" ");
  };
  // (a centre whose hand only the two acids make has no letter in the group's own name)
  const groups = middle.startsWith("(") ? [middle] : [middle, ...handsOfGroup(m, seen, middle)];
  const own = placesOfGroup(middle), places = own.length ? own : /^(?:.*-)?(\d,\d)-phenylene$/.exec(middle)?.[1].split(",") ?? [];
  const tries = [undefined, ...(places.length ? inEveryOrder(places).sort((p, q) => p.reduce((d, x, i) => d || byLocant(x, q[i]), 0)) : [])];
  for (const at of tries)
    for (const group of groups) {
      const name = `${group} ${said(at)}`;
      // (of a group with an R and an S that mirror each other the letters would turn with the numbers: which goes first is not settled here)
      if (readsBack(name, m)) return { name, sure: sure && !(at && at !== tries[1] && /^\([^)]*R[^)]*S|^\([^)]*S[^)]*R/.test(middle)) };
    }
  return null;
}

/** "(1R)-ethane-1,1-diyl", "(2S)-propane-1,2,3-triyl": the group with a letter for the one centre that has a hand in the whole and none in the group alone. */
function handsOfGroup(m: IdentityInput, seen: Alike, middle: string): string[] {
  if (seen.from.filter((i) => m.atoms[i]?.tetra).length !== 1) return [];
  return [...new Set(placesOfGroup(middle))].flatMap((l) => ["R", "S"].map((hand) => `(${l}${hand})-${middle}`));
}

/** A word so often: with groups of its own "bis"; with places, brackets or a number at its head "di" and brackets (P-16.3.4, P-16.3.5). */
function severalOf(text: string, count: number, bare: boolean): string {
  if (!bare || ROW_WORDS.test(text) || REPLACED_RING.test(text) || saidBis(text)) return times(count, true) + bracketed(text);
  return times(count, false) + (/^[a-z]+( acid)?$/.test(text) && !NUMBER_FIRST.test(text) ? text : bracketed(text));
}

/** "methylene", "propane-3,1-diyl": a chain of CH2 on the way out from a centre, numbered from its far end (P-15.3.1.2.2.4). */
function chainWord(length: number): string {
  if (length === 1) return HELD_TWICE[0][1];
  const acid = { el: "S", hs: 0 }, chain = Array.from({ length }, () => ({ el: "C", hs: 2 }));
  const ends = [0, length + 1].flatMap((a, k) => [2, 2, 1].map((order, i) => ({ a, b: length + 2 + k * 3 + i, order })));
  const made = drafted({ atoms: [acid, ...chain, acid, ...ends.map((b) => ({ el: "O", hs: b.order === 1 ? 1 : 0 }))], bonds: [...Array.from({ length: length + 1 }, (_, i) => ({ a: i, b: i + 1, order: 1 })), ...ends] });
  return "none" in made ? "" : heldWord(made.name, 2)!.replace(`1,${length}`, `${length},1`);
}

/** "bis(methylene)", "di(propane-3,1-diyl)", "bis(oxyethane-2,1-diyl)": what stands so often about a centre, its parts from there out (P-15.3.1.2.2, P-65.6.3.3.3.1). */
const armsWord = (parts: readonly string[], count: number): string =>
  `${times(count, parts.length > 1 || !/\d/.test(parts[0]))}(${parts.reduce((text, p) => text + (text && /^\d/.test(p) ? "-" : "") + p, "")})`;

/** The same for a middle between `count` parts; of one N at the end of each arm, which holds two of them, "dinitrilo" (P-15.3.2.1). */
const armsOf = ({ outer, arms }: Middle, count: number): string =>
  !outer.length ? "" : arms && outer.length === 1 ? times(arms, false) + outer[0] : armsWord(outer, arms ?? count);

/** Whether the word of a middle is asked for now: it is taken from a name with one parent, so none with several is looked for. */
let ofOneParent = false;
const oneParent = <T>(make: () => T): T => {
  const before = ofOneParent;
  ofOneParent = true;
  try {
    return make();
  } finally {
    ofOneParent = before;
  }
};

/** A middle: its centre's word, whether that has no groups of its own, and the parts of each arm from there out. */
type Middle = { word: string; sure: boolean; bare: boolean; outer: readonly string[]; /** How many of `outer` there are, where each holds two parts. */ arms?: number };

/** What a structure is between its like parts: one atom or a row of two by the table, a row of sulfur, or any group by its likeness with sulfonic acids; else a centre with like arms (P-15.3.1.2). */
function middleWord(m: IdentityInput, writer: Writer, middle: ReadonlySet<number>, links: readonly Link[]): Middle | null {
  const near = nearOf(m), count = links.length, [{ y }] = links;
  const centre = (structure: string) => TABLE.find((r) => r.structure === structure && JOINING.includes(r) && r.status !== "read")?.word;
  const plain = (word?: string) => (word ? { word, sure: true, bare: true, outer: [] } : null);
  if (links.every((l) => l.y === y)) {
    const key = centreKey(m, near, y, count);
    const word = key && (count === 2 || key === "N") && centre(`*${key}${count > 2 ? "(*)" : ""}*`);
    if (word) return plain(word);
    // (an amine's N with a group of its own: "methylazanediyl", P-15.3.1.2.1.2)
    const { el, hs, charge } = m.atoms[y];
    const own = near[y].filter((n) => !links.some((l) => l.x === n.to));
    if (el === "N" && count === 2 && own.length === 1 && own[0].order === 1 && !hs && !charge) {
      const part = writer.part(own[0].to, y);
      return { word: (part.plain ? part.text : bracketed(part.text)) + centre("*N*"), sure: part.sure, bare: false, outer: [] };
    }
    // (an atom of phosphorus, boron, silicon and their kin: its hydride's name with so many free valences, the groups it has besides before it, P-15.3.1.2.1.2, P-29.3.1)
    const hydride = el !== "N" && !charge && near[y].every((n) => n.order === 1) && near[y].length + (hs ?? 0) === (el === "B" || el === "P" || el === "As" || el === "Sb" ? 3 : 4) && !writer.ringAtom(y) && TABLE.find((r) => r.kind === "atom stem" && r.structure?.replace(/\W/g, "") === el && !/^(?:C|N|O|S|Se|Te)$/.test(el));
    if (hydride) {
      const parts = own.map((n) => ({ locant: "", part: writer.part(n.to, y) }));
      return { word: cited(parts, () => false).text + bare(hydride.word) + `ane${times(count, false)}yl`, sure: parts.every((p) => p.part.sure), bare: !parts.length, outer: [] };
    }
  } else if (count === 2) {
    const row = [y];
    while (row[row.length - 1] !== links[1].y) {
      const on = near[row[row.length - 1]].find((n) => m.atoms[n.to].el === m.atoms[y].el && !row.includes(n.to) && middle.has(n.to));
      if (!on) break;
      row.push(on.to);
    }
    const like = row.length === middle.size && row.every((a) => near[a].length === 2 && !m.atoms[a].charge), { el, hs } = m.atoms[y];
    const double = near[row[0]].some((n) => n.to === row[1] && n.order === 2);
    if (like && el === "S") return plain(times(row.length, false) + centre("*S*"));
    if (like && row.length === 2 && ((el === "O" && !hs) || (el === "N" && hs === (double ? 0 : 1)))) return plain(centre(`*${el}${double ? "=" : ""}${el}*`));
  }
  // (two parts on each of several like N, which are the ends of a middle of their own: "ethane-1,2-diyldinitrilo")
  const ends = [...new Set(links.map((l) => l.y))];
  if (count >= 4 && ends.length * 2 === count && ends.every((n) => m.atoms[n].el === "N" && !m.atoms[n].charge && !writer.ringAtom(n) && near[n].length === 3 && near[n].every((b) => b.order === 1 && !ends.includes(b.to)) && links.filter((l) => l.y === n).length === 2)) {
    const about = ends.map((x) => ({ x, y: near[x].find((b) => !links.some((l) => l.y === x && l.x === b.to))!.to }));
    const inner = middleWord(m, writer, new Set([...middle].filter((a) => !ends.includes(a))), about);
    // (no name of the text with parts in pairs is said to be the preferred one)
    return inner && !inner.arms ? { ...inner, sure: false, outer: [...inner.outer, centre("*N(*)*")!], arms: ends.length } : null;
  }
  const held = links.map((l) => l.x);
  const made = new Set(held).size === count ? oneParent(() => drafted(lettered(m, withSulfonic(m, (i) => middle.has(i) || held.includes(i), held)))) : { none: "" };
  const direct = "name" in made ? heldWord(made.name, count)?.replace(...METHYLENE_WITH_GROUPS) : null;
  if (direct && "name" in made) return { word: direct, sure: made.sure, bare: !!made.bare, outer: [] };
  const step = stepInwards(m, near, links);
  const inner = step && middleWord(m, writer, new Set([...middle].filter((a) => !step.gone.has(a))), step.links);
  if (!step || !inner || inner.arms) return null;
  const word = "atom" in step.step ? centre(`*${step.step.atom}*`) : "chain" in step.step ? chainWord(step.step.chain) : step.step.phenylene + HELD_TWICE[1][1].slice("$1".length);
  return word ? { ...inner, outer: [...inner.outer, word] } : null;
}

/** What is made, or null where a part of it has no name. */
function orNull<T>(make: () => T): T | null {
  try {
    return make();
  } catch (e) {
    if (e instanceof NoName) return null;
    throw e;
  }
}

/** Whether the preferred name would multiply the parent of a structure that has another name here (P-51.3.1, P-15.3.3.1): a ring, or a parent with its principal groups. */
function multipliedElse(m: IdentityInput, writer: Writer): boolean {
  const [whole] = writer.naming.parents;
  if (!whole || (!whole.principal.length && whole.kind !== "ring") || whole.principal.some((g) => g.away != null)) return false;
  // (rings without an ending: those of fewer groups may be the ones multiplied, P-51.3.2.1)
  return [whole.atoms, ...(whole.principal.length ? [] : writer.ringsLike(whole.atoms))].some((u) => aboutOneGroup(m, u, whole.principal.flatMap((g) => g.atoms)));
}

/** The name of two or more parents all alike about one group (P-15.3, P-51.3): their places by primes, the group, and the parent as often as it is there. Null where the structure is not so, or its middle has no word. */
function multipliedName(m: IdentityInput, writer: Writer): { name: string; sure: boolean } | null {
  const { parents } = writer.naming;
  const [whole] = parents;
  // (chains of carbon without an ending are no such parents, P-15.3.4.2; an ester's or a halide's words stand otherwise)
  if (!whole || (!whole.principal.length && whole.kind !== "ring" && whole.atoms.every((a) => m.atoms[a].el === "C")) || whole.principal.some((g) => g.away != null)) return null;
  // (rings without an ending: the one chosen may be the middle, and those about it are the ones multiplied, P-51.3.2.1)
  const units = [...parents, ...(whole.principal.length ? [] : (whole.kind === "atom" || whole.atoms.length === 1 ? [...m.atoms.keys()].filter((a) => m.atoms[a].el === m.atoms[whole.atoms[0]].el && !whole.atoms.includes(a)).map((a) => [a]) : writer.ringsLike(whole.atoms)).map((atoms) => ({ ...whole, atoms, principal: [] })))];
  const splits = likeParts(m, units.map((w) => ({ atoms: w.atoms, groups: w.principal.flatMap((g) => g.atoms) })));
  let made: Multiplied[] = [], count = 0;
  for (const split of splits) {
    if (made.length && split.links.length < count) break;
    const one = orNull(() => multipliedBy(m, writer, units, split));
    if (!one || made.some((o) => o.name === one.name) || !readsBack(one.name, m)) continue;
    made.push(one);
    count = split.links.length;
  }
  if (!made.length) return null;
  // (the places of the links as low as they can be, P-45.2.2; then the first by the alphabet, P-15.3.3.2.1, and that is not said to be settled)
  made = made.sort((p, q) => byLocant(p.place, q.place) || byLetters({ text: p.name } as Part, { text: q.name } as Part));
  const [{ name, sure }] = made;
  return { name, sure: sure && made.length === 1 && count === splits[0].links.length };
}

type Multiplied = { name: string; /** Where each parent is held. */ place: string; sure: boolean };

/** The name of one way to cut a structure into like parents and a middle, before it is read back. */
function multipliedBy(m: IdentityInput, writer: Writer, units: readonly Way[], { half: cut, links, middle: between }: Split): Multiplied | null {
  const [whole] = units, count = links.length;
  const middle = middleWord(m, writer, between, links);
  if (!middle) return null;
  const half = { ...cut, ...lettered(m, cut) };
  const own = new Writer(half, false, half).name();
  const { way } = own;
  if (!way || !units.some(({ atoms }) => way.atoms.length === atoms.length && way.atoms.every((a) => atoms.includes(half.from[a])))) return null;
  const at = way.atoms.indexOf(half.linked);
  // (on N: with several of them the place its group is at stands beside each, P-15.3.2.2.2)
  const held = at < 0 ? way.atoms.findIndex((a) => half.bonds.some((b) => (b.a === a && b.b === half.linked) || (b.b === a && b.a === half.linked))) : at;
  if (held < 0 && way.principal.length > 1) return null;
  // (the one atom of a parent has no place to say, P-15.3.1.3 (a))
  const place = at < 0 ? `N${way.principal.length > 1 ? way.locants[held] : ""}` : way.atoms.length > 1 ? way.locants[at] : "";
  if (!/^N?\d*$/.test(place)) return null;
  const primed = (places: string) => links.map((_, k) => places.split(",").map((p) => p.replace(/^N?\d*/, `$&${"'".repeat(k)}`)).join()).join();
  // (the letters of hands on the parent itself stand before the whole name, each with the primes of its place, P-91.3)
  const [, hands = "", word] = /^(?:\((\d+[RSEZ](?:,\d+[RSEZ])*)\)-)?(.*)$/.exec(own.name)!;
  const arms = armsOf(middle, count);
  const group = arms ? (middle.bare ? middle.word : bracketed(middle.word)) + arms : middle.word;
  const name = (hands && `(${primed(hands)})-`) + (place && `${primed(place)}-`) + (/^[a-z]+$/.test(group) && middle.bare && !(arms && middle.arms) ? group : bracketed(group)) + severalOf(word, count, !!own.bare);
  // (a parent's own groups without their places, or a like ring among the groups of the middle: not settled here)
  const settled = (own.bare || /\d/.test(word) || way.atoms.length === 1) && !way.open && (whole.principal.length > 0 || middle.bare || ![...between].some((a) => writer.ringAtom(a)));
  // (an acid with N beside its carboxy group is an amino acid, and those have names of their own, P-103.1)
  const amino = m.atoms[links[0].y].el === "N" && units[0].principal.some((g) => g.rank === CLASS.carboxylicAcid && g.carbon != null && whole.atoms.includes(g.carbon) && writer.beside(g.carbon, links));
  // (a group of the principal class left among those of the middle, or a parent with hands and groups both, is not settled either;
  // no name of the text shows whether a double bond of ethene between two parts has its place beside E or Z)
  // (nor one where a hand of the parent has no place to take a prime, or where an acyl group and the chain it ends are said as two parts, P-65.1.7)
  // (no name of the text multiplies about one carbon with four arms, P-51.3.2.1)
  const asParts = /carbonyl(?:methylene|[a-z]+ane-)/.test(arms) || /^\([RSEZ]\)-/.test(word);
  return { name, place, sure: !asParts && !/^\(?methanetetrayl\w+kis/.test(group) && own.sure && middle.sure && !/[EZ]\)-ethene-/.test(group) && settled && !amino && !(hands && !own.bare) && writer.naming.top === count * whole.principal.length && !writer.otherKind(whole.principal) };
}

/** The parents that like cations can have, one charge on each: the ring that holds it, the one atom of phosphorus, sulfur or oxygen, or what has the amine's ending where the charge is on N (P-73.5.1). */
function parentsOfCations(m: IdentityInput, charged: readonly number[]): { atoms: readonly number[]; groups: readonly number[] }[] {
  const ringed = ringedOf(m), [first] = charged;
  const ring = ringed[first] ? systemOf(m, first) : null;
  if (ring) return charged.every((i) => ringed[i]) && !charged.slice(1).some((i) => ring.includes(i)) ? [{ atoms: ring, groups: [] }] : [];
  if (charged.some((i) => ringed[i] || m.atoms[i].el !== m.atoms[first].el)) return [];
  if (m.atoms[first].el !== "N") return [{ atoms: [first], groups: [] }];
  const plain = discharged(m, charged);
  const { parents } = new Writer(plain, false, chargedFirst(plain, charged, ringed).seen).naming;
  return parents.map((w) => ({ atoms: w.atoms, groups: w.principal.flatMap((g) => g.atoms) })).filter((w) => w.groups.length === 1 && charged.includes(w.groups[0]));
}

/**
 * The name of an ion with like cations about one group, a charge on each: "4,4'-(ethane-1,2-diyl)bis(1-methylpyridin-1-ium)", "(1,4-phenylene)bis(phosphanium)" (P-73.5.1.1),
 * "2,2'-oxybis(N,N,N-trimethylethan-1-aminium)" (P-73.5.1.2). Null where there is another charge, or the parts are not alike. Of rings it is not said to be the preferred one:
 * which cation is senior is not asked here (P-73.7).
 */
function cationsAlike(m: IdentityInput): { name: string; sure: boolean } | null {
  const charged = m.atoms.flatMap((a, i) => (a.charge ? [i] : []));
  if (charged.length < 2 || m.groups?.length || !charged.every((i) => m.atoms[i].charge === 1)) return null;
  const units = orNull(() => parentsOfCations(m, charged)) ?? [];
  const onRings = ringedOf(m)[charged[0]];
  for (const split of units.length ? likeParts(m, units, true) : []) {
    if (split.links.length !== charged.length || charged.some((i) => split.middle.has(i))) continue;
    const made = orNull(() => {
      const plain = discharged(m, charged);
      const middle = middleWord(plain, new Writer(plain, false, undefined, true), split.middle, split.links);
      if (!middle) return null;
      const arms = armsOf(middle, split.links.length);
      const group = arms ? (middle.bare ? middle.word : bracketed(middle.word)) + arms : middle.word;
      const half = { ...split.half, ...lettered(m, split.half) };
      let place = "";
      const read = new Map<string, string>();
      const primed = (places: string) => split.links.map((_, k) => places.split(",").map((p) => p.replace(/^(?:N|\d+)/, `$&${"'".repeat(k)}`)).join()).join();
      // (its groups and their places are those of the one ring, held where the middle is)
      const own = ionNamed(half, (of, _four, seen) => {
        const one = orNull(() => new Writer(of, false, { ...(seen ?? of), linked: half.linked }).name());
        const held = one?.way ? one.way.atoms.indexOf(half.linked) : -1;
        // (on the N of its amine; and the one atom of a parent has no place to say, P-15.3.1.3 (a))
        const onN = held < 0 && one?.way?.principal.length === 1 && charged.includes(half.from[half.linked]);
        place = onN ? "N" : one?.way?.atoms.length === 1 && m.atoms[charged[0]].el !== "N" ? "" : held < 0 ? "?" : one!.way!.locants[held];
        return /^(?:N|\d*)$/.test(place) ? one! : { none: say.noIons };
      }, (_, word) => {
        // (indicated hydrogen has the lowest place before the middle does, P-14.4 (b): a numbering for the middle alone is not taken)
        if (onRings && Number(/(\d+)H-/.exec(word)?.[1] ?? 0) > Number(place)) return false;
        const [, hands = "", bare] = /^(?:\((\d+[RSEZ](?:,\d+[RSEZ])*)\)-)?(.*)$/.exec(word)!;
        const name = (hands && `(${primed(hands)})-`) + (place && `${primed(place)}-`) + `${/^[a-z]+$/.test(group) && middle.bare ? group : bracketed(group)}${severalOf(bare, split.links.length, false)}`;
        if (!readsBack(name, m)) return false;
        read.set(word, name);
        return true;
      }, (n, grouped = false) => times(n, grouped));
      const name = own && read.get(own.word);
      // (a hand or a side of a double bond, and a ring among the groups of the middle, are not settled here)
      const settled = middle.sure && !/\d[RSEZ]/.test(name ?? "") && !/^\(?methanetetrayl/.test(group) && (middle.bare || ![...split.middle].some((a) => ringedOf(m)[a]));
      return name ? { name, sure: !onRings && own.sure && settled } : null;
    });
    if (made) return made;
  }
  return null;
}

/** A structure with the double bonds of its aromatic rings drawn. */
function doublesDrawn(folded: IdentityInput): IdentityInput {
  const orders = folded.bonds.some((b) => b.order === AROMATIC_BOND) ? kekuleOrders(folded.atoms, folded.bonds.map((b) => ({ a1: b.a, a2: b.b, order: b.order }))) : null;
  return orders ? { ...folded, bonds: folded.bonds.map((b, i) => ({ ...b, order: orders[i] })) } : folded;
}

/** A peptide's name, or by `aminoAcidWritten` that of an amino acid alone, before it is read back; null where the structure is none, or a group on it has no name. */
function peptideDrafted(input: IdentityInput, written = peptideWritten, whole?: Whole): string | null {
  const m = doublesDrawn(hydrogensFolded(input));
  if (unsaid(m)) return null;
  let writer: Writer;
  let places: Places | undefined;
  // (a group of one atom has one name wherever it is: a long chain of N-methyl residues asks for it at each)
  const lone = new Map<string, ReturnType<Writer["part"]>>();
  const part = (x: number, from: number) => {
    const bonds = m.bonds.filter((b) => b.a === x || b.b === x);
    const { el, charge, isotope } = m.atoms[x];
    if (bonds.length > 1 || charge || isotope) return writer.part(x, from);
    const key = `${el} ${bonds[0].order} ${m.atoms[from].el}`;
    if (!lone.has(key)) lone.set(key, writer.part(x, from));
    return lone.get(key)!;
  };
  const placed = (items: Parameters<Groups["cited"]>[0]) => cited(items.map(({ locant, x, from, text }) => ({ locant, part: text ? { text, plain: false, grouped: true, sure: false } : part(x, from) })), () => true);
  try {
    // (the parent of the whole needs no name here, so a long chain is no matter of its numbers)
    writer = new Writer(m, false, undefined, true, whole);
    return written(m, { name: (x, from) => writer.part(x, from).text, cited: placed, centre: (x) => writer.centres.get(x), open: (x) => (places ??= openIn(m)).centre(x) === "open", times: (n) => times(n, false), lower: (p, q) => lower(ranks(p), ranks(q)), cut: !!whole });
  } catch (e) {
    if (e instanceof NoName) return null;
    throw e;
  }
}

/** The name read last: one that is put together only where it reads back is read again at the end. */
let lastRead: { name: string; read: ReturnType<typeof readName> } | null = null;
const N_OF_HYDRAZIDE = /^N-\S*hydrazide$/;
const readsBack = (name: string, input: IdentityInput): boolean => {
  if (lastRead?.name !== name) lastRead = { name, read: readName(name) };
  const { read } = lastRead;
  // (of an N-acyl hydrazide the rule's own compound is read first, and after it the one with the prime left out)
  return !("stopped" in read) && (((read.readings.length === 1 || N_OF_HYDRAZIDE.test(name)) && read.readings[0].identity === identity(input).text) || drawnTwoWays(read.readings, input) || (read.readings.length === 1 && sameButForCharge(read.readings[0].input, input)));
};

const groups = (of: IdentityInput) => {
  const w = new Writer(of, false, undefined, true);
  // (an O on an OH of a class makes a peroxide, not that OH with a group: no name of the class says it, P-63.4.1)
  const part = (x: number, from: number) => {
    if (of.atoms[x].el === "O" && of.atoms[from].el === "O") throw new NoName(say.sugarGroup);
    return w.part(x, from);
  };
  return { part, times, bracketed, letters: (p: { text: string; plain: boolean; grouped: boolean }) => letters({ ...p, sure: false }), side: (a: number, b: number) => w.sideOf(a, b) };
};

/** The names of a sugar cut out of a compound, or null where a group that the cut leaves on it has none. */
const sugarAlone = (m: IdentityInput) => {
  try {
    return sugarDrafted(m, () => groups(m));
  } catch (e) {
    if (e instanceof NoName) return null;
    throw e;
  }
};

/** What sugars are groups on: an amino acid or a peptide by its own name (2-Carb-33, P-103.2), and any compound by the systematic one. */
const onRest = (rest: IdentityInput, whole: Whole): { names: string[] } | { none: string } => {
  const acid = peptideDrafted(rest, peptideWritten, whole) ?? peptideDrafted(rest, aminoAcidWritten, whole);
  const made = drafted(rest, false, undefined, whole);
  const names = [...(acid ? [acid] : []), ...("none" in made ? [] : [made.name])];
  return names.length || !("none" in made) ? { names } : made;
};

/** The names of a carbohydrate before they are read back, or null where there is no sugar. */
const carbohydrateDrafted = (m: IdentityInput) => {
  const made = nucleosideDrafted(m, groups) ?? sugarDrafted(m, () => groups(m));
  if (made && !("none" in made)) return made;
  try {
    return (made ? null : inositolDrafted(m, groups)) ?? glycosylDrafted(m, sugarAlone, onRest) ?? made;
  } catch (e) {
    if (e instanceof NoName) return made;
    throw e;
  }
};

/** A name of a structure's class: on the parent of a steroid, or of a terpene or an alkaloid, with how many changes of its skeleton; of a sugar or nucleoside; of an amino acid or peptide; of an anthocyanidin or its glycoside; or of a phospholipid or an ester of coenzyme A. */
type ByClass = { name: string; sure: boolean; of: "steroid" | "terpene or alkaloid" | "sugar" | "amino acid" | "anthocyanidin or its glycoside" | "lipid or coenzyme"; operations: number };

/** The name of an anthocyanidin or its glycoside before it is read back, or null where the structure is none. */
function flavyliumDrafted(m: IdentityInput): string | null {
  const plain = flavyliumPlain(m);
  if (!plain) return null;
  const onSugars = orNull(() => glycosylDrafted(plain, sugarAlone, (rest, whole) => {
    const name = peptideDrafted(rest, flavyliumWritten, whole);
    return name ? { names: [name] } : { none: say.noName };
  }));
  return onSugars && "names" in onSugars ? onSugars.names[0] : peptideDrafted(plain, flavyliumWritten);
}

/** A salt's name with the class's names of its parts, `cation` giving that of a cation which has one as it is, `own` giving these and `none` where a part has none of its class; null where no part has one. */
function saltByClass(m: IdentityInput, own: (part: IdentityInput, fourOnN?: Charges) => ByClass | { none: string }, without: string, cation?: (ion: IdentityInput) => ByClass | null): ByClass | { none: string } | null {
  const found: ByClass[] = [];
  const salt = saltWritten(m, (part, ...rest) => {
    const made = own(part, rest[0]);
    if ("none" in made) return made.none === without ? drafted(part, ...rest) : made;
    found.push(made);
    return made;
  }, (n, grouped = false) => times(n, grouped), (ion) => {
    const made = oneChargeDrawn(ion) ?? cation?.(ion);
    if (made) found.push(made);
    return made ? { name: made.name, sure: false, ...("drawn" in made ? { read: true as const } : {}) } : null;
  }, (by) => {
    const asked: ByClass[] = [];
    const ion = by((part, ...rest) => {
      const made = own(part, rest[0]);
      if (!("none" in made)) asked.push(made);
      return made;
    });
    if (!ion || !asked.length) return by(drafted);
    found.push(asked[asked.length - 1]);
    return ion;
  });
  if ("none" in salt) return salt;
  return found.length ? { ...salt, of: found[0].of, operations: Math.max(...found.map((f) => f.operations)) } : null;
}

/** The name of an ion alone by the class of the compound it comes from: "adenosine 5'-phosphate(2-)". */
function ionByClass(m: IdentityInput, own: (part: IdentityInput, fourOnN?: Charges) => ByClass | { none: string }): ByClass | { none: string } {
  let found: ByClass | null = null;
  const ion = ionWritten(m, (part, fourOnN) => {
    const made = own(part, fourOnN);
    if (!("none" in made)) found = made;
    return made;
  }, (n, grouped = false) => times(n, grouped), true);
  const of = found as ByClass | null;
  return "none" in ion || !of ? { none: say.noIons } : { ...of, name: ion.name };
}

/** An ion or a zwitterion with no charge: what the hydrons of its acids and amines do not change. */
const withoutCharge = (m: IdentityInput): IdentityInput => discharged(m, m.atoms.flatMap((a, i) => (a.charge && (a.hs ?? 0) >= a.charge && !m.bonds.some((b) => (b.a === i && m.atoms[b.b].charge) || (b.b === i && m.atoms[b.a].charge)) ? [i] : [])));

/** The ion of an amino acid with two bases or two acids that has one charge in all, by its own word, and as that word is drawn: it says the charge in all, not which of the acids and amines have the hydrons (P-103.2.4.3). Null for every other. */
function oneChargeDrawn(ion: IdentityInput): (ByClass & { drawn: IdentityInput }) | null {
  const net = chargeOf(ion);
  if (Math.abs(net) !== 1 || ion.groups?.length || !ion.atoms.some((a) => a.el === "N") || ion.atoms.some((a) => a.isotope)) return null;
  // (the charge of a guanidine or an imidazole may be drawn on its other N)
  const { named, others } = drawingsOf(hydrogensFolded(ion));
  for (const way of [...named, ...others]) {
    const plain = withoutCharge(way);
    const acid = unsaid(plain) ? null : peptideDrafted(plain, aminoAcidWritten);
    const name = acid && ofOneCharge(acid, net);
    const read = name ? readName(name) : null;
    if (name && read && "readings" in read) return { name, sure: false, of: "amino acid", operations: 0, drawn: read.readings[0].input };
  }
  return null;
}
/** A structure with each such ion as its word is drawn. */
function oneChargesDrawn(m: IdentityInput): IdentityInput {
  let other = false;
  const parts = partsOf(m).map((p) => { const own = p.atoms.some((a) => a.charge) ? oneChargeDrawn(p)?.drawn : null; if (own) other = true; return own ?? p; });
  return other ? beside(parts) : m;
}
/** Whether a name of an amino acid's ion or salt is read as the structure but for the hydrons of which such a word says no place. */
function readsButForHydrons(name: string, input: IdentityInput): boolean {
  const own = oneChargesDrawn(input);
  if (own === input) return false;
  const read = readName(name), key = identity(own).text;
  return "readings" in read && read.readings.every((r) => identity(oneChargesDrawn(r.input)).text === key);
}

/** An amino acid of two acids with one hydron gone beside one cation, which says by its number that one acid is left: "monosodium L-glutamate" (P-103.2.4.3.1). */
function oneAcidLeft(m: IdentityInput): string | null {
  const parts = partsOf(m), [anion] = parts.filter((p) => chargeOf(p) === -1);
  const cation = parts.length === 2 && anion ? wordOfCation(parts.find((p) => p !== anion)!) : null;
  const acid = cation ? peptideDrafted(withoutCharge(anion), aminoAcidWritten) : null;
  const ends = acid && TWO_ACIDS.find(({ from }) => acid.endsWith(from));
  return ends ? `${MONO}${cation} ${acid.slice(0, -ends.from.length)}${ends.to}` : null;
}

/** The name of a peptide or of one amino acid, or of a salt of either, before it is read back. */
function aminoDrafted(input: IdentityInput, fourOnN: Charges = false): ByClass | { none: string } {
  const m = hydrogensFolded(input);
  const named = (name: string): ByClass => ({ name, sure: false, of: "amino acid", operations: 0 });
  if (unsaid(m) === say.noSeveral) {
    const half = oneAcidLeft(m);
    return half ? named(half) : saltByClass(m, aminoDrafted, say.noName) ?? { none: say.noName };
  }
  if (unsaid(m) === say.noIons && !fourOnN) {
    const plain = withoutCharge(m);
    const acid = m.atoms.reduce((n, a) => n + (a.charge ?? 0), 0) === 0 && !unsaid(plain) ? peptideDrafted(plain, aminoAcidWritten) : null;
    return acid ? named(`${acid} ${ZWITTERION}`) : oneChargeDrawn(m) ?? ionByClass(m, aminoDrafted);
  }
  const name = peptideDrafted(input) ?? peptideDrafted(input, aminoAcidWritten);
  return name ? named(name) : { none: say.noName };
}

/** The name of a phospholipid, or of coenzyme A with what is on its sulfur, or of an ion or a salt of one, before it is read back. */
function lipidDrafted(input: IdentityInput): ByClass | { none: string } {
  if (!input.atoms.some((a) => a.el === "P")) return { none: say.noName };
  const m = doublesDrawn(hydrogensFolded(input));
  const none = unsaid(m, "cations");
  if (none === say.noSeveral) return saltByClass(m, lipidDrafted, say.noName) ?? { none: say.noName };
  if (none || m.groups?.length) return { none: none ?? say.noConfiguration };
  try {
    const name = lipidNamed(m, groups);
    if (name) return { name, sure: false, of: "lipid or coenzyme", operations: 0 };
    // (every acid of the compound as its anion, the charge said behind the name as of the nucleotides)
    const minus = new Set(m.atoms.flatMap((a, i) => (a.charge === -1 && !m.bonds.some((b) => (b.a === i && m.atoms[b.b].charge) || (b.b === i && m.atoms[b.a].charge)) ? [i] : [])));
    const acid = minus.size ? lipidNamed({ ...m, atoms: m.atoms.map((a, i) => (minus.has(i) ? { ...a, charge: 0, hs: (a.hs ?? 0) + 1 } : a)) }, groups) : null;
    if (acid) return { name: `${acid}(${minus.size}-)`, sure: false, of: "lipid or coenzyme", operations: 0 };
  } catch (e) {
    if (e instanceof NoName) return { none: e.message };
    throw e;
  }
  return { none: say.noName };
}

const flavyliumByClass = (m: IdentityInput): ByClass | null => {
  const name = flavyliumDrafted(m);
  return name ? { name, sure: false, of: "anthocyanidin or its glycoside", operations: 0 } : null;
};

/** A steroid's name before it is read back, or a sugar's or a nucleoside's. */
function steroidDrafted(input: IdentityInput, fourOnN: Charges = false): ByClass | { none: string } {
  const m = doublesDrawn(hydrogensFolded(input));
  const none = unsaid(m, fourOnN);
  if (none === say.noSeveral) {
    return saltByClass(m, steroidDrafted, say.noSteroid, (ion) => (chargeOf(ion) > 0 ? flavyliumByClass(ion) : null)) ?? { none: say.noSteroid };
  }
  if (none === say.noIons && !fourOnN) return flavyliumByClass(m) ?? ionByClass(m, steroidDrafted);
  if (none) return { none };
  if (m.groups?.length) return { none: say.noConfiguration };
  const reads = (name: string) => !!fourOnN || readsBack(name, input);
  const s = steroidOf(m);
  if (!("none" in s)) return onLaid(m, s, "steroid", reads);
  // (a norlupane has the four rings of a steroid as well)
  const own = naturalOf(m, s.none === say.noSteroid);
  if (!("none" in own)) return onLaid(m, own, "terpene or alkaloid", reads);
  if (s.none !== say.noSteroid) return s;
  if (own.none !== say.noSteroid) return own;
  try {
    const sugar = carbohydrateDrafted(m);
    if (!sugar || "none" in sugar) return sugar ?? s;
    return { name: sugar.names.find((n) => readsBack(n, input)) ?? sugar.names[0], sure: false, of: "sugar", operations: 0 };
  } catch (e) {
    if (e instanceof NoName) return { none: e.message };
    throw e;
  }
}

/**
 * The name on a parent of a class that can be laid in several ways: of those with the fewest changes that give a name, the one with the lowest
 * numbers (P-31.1.4.2, P-31.1.4.3, P-14.4), then the one that is no mirror image, then the first by the alphabet.
 * Where that one is not read back (an epoxide's hand on a place whose hand the parent implies) the next is taken.
 */
function onLaid(m: IdentityInput, lists: readonly Laying[][], of: ByClass["of"], reads: (name: string) => boolean): ByClass | { none: string } {
  // (one writer for each way the structure is drawn)
  const writers = new Map<string, Writer>();
  const none: string[] = [];
  let best: ByClass | null = null;
  for (const ways of lists) {
    const made = ways.flatMap(({ m: as, s, turned }) => {
      const key = `${turned} ${as.bonds.map((b) => b.order).join("")}`;
      try {
        const writer = writers.get(key) ?? new Writer(as, false, undefined, true);
        writers.set(key, writer);
        // (tropinone laid on its parent the other way round is its own mirror image, and no "ent-")
        const ent = !!turned && identity(as).text !== identity(m).text;
        const { name, by } = writer.onSteroid(of === "steroid" ? s : { ...s, natural: true });
        return [{ name: (ent ? MIRROR : "") + name, by, ent, operations: s.operations }];
      } catch (e) {
        if (!(e instanceof NoName)) throw e;
        none.push(e.message);
        return [];
      }
    });
    made.sort((p, q) => p.by.map((x, i) => lower(x, q.by[i])).find((d) => d) || Number(p.ent) - Number(q.ent) || (p.name < q.name ? -1 : p.name > q.name ? 1 : 0));
    for (const { name, operations } of made) {
      const own: ByClass = { name, sure: false, of, operations };
      if (reads(name)) return own;
      best ??= own;
    }
  }
  return best ?? { none: none.sort()[0] };
}

/** The semisystematic name of a steroid, or the name of a carbohydrate, beside the systematic one of `writeName`, or why there is none; no such name is said to be the preferred one (P-100). */
export function writeClassName(input: IdentityInput): { name: string } | { none: string } {
  const made = steroidDrafted(input);
  if ("none" in made) return made;
  return readsBack(made.name, input) ? { name: made.name } : { none: say.noName };
}

/** The name of a structure, or why there is none. */
export function writeName(drawn: IdentityInput): NameWritten {
  try { return nameOf(drawn); } finally { forgetAsked(); }
}

function nameOf(drawn: IdentityInput): NameWritten {
  const input = withTied(drawn);
  // (a peptide by its residues, P-103.3: no name of the chapter on natural products is said to be the preferred one, P-100)
  const chain = peptideDrafted(input);
  if (chain && readsBack(chain, input)) return { name: chain, preferred: false };
  const made = bySystem(input);
  const meant = "none" in made ? handsMeant(input) : null;
  const other = meant && bySystem(meant);
  return other && "name" in other ? other : made;
}

/** The name by the systematic rules, of a peptide too. */
const byRoad = <T extends { name: string; sure: boolean } | { none: string } | null>(road: string, made: T): T => (made && "name" in made ? { ...made, sure: made.sure && onRoad("whole", road) } : made);

/** Whether each charge and each hand of the whole structure is of a kind that stands on a road. */
function chargesAndHands(m: IdentityInput): boolean {
  const near: { to: number; order: number }[][] = m.atoms.map(() => []);
  for (const { a, b, order } of m.bonds) { near[a].push({ to: b, order }); near[b].push({ to: a, order }); }
  return m.atoms.every((a, i) => (!a.charge || onRoad("charge", chargeKind(m.atoms, near, i))) && (!a.tetra || onRoad("hand", `${a.el}${a.charge ? "+" : ""}`))) &&
    m.bonds.every((b) => !b.stereo || onRoad("hand", [m.atoms[b.a].el, m.atoms[b.b].el].sort().join("=")));
}

/** The name of a cation of sulfur, phosphorus or their kin whose atom is in a chain by replacement, or of its salt: "3,12-dimethyl-6,9-dioxa-3,12-dithiatetradecane-3,12-diium" (P-73.4). Null where no chain has one. */
function cationsInRow(m: IdentityInput, none: string | null): string | null {
  const own = (ion: IdentityInput): string | null => orNull(() => {
    const charged = ion.atoms.flatMap((a, i) => (a.charge ? [i] : []));
    // (a cation on nitrogen comes before these, P-73.7 (c))
    if (!charged.length || charged.some((i) => ion.atoms[i].charge !== 1 || ion.atoms[i].el === "N") || !hasRows(ion, nearOf(ion), ringedOf(ion), true)) return null;
    // (the parent is the one that the compound has without the charges, until the chain is found)
    const { name, way } = new Writer(ion, false, discharged(ion, charged), true, undefined, undefined, false, false, "cations").name();
    const at = charged.flatMap((i) => { const k = way ? way.atoms.indexOf(i) : -1; return k < 0 ? [] : [way!.locants[k]]; }).sort(byLocant);
    return at.length ? `${at.length > 1 ? name : name.replace(/e$/, "")}-${at.join()}-${at.length > 1 ? times(at.length, false) : ""}${CATION}` : null;
  });
  if (none === say.noIons) return own(m);
  if (none !== say.noSeveral) return null;
  // (only where one has such a name: the salt has its usual name of the other way)
  if (!partsOf(m).some((ion) => ion.atoms.some((a) => a.charge === 1) && own(ion))) return null;
  const found: string[] = [];
  const salt = saltWritten(m, drafted, (n, grouped = false) => times(n, grouped), (ion) => { const name = own(ion); if (name) found.push(name); return name ? { name, sure: false } : null; });
  return "name" in salt && found.length ? salt.name : null;
}
const CATION = TABLE.find((r) => r.kind === "ion" && r.value === 1)!.word;

/**
 * A name with a chain by replacement, its parent's or a group's, where four units or more of other atoms than carbon are in one (P-51.4.1.1). Which
 * parts of it the rules leave open is not asked, and it is not said to be the preferred one.
 */
function byRows(input: IdentityInput): string | null {
  const ways = input.atoms.some((a) => a.charge === 1) ? drawingsIn(input).named : [];
  if (ways.length < 2 || ways.length > MOST_DRAWINGS) return byRowsAsDrawn(ways[0] ?? input);
  const named = ofDrawings(ways.map((w) => { const name = byRowsAsDrawn(w); return name ? { name, sure: false } : { none: say.noName }; }));
  return "name" in named ? named.name : null;
}

function byRowsAsDrawn(input: IdentityInput): string | null {
  const m = doublesDrawn(hydrogensFolded(input));
  const none = m.groups?.length || withoutIsotopes(m) ? say.noName : unsaid(m);
  const draft = (of: IdentityInput, seen?: Likeness) => orNull(() => {
    const writer = new Writer(of, false, seen, true, undefined, undefined, false, false, true);
    const { name, way } = writer.name();
    return writer.rowed ? { name, way, sure: false, rowed: writer.rowed } : null;
  });
  let made = none ? cationsInRow(m, none) : draft(m)?.name ?? null;
  if (!made && (none === say.noIons || none === say.noSeveral) && hasRows(m, nearOf(m), ringedOf(m))) {
    // (an ion has the name of the compound without its charge, P-73.4, and a salt those of its ions)
    const rows: string[] = [];
    const named = none === say.noIons ? ionWritten : saltWritten;
    const ion = named(m, (of, four, seen) => {
      const own = unsaid(doublesDrawn(of), four) ? null : draft(doublesDrawn(of), seen);
      if (own) rows.push(own.rowed);
      return own ?? drafted(of, four, seen);
    }, (n, grouped = false) => times(n, grouped));
    // (where such a chain's name was of no use here, the ion has its usual one)
    made = "name" in ion && rows.some((w) => ion.name.includes(w)) ? ion.name : null;
  }
  return made && readsBack(made, input) ? made : null;
}

/** An ion of an amino acid, alone or in a salt, where the acid itself has no name said to be the preferred one (P-100): then neither has its ion. */
function ionOfAminoAcid(m: IdentityInput): boolean {
  const near = nearOf(m);
  const el = (i: number, of: string) => m.atoms[i].el === of;
  const acid = (c: number) => el(c, "C") && near[c].some((n) => n.order === 2 && el(n.to, "O")) && near[c].some((n) => n.order === 1 && el(n.to, "O") && near[n.to].length === 1);
  if (!m.atoms.some((a) => a.charge) || !m.atoms.some((_, c) => acid(c) && near[c].some((a) => el(a.to, "C") && near[a.to].some((n) => el(n.to, "N"))))) return false;
  // (whichever N the charge is drawn on: on one with no hydrogen it does not go by itself)
  const plainOf = (p: IdentityInput) => { const { named, others } = drawingsOf(p); return [p, ...named, ...others].map(withoutCharge).find((x) => !unsaid(x)); };
  return partsOf(m).some((p) => { const plain = p.atoms.some((a) => a.charge) && p.atoms.some((a) => a.el === "N") ? plainOf(p) : null; const made = plain ? bySystem(plain) : null; return !!made && "name" in made && !made.preferred; });
}

function bySystem(input: IdentityInput): NameWritten {
  const rowed = byRows(input);
  if (rowed) return { name: rowed, preferred: false };
  const first = drafted(input);
  if ("none" in first) return first;
  const light = withoutIsotopes(hydrogensFolded(input));
  const reads = readsBack(first.name, input);
  // (one that does not read back: the like rings named one on the other, then a bridged fused system by von Baeyer's name)
  const others = reads ? [] : [() => draftedApart(input), () => (rings(input) > 2 ? drafted(input, false, undefined, undefined, true) : null)];
  let made = reads ? first : null;
  for (const other of others) {
    const next = made ? null : other();
    if (next && "name" in next && next.name !== first.name && readsBack(next.name, input)) made = { ...next, sure: false };
  }
  if (!made) return { none: light ? say.noIsotopes : say.noName };
  // (no name of a compound without carbon is said to be the preferred one, P-12.2)
  return { name: made.name, preferred: made.sure && chargesAndHands(doublesDrawn(hydrogensFolded(light?.plain ?? input))) && (!light || onRoad("whole", "isotopes")) && input.atoms.some((a) => a.el === "C") && !oxideBeside(input, made.name) && !("name" in lipidDrafted(input)) && ![natural, ofAminoAcid, onNamedSkeleton, (m: IdentityInput) => endOfAminoAcid(doublesDrawn(m))].some((of) => of(hydrogensFolded(light?.plain ?? input))) && !ionOfAminoAcid(hydrogensFolded(light?.plain ?? input)) };
}

/** Of the names of a structure, which way it is made: by the systematic rules, or by those of its class (steroids, sugars, peptides and the others of P-100). */
export type NameKind = "systematic" | "class";
/** All the names Meno writes for a structure, the one to be given first at the head, no name twice; or why there is none. */
export type NamesWritten = { names: readonly { name: string; preferred: boolean; kind: NameKind }[] } | { none: string };

/** Whether an aldehyde group stands beside a carbon atom with nitrogen, and one OH group at most on the chain from there: an amino acid's, where a sugar has more. */
const aminoAldehyde = ({ atoms, bonds }: IdentityInput): boolean => {
  const on = (a: number, el: string, order?: number) => bonds.flatMap((b) => ((b.a !== a && b.b !== a) || (order && b.order !== order) ? [] : [b.a === a ? b.b : b.a])).filter((x) => atoms[x].el === el);
  return atoms.some((c, i) => {
    if (c.el !== "C" || !on(i, "O", 2).length || on(i, "O", 1).length || on(i, "N").length) return false;
    const near = on(i, "C");
    if (near.length !== 1 || !on(near[0], "N").length) return false;
    const chain = [...near];
    for (const x of chain) for (const y of on(x, "C")) if (y !== i && !chain.includes(y)) chain.push(y);
    return chain.filter((x) => on(x, "O", 1).length).length < 2;
  });
};

/** The name of a structure's class that reads back to it, and what it is made on; null where there is none. */
export const nameByClass = (input: IdentityInput): ByClass | null =>
  // (coenzyme A before the nucleoside that is in it; the aldehyde of an amino acid, P-103.2.8, before the open chain of an aminodeoxy sugar)
  (aminoAldehyde(input) ? [lipidDrafted, aminoDrafted, steroidDrafted] : [lipidDrafted, steroidDrafted, aminoDrafted]).reduce<ByClass | null>((found, draft) => {
    const made = found ? null : draft(input);
    return made && "name" in made && (readsBack(made.name, input) || (draft === aminoDrafted && input.atoms.some((a) => a.charge) && readsButForHydrons(made.name, input))) ? made : found;
  }, null);

/** Whether the name of its class is given before the systematic one: for sugars, nucleosides, amino acids, peptides and anthocyanidins always, on a parent of Table 10.1 or Appendix 3 with one change of its skeleton at most. */
export const classFirst = ({ of, operations }: Pick<ByClass, "of" | "operations">): boolean => of === "sugar" || of === "amino acid" || of === "anthocyanidin or its glycoside" || of === "lipid or coenzyme" || operations <= 1;

/**
 * The names of a structure, that of its class and the systematic one, the one to be given first at the head. Neither is said to be the
 * preferred one where there is one of its class: the rules name no preferred one for such compounds (P-100).
 */
export function writeNames(drawn: IdentityInput): NamesWritten {
  try { return namesOfDrawn(drawn); } finally { forgetAsked(); }
}

function namesOfDrawn(drawn: IdentityInput): NamesWritten {
  const input = withTied(drawn);
  const made = namesOf(input);
  // (a structure with no name as it is drawn: a hand drawn may say one that is not, or nothing)
  const meant = "none" in made ? handsMeant(input) : null;
  const other = meant && namesOf(meant);
  return other && "names" in other ? other : made;
}

/** The names of a small compound that has one of its own and another beside it: "carbon dioxide" and the one by rule, the preferred one and "hydrogen cyanide". Null for every other. */
function smallBeside(input: IdentityInput): NamesWritten | null {
  const small = smallNames(input);
  if (!small || (small.name && !small.second && !input.atoms.some((a) => a.el === "C"))) return null;
  const first = bySystem(input);
  const byRule = small.second || small.preferred ? null : draftedByRule(input);
  const other = small.second ?? (byRule && "name" in byRule ? byRule.name : null);
  if ("none" in first || !other || other === first.name || !readsBack(other, input)) return null;
  // (the one that is no name by the rules for organic compounds is of the other kind, for two names are told apart by it)
  const common = { preferred: false, kind: "class" as const };
  return { names: small.second ? [{ ...first, kind: "systematic" }, { name: other, ...common }] : [{ name: first.name, ...common }, { name: other, preferred: false, kind: "systematic" }] };
}

function namesOf(input: IdentityInput): NamesWritten {
  const small = smallBeside(input);
  if (small) return small;
  const own = nameByClass(input);
  const made = bySystem(input);
  const system = "name" in made && made.name !== own?.name ? [{ ...made, preferred: made.preferred && !own, kind: "systematic" as const }] : [];
  if (!own) return system.length ? { names: system } : { none: (made as { none: string }).none };
  const byClass = { name: own.name, preferred: false, kind: "class" as const };
  return { names: classFirst(own) ? [byClass, ...system] : [...system, byClass] };
}
