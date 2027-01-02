/**
 * A name read: every structure it can be the name of, none chosen, or what stopped the reading and where. The one entry for reading.
 * Two readings that are one compound (`identity`) are one reading.
 */
import { alkaloidSaid } from "./alkaloids";
import { cipLabels, impossibleCentres } from "../cip";
import { identity, type IdentityGroup, type IdentityInput } from "../identity";
import { tiesOf } from "../perception/stereo/ties";
import { smilesWritten } from "../smiles";
import { blockWritten } from "../smilesBlock";
import { Builder, NotBuilt, type Fault, type Mark, type Piece, type WordHands } from "./build";
import { derivedRead, oxidized, type Oxygens } from "./derive";
import { estersOfWhole } from "./wholeSugars";
import { Grammar, OverBudget, type Whole } from "./grammar";
import { onOxygens, onlyEsters } from "./glycerides";
import { asZwitterion, chargesInWords, numbered, oneGroupOnly, orIon } from "./ions";
import { coenzymeNamed } from "./coenzymes";
import { nucleosideNamed } from "./nucleosides";
import { peptideNamed, residuesApart } from "./peptides";
import * as say from "./refusals";
import { AMINOXIDE, ZWITTERION } from "./table/ions";
import { ADDUCT } from "./table/simple";
import { beside, chargeOf, onPlacesOfWord, saltRead, withCharge, type Role } from "./salts";
import { signRead } from "./signs";
import { simpleNamed } from "./simple";
import { steroidSaid } from "./steroidNames";
import { heavyWords, isotopesAt, onHydrides, onWhole, saidOfWhole } from "./isotopes";
import { ketalized, type Ketals } from "./ketals";
import { leastGroups } from "./leastGroups";
import { asOximes, lettersTurned, notAsSaid, settledInWhole, turnedAsSaid, type Lettered } from "./letters";
import { inRow, lettersMeant } from "./lettersInFront";
import { onHydroxy, onPlaces, saysPlaces, type OnHydroxy } from "./onHydroxy";
import { hasNoHand } from "./noHand";
import { primesMeant } from "./primes";
import { handBesideAcid } from "./handBesideAcid";
import { OLDER_WORDS } from "./table/olderWords";
import { inositolNamed } from "./inositols";
import { phospholipidNamed } from "./phospholipids";
import { invertedRead } from "./inverted";
import { sphingoidNamed } from "./sphingoids";
import { groupsAfterName, NoSugar, sugarNamed, PLACED_NUCLEOSIDE } from "./sugars";
import { sugarNucleotideNamed } from "./sugarNucleotides";
import { AROMATIC_NAMES } from "./table/aromaticNames";
import { ALKALOIDS } from "./table/alkaloids";
import { otherwise, understood } from "./understood";
import { onTheirNitrogen } from "./unplacedOnNitrogen";
import { onEnds } from "./meantOnEnds";
import { ANION_OF_ACID, MEANT_FIRST, THIO_EITHER_WAY, THIOL_OF_NOTHING, TOLUENE, UNCLEAR, WHOLE_ON_EACH, WORDS_MEANT_FIRST } from "./table/everyday";
import { STEROID_NAMES } from "./table/steroidNames";
import { TABLE } from "./table/index";
import { ESTER_OF_SEVERAL, GLYCOSIDE, GLYCOSYL, NO_HYDROXY, TERPENYLS } from "./table/understood";
import { glycosylOnOxygen } from "./glycosylOnOxygen";
import { KEPT_CAPITALS } from "./table/nucleosides";
import { HANDS_OF_ACIDS } from "./table/sugars";
import { handOfSide } from "./stereoparents";
import { MIRROR } from "./table/naturalParents";
import { ENDS_IN_ACID, ENDS_IN_AMIDE, GLYCOSYL_ON, handAtWord, letterAtWord } from "./table/amino";
import { mayBeOne, skeletonOf } from "./skeleton";
import { spaceLeftOut } from "./spaces";
import { textOf, Words } from "./words";

/** A name that ends as a flavonoid's cation does, "cyanidin", "...flavylium". */
const CATION_NAMED = new RegExp(`(?:${AROMATIC_NAMES.filter((r) => r.ion === "cation").map((r) => r.word).join("|")}|flavylium)$`, "i");

export type Reading = { smiles: string; input: IdentityInput; identity: string };
/** Why nothing was read: the sentence, and the place in the text as typed. */
export type Stopped = { said: string; at: number; to: number };
export type NameRead = { readings: Reading[] } | { stopped: Stopped };

/** Names with a reader of their own, the longest first: said where one stops among its letters because of what stands beside it. */
const KEPT = [...Object.keys(ALKALOIDS), ...Object.keys(STEROID_NAMES)].sort((a, b) => b.length - a.length);

/**
 * What has been read for the name being asked, by what was asked: one name asks for the same piece many times, as what it is read by has
 * each of its ways to part it. Kept until the name's own reading is done, and by nothing changed.
 */
let asked: Map<string, NameRead> | null = null;
function once(key: string, read: () => NameRead): NameRead {
  const known = asked?.get(key);
  if (known) return known;
  // (a name that is asked for while it is being read is read by nothing but itself: "N-allyl mercaptan", its words apart and together by turns)
  asked?.set(key, { stopped: { said: say.notBeside(key.replace(/^whole |^given (?:true|false) /, "")), at: 0, to: 0 } });
  const made = read();
  asked?.set(key, made);
  return made;
}

export function readName(typed: string): NameRead {
  if (asked) return readAsked(typed);
  asked = new Map();
  try {
    const read = readAsked(typed);
    return "stopped" in read ? read : { readings: read.readings.map(({ smiles, input, identity: text }) => ({ smiles, input, identity: text })) };
  } finally {
    asked = null;
  }
}
/** A name whose last word is in brackets as a whole, a letter before it, without these: "methyl (S)-(benzenesulfinate)" (P-93.2.1, P-93.2.4). Null for any other. */
function insideWhole(typed: string): string | null {
  const m = /^((?:.* )?\([RS]\)-)([([{])(.+)[)\]}]$/.exec(typed.trim());
  if (!m) return null;
  let deep = 1;
  for (const c of m[3]) if ((deep += /[([{]/.test(c) ? 1 : /[)\]}]/.test(c) ? -1 : 0) === 0) return null;
  return deep === 1 ? m[1] + m[3] : null;
}
/** A letter before brackets round all the words of an ester with its places on O and S, moved to the acid's own word, which it is of: "sodium (R)-(O-methyl O-phenyl phosphorothioate)" (P-93.2.4). Null for any other. */
function beforeAcid(typed: string): string | null {
  const inside = insideWhole(typed);
  const m = inside === null ? null : /^((?:.* )?)(\([RS]\)-)((?:[OS]-[^ ]+ )+)([^ ]+)$/.exec(inside);
  return m && m[1] + m[3] + m[2] + m[4];
}
function readAsked(typed: string): NameRead {
  // (each table, as any object of the language, answers to these)
  const own = /constructor|__proto__/i.exec(typed);
  if (own) return { stopped: { said: say.notAWord(typed.slice(0, own.index).trim(), own[0]), at: own.index, to: own.index + own[0].length } };
  // (what stood before the hyphen is lost, and with it where the first group is)
  if (/^\s*-[a-z]{2}/i.test(typed)) return { stopped: { said: say.notAWord("", typed.trim()), at: 0, to: typed.length } };
  const parts = adductRead(typed);
  if (parts) return parts;
  const first = inWords(typed);
  const inside = "stopped" in first ? insideWhole(typed) : null;
  const opened = inside === null ? null : readAsked(inside);
  if (opened && "readings" in opened) return opened;
  const moved = "stopped" in first ? beforeAcid(typed) : null;
  const placed = moved === null ? null : readAsked(moved);
  if (placed && "readings" in placed) return placed;
  const plain = withoutStops(typed);
  const low = "stopped" in first ? fromCapitals(plain) ?? (plain === typed ? null : plain) : null;
  const again = low === null ? first : inWords(low);
  // (what is said of a name that is not read speaks of it as it was typed)
  const read = "stopped" in again ? first : again;
  if ("stopped" in read) return read;
  // (a sign before a name is not passed over where the compound has nothing to turn light with)
  const sign = OF_ROTATION.exec(typed);
  const least = read.readings.map((r) => (r.input.groups ? { ...r, ...sayingGroups(leastGroups(r.input)) } : r));
  const handed = sign ? least.filter((r) => !hasNoHand(r.input)) : least;
  if (sign && !handed.length) return { stopped: { said: say.noHand(sign[1]), at: 0, to: sign[0].length } };
  return { readings: handed };
}
/** The sign of a rotation in front of a name. (That of both says only that it does not turn light, which is so of a compound with no hand.) */
const OF_ROTATION = /^\s*(\([+\u2212-]\))-/;
/** An adduct, "4-nitrobenzoic acid\u2014quinolin-8-ol (1/1)" (P-14.8.1): each part is a name by itself, as many of it as the numbers say; null for any other name. */
function adductRead(typed: string): NameRead | null {
  const said = /^(.+) \((\d{1,2}(?:\/\d{1,2})+)\)$/.exec(typed.trim());
  const names = said?.[1].split(ADDUCT) ?? [];
  const numbers = said?.[2].split("/").map(Number) ?? [];
  if (names.length < 2 || names.length !== numbers.length || numbers.some((n) => !n || n > MOST_OF_A_PART)) return null;
  const all: IdentityInput[] = [];
  for (const [i, name] of names.entries()) {
    const read = readName(name);
    if ("stopped" in read) { const at = typed.indexOf(name); return { stopped: { ...read.stopped, at: at + read.stopped.at, to: at + read.stopped.to } }; }
    if (read.readings.length !== 1) return { stopped: { said: say.unclear(name.trim()), at: typed.indexOf(name), to: typed.indexOf(name) + name.length } };
    for (let k = 0; k < numbers[i]; k++) all.push(read.readings[0].input);
  }
  const input = beside(all);
  return { readings: [{ input, smiles: smilesOf(input), identity: identity(input).text }] };
}
/** How many of one part an adduct has at the most. */
const MOST_OF_A_PART = 24;
/** The name as it stands, or as an index has it, the parent first. */
function inWords(typed: string): NameRead {
  const read = lettered(typed);
  return ("stopped" in read ? invertedRead(typed.trim(), lettered) : null) ?? read;
}
/** The name as it stands, or with the letters in front of it as they are meant, without the primes that only keep a group's numbers apart, or with today's words for older ones. */
function lettered(typed: string): NameRead {
  const read = withIsotopes(typed);
  const meant = "stopped" in read ? lettersMeant(typed, read.stopped.said, withIsotopes) : read;
  if (meant) return meant;
  const name = typed.trim();
  for (const way of [primesMeant(name, withIsotopes), handBesideAcid(name, withIsotopes), ...OLDER_WORDS.map(([at, as]) => name.replace(at, as as string).replace(/^-/, ""))]) {
    const again = way === null || way === name ? read : lettered(way);
    if (!("stopped" in again)) return again;
  }
  return read;
}
/** A name all in capitals, "BETA-D-GLUCOSE", in small letters but for its hands and the short names of nucleotides; null for any other. */
const fromCapitals = (typed: string) => (/[a-z]/.test(typed) || !/[A-Z]{4}/.test(typed) ? null : typed.replace(/[A-Z]{2,}/g, (w) => (KEPT_CAPITALS.test(w) ? w : w.toLowerCase())));
/** An index's letters between full stops, ".beta.-carotene", "(.+-.)-", without them. */
const withoutStops = (typed: string) => typed.replace(/\.([a-z]{2,7}|\+\/?-)\./gi, "$1");
const sayingGroups = (input: IdentityInput) => ({ input, smiles: smilesOf(input) });

/** A name that is not read and says isotopes of the whole is that compound's without them, and they are put on it. */
function withIsotopes(typed: string): NameRead {
  const read = readWhole(typed);
  if (!("stopped" in read)) return read;
  const text = typed.trim();
  // ("succinic acid-2,2,3,3-d4": the places are those before the name)
  const behind = /^(.*[a-z)])-((?:\d+,)*\d+)-d(\d*)$/i.exec(text);
  if (behind) {
    const r = readWhole(`(${behind[2]}-2H${behind[3]})-${behind[1]}`);
    return "stopped" in r ? read : r;
  }
  const words = new Words(textOf(text));
  // (an ion of one word by itself, with the places of its isotopes: "(1-15N)azide")
  const placed = isotopesAt(words.text.as, 0);
  const ion = placed?.isotopes.some((i) => i.locants.length) ? words.at(placed.end, "salt").find((f) => f.end === text.length && f.row.ion) : null;
  const onIon = ion ? onPlacesOfWord(ion.row, placed!.isotopes) : null;
  if (onIon) return { readings: eachOnce(onIon) };
  const heavy = heavyWords(words.text.low);
  if (heavy) {
    const of = readWhole(heavy.name);
    const made = "stopped" in of ? [] : of.readings.map((r) => (heavy.hydrides ? [onHydrides(r.input, heavy.hydrides)] : heavy.each ? onWhole(r.input, heavy.each) : [r.input]));
    return made.length && made.every((m) => m?.[0]) ? { readings: eachOnce(made.flatMap((m) => m as IdentityInput[])) } : read;
  }
  const many = [{ n: 1, end: 0 }, ...words.times(0)].find((t) => DEUTERIO.test(words.text.low.slice(t.end)));
  const said: ReturnType<typeof saidOfWhole> = many
    ? { spans: [[many.end + DEUTERIO.exec(words.text.low.slice(many.end))![0].length, text.length]], each: [[{ el: "H", mass: 2, n: many.n, locants: [] }]] }
    : saidOfWhole(words.text.as);
  const of = said ? readWhole(said.spans.map(([a, b]) => text.slice(a, b)).join("")) : read;
  if (!said || "stopped" in of) return read;
  const made = said.each.flatMap((isotopes) => of.readings.map((r) => onWhole(r.input, isotopes)));
  return made.every((m) => m) && made.length ? { readings: eachOnce(made.flatMap((m) => m!)) } : read;
}
const DEUTERIO = /^deuteri?o(?=[a-z])/;

/** Every reading, and before them what the name is in general use for, where the table says that. */
const readWhole = (typed: string): NameRead => once(`whole ${typed}`, () => wholeNow(typed));
function wholeNow(typed: string): NameRead {
  const low = textOf(typed.trim()).low;
  const word = WORDS_MEANT_FIRST.find(([written]) => written.test(typed.trim()));
  const first = Object.prototype.hasOwnProperty.call(MEANT_FIRST, low) ? MEANT_FIRST[low] : word ? typed.trim().replace(...word) : null;
  const { names, others } = understood(typed.trim()) ?? { names: [], others: true };
  const of = (r: NameRead) => ("stopped" in r ? [] : r.readings);
  const meant = [...(first === null ? [] : [first]), ...names].flatMap((name) => of(readWhole(name)));
  if (meant.length && !others) return { readings: eachOnce(meant.map((r) => r.input)) };
  const given = glycosidesMeant(typed.trim(), wholeOnEach(typed, readGiven(typed)));
  const placed = () => onTheirNitrogen(typed.trim(), given, readWhole, eachOnce);
  const all = "stopped" in given ? given : placed();
  const older = "stopped" in all && !meant.length && !THIOL_OF_NOTHING.test(low) ? otherwise(typed.trim(), readWhole) : null;
  if (older) return older;
  if ("stopped" in all && !meant.length) return placed();
  return meant.length ? { readings: eachOnce([...meant, ...of(all)].map((r) => r.input)) } : all;
}

/** "glucosylphenol" and "phenol glucoside", the sugar's place left out, on the oxygen they are meant on; refused where several could bear it. */
function glycosidesMeant(typed: string, all: NameRead): NameRead {
  const unsaid: NameRead = { stopped: { said: say.whichHydroxy(typed), at: 0, to: typed.length } };
  if (ESTER_OF_SEVERAL.test(typed)) return unsaid;
  if (NO_HYDROXY.test(typed) && (GLYCOSIDE.test(typed) || GLYCOSYL.test(typed))) return { stopped: { said: say.noHydroxyFor(typed), at: 0, to: typed.length } };
  const after = "stopped" in all ? GLYCOSIDE.exec(typed) : null;
  const read = after ? readGiven(`${after[2]}yl-${after[1]}`) : GLYCOSYL.test(typed) ? all : null;
  if (!read || "stopped" in read) return all;
  const moved = read.readings.flatMap((r) => {
    const on = glycosylOnOxygen(r.input);
    return on ? [eachOnce(on)] : [];
  });
  if (!moved.length) return all;
  return moved.some((on) => on.length > 1) ? unsaid : { readings: eachOnce(moved.map(([r]) => r.input)) };
}

/** "4,5-dihydroxymethylpyridine": before the methyl whose place is left out, the whole group on each of the places; after it, where the methyl is at 1 of benzene. */
function wholeOnEach(typed: string, all: NameRead): NameRead {
  if (!WHOLE_ON_EACH.test(typed)) return all;
  const each = readWhole(typed.replace(WHOLE_ON_EACH, "$1$2($3)"));
  // (on a chain the methyls would make the chain itself longer, P-44.3: no such name)
  if ("stopped" in each || each.readings[0].input.bonds.length < each.readings[0].input.atoms.length) return all;
  if ("stopped" in all) return each;
  const atOne = TOLUENE.test(typed.trim()) && !/(?<!\d)1(?!\d)/.test(typed);
  return { readings: eachOnce((atOne ? [...all.readings, ...each.readings] : [...each.readings, ...all.readings]).map((r) => r.input)) };
}

const readGiven = (typed: string, signed = true): NameRead => once(`given ${signed} ${typed}`, () => givenNow(typed, signed));
function givenNow(typed: string, signed: boolean): NameRead {
  const lead = typed.length - typed.trimStart().length;
  const name = typed.trim();
  const stopped = (said: string, at: number, to: number): NameRead => ({ stopped: { said, at: at + lead, to: to + lead } });
  if (!name) return { stopped: { said: say.nothing, at: 0, to: typed.length } };
  const unmatched = bracketFault(textOf(name).as, name);
  if (unmatched) return stopped(unmatched.said, unmatched.at, unmatched.to);
  if (name.toLowerCase().endsWith(ANION_OF_ACID.end)) {
    const ion = readWhole(name.slice(0, -ANION_OF_ACID.end.length) + ANION_OF_ACID.today);
    return "stopped" in ion ? stopped(ion.stopped.said, 0, name.length) : ion;
  }
  const glycosyl = GLYCOSYL_ON.find(([said]) => said.test(name));
  const onSideChain = glycosyl && readWhole(name.replace(glycosyl[0], glycosyl[1]));
  if (onSideChain && !("stopped" in onSideChain)) return onSideChain;
  const bySign = signRead(name, readWhole, (input) => eachOnce([input])[0], signed ? (as) => readGiven(as, false) : null);
  if (bySign) return "stopped" in bySign ? stopped(bySign.stopped.said, bySign.stopped.at, bySign.stopped.to) : bySign;
  const steroid = steroidSaid(name) ?? alkaloidSaid(name);
  if (steroid === "unclear") {
    const on = groupsOnHydroxy(name);
    return on && "ways" in on ? { readings: eachOnce(on.ways) } : stopped(say.unclear(name), 0, name.length);
  }
  if (steroid && typeof steroid !== "string") return stopped(say.hydroxyThere(steroid.taken, steroid.of), 0, name.length);
  if (steroid) {
    const of = readWhole(steroid);
    if ("stopped" in of) return stopped(of.stopped.said, 0, name.length);
    // (named after the alcohol, "cholesterol sulfate", it is the acid first)
    return { readings: [...of.readings.filter((r) => !chargeOf(r.input)), ...of.readings.filter((r) => chargeOf(r.input))] };
  }
  const part = (text: string, role: Role, whole?: true, oxygens?: Oxygens | Ketals | OnHydroxy): ReturnType<typeof saltRead> & {} => {
    const chain = role === "compound" && !whole && !oxygens ? peptide(text) : null;
    if (chain) return chain;
    const r = handedPart(text, role, whole, oxygens);
    return "stopped" in r ? r : { ways: r.readings.map((x) => x.input) };
  };
  const derived = (text: string): ReturnType<typeof derivedRead> => {
    const r = estersOfWhole(text, compound) ?? derivedRead(text, whole, (of, oxygens) => {
      const named = part(of, "compound", undefined, oxygens);
      // (an oxide is a word after the name of an ion too: "pyridin-3-aminium 1-oxide")
      if (!("stopped" in named) || !oxygens || !("at" in oxygens)) return named;
      return (["cation", "anion"] as const).map((ion) => part(of, ion, undefined, oxygens)).find((x) => !("stopped" in x)) ?? named;
    });
    const on = (r && "ways" in r) || !saysPlaces(text) ? null : groupsOnHydroxy(text);
    // (with a hyphen for the space it may be the acid on a ring, "5-hydroxyimidazole-4-acetate")
    return on && ("ways" in on || (!r && text.includes(" "))) ? on : r;
  };
  /** A number that the acid needs for itself is the acid's, "glycerol 2-chlorobenzoate": where the ester is then is not said. */
  const acidsNumber = (text: string, esters: NonNullable<ReturnType<typeof derivedRead>>): typeof esters => {
    const [, word, acid] = ("ways" in esters && esters.ways.length > 1 && /^(\S+) (\d+-\S+)ate$/.exec(text)) || [];
    if (!acid || !onlyOne(readWhole(`${acid}ic acid`))) return esters;
    const of = compound(word);
    if ("stopped" in of) return of;
    const has = of.ways[0].atoms.filter((a) => a.el === "O" && a.hs === 1).length;
    return has > 1 ? { stopped: { said: say.notOnAll(word, has, 1), at: 0, to: text.length } } : esters;
  };
  const compound = (text: string): NonNullable<ReturnType<typeof sugarNamed>> => {
    const r = readWhole(text);
    return "stopped" in r ? r : { ways: r.readings.map((x) => x.input) };
  };
  /** The groups read so far: a long chain of sugars asks for the same one many times. */
  const groups = new Map<string, NonNullable<ReturnType<typeof sugarNamed>>>();
  /** What bears a sugar; the coloured cations do too: "cyanidin 3-O-beta-D-glucopyranoside". */
  const byItself = (word: string) => part(word, CATION_NAMED.test(word) ? "cation" : "compound");
  /** What bears a sugar's group may be an ion by its own ending, "1-(beta-D-ribofuranosyl)pyridin-1-ium", as a whole name may (orIon). */
  const orCation = (word: string) => {
    const plain = byItself(word);
    const ion = "stopped" in plain ? part(word, "cation") : plain;
    return "stopped" in ion ? plain : ion;
  };
  const ofGroup = (word: string): NonNullable<ReturnType<typeof sugarNamed>> => {
    const known = groups.get(word);
    if (known) return known;
    const plain = byItself(word);
    // (a group that has a sugar in it itself, "4-(beta-D-glucopyranosyloxy)phenyl")
    const r = "stopped" in plain && (/osyl/.test(word) || PLACED_NUCLEOSIDE.test(word)) ? natural(word) ?? plain : plain;
    groups.set(word, r);
    return r;
  };
  const natural = (text: string, anion?: true): ReturnType<typeof sugarNamed> => {
    try {
      return coenzymeNamed(text, ofGroup, compound, anion) ?? sugarNucleotideNamed(text, ofGroup, anion) ?? nucleosideNamed(text, ofGroup, anion) ?? phospholipid(text, ofGroup, anion) ?? inositolNamed(text, ofGroup, anion) ?? sphingoidNamed(text, ofGroup, anion) ?? sugarNamed(text, ofGroup, anion, (word) => (anion ? part(word, "anion") : orCation(word)));
    } catch (e) {
      // (a sugar's group inside another class's name, in which a part says what cannot be: "UDP-2,3-bis(beta-hydroxymyristoyl)-D-glucosamine")
      if (e instanceof NoSugar) return { stopped: { said: e.message, at: 0, to: text.length } };
      throw e;
    }
  };
  const sugar = (text: string, anion?: true) => inWhole(natural(text, anion), text);
  const inWhole = (r: ReturnType<typeof sugarNamed>, text: string): ReturnType<typeof sugarNamed> => {
    if (!r || "stopped" in r) return r;
    // (its groups were read each by itself: what their letters mean is settled here, where the compound is whole)
    const made = r.ways.map(settledInWhole);
    const ways = made.flatMap((m) => ("cannot" in m ? [] : [m]));
    const none = made.find((m): m is Extract<typeof m, { cannot: unknown }> => "cannot" in m);
    return ways.length || !none ? { ways } : { stopped: { said: say.notACentre(none.cannot.label, ""), at: 0, to: text.length } };
  };
  /** A sugar's or a nucleotide's name that is an anion's, as the salts' names have it, may stand alone too: "methyl ...pyranosiduronate". */
  const alone = (read: ReturnType<typeof sugarNamed>, anion: () => ReturnType<typeof sugarNamed>) => {
    const ion = !read || "stopped" in read ? anion() : null;
    return ion && !("stopped" in ion) ? ion : read;
  };
  /** What a name of several words is of, or null where it is no such name. */
  const salt = (text: string) => saltRead(text, (of, role, plain) => (role === "compound" || (role === "cation" && CATION_NAMED.test(of.replace(/ .*$/, ""))) ? sugar(of) ?? derived(of) : role === "anion" && !plain ? sugar(of, true) ?? ofResidues(of) : null) ?? orSugar(part(of, role, plain), of, role));
  /** The anion of a peptide, or of an amine with an amino acid on its nitrogen, in a salt as alone: "calcium glycyl-4-aminobenzoate" (P-103.3.1). */
  const ofResidues = (text: string): ReturnType<typeof part> | null => {
    const made = peptide(text);
    return made && !("stopped" in made) && made.ways.every((w) => chargeOf(w) < 0) ? made : null;
  };
  const several = (text: string): ReturnType<typeof derivedRead> => simpleNamed(text, salt) ?? derived(text) ?? salt(text);
  /** A salt's ion that bears a sugar's group, or has its charge in a group on a sugar: a reading of it without that charge is none. */
  const orSugar = (read: ReturnType<typeof part>, of: string, role: Role): ReturnType<typeof part> => {
    const sign = role === "cation" ? 1 : role === "anion" ? -1 : 0;
    const borne = sign && "stopped" in read ? sugar(of) : null;
    return borne && "ways" in borne && borne.ways.every((w) => chargeOf(w) * sign > 0) ? borne : read;
  };
  const whole = (text: string) => peptide(text) ?? several(text) ?? part(text, "compound");
  /** A peptide, residue by residue: each is read as the amino acid's own name. */
  const peptide = (text: string): ReturnType<typeof peptideNamed> => peptideNamed(text, whole, compound);
  if (name.toLowerCase().endsWith(` ${ZWITTERION}`)) {
    const of = name.slice(0, -ZWITTERION.length - 1);
    const acid = ENDS_IN_ACID.test(of) ? whole(of) : null;
    const ways = !acid || "stopped" in acid ? [] : acid.ways.flatMap((w) => asZwitterion(w) ?? []);
    if (ways.length) return { readings: eachOnce(ways) };
  }
  const ofCharge = numbered(name);
  if (ofCharge) {
    const ion = (ofCharge.charge < 0 ? sugar(ofCharge.name, true) : null) ?? part(ofCharge.name, ofCharge.charge < 0 ? "anion" : "cation");
    const ways = "stopped" in ion ? [] : ion.ways.flatMap((w) => (chargesInWords(ofCharge.name) && chargeOf(w) !== ofCharge.charge ? [] : withCharge(w, ofCharge.charge)));
    if (ways.length) return { readings: eachOnce(ways) };
    // (an amino acid's cation whose number is part of its word, "L-lysinium(2+)", P-103.2.4.3.2)
    const numberedWord = ofCharge.charge > 0 ? part(name, "cation") : null;
    if (numberedWord && !("stopped" in numberedWord) && numberedWord.ways.every((w) => chargeOf(w) === ofCharge.charge)) return { readings: eachOnce(numberedWord.ways) };
  }
  // (a salt of a peptide begins with its cation, which no residue takes: "sodium glycyl-L-alaninate")
  const ofPeptide = (): ReturnType<typeof peptide> => {
    const made = peptide(name);
    const asSalt = made && "stopped" in made && name.includes(" ") ? salt(name) : null;
    return asSalt && !("stopped" in asSalt) ? asSalt : made;
  };
  const some = alone(sugar(name), () => sugar(name, true)) ?? ofPeptide() ?? several(name);
  const made = some && acidsNumber(name, some);
  const every = !made ? orIon(name, handedPart(name, "compound"), (r) => ({ net: r.readings.every((x) => chargeOf(x.input) !== 0), plus: r.readings.some((x) => x.input.atoms.some((a) => (a.charge ?? 0) > 0)) }), (role) => handedPart(name, role)) : "stopped" in made ? made : { readings: eachOnce(made.ways) };
  const read: typeof every = "stopped" in every ? every : { ...every, readings: onEnds(every.readings) };
  const anion = !made && !("stopped" in read) && oneGroupOnly(name, read.readings[0].input) ? handedPart(name, "anion") : null;
  if (anion && !("stopped" in anion) && !("stopped" in read)) {
    // (by the rule no hydrogen is left where none is said, P-67.1.3.2; in general use the same name is the acid's)
    const least = Math.min(...anion.readings.map((r) => chargeOf(r.input)));
    return { readings: [...anion.readings.filter((r) => chargeOf(r.input) === least), ...read.readings] };
  }
  const ions = "stopped" in read ? [] : read.readings.map((r) => r.input);
  if (ions.every((m) => chargeOf(m) < 0)) {
    const ester = spaceLeftOut(name, ions, (text, anion) => {
      const r = anion ? handedPart(text, "anion") : readGiven(text);
      return "stopped" in r ? [] : r.readings.map((x) => x.input);
    });
    if (ester) return { readings: eachOnce(ester) };
  }
  // ("O-ethyl O-(4-nitrophenyl)phenylphosphonothioate": the phenyl is on phosphorus, and only then is the whole a biphenylyl ester with hydrogen there)
  // (and "N-acetylglycinamide": an acyl group is on the nitrogen that has none)
  if (!("stopped" in read)) {
    const most = Math.max(...read.readings.map((r) => heldByP(r.input)));
    const left = ({ input: m }: Reading) => (heldByP(m) < most && m.atoms.some((a) => a.el === "P" && !!a.hs)) || (ENDS_IN_AMIDE.test(name) && acylsTwice(m));
    return { readings: [...read.readings.filter((r) => !left(r)), ...read.readings.filter(left)] };
  }
  const grouped = inWhole(groupsAfterName(name, ofGroup, (text) => compound(text) ?? { ways: [] }), name);
  const after = grouped && acidsNumber(name, grouped);
  if (after && !("stopped" in after)) return { readings: eachOnce(after.ways) };
  if (after && grouped && !("stopped" in grouped)) return stopped(after.stopped.said, 0, name.length);
  const on = saysPlaces(name) ? null : groupsOnHydroxy(name);
  return !on ? stopped(read.stopped.said, read.stopped.at, read.stopped.to) : "stopped" in on ? stopped(on.stopped.said, 0, name.length) : { readings: eachOnce(on.ways) };
}

const onlyOne = (r: NameRead) => "readings" in r && r.readings.length === 1;

/** Whether a nitrogen has two C=O. */
const acylsTwice = (m: IdentityInput): boolean => {
  const carbonyl = new Set(m.bonds.flatMap((b) => (b.order === 2 ? (m.atoms[b.a].el === "O" ? [b.b] : m.atoms[b.b].el === "O" ? [b.a] : []) : [])));
  return m.atoms.some((a, n) => a.el === "N" && m.bonds.filter((b) => (b.a === n && carbonyl.has(b.b) && m.atoms[b.b].el === "C") || (b.b === n && carbonyl.has(b.a) && m.atoms[b.a].el === "C")).length > 1);
};

/** A name that says esters or ethers of a compound after its own name, or null. */
function groupsOnHydroxy(name: string): { ways: IdentityInput[] } | { stopped: Stopped } | null {
  const ways = (r: NameRead) => ("stopped" in r ? r : { ways: r.readings.map((x) => x.input) });
  const kept = (word: string) => {
    const as = steroidSaid(word) ?? alkaloidSaid(word);
    return typeof as === "string" && as !== "unclear" ? as : null;
  };
  return onHydroxy(name, (text) => ways(readWhole(text)), kept, (of, on) => ways(handedPart(of, "compound", undefined, on)));
}

/** How many atoms the phosphorus of a structure holds: the two forms of a phosphite have as many. */
const heldByP = (m: IdentityInput): number => m.bonds.filter((b) => m.atoms[b.a].el === "P" || m.atoms[b.b].el === "P").length;

/** A structure's identity, worked out once. */
const identities = new WeakMap<IdentityInput, string>();
function textOfWhole(input: IdentityInput): string {
  const text = identities.get(input) ?? identity(input).text;
  identities.set(input, text);
  return text;
}
/** A structure as a reading: what is written of it is worked out where it is asked, of most parts of a name never. */
const asReading = (input: IdentityInput): Reading => ({
  get smiles() {
    return smilesOf(input);
  },
  input,
  get identity() {
    return textOfWhole(input);
  },
});
/** The structures as readings, each compound once: identities are asked only of those whose skeletons do not tell them apart. */
function eachOnce(inputs: readonly IdentityInput[]): Reading[] {
  if (inputs.length < 2) return inputs.map(asReading);
  const told = inputs.map(skeletonOf);
  const kept: number[] = [];
  inputs.forEach((input, i) => {
    if (!kept.some((k) => inputs[k] === input || (mayBeOne(told[k], told[i]) && textOfWhole(inputs[k]) === textOfWhole(input)))) kept.push(i);
  });
  return kept.map((k) => asReading(inputs[k]));
}

/** Every hand of it the other way. */
const mirrored = (m: Lettered): Lettered => ({ ...lettersTurned(m), atoms: m.atoms.map((a) => (a.tetra ? { ...a, tetra: { ...a.tetra, volume: -a.tetra.volume as 1 | -1 } } : a)) });

/** A glycerol's name, or after "ent-" its mirror image's (P-101.8.1). */
function phospholipid(text: string, of: Parameters<typeof phospholipidNamed>[1], anion?: true): ReturnType<typeof phospholipidNamed> {
  const other = text.toLowerCase().startsWith(MIRROR);
  const r = phospholipidNamed(other ? text.slice(MIRROR.length) : text, of, anion);
  return other && r && "ways" in r ? { ways: r.ways.map(mirrored) } : r;
}

/** "L-tartaric acid", "D-lactate", "DL-malate": the hand and the acid's stem. */
const HANDED_ACID = new RegExp(`^(.* )?(DL|[DL])-(?=(${Object.keys(HANDS_OF_ACIDS).join("|")})(?:ic acid|ate)$)`);

/** ... and where it is not read, with the hand of an amino acid moved past the groups it stands before. */
function handedPart(...[typed, role, plain = false, oxygens]: Parameters<typeof readPart>): NameRead {
  return oxygens ? handedNow(typed, role, plain, oxygens) : once(`handed ${role} ${plain} ${typed}`, () => handedNow(typed, role, plain));
}
function handedNow(...[typed, ...more]: Parameters<typeof readPart>): NameRead {
  // (the residues of a peptide's acyl group stand in brackets of their own; what cannot be read so is not read with its groups on another residue)
  const name = residuesApart(typed);
  if (name !== typed) {
    const r = lettersPart(name, ...more);
    return "stopped" in r ? { stopped: { said: r.stopped.said, at: 0, to: typed.length } } : r;
  }
  return lettersPart(name, ...more);
}

function lettersPart(...[name, ...more]: Parameters<typeof readPart>): NameRead {
  const lipid = more[0] === "compound" ? onOxygens(name) : null;
  if (lipid) {
    const none: NameRead = { stopped: { said: say.nowhere(name.slice(0, lipid.from), name.slice(lipid.from)), at: 0, to: lipid.from } };
    if (!lipid.placed) return none;
    const r = readPart(lipid.name, ...more);
    if ("stopped" in r) return { stopped: { ...r.stopped, at: 0, to: name.length } };
    return r.readings.every((x) => onlyEsters(x.input, lipid.acyl)) ? r : none;
  }
  const acid = HANDED_ACID.exec(name);
  if (acid) return readPart(`${acid[1] ?? ""}${HANDS_OF_ACIDS[acid[3]][acid[2] as "D" | "L" | "DL"]}-${name.slice(acid[0].length)}`, ...more);
  const other = name.toLowerCase().indexOf(MIRROR);
  if (other >= 0 && (!other || /[- ]/.test(name[other - 1]))) {
    // (it stands at the front of the whole name, P-101.8.1; further in, what is said before it may be meant either way)
    if (/alpha|beta|[\u03b1\u03b2]|[RS]\)/i.test(name.slice(0, other))) return { stopped: { said: say.entAfterHands, at: other, to: other + MIRROR.length } };
    const r = handedPart(name.slice(0, other) + name.slice(other + MIRROR.length), ...more);
    if ("stopped" in r) return { stopped: { ...r.stopped, at: r.stopped.at + (r.stopped.at >= other ? MIRROR.length : 0), to: r.stopped.to + (r.stopped.to > other ? MIRROR.length : 0) } };
    return { readings: eachOnce(r.readings.map(({ input }) => mirrored(input))) };
  }
  const read = readPart(name, ...more);
  const moved = "stopped" in read ? handAtWord(name) ?? letterAtWord(name) : null;
  const again = moved ? readPart(moved, ...more) : read;
  return "stopped" in again ? read : again;
}

/** A compound's name, or the name of one ion of a salt. `plain`: only a parent without groups, as after a number without brackets; `oxygens`: put on it. */
function readPart(name: string, role: Role, plain = false, oxygens?: Oxygens | Ketals | OnHydroxy): NameRead {
  return oxygens ? partNow(name, role, plain, oxygens) : once(`part ${role} ${plain} ${name}`, () => partNow(name, role, plain));
}
/** Whether "aminoxide" is the older word for the oxide of an amine with three groups, "dimethylethylaminoxide" (P-62.5): as an ion of hydroxylamine the first group would be on the next one. */
function oxideOfThree(name: string): boolean {
  if (!(name.length > AMINOXIDE.length && name.toLowerCase().endsWith(AMINOXIDE))) return false;
  const amine = readPart(`${name.slice(0, -AMINOXIDE.length)}amine`, "compound");
  return "readings" in amine && amine.readings.some(({ input }) => input.atoms.every((a) => a.el !== "N" || !a.hs));
}
function partNow(name: string, role: Role, plain: boolean, oxygens?: Oxygens | Ketals | OnHydroxy): NameRead {
  const stopped = (said: string, at: number, to: number): NameRead => ({ stopped: { said, at, to } });
  const words = new Words(textOf(name));
  if (role === "compound" && UNCLEAR.has(words.text.low)) return stopped(say.unclear(name), 0, name.length);
  if (THIO_EITHER_WAY.test(words.text.low) || (role === "compound" && THIOL_OF_NOTHING.test(words.text.low))) return stopped(say.unclear(name), 0, name.length);
  if (role !== "cation" && oxideOfThree(name)) return stopped(say.unclear(name), 0, name.length);
  const row = (words.text.low.match(TERPENYLS) ?? []).find((w) => !TABLE.some((r) => r.kind === "prefix" && r.word === w));
  if (row) return stopped(say.unclear(row), words.text.low.indexOf(row), words.text.low.indexOf(row) + row.length);
  let grammar = new Grammar(words);
  let trees: Whole[];
  try {
    const grown = () => (role === "compound" ? grammar.whole() : grammar.ion(role));
    trees = grown();
    // (asked only of a name that is none without them: "(2H)" and "(3H)" are hydrogen of a ring too, P-14.7)
    if (!trees.length && Array.from(words.text.as, (c, i) => (c === "(" ? isotopesAt(words.text.as, i) : null)).some((i) => i)) {
      words.isotopic = true;
      const first = grammar;
      grammar = new Grammar(words);
      trees = grown();
      if (!trees.length && first.far > grammar.far) grammar = first;
    }
    if (plain) trees = trees.filter((t) => !t.groups.length && !t.name.items.length);
  } catch (e) {
    if (e instanceof OverBudget) return stopped(say.overBudget, 0, name.length);
    throw e;
  }
  if (!trees.length) {
    const fused = grammar.spiros.why ?? grammar.bridged.why ?? grammar.fusions.why;
    if (fused) return stopped(fused.said, fused.at, fused.to);
    const at = grammar.far;
    if (at >= name.length) return stopped(say.endsEarly(name), at, at);
    const to = at + Math.max(1, /^[^\s()[\]{}-]*/.exec(name.slice(at))![0].length);
    const word = name.slice(at, to);
    const own = KEPT.find((w) => words.text.low.lastIndexOf(w, at - 1) >= 0 && words.text.low.lastIndexOf(w, at - 1) + w.length >= at);
    if (own && own.length < name.length) return stopped(say.notBeside(own), words.text.low.lastIndexOf(own, at - 1), words.text.low.lastIndexOf(own, at - 1) + own.length);
    if (word.length < name.length && word.length > 3 && !("stopped" in readName(word))) return stopped(say.notBeside(word), at, to);
    return stopped(say.notAWord(name.slice(0, at), name.slice(at, to)), at, to);
  }
  const builder = new Builder(name);
  let why: NotBuilt | null = null;
  const tried = <T>(make: () => T[]): T[] => {
    try {
      return make();
    } catch (e) {
      if (!(e instanceof NotBuilt)) throw e;
      why = why ?? e;
      return [];
    }
  };
  let pieces: Piece[];
  try {
    const made = trees.map((t) => tried(() => builder.whole(t)).flatMap((p) => tried(() => builder.labelled(p))));
    pieces = made.flatMap((all) => settled(all, trees.length > 1));
  } catch (e) {
    if (e instanceof OverBudget) return stopped(say.overBudget, 0, name.length);
    throw e;
  }
  const meant = byTheRules(pieces);
  // (a carbon at a chain's end is no ketone's: its "one" is an aldehyde's "al", P-66.6.1.1.1, and a ketene's only where the places say so)
  if (meant.length && meant.every((p) => p.faults.has("aldehyde") || (p.faults.has("terminal") && p.faults.has("place")))) return stopped(say.ketoneAtEnd(name), 0, name.length);
  const made: { faults: ReadonlySet<Fault>; whole: IdentityInput }[] = [];
  /** What the name is meant for first, where a sign of it could stand at several places: a less likely structure, which has one place for it only, is not what the name says. */
  const unsaid: { faults: ReadonlySet<Fault>; why: NotBuilt }[] = [];
  for (const p of meant)
    made.push(...tried(() => {
      try {
        if (oxygens && "group" in oxygens) return [{ faults: p.faults, whole: onPlaces(configured(p, name), p.places, oxygens, name) }];
        return [{ faults: p.faults, whole: configured(!oxygens ? p : "n" in oxygens ? ketalized(p, oxygens, name) : oxidized(p, oxygens, name), name) }];
      } catch (e) {
        if (e instanceof NotBuilt && e.open) unsaid.push({ faults: p.faults, why: e });
        throw e;
      }
    }));
  const less = (one: ReadonlySet<Fault>, other: ReadonlySet<Fault>) => one.size > other.size && [...other].every((f) => one.has(f));
  const likely = made.filter((m) => !unsaid.some((u) => less(m.faults, u.faults)));
  if (made.length && !likely.length) return stopped(unsaid[0].why.message, 0, name.length);
  const readings = eachOnce(likely.map((m) => m.whole));
  if (readings.length) return { readings };
  const e = unsaid[0]?.why ?? (why! as NotBuilt);
  return stopped(e.message, e.at, e.to);
}

/** A tree whose left out places all give one compound leaves nothing open (P-14.3.4.4): asked only where there is another tree to set it beside. */
function settled(pieces: Piece[], asked: boolean): Piece[] {
  if (!asked || !pieces.some((p) => p.faults.has("place"))) return pieces;
  const plain = pieces.map((p): IdentityInput => ({ atoms: p.atoms.map((a) => ({ el: a.el, hs: a.h, ...(a.isotope ? { isotope: a.isotope } : {}), ...(a.charge ? { charge: a.charge } : {}) })), bonds: p.bonds }));
  const told = skeletonOf(plain[0]);
  if (plain.some((p) => !mayBeOne(skeletonOf(p), told))) return pieces;
  const first = identity(plain[0]).text;
  return plain.every((p) => identity(p).text === first) ? [{ ...pieces[0], faults: new Set([...pieces[0].faults].filter((f) => f !== "place")) }] : pieces;
}

/** The structures that go against a rule their reading stands on are dropped, one rule after the other, where any stays without. */
function byTheRules(pieces: Piece[]): Piece[] {
  const without = (all: Piece[], ...faults: Fault[]) => {
    const kept = all.filter((p) => !faults.some((f) => p.faults.has(f)));
    return kept.length ? kept : all;
  };
  const kept = without(without(without(without(without(pieces, "spread"), "longer"), "terminal"), "parted"), "never");
  const narrowed = (all: Piece[]) => {
    const single = all.filter((p) => !(p.faults.has("place") && p.faults.has("bracket")));
    return without(single.length ? single : all, "place", "bracket");
  };
  const is = (...faults: Fault[]) => kept.filter((p) => faults.some((f) => p.faults.has(f)));
  const word = is("word");
  // (a number before a word in use is that word's: "3-chloroacetylacetone")
  if (word.length && !word.some((p) => p.faults.has("place"))) return word;
  const after = (fault: Fault) => (all: Piece[]) => [all.filter((p) => !p.faults.has(fault)), all.filter((p) => p.faults.has(fault))];
  // (and of each, the groups that stand in a row without brackets each on the next one before all on the parent)
  const meant = [is("apart", "word"), kept.filter((p) => !["apart", "word", "beside"].some((f) => p.faults.has(f as Fault))), is("beside")]
    .flatMap(after("strung"))
    .flatMap(after("second"))
    .flatMap(narrowed);
  // (and a ring that keeps the hydrogen its word has before one that loses it to a group)
  return after("branched")(meant).flatMap(after("moved")).flat();
}

function bracketFault(text: string, name: string): { said: string; at: number; to: number } | null {
  const open: number[] = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "(") open.push(i);
    if (text[i] === ")" && open.pop() == null) return { said: say.strayBracket(name[i]), at: i, to: i + 1 };
  }
  return open.length ? { said: say.openBracket(name.slice(open[0], open[0] + 12)), at: open[0], to: open[0] + 1 } : null;
}

/** The structure as a line; a racemate, or one hand or the other, by the block after it, without which it would be the one hand written. */
function smilesOf(input: IdentityInput): string {
  const { text, order } = smilesWritten(
    input.atoms.map((a) => ({ el: a.el, hs: a.hs ?? 0, ...(a.isotope ? { isotope: a.isotope } : {}), ...(a.charge ? { charge: a.charge } : {}), ...(a.tetra ? { tetra: { neighbours: [...a.tetra.neighbours], volume: a.tetra.volume } } : {}) })),
    input.bonds.map((b) => ({ a1: b.a, a2: b.b, order: b.order, ...(b.stereo ? { cisTrans: { refs: [b.stereo.refs[0], b.stereo.refs[1]], cis: b.stereo.cis } } : {}) })),
  );
  const place = new Map(order.map((a, i) => [a, i]));
  const block = blockWritten(order.length, { groups: (input.groups ?? []).map(({ kind, atoms }) => ({ kind, atoms: atoms.map((a) => place.get(a)!) })) });
  return block ? `${text} ${block}` : text;
}

const OTHER: Readonly<Record<string, string>> = { R: "S", S: "R", r: "s", s: "r", E: "Z", Z: "E" };

type Draft = { atoms: { el: string; charge: number; h: number; isotope?: number; volume?: 1 | -1 }[]; bonds: { a: number; b: number; order: number; cis?: boolean }[] };

/** How the atoms of a word stand, by its own structure: `meso` where that is its own mirror image, so that the word says no hand. */
type OwnHands = { centres: { atom: number; neighbours: number[]; volume: 1 | -1 }[]; doubles: { a: number; b: number; refs: [number, number]; cis: boolean }[]; meso: boolean };
const ownHands = new Map<string, OwnHands>();
/** The place of what a group is attached to, among the neighbours of a word's atom. */
const ATTACHED = -2;

/** The letters a word implies are those of its own compound, a group's those of its hydroxy compound: read there once, and carried over by neighbours. */
function ownHandsOf({ f, marks, key }: WordHands, name: string): OwnHands {
  const known = ownHands.get(key);
  if (known) return known;
  const own = f.atoms.length;
  const atoms = [...f.atoms.map(({ el, charge, h }) => ({ el, charge, h })), ...f.joins.map((j) => ({ el: "O", charge: 0, h: 2 - j.order }))];
  const bonds = [...f.bonds, ...f.joins.map((j, i) => ({ a: j.atom, b: own + i, order: j.order }))];
  const made = configured({ atoms, bonds, places: new Map(), open: [], join: null, tail: 0, chain: 0, even: false, faults: new Set(), marks: marks.map((m) => ({ ...m, to: own })), esters: [], ketones: [] }, name);
  const at = (i: number) => (i >= own ? ATTACHED : i);
  const hands: OwnHands = {
    centres: made.atoms.flatMap((a, atom) => (a.tetra ? [{ atom, neighbours: a.tetra.neighbours.map(at), volume: a.tetra.volume }] : [])),
    doubles: made.bonds.flatMap(({ a, b, stereo }) => (stereo ? [{ a, b, refs: [at(stereo.refs[0]), at(stereo.refs[1])] as [number, number], cis: stereo.cis }] : [])),
    meso: made.atoms.some((a) => a.tetra) && identity(made).text === identity(mirrored(made)).text,
  };
  ownHands.set(key, hands);
  return hands;
}

/** What says of a whole compound that it is a racemate, or one hand or the other, at the front of its name. */
const OF_WHOLE = /^[[({]*(?:rac-|rel-|\(\u00b1\))/i;
/** The marks that say both hands. */
const BOTH_HANDS = /^(rac|\(\u00b1\))$/;

/** A structure with the configuration its name says: each descriptor set, then worked out again from the structure and compared. */
function configured(p: Piece, name: string): Lettered {
  const draft: Draft = { atoms: p.atoms.map((a) => ({ ...a })), bonds: p.bonds.map((b) => ({ ...b })) };
  const near = draft.atoms.map((_, i) => draft.bonds.flatMap((b) => (b.a === i ? [b.b] : b.b === i ? [b.a] : [])));
  const input = (turned = false): IdentityInput => ({
    atoms: draft.atoms.map((a, i) => ({
      el: a.el,
      hs: a.h,
      ...(a.isotope ? { isotope: a.isotope } : {}),
      ...(a.charge ? { charge: a.charge } : {}),
      ...(a.volume ? { tetra: { neighbours: [...near[i], ...(a.h ? [-1] : [])], volume: (turned ? -a.volume : a.volume) as 1 | -1 } } : {}),
    })),
    bonds: draft.bonds.map((b) => ({ a: b.a, b: b.b, order: b.order, ...(b.cis != null ? { stereo: { refs: [near[b.a].find((x) => x !== b.b)!, near[b.b].find((x) => x !== b.a)!] as [number, number], cis: b.cis } } : {}) })),
  });
  const stop = (said: string): never => {
    throw new NotBuilt(said, 0, name.length);
  };
  const inside = (m: Mark, i: number) => i >= m.from && i < m.to;
  const centre = (i: number) => near[i].length + draft.atoms[i].h === 4 && draft.atoms[i].h < 2 && draft.bonds.every((b) => (b.a !== i && b.b !== i) || b.order === 1);
  /** A centre on sulfur, selenium or phosphorus: with the "=O" and the lone pair it may have (P-93.2.4, P-93.2.5). */
  const lonePaired = (i: number) => {
    const { el, h, charge } = draft.atoms[i];
    if (!/^(?:[PS]|Se)$/.test(el)) return false;
    return near[i].length + h === 4 || (!h && near[i].length === 3 && (charge === 1 || el === "P" || draft.bonds.some((x) => x.order === 2 && (x.a === i || x.b === i))));
  };
  const double = (i: number) => draft.bonds[i].order === 2 && near[draft.bonds[i].a].length > 1 && near[draft.bonds[i].b].length > 1;
  /** Whether a place has a descriptor at all, by itself, the hands not yet set read for none. */
  const says = (k: { atom: number } | { bond: number }): boolean => {
    if ("bond" in k) {
      draft.bonds[k.bond].cis = true;
      const r = cipLabels(asOximes(input()), { centres: [], bonds: [k.bond], anyWay: true }).bonds.get(k.bond);
      delete draft.bonds[k.bond].cis;
      return !!r && "label" in r;
    }
    const a = draft.atoms[k.atom];
    const held = a.volume;
    // (either hand: of the two ends of a small cage's bridge the one leaves the other only one)
    const any = ([1, -1] as const).some((v) => {
      a.volume = v;
      const r = cipLabels(input(), { centres: [k.atom], bonds: [], anyWay: true }).centres.get(k.atom);
      return !!r && "label" in r;
    });
    if (held) a.volume = held;
    else delete a.volume;
    return any;
  };
  // (the hand of an amino acid is how its groups stand in space, whatever R or S that is: P-103.1.3.1)
  const ofL = (c: { atom: number; neighbours: number[]; volume: 1 | -1 }): 1 | -1 => {
    const now = [...near[c.atom], ...(draft.atoms[c.atom].h ? [-1] : [])].map((n) => c.neighbours.indexOf(c.neighbours.includes(n) ? n : -1));
    return now.reduce((v, a, i) => now.slice(i + 1).reduce((w, b) => (b < a ? -w : w), v), c.volume as number) as 1 | -1;
  };
  const fixed = new Map<number, string>();
  for (const { hand, centres, spatial } of p.acids ?? [])
    for (const c of hand ? centres : []) {
      if (spatial && !(centre(c.atom) && says({ atom: c.atom }))) continue;
      if (!centre(c.atom) || !says({ atom: c.atom }) || (hand === "DL" && (p.marks.length || p.words?.length))) stop(say.handUnfit(hand!));
      fixed.set(c.atom, hand!);
    }
  for (const { hand, centres, spatial } of p.acids ?? []) if (hand) for (const c of centres) if (!spatial || fixed.has(c.atom)) draft.atoms[c.atom].volume = (hand === "D" ? -ofL(c) : ofL(c)) as 1 | -1;
  // (a steroid's name implies the hands of its parent; what it says of a side goes before them, P-101.2.6)
  const implied: number[] = [];
  const sidesSaid = new Map<number, { side: string; locant: string; volume: 1 | -1 | 0 }>();
  for (const s of p.steroids ?? []) {
    for (const h of s.hands) if (centre(h.atom)) { draft.atoms[h.atom].volume = ofL(h); implied.push(h.atom); }
    const said = new Map<number, 1 | -1 | 0>();
    // (the ends of one short bridge are not turned apart: the one no letter is said of goes with the other)
    const ends = s.ends?.filter((e) => s.sides.some((x) => x.atom === e && x.next == null)) ?? [];
    const along = ends.length === 1 ? s.sides.filter((x) => x.atom === ends[0] && x.next == null).map((x) => ({ ...x, atom: s.ends!.find((e) => e !== ends[0])! })) : [];
    for (const { atom, next, side, locant } of [...s.sides, ...along]) {
      const label = `${/^\d*/.exec(locant)![0]}${side}`;
      if (!centre(atom)) stop(say.notACentre(side, label));
      const all = near[atom].filter((n) => !s.bonds.some((b) => (b.a === atom && b.b === n) || (b.b === atom && b.a === n)));
      // (of two groups, the one no other letter is said of: "17beta-hydroxy...-17alpha-yl")
      const others = all.length > 1 ? all.filter((n) => !s.sides.some((x) => x.atom === atom && x.next === n)) : all;
      if (next == null && others.length > 1) stop(say.notACentre(side, label));
      // (not of a group put on a centre that is on a ring: 13 of kaurane)
      const drawn = next != null && s.rings.some((r) => r.includes(atom)) ? undefined : s.hands.find((h) => h.atom === atom && h.side);
      const hand = drawn ? { ...drawn, volume: (drawn.side === side ? drawn.volume : -drawn.volume) as 1 | -1 } : handOfSide(s.rings, atom, next ?? others[0] ?? -1, side, near[atom]);
      if (!hand) return stop(s.open?.includes(atom) ? say.openedSide(label) : !s.rings.some((r) => r.includes(atom)) ? say.noSide(label) : say.notACentre(side, label));
      const volume = side === "\u03be" ? 0 : ofL(hand);
      if (said.has(atom) && said.get(atom) !== volume) stop(say.twoSides(String(parseInt(locant, 10))));
      said.set(atom, volume);
      sidesSaid.set(atom, { side, locant: locant.replace(/[^\da-z'].*$/, ""), volume });
      if (volume) draft.atoms[atom].volume = volume;
      else delete draft.atoms[atom].volume;
    }
  }
  // (what a word implies is how its own atoms stand, whatever letters the groups on it make of that)
  const ofWords: { atom?: number; bond?: number; way: number; related: boolean; yields: boolean; meso: boolean; word: number }[] = [];
  (p.words ?? []).forEach((w, word) => {
    const own = ownHandsOf(w, name);
    const here = (n: number) => (n === ATTACHED ? w.on ?? n : n < 0 ? n : n + w.from);
    for (const c of own.centres) {
      const atom = c.atom + w.from;
      if (!centre(atom)) continue;
      const way = ofL({ atom, neighbours: c.neighbours.map(here), volume: c.volume });
      draft.atoms[atom].volume = way;
      ofWords.push({ atom, way, related: w.related, yields: w.yields, meso: own.meso, word });
    }
    const across = (w.across ?? []).map(({ chain, cis }) => {
      const [first, a, b, second] = chain.map((l) => w.f.atoms.findIndex((x) => x.locant === l));
      return { a, b, refs: [first, second] as [number, number], cis };
    });
    for (const d of [...own.doubles, ...across]) {
      const [a, b] = [here(d.a), here(d.b)];
      const bond = draft.bonds.findIndex((x, i) => double(i) && ((x.a === a && x.b === b) || (x.a === b && x.b === a)));
      if (bond < 0) continue;
      // (said of the first neighbour at each end, which may be another one than the word's)
      const first = (x: number, other: number) => near[x].find((n) => n !== other);
      const cis = (first(a, b) === here(d.refs[0])) === (first(b, a) === here(d.refs[1])) ? d.cis : !d.cis;
      draft.bonds[bond].cis = cis;
      ofWords.push({ bond, way: cis ? 1 : -1, related: w.related, yields: w.yields, meso: false, word });
    }
  });
  /** A letter as it is set; of "RS" or "SR" the first, and `both` is what was said: the centres that have it are a racemate's together (P-93.1.3). */
  type Letter = Mark & { both?: string };
  const set: { m: Letter; atom?: number; bond?: number }[] = [];
  const marks = p.marks.flatMap((m): Letter[] => (/^[RSrsEZ]$/.test(m.label) ? [m] : /^(?:RS|SR)$/.test(m.label) ? [{ ...m, label: m.label[0], both: m.label }] : []));
  /** The two centres of "(R,S)-" without places: one letter for each only where the two are alike. */
  const unplaced: number[] = [];
  /** Whether a sign of a smaller part, one without a place that has only this to stand on or one with its place, is on it. */
  const saidWithin = (whole: Mark, f: { atom?: number; bond?: number }): boolean =>
    marks.some((m) => {
      if (m === whole || (m.label === "E" || m.label === "Z") !== (f.bond != null)) return false;
      const ends = f.bond != null ? [draft.bonds[f.bond].a, draft.bonds[f.bond].b] : [f.atom!];
      if (m.atom != null) return ends.includes(m.atom) && (f.bond == null || m.next == null || ends.includes(m.next));
      return m.to - m.from < whole.to - whole.from && ends.every((a) => inside(m, a));
    });
  for (const m of marks) {
    const onBond = m.label === "E" || m.label === "Z";
    let found: (typeof set)[number] | undefined;
    if (m.atom != null) {
      const between = onBond ? draft.bonds.findIndex((b, i) => double(i) && m.next != null && ((b.a === m.atom && b.b === m.next) || (b.b === m.atom && b.a === m.next))) : -1;
      const bond = onBond ? (between >= 0 ? between : draft.bonds.findIndex((b, i) => double(i) && (b.a === m.atom || b.b === m.atom))) : -1;
      if (onBond ? bond >= 0 : centre(m.atom) || lonePaired(m.atom)) found = onBond ? { m, bond } : { m, atom: m.atom };
    } else {
      const centres = (is: (i: number) => boolean) => draft.atoms.flatMap((_, i) => (inside(m, i) && is(i) && says({ atom: i }) ? [{ m, atom: i }] : []));
      const all: typeof set = onBond
        ? draft.bonds.flatMap((b, i) => (double(i) && inside(m, b.a) && inside(m, b.b) && says({ bond: i }) ? [{ m, bond: i }] : []))
        : centres(centre);
      // (without its place a letter is a carbon's where there is one that can have it and has none said)
      const others = !onBond && all.every((f) => saidWithin(m, f)) ? centres(lonePaired) : [];
      if (others.length) all.splice(0, all.length, ...others);
      // (a part in brackets that says its own, P-91.2.1.1, leaves the sign before the whole to what is not said yet)
      const open = all.length > 1 ? all.filter((f) => !saidWithin(m, f)) : all;
      const row = marks.filter((x) => x.atom == null && x.from === m.from && x.to === m.to && (x.label === "E" || x.label === "Z") === onBond);
      const each = open.length > 1 ? inRow(row.map((x) => x.label), open.map((f) => ({ ...f, atoms: f.bond != null ? [draft.bonds[f.bond].a, draft.bonds[f.bond].b] : [f.atom!] })), p.places) : open;
      // (each E or Z has a double bond of its own, P-91.2.1.1: "(E,E)" is not said where one is left)
      if (onBond && all.length && row.length > all.length) stop(say.notACentre(m.label, m.locant));
      const eitherWay = row.length === 1 ? !!m.both : row.length === 2 && row[0].label === "R" && row[1].label === "S" && !m.both;
      if (!each) throw new NotBuilt(eitherWay ? say.racemicOrEach : say.manyCentres(m.both ?? m.label), 0, name.length, true);
      const at = open.length > 1 ? each[row.indexOf(m)] : each[0];
      found = at && { m, ...(at.bond != null ? { bond: at.bond } : { atom: at.atom }) };
      if (eitherWay && open.length > 1 && found?.atom != null) unplaced.push(found.atom);
    }
    if (!found) return stop(!m.locant && /^(?:R|S|RS|SR)$/.test(m.both ?? m.label) && heldAxis(near, draft.bonds) ? say.axisHand(m.both ?? m.label) : say.notACentre(m.both ?? m.label, m.locant));
    const twice = set.find((s) => s.atom === found!.atom && s.bond === found!.bond && s.m.label !== m.label);
    if (twice) stop(say.twoHands(m.locant, twice.m.label, m.label));
    set.push(found);
  }
  for (const s of set) {
    if (s.atom != null) draft.atoms[s.atom].volume = draft.atoms[s.atom].volume ?? 1;
    else draft.bonds[s.bond!].cis = draft.bonds[s.bond!].cis ?? true;
  }
  const turn = (s: (typeof set)[number]) => {
    if (s.atom != null && fixed.has(s.atom)) return;
    if (s.atom != null) draft.atoms[s.atom].volume = -draft.atoms[s.atom].volume! as 1 | -1;
    else draft.bonds[s.bond!].cis = !draft.bonds[s.bond!].cis;
  };
  const wrong = turnedAsSaid(set, () => notAsSaid(asOximes(input()), set, (x) => x.m.label), turn, () => notAsSaid(asOximes(input()), set, (x) => x.m.label, true));
  if (wrong.length) {
    const hand = wrong.map((s) => fixed.get(s.atom ?? -1)).find((h) => h);
    const empty = set.find((s) => !says(s.atom != null ? { atom: s.atom } : { bond: s.bond! }));
    stop(hand ? say.handUnfit(hand) : empty ? say.notACentre(empty.m.label, empty.m.locant) : say.cannotStand(wrong.map((s) => s.m.locant).filter((l) => l)));
  }
  // (a side is said of what stands there, a hand of the same: two that differ are of two compounds, and neither goes before the other)
  for (const s of set) {
    const side = s.atom != null && sidesSaid.get(s.atom);
    if (side && side.volume !== draft.atoms[s.atom!].volume) stop(say.twoHands(side.locant, s.m.label, side.side));
  }
  const saidOf = (w: (typeof ofWords)[number]) => set.find((x) => x.atom === w.atom && x.bond === w.bond);
  const asWord = (w: (typeof ofWords)[number]) => (w.atom != null ? draft.atoms[w.atom].volume : draft.bonds[w.bond!].cis ? 1 : -1) === w.way;
  for (const w of ofWords) {
    const s = saidOf(w);
    // (a word that is its own mirror image, "trans-decalin", says neither of the two ways its centres can stand once a group tells them apart)
    const all = w.meso ? ofWords.filter((x) => x.word === w.word && x.atom != null) : [];
    if (all.length && set.some((x) => x.atom != null) && !all.every(saidOf)) stop(say.onlyRelative(set.find((x) => x.atom != null)!.m.locant));
    // (said of a polyene whose word is all-trans only where nothing is said: "(13Z)-lycopene")
    if (s && !w.yields && !asWord(w) && (!all.length || all.some(asWord))) stop(say.twoHands(s.m.locant, OTHER[s.m.label], s.m.label));
  }
  // (a place of the parent that its groups have made two alike is no centre any more: 20 of a pregnane with a methyl on 20)
  for (const i of implied) if (draft.atoms[i].volume && !says({ atom: i })) delete draft.atoms[i].volume;
  for (const w of ofWords) {
    if (w.atom != null && draft.atoms[w.atom].volume && !says({ atom: w.atom })) delete draft.atoms[w.atom].volume;
    if (w.bond == null) continue;
    const { cis } = draft.bonds[w.bond];
    if (says({ bond: w.bond })) draft.bonds[w.bond].cis = cis;
  }
  // (of a word that says only how its centres stand to each other, one that is left says nothing)
  for (const w of ofWords) if (w.related && w.atom != null && !ofWords.some((x) => x !== w && x.word === w.word && x.atom != null && draft.atoms[x.atom].volume) && !set.some((s) => s.atom === w.atom)) delete draft.atoms[w.atom].volume;
  // (without a hand the one centre is not stated; of two the word still says how they stand to each other, P-103.1.1.1)
  const groups: IdentityGroup[] = [];
  for (const { hand, centres } of p.acids ?? []) {
    const atoms = centres.map((c) => c.atom);
    if (hand === "DL") groups.push({ kind: "and", atoms });
    if (hand || centres.length < 2 || !centres.every((c) => centre(c.atom))) continue;
    const said = centres.filter((c) => draft.atoms[c.atom].volume);
    const way = said.length && draft.atoms[said[0].atom].volume !== ofL(said[0]) ? -1 : 1;
    if (said.some((c) => draft.atoms[c.atom].volume !== way * ofL(c))) stop(say.threeUnfit);
    for (const c of centres) draft.atoms[c.atom].volume = (way * ofL(c)) as 1 | -1;
    if (!said.length) groups.push({ kind: "or", atoms });
  }
  const racemic = set.filter((s) => s.m.both && s.atom != null);
  const bracket = ({ m }: (typeof set)[number]) => (m.ofAll ? -1 : m.from);
  if (racemic.some((s) => bracket(s) !== bracket(racemic[0]))) stop(say.severalRacemic);
  if (racemic.length) groups.push({ kind: "and", atoms: racemic.map((s) => s.atom!) });
  const sides = p.marks.filter((m) => m.label === "cis" || m.label === "trans");
  const along = sides.length > 1 && sides.every((m) => m.from === sides[0].from && m.to === sides[0].to) ? draft.bonds.flatMap((b, i) => (ofChain(draft, near, double, i) && inside(sides[0], b.a) && inside(sides[0], b.b) ? [{ bond: i, atoms: [b.a, b.b] }] : [])) : [];
  // (said of every double bond of a chain, one word for each: a ring or a double bond with more groups leaves open which are meant)
  const each = along.length && draft.bonds.every((_, i) => !double(i) || along.some((x) => x.bond === i)) ? inRow(sides.map((m) => m.label), along, p.places) : null;
  for (const m of sides) {
    const way = each ? each[sides.indexOf(m)] : acrossOf(m, draft, near, double, inside);
    if (!way || (sides.length > 1 && !each)) return stop(say.cisUnclear(m.label));
    const letter = (at: { atom: number } | { bond: number }) => set.find((s) => ("atom" in at ? s.atom === at.atom : s.bond === at.bond))?.m;
    const against = (by: Mark | undefined) => stop(by ? say.twoHands(by.locant, by.label, m.label) : say.cisUnclear(m.label));
    if ("bond" in way) {
      if (letter(way) && draft.bonds[way.bond].cis !== (m.label === "cis")) against(letter(way));
      draft.bonds[way.bond].cis = m.label === "cis";
    } else {
      // (beside a hand given at one of the two places it says how the other stands to it, and no other hand is meant)
      const pair = way.ring.map(({ atom, volume }, i) => ({ atom, volume: i && m.label === "trans" ? -volume : volume }));
      const held = pair.filter((s) => fixed.has(s.atom) || letter(s));
      const turned = held.length && draft.atoms[held[0].atom].volume !== held[0].volume ? -1 : 1;
      const wrong = held.find((s) => draft.atoms[s.atom].volume !== s.volume * turned);
      if (wrong) against(letter(wrong));
      for (const s of pair) draft.atoms[s.atom].volume = (s.volume * turned) as 1 | -1;
      if (!held.length) groups.push({ kind: "or", atoms: pair.map((s) => s.atom) });
    }
  }
  // (a bridgehead no letter is said of stands as a letter at the other makes it, where the bridges are too short for another way: 4 of "(1S)-fenchone")
  const told = (a: number) => set.some((s) => s.atom === a) && !!draft.atoms[a].volume && !groups.some((g) => g.atoms.includes(a));
  if (set.length && p.bonds.length > p.atoms.length)
    for (const t of tiesOf(p).filter((x) => x.metal == null))
      for (const [a, b, ta, tb] of [[t.a, t.b, t.ta, t.tb], [t.b, t.a, t.tb, t.ta]] as const)
        if (told(a) && centre(b) && !draft.atoms[b].volume && !set.some((s) => s.atom === b) && !sidesSaid.has(b) && !groups.some((g) => g.atoms.includes(b)))
          draft.atoms[b].volume = ofL({ atom: b, neighbours: [...tb], volume: ofL({ atom: a, neighbours: [...ta], volume: 1 }) === draft.atoms[a].volume ? -1 : 1 });
  // ("rac-" or "(+-)-" before a whole whose one centre has no letter: both hands of it, P-93.1.3)
  if (p.marks.filter((m) => BOTH_HANDS.test(m.label)).length === 1 && OF_WHOLE.test(name) && draft.atoms.every((a) => !a.volume)) {
    const [only, ...more] = draft.atoms.flatMap((_, i) => ((centre(i) || lonePaired(i)) && says({ atom: i }) ? [i] : []));
    if (only != null && !more.length) draft.atoms[only].volume = 1;
  }
  const letters = set.map(({ m, atom, bond }) => ({ label: m.label, ...(atom != null ? { atom } : { bond }) }));
  const made: Lettered = { ...input(), ...(letters.length ? { letters } : {}) };
  if (unplaced.length && identity(made).text !== identity({ ...made, atoms: made.atoms.map((a, i) => (a.tetra && unplaced.includes(i) ? { ...a, tetra: { ...a.tetra, volume: -a.tetra.volume as 1 | -1 } } : a)) }).text)
    throw new NotBuilt(say.racemicOrEach, 0, name.length, true);
  // (asked only where there are two rings or more)
  const cannot = made.bonds.length > made.atoms.length ? impossibleCentres(made) : null;
  if (cannot?.size) {
    const own = new Map([...p.places].reverse().map(([l, a]) => [a, l]));
    stop(say.cannotStand([...cannot].flatMap((a) => own.get(a) ?? set.find((s) => s.atom === a)?.m.locant ?? [])));
  }
  // (a word that is its own mirror image says the one hand or the other of what a group on it has told apart)
  for (const word of new Set(ofWords.flatMap((w) => (w.meso ? [w.word] : [])))) {
    const atoms = ofWords.flatMap((w) => (w.word === word && w.atom != null ? [w.atom] : []));
    if (!set.some((s) => atoms.includes(s.atom!))) groups.push({ kind: "or", atoms });
  }
  // (relative: one hand or the other, not known which; racemic: both. At the front of a name it is said of the whole, further in of what it stands before, the innermost first)
  const kinds = p.marks.flatMap((m): { m: Mark; kind: "and" | "or" }[] => (BOTH_HANDS.test(m.label) ? [{ m, kind: "and" }] : m.label === "rel" ? [{ m, kind: "or" }] : [])).sort((x, y) => x.m.to - x.m.from - (y.m.to - y.m.from));
  const ofWhole = kinds.length === 1 && OF_WHOLE.test(name);
  const taken = new Set<number>();
  const said = [...kinds.map(({ m, kind }) => ({ kind, atoms: draft.atoms.flatMap((_, i) => (ofWhole || inside(m, i) ? [i] : [])) })), ...groups].flatMap((g) => {
    const atoms = g.atoms.filter((a) => draft.atoms[a].volume && !taken.has(a));
    for (const a of atoms) taken.add(a);
    return atoms.length ? [{ ...g, atoms }] : [];
  });
  return said.length ? { ...made, groups: said } : made;
}

/** The ring a bond is in, a smallest one. */
function inRing(near: number[][], a: number, b: number): number[] | null {
  // (the way from b back to a without their bond)
  const from = new Map<number, number>([[b, -1]]);
  for (const at of from.keys()) for (const to of near[at]) if (!from.has(to) && !(at === b && to === a)) from.set(to, at);
  if (!from.has(a)) return null;
  const ring: number[] = [];
  for (let x = a; x !== -1; x = from.get(x)!) ring.push(x);
  return ring;
}

/** A double bond with one group at each end, in no ring and not one of two at one carbon: the two groups "cis" or "trans" is said of. */
const ofChain = (d: Draft, near: number[][], double: (i: number) => boolean, i: number): boolean => {
  const { a, b } = d.bonds[i];
  const cumulated = d.bonds.some((o, k) => k !== i && o.order === 2 && [o.a, o.b].some((x) => x === a || x === b));
  return double(i) && !cumulated && near[a].length === 2 && near[b].length === 2 && !inRing(near, a, b);
};

/** The two places "cis" or "trans" speaks of (P-91.2.1.2.1), where there is only one such pair: a double bond with one group at each end, or two centres of one ring. */
function acrossOf(m: Mark, d: Draft, near: number[][], double: (i: number) => boolean, inside: (m: Mark, i: number) => boolean): { bond: number } | { ring: { atom: number; volume: 1 | -1 }[] } | null {
  const bonds = d.bonds.flatMap((b, i) => (inside(m, b.a) && inside(m, b.b) && ofChain(d, near, double, i) ? [i] : []));
  const rings = d.bonds.flatMap((b) => (inside(m, b.a) && inside(m, b.b) ? [inRing(near, b.a, b.b)] : [])).filter((r): r is number[] => !!r);
  const ring = rings[0];
  const same = ring && rings.every((r) => r.length === ring.length && r.every((a) => ring.includes(a)));
  const held = same ? ring.flatMap((a, k) => (d.atoms[a].h === 1 && near[a].length === 3 ? [{ a, before: ring[(k + ring.length - 1) % ring.length], after: ring[(k + 1) % ring.length] }] : [])) : [];
  if (bonds.length === 1 && held.length !== 2) return { bond: bonds[0] };
  if (bonds.length || held.length !== 2) return null;
  // (seen round the ring the same way, two groups on one side span volumes of one sign)
  return {
    ring: held.map(({ a, before, after }) => {
      const group = near[a].find((x) => x !== before && x !== after)!;
      const wanted = [before, after, group];
      const swaps = near[a].reduce((n, x, i) => n + near[a].slice(i + 1).filter((y) => wanted.indexOf(y) < wanted.indexOf(x)).length, 0);
      return { atom: a, volume: swaps % 2 ? -1 : 1 };
    }),
  };
}

/** Whether two flat rings are joined by a bond that they cannot turn about freely, each with something beside it (P-92.1.2.2.1). */
function heldAxis(near: readonly (readonly number[])[], bonds: readonly { a: number; b: number; order: number }[]): boolean {
  /** Whether `to` is reached from `from` by other bonds than the one between them. */
  const closes = (from: number, to: number) => {
    const met = new Set([from]);
    for (const i of met) for (const j of near[i]) if (i !== from || j !== to) met.add(j);
    return met.has(to);
  };
  const side = (i: number, other: number) => {
    const beside = near[i].filter((j) => j !== other);
    return beside.length === 2 && bonds.some((b) => b.order === 2 && (b.a === i || b.b === i)) && closes(i, beside[0]) && beside.some((j) => near[j].length > 2);
  };
  return bonds.some(({ a, b, order }) => order === 1 && side(a, b) && side(b, a) && !closes(a, b));
}
