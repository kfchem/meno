/**
 * What the chemist is to know of the bond orders a molecule in 3D was given from a SMILES (docs/WORKSPACE.md, *Given from a SMILES*), as the
 * card that gave them says it: the orders are taken, and each sentence names what the molecule's file shows otherwise, or does not show, with
 * the atoms it is about. First what may make them another compound's - bonds of other lengths, a bond to a residue the SMILES has not, hydrogens
 * the file lacks, a bond to a metal the SMILES has no electrons for - then what was chosen because the SMILES does not tell, then what was not compared. Pure.
 */
import { disagreement, type LengthOff, type RingOff, type Told } from "../../../../lib/chem/lengthsOff";
import type { Bare, Elsewhere, Round, SmilesOrders, States, Unclear } from "../../../../lib/chem/ordersFromSmiles";

/** What is said, as far as it goes: of any of these, where it is given. */
export type ToSay = Partial<Pick<SmilesOrders, "unclear" | "bare" | "lengths" | "states" | "leftOut" | "against" | "contacts" | "shared" | "elsewhere" | "arranged" | "isotopes" | "radicals">>;
type Name = (atom: number) => string;

/** Names as a sentence lists them: "C4", "C4 and C7", "C4, C7 and C9". */
const listed = (names: readonly string[], and = "and") => (names.length > 1 ? `${names.slice(0, -1).join(", ")} ${and} ${names[names.length - 1]}` : names[0]);
const capital = (x: string) => x[0].toUpperCase() + x.slice(1);

/**
 * All of it in one text, that starts by saying that the orders are given; null where there is nothing to know. `name`, what an atom is
 * called; `called`, what the molecule is ("the ligand"); `out`, its bonds to atoms outside it.
 */
export function ordersSaid(r: ToSay, name: Name, called: string, out: Round["out"] = []): string | null {
  // (an unpaired electron shared with a metal, that a group alike could as well have: both in one sentence)
  const taken = (atom: number) => (r.shared ?? []).find((x) => x.atom === atom);
  const elsewhere = (r.elsewhere ?? []).flatMap((x) => {
    const its = x.has === "doublet" ? x.on.flatMap((i) => taken(i) ?? []) : [];
    return [...(its.length ? [{ x, its }] : []), ...(its.length < x.on.length ? [{ x: { ...x, on: x.on.filter((i) => !its.some((y) => y.atom === i)) }, its: [] }] : [])];
  });
  const shared = (r.shared ?? []).filter((y) => !elsewhere.some(({ its }) => its.includes(y)));
  const said = [
    ...(r.lengths ? lengthsSaid(r.lengths, name, called, out) : []),
    ...(r.bare?.length ? [bareSaid(r.bare, name)] : []),
    ...(r.against ?? []).map(({ metal, atom }) => `${name(atom)} is as near ${name(metal)} as a bonded atom, and has no electrons in the SMILES for a bond to it: the SMILES and ${called} do not agree there. The two stay bonded.`),
    ...(r.states ?? []).map((x) => statesSaid(x, name)),
    ...(r.leftOut ?? []).map(({ metal, atom }) => `${name(atom)} lies near ${name(metal)}, and has no electron pair to lend it: the two are not bonded.`),
    ...(r.contacts ?? []).map(([a, b]) => `${name(a)} and ${name(b)} lie as near each other as bonded metals, and the SMILES writes them apart: they stay bonded, by a single bond.`),
    ...(shared.length ? [`${sharedSaid(shared, name)}.`] : []),
    ...pairsSaid(r.radicals ?? [], name),
    ...unclearSaid(r.unclear ?? [], name, called),
    ...elsewhere.map(({ x, its }) => (its.length ? `${sharedSaid(its, name)}, ${x.against ? "but the bond lengths speak for" : "and could as well be on"} ${listed(x.or.map(name), "or")}: ${ALIKE}` : x.has === "triplet" && r.radicals && !x.on.some((i) => r.radicals![i]) ? pairElsewhereSaid(x, name) : elsewhereSaid(x, name, x.on.every((i) => r.radicals?.[i] === "singlet")))),
    ...(r.arranged?.length ? [`how the ligands stand round ${listed(r.arranged.map(name))} is not compared with the SMILES.`] : []),
    ...(r.isotopes ? ["the isotopes of the SMILES are left out."] : []),
  ];
  return said.length ? ["The bond orders are given.", ...said.map(capital)].join(" ") : null;
}

/** At most so many bonds by their names; more are counted. */
const MOST_NAMED = 3;

/**
 * What the chemist is to know of bond orders estimated from distances where some rest on none: the bonds that are longer or shorter than
 * any bond of their two atoms (`off`), by name and length.
 */
export function guessedSaid(off: readonly { bond: string; length: number }[]): string {
  const more = off.length - MOST_NAMED;
  const named = off.slice(0, more > 0 ? MOST_NAMED : undefined).map((x) => `${x.bond} (${x.length.toFixed(2)} Å)`);
  const one = off.length === 1;
  return `${listed([...named, ...(more > 0 ? [`${more} more`] : [])])} ${one ? "is" : "are"} too long or too short for a bond, so the bond orders beside ${one ? "it" : "them"} are a guess. Check them, or undo and give them from a SMILES.`;
}

const lengthOf: Record<Told, string> = { 1: "the length of a single bond", 1.5: "a length between a single and a double bond's", 2: "the length of a double bond", 3: "the length of a triple bond" };
const orderOf: Record<Told, string> = { 1: "a single one", 1.5: "an aromatic one", 2: "a double one", 3: "a triple one" };
const bondsOf: Record<Told, string> = { 1: "single bonds", 1.5: "aromatic bonds", 2: "double bonds", 3: "triple bonds" };

/** Rings of other lengths than their orders', at most so many by their atoms; more are counted. */
const MOST_RINGS = 2;

/** Bonds whose lengths are not their orders': those beside a bond to a residue first, as the SMILES of what the ligand was before it reacted; then whole rings, then the rest by the one farthest off. */
function lengthsSaid(lengths: SmilesOrders["lengths"], name: Name, called: string, out: Round["out"]): string[] {
  const off = disagreement(lengths);
  if (!off) return [];
  const ends = (x: LengthOff) => [lengths.bonds[x.bond].a, lengths.bonds[x.bond].b].sort((p, q) => p - q);
  const bond = (x: LengthOff) => ends(x).map(name).join("-");
  // (a double bond that an atom outside was added to: single now)
  const added = off.bonds.flatMap((x) => {
    const held = x.given > x.fits && x.given >= 2 ? out.find((b) => ends(x).includes(b.atom)) : undefined;
    return held ? [{ x, held }] : [];
  });
  const rings = off.rings.filter((r) => !added.some(({ x }) => ends(x).every((i) => r.atoms.includes(i))));
  const inRing = (x: LengthOff) => rings.some((r) => ends(x).every((i) => r.atoms.includes(i)));
  const rest = off.bonds.filter((x) => !inRing(x) && !added.some((y) => y.x === x));
  const said = added.map(({ x, held }) => `${name(held.atom)} is bonded to ${held.to}, and ${bond(x)} is ${x.length.toFixed(2)} Å long, ${lengthOf[x.fits]}, where the SMILES has ${orderOf[x.given]}: write the SMILES as it is bonded.`);
  // (most of the molecule: by the one farthest off alone, but where one ring or two are all of it)
  const most = off.most && (rest.length > 0 || rings.length > MOST_RINGS);
  const [worst] = most ? off.bonds.filter((x) => !added.some((y) => y.x === x)) : rest;
  const which = worst && `${worst.length.toFixed(2)} Å, ${lengthOf[worst.fits]}, where the SMILES has ${orderOf[worst.given]}`;
  const others = said.length || rings.length;
  const told = most
    ? [`most bond lengths do not fit the SMILES, ${bond(worst)} most of all: ${which}.`]
    : [
        ...rings.slice(0, MOST_RINGS).map((r) => ringSaid(r, name)),
        ...(rings.length > MOST_RINGS ? [`${rings.length - MOST_RINGS} more ${rings.length - MOST_RINGS === 1 ? "ring has" : "rings have"} other bond lengths than the SMILES's.`] : []),
        ...(rest.length === 1 ? [`${bond(worst)} is ${worst.length.toFixed(2)} Å long, ${lengthOf[worst.fits]}, where the SMILES has ${orderOf[worst.given]}.`] : []),
        ...(rest.length > 1 ? [`the lengths of ${rest.length} ${others ? "other " : ""}bonds do not fit the SMILES, ${bond(worst)} most of all: ${which}.`] : []),
      ];
  return [...said, ...told, ...(told.length ? [`${called} may be another compound than the SMILES's, or its coordinates may be rough there.`] : [])];
}

function ringSaid({ atoms, given, fits, off }: RingOff, name: Name): string {
  const ring = `the ring of ${listed(atoms.map(name))}`;
  if (given && fits && off < atoms.length) return `${off} of the ${atoms.length} bonds of ${ring} have ${lengthOf[fits]}, where the SMILES has ${bondsOf[given]}.`;
  return given && fits ? `${ring} has the bond lengths of ${bondsOf[fits]}, where the SMILES has ${bondsOf[given]}.` : `${ring} has other bond lengths than the SMILES's orders.`;
}

/** The atoms the SMILES gives hydrogens that the file does not show, all in one sentence, and what they may mean. */
function bareSaid(bare: readonly Bare[], name: Name): string {
  const one = bare.length === 1;
  const names = listed(bare.map((b) => name(b.atom)));
  const alike = bare.every((b) => !b.has && b.given === bare[0].given);
  const has = alike
    ? `${names} ${one ? "has" : "have"} no hydrogen in the file, and the SMILES gives ${one ? "it" : "them"} ${bare[0].given === 1 ? "one" : bare[0].given}${one ? "" : " each"}`
    : `${names} ${one ? "has" : "have"} fewer hydrogens in the file than the SMILES gives ${one ? "it" : "them"}: ${listed(bare.map((b) => `${one ? "" : `${name(b.atom)} `}${b.has || "none"} of ${b.given}`))}`;
  return `${has}. The file may leave ${one && bare[0].given - bare[0].has === 1 ? "it" : "them"} out, or the molecule be another tautomer or protonated another way.`;
}

const chargeOf = (q: number) => (q ? `${Math.abs(q)}${q > 0 ? "+" : "−"}` : "0");

/** Like metals of different charges, which the SMILES ties to none of them: what each is given, and by what. */
function statesSaid({ of, byAnions }: States, name: Name): string {
  const each = listed(of.map((x, k) => `${name(x.atom)} ${k ? "" : "is given "}${chargeOf(x.charge)}`));
  return `the SMILES writes ${listed(of.map((x) => name(x.atom)))} apart from their ligands, and does not say which has which charge: ${each}${byAnions ? ", by the charges of the anions bonded to each" : ""}.`;
}

/** Atoms with two electrons in no bond, of which the SMILES does not say whether they are paired. */
function pairsSaid(radicals: NonNullable<ToSay["radicals"]>, name: Name): string[] {
  const of = radicals.flatMap((r, i) => (r === "triplet" ? [name(i)] : []));
  const one = of.length === 1;
  return of.length ? [`${listed(of)} ${one ? "has" : "have"} two electrons in no bond, and the SMILES does not say whether they are paired: ${one ? "it is taken as a triplet" : "they are taken as triplets"}.`] : [];
}

/** Atoms the SMILES writes with an unpaired electron, bonded to a metal: whose bond it is taken to be in, as a sentence begins. */
function sharedSaid(shared: NonNullable<ToSay["shared"]>, name: Name): string {
  const one = shared.length === 1;
  const metals = [...new Set(shared.map((x) => x.metal))];
  const pairs = shared.map((x) => `${name(x.atom)} with ${name(x.metal)}`);
  const which = metals.length === 1 ? `${listed(shared.map((x) => name(x.atom)))} ${one ? "is" : "are"} taken as shared with ${name(metals[0])}` : `these atoms are taken as shared with their metals: ${listed(pairs)}`;
  return `the unpaired ${one ? "electron" : "electrons"} of ${which}, in ${one ? "a single bond" : "single bonds"}`;
}

/** Why something that is put on one group could be on another. */
const ALIKE = "these groups are alike in the SMILES, and the file shows no hydrogen to tell them by.";

/** A carbene's two electrons, lent to a metal as a pair, that groups alike could as well have. */
function pairElsewhereSaid({ on, or }: Elsewhere, name: Name): string {
  const one = on.length === 1;
  return `the electron ${one ? "pair" : "pairs"} that ${listed(on.map(name))} ${one ? "lends" : "lend"} could as well be ${one ? "that" : "those"} of ${listed(or.map(name), "or")}: ${ALIKE}`;
}

/** Charges, or unpaired electrons, that groups alike could as well have; or whose place metals have decided, between groups that are both at one, or where the lengths speak for another. */
function elsewhereSaid({ has, on, or, metals, against }: Elsewhere, name: Name, paired = false): string {
  const one = on.length === 1;
  // (a carbene's two that are its pair, an N-heterocyclic carbene's: one electron pair, none unpaired)
  if (has === "triplet" && paired && !metals) return `the electron ${one ? "pair" : "pairs"} on ${listed(on.map(name))} could as well be on ${listed(or.map(name), "or")}: ${ALIKE}`;
  const [what, its] = typeof has === "number" ? [Math.abs(has) > 1 ? `${chargeOf(has)} ` : has > 0 ? "plus " : "minus ", "charge"] : [has === "doublet" ? "unpaired " : "two unpaired ", one && has === "doublet" ? "electron" : "electrons"];
  const these = `the ${what}${its}${its === "charge" && !one ? "s" : ""}`;
  const [here, there] = [listed(on.map(name)), listed(or.map(name), "or")];
  if (!metals) return `${these} on ${here} could as well be on ${there}: ${ALIKE}`;
  const given = `${these} ${one && !(has === "triplet") ? "is" : "are"} given to ${here}`;
  if (against) return `${given}, which ${one ? "is" : "are"} bonded to ${listed(metals.map(name))}, but the bond lengths speak for ${there}: ${ALIKE}`;
  return `${given} for ${one ? `its bond${metals.length === 1 ? "" : "s"}` : "their bonds"} to ${listed(metals.map(name))}, and could be on ${there} as well: ${ALIKE}`;
}

/**
 * The configurations a SMILES writes that the molecule's places do not show clearly: a centre that lies nearly flat is no reason to refuse
 * the orders, but the molecule in 3D may be another stereoisomer than the SMILES's. First those that lean to the opposite one, said as such.
 */
function unclearSaid(unclear: readonly Unclear[], name: Name, called: string): string[] {
  const bond = (x: Unclear) => x.kind === "double";
  const other = `the opposite configuration from the SMILES's: ${called} in 3D may be another stereoisomer.`;
  const taken = (many: boolean) => (many ? "they are taken as the SMILES writes them." : "it is taken as the SMILES writes it.");
  const turned = "turned about half way between cis and trans in the coordinates";
  const lines: [which: (x: Unclear) => boolean, said: (names: string, many: boolean) => string][] = [
    [(x) => x.leans === "opposite" && !bond(x), (n, many) => `${n} ${many ? "are" : "is"} nearly flat in the coordinates, and ${many ? "lean" : "leans"} to ${other}`],
    [(x) => x.leans === "opposite" && bond(x), (n, many) => `${n} ${many ? "are" : "is"} ${turned}, and ${many ? "lean" : "leans"} to ${other}`],
    [(x) => x.leans === "written" && !bond(x), (n, many) => `${n} ${many ? "are" : "is"} nearly flat in the coordinates, which do not show ${many ? "their configurations" : "its configuration"} clearly: ${taken(many)}`],
    [(x) => x.leans === "written" && bond(x), (n, many) => `${n} ${many ? "are" : "is"} ${turned}: ${taken(many)}`],
    [(x) => x.leans === "neither", (n, many) => `the coordinates do not show the ${many ? "configurations" : "configuration"} of ${n}: ${taken(many)}`],
  ];
  return lines.flatMap(([which, said]) => {
    const of = unclear.filter(which).map((x) => (bond(x) ? `the double bond ${x.atoms.map(name).join("=")}` : name(x.atoms[0])));
    return of.length ? [said(listed(of), of.length > 1)] : [];
  });
}
