/**
 * What a word before a name says of the compound as a whole: the sign of its rotation, where the compound's own is known (./table/sugars SIGN_OF_D, ./table/signsOfKnown);
 * "DL-" and the words that say the same; "meso-". Elsewhere a sign says nothing of the configuration, and all the name allows is given: of a word with hands of its own, its mirror image too.
 */
import { cipLabels } from "../cip";
import { fragmentsOf } from "../fragments";
import { identity, type IdentityInput } from "../identity";
import type { NameRead, Reading } from "./read";
import * as say from "./refusals";
import { ALKALOIDS } from "./table/alkaloids";
import { MEANT_FIRST } from "./table/everyday";
import { TABLE } from "./table/index";
import { KNOWN_NAMES, KNOWN_TOO } from "./table/knownNames";
import { OF_D_SUGARS, SIGN_OF_KNOWN } from "./table/signsOfKnown";
import { STEROID_NAMES } from "./table/steroidNames";
import { HANDS_OF_ACIDS, SIGN_OF_D } from "./table/sugars";
import { MESO, RACEMIC, RACEMIC_SIGN } from "./table/stereo";
import { textOf } from "./words";

const escaped = (words: readonly string[]) => words.map((w) => w.replace(/[()+/]/g, "\\$&")).join("|");
const SIGNED = /(^|[ -])\(([+-])\)-/;
const LETTERS = /(^|[ -])(\(\d*[RS](?:,\d*[RS])*\))-/;
const HAND = /(^|[ -])([DL])-/;
const BOTH = new RegExp(`(^| )(${escaped(RACEMIC)})-(?=(.+)$)`);
const ACID = new RegExp(`(^| )(?=(?:${Object.keys(HANDS_OF_ACIDS).join("|")})(?:ic acid|ate)$)`);
const AMINO = new Set(TABLE.filter((r) => r.amino).map((r) => r.word.replace(/[()]/g, "")));
/** Words a sign alone settles (./table/naturalNames): before these the capitals say both hands too. */
const SETTLED = TABLE.filter((r) => r.hands?.["+"]).map((r) => r.word.replace(/\(.*/, ""));

const handed = (name: string, hand: string) => (ACID.test(name) ? name.replace(ACID, `$1${hand}-`) : `${hand}-${name}`);
const ids = (r: NameRead) => ("stopped" in r ? "" : r.readings.map((x) => x.identity).sort().join(" "));

/** A name with a sign, as the hand that goes with it, or with the hand or the letters it has beside it; null where the sign decides nothing. */
function bySign(name: string, read: (name: string) => NameRead): NameRead | null {
  const m = SIGNED.exec(name);
  if (!m) return null;
  const unsigned = name.slice(0, m.index) + m[1] + name.slice(m.index + m[0].length);
  // (places behind the sign are moved back by its letters)
  const moved = (i: number) => (i >= m.index ? i + m[0].length - m[1].length : i);
  const asIs = (): NameRead => {
    const r = read(unsigned);
    return "stopped" in r ? { stopped: { said: r.stopped.said, at: moved(r.stopped.at), to: moved(r.stopped.to) } } : r;
  };
  const said = HAND.exec(unsigned) ?? LETTERS.exec(unsigned);
  const plain = said ? unsigned.slice(0, said.index) + said[1] + unsigned.slice(said.index + said[0].length) : unsigned;
  const ofD = SIGN_OF_D[plain.toLowerCase()];
  // (where a sign alone settles the compound it does so beside a capital too: "L-(+)-pseudoephedrine" is the (+) one, called L after its amino carbon and l by no one)
  const capital = /(^|[ -])[DL]-$/.exec(name.slice(0, m.index + m[1].length));
  const rest = name.slice(m.index + m[0].length).toLowerCase();
  if (!ofD && capital && SETTLED.some((w) => rest.startsWith(w))) return read(name.slice(0, capital.index) + capital[1] + name.slice(m.index + m[1].length));
  // ("L-(+)-", as labels have them: the hand says the compound)
  if (!ofD) return /(^|[ -])[DL]$/.test(name.slice(0, m.index)) ? asIs() : null;
  const [hand, other] = ofD === m[2] ? ["D", "L"] : ["L", "D"];
  if (!said) return read(handed(plain, hand));
  const contrary = m[2] === "+" ? "-" : "+";
  const refused = (why: string): NameRead => ({ stopped: { said: why, at: 0, to: name.length } });
  if (/^[DL]$/.test(said[2])) return said[2] === hand ? asIs() : refused(say.signAgainstHand(unsigned, contrary));
  const lettered = asIs();
  return ids(lettered) && ids(lettered) === ids(read(handed(plain, other))) ? refused(say.signAgainstLetters(unsigned, contrary)) : lettered;
}

/** "DL-", "dl-", "(+-)-", "rac-" and their kin, as the one of them the name after it is read with; null where it is that already. */
function asRacemic(name: string): string | null {
  const m = BOTH.exec(name);
  if (!m) return null;
  const [all, front, word, rest] = m;
  const low = rest.toLowerCase();
  const capitals = /^D,?L$/.test(word);
  const to = ACID.test(low) || AMINO.has(low) || SIGN_OF_D[low] ? "DL" : SETTLED.some((w) => low.startsWith(w)) || !capitals ? (word === "rac" ? word : RACEMIC_SIGN) : word;
  if (to === word) return null;
  const before = name.slice(0, m.index) + front;
  return to === "DL" && !front ? before + handed(rest, to) : `${before}${to}-${name.slice(m.index + all.length)}`;
}

const SMALL = /(^|[ -])([dl])-(?=(.+)$)/;
/**
 * "d-" and "l-" in small letters, once the sense in which light is turned and now often "D-" and "L-" typed small (P-103.1.3.1 has the capitals alone): read where
 * both mean one compound ("l-tyrosine", "d-glucose"), refused where they mean its two hands ("l-alanine", which is (+)); null where the sign is not known.
 */
function small(name: string, read: (name: string) => NameRead): NameRead | null {
  const m = SMALL.exec(name);
  const ofD = m && !SIGNED.test(name) && SIGN_OF_D[`${name.slice(0, m.index)}${m[1]}${m[3]}`.toLowerCase()];
  if (!m || !ofD) return null;
  const at = m.index + m[1].length;
  if (ofD === "-") return { stopped: { said: say.smallHand(m[2], m[3]), at, to: at + 1 } };
  return read(`${name.slice(0, at)}${m[2].toUpperCase()}-${m[3]}`);
}

/** Most centres whose arrangements are gone through for "meso-". */
const MOST = 8;
/** The mirror image, or with only these atoms turned. */
const mirrored = (m: IdentityInput, only?: ReadonlySet<number>): IdentityInput => ({ ...m, atoms: m.atoms.map((a, i) => (a.tetra && (!only || only.has(i)) ? { ...a, tetra: { ...a.tetra, volume: -a.tetra.volume as 1 | -1 } } : a)) });

/** The atoms of the molecules that are one of these compounds, in a structure of several molecules. */
function moleculesOf(m: IdentityInput, compounds: ReadonlySet<string>): Set<number> {
  const found = new Set<number>();
  for (const atoms of fragmentsOf(m.atoms.length, m.bonds.map((b) => ({ a1: b.a, a2: b.b })))) {
    const at = new Map(atoms.map((i, n) => [i, n]));
    const to = (i: number) => at.get(i) ?? i;
    const molecule: IdentityInput = {
      atoms: atoms.map((i) => { const a = m.atoms[i]; return a.tetra ? { ...a, tetra: { ...a.tetra, neighbours: a.tetra.neighbours.map(to) } } : a; }),
      bonds: m.bonds.flatMap((b) => (at.has(b.a) ? [{ ...b, a: to(b.a), b: to(b.b), ...(b.stereo ? { stereo: { ...b.stereo, refs: [to(b.stereo.refs[0]), to(b.stereo.refs[1])] as [number, number] } } : {}) }] : [])),
    };
    if (compounds.has(identity(molecule).text)) for (const i of atoms) found.add(i);
  }
  return found;
}

/**
 * A known name that is one hand's by itself, after its sign, alone or as the base of a salt: with the compound's own sign it is that compound, with the
 * other its mirror image, and the acid beside it stays as it is. Null where the sign of no such name is known here.
 */
function ofKnownName(name: string, read: (name: string) => NameRead, reading: (m: IdentityInput) => Reading): NameRead | null {
  const m = SIGNED.exec(name);
  const capital = m && /^(?:([DL])-)?$/.exec(name.slice(0, m.index) + m[1]);
  if (!m || !capital) return null;
  const from = m.index + m[0].length;
  const rest = name.slice(from);
  const low = rest.toLowerCase().replace(/\u03b1/g, "alpha").replace(/\u03b2/g, "beta").replace(/\u03b3/g, "gamma").replace(/\u03b4/g, "delta");
  // (a base whose own row has its signs, "norepinephrine": its sign is the one its plain word is read with)
  const signOf = (w: string) => SIGN_OF_KNOWN.get(w) ?? (w !== low && SETTLED.includes(w.replace(/e$/, "")) ? ["+", "-"].find((s) => ids(read(`(${s})-${w}`)) === ids(read(w))) : undefined);
  let word = low;
  while (word && !signOf(word)) word = word.slice(0, Math.max(0, word.lastIndexOf(" ")));
  if (!word) return null;
  const own = signOf(word) === m[2];
  if (capital[1] && OF_D_SUGARS.has(word)) {
    if ((capital[1] === "D") !== own) return { stopped: { said: say.signAgainstHand(`${capital[1]}-${rest}`, m[2] === "+" ? "-" : "+"), at: 0, to: name.length } };
  } else if (capital[1] && !("stopped" in read(`${capital[1]}-${rest}`))) return null;
  const r = read(rest);
  if ("stopped" in r) return { stopped: { said: r.stopped.said, at: r.stopped.at + from, to: r.stopped.to + from } };
  const alone = word === low ? null : read(word);
  const compounds = new Set(alone && !("stopped" in alone) ? alone.readings.map((x) => x.identity) : []);
  const turned = r.readings.map((x) => (alone ? moleculesOf(x.input, compounds) : undefined));
  // (no molecule of it is there: an ester, an ether or an ion has a sign of its own)
  if (turned.some((only) => only?.size === 0)) return null;
  if (own) return r;
  const made = new Map(r.readings.map((x, i) => { const y = reading(mirrored(x.input, turned[i])); return [y.identity, y]; }));
  return { readings: [...made.values()] };
}

/** Every arrangement of a structure's centres that is its own mirror image, R on the one side and S on the other; what the name says of a centre stays. */
function mesoOf(m: IdentityInput): IdentityInput[] | null {
  const near = m.atoms.map((_, i) => m.bonds.flatMap((b) => (b.a === i ? [b.b] : b.b === i ? [b.a] : [])));
  const four = m.atoms.flatMap((a, i) => (a.el === "C" && near[i].length + (a.hs ?? 0) === 4 && (a.hs ?? 0) < 2 ? [i] : []));
  const open = four.filter((i) => !m.atoms[i].tetra);
  if (open.length > MOST) return null;
  const found = new Map<string, IdentityInput>();
  for (let k = 0; k < 2 ** open.length; k++) {
    const way = new Map(open.map((i, n) => [i, (k >> n) & 1 ? 1 : -1] as const));
    const all: IdentityInput = { ...m, atoms: m.atoms.map((a, i) => (way.has(i) ? { ...a, tetra: { neighbours: [...near[i], ...(a.hs ? [-1] : [])], volume: way.get(i)! } } : a)) };
    const labels = cipLabels(all, { centres: four, bonds: [] }).centres;
    const label = (i: number) => { const l = labels.get(i); return l && "label" in l ? l.label : null; };
    if (!four.some((i) => label(i) === "R") || !four.some((i) => label(i) === "S")) continue;
    const made = { ...all, atoms: all.atoms.map((a, i) => { if (!a.tetra || label(i)) return a; const { tetra: _, ...rest } = a; return rest; }) };
    const { text } = identity(made);
    if (text === identity(mirrored(made)).text) found.set(text, made);
  }
  return [...found.values()];
}

/** "meso-" before a name or its last word: the one arrangement it can be, or why it says none. */
function meso(name: string, read: (name: string) => NameRead, reading: (m: IdentityInput) => Reading): NameRead | null {
  const at = name.toLowerCase().indexOf(MESO);
  if (at < 0 || (at && name[at - 1] !== " ")) return null;
  const plain = name.slice(0, at) + name.slice(at + MESO.length);
  const r = read(plain);
  if ("stopped" in r) return { stopped: { ...r.stopped, at: r.stopped.at + (r.stopped.at >= at ? MESO.length : 0), to: r.stopped.to + (r.stopped.to > at ? MESO.length : 0) } };
  const refused = (said: string): NameRead => ({ stopped: { said, at, to: name.length } });
  const made = new Map<string, Reading>();
  for (const { input } of r.readings) {
    const ways = mesoOf(input);
    if (!ways) return refused(say.mesoTooMany(plain));
    for (const w of ways) { const x = reading(w); made.set(x.identity, x); }
  }
  return made.size === 1 ? { readings: [...made.values()] } : refused(made.size ? say.mesoSeveral(plain, made.size) : say.mesoNone(plain));
}

/** What says a hand in the name itself, beside its words: letters, sides, and how two groups lie. */
const SAID = /\(\d*[a-z]?'*[RS](?:[,)\d])|,\d*[a-z]?'*[RS]\)|alpha|beta|\u03b1|\u03b2|\b(?:cis|trans|endo|exo|ent|rel|rac)-|(?:^|[ -])[DL]-/;

/** The words that are one compound as a whole, whatever their parts would say: "methyltestosterone" has its methyl at 17 after a sign too, and the letters of "betamethasone" say no side. */
const WHOLE_WORDS: ReadonlySet<string> = new Set([KNOWN_NAMES, KNOWN_TOO, ALKALOIDS, STEROID_NAMES, MEANT_FIRST].flatMap((t) => Object.keys(t).map((w) => w.toLowerCase())));
const SAID_AT = /\d-?(?:alpha|beta|\u03b1|\u03b2|[RS]\b)/;

/**
 * A name whose hands stand in its word alone ("3-methoxymorphinan", "testosterone") after a sign that is not known here to be that compound's:
 * it may be the mirror image that is meant, so both are given, the word's own first. Only a sign before the whole name: one inside it is a part's,
 * and says nothing of the hands of the rest ("quinine (+)-2-chloropropanoate").
 */
function ofUnknownSign(name: string, read: (name: string) => NameRead, whole: (name: string) => NameRead, reading: (m: IdentityInput) => Reading): NameRead | null {
  const m = SIGNED.exec(name);
  const unsigned = name.slice(m?.[0].length);
  const known = WHOLE_WORDS.has(unsigned.toLowerCase());
  if (!m || m.index || m[1] || (known ? SAID_AT : SAID).test(unsigned)) return null;
  const written = read(name);
  const contrary = read(`(${m[2] === "+" ? "-" : "+"})-${unsigned}`);
  // (a known name is read by itself only, and not with a sign: "(-)-strychnine")
  // (a sign that settles the hand, as in "(-)-kaurene", is not one that is unknown)
  if (!("stopped" in written) && ids(written) !== ids(contrary)) return null;
  const r = known || ("stopped" in written && "stopped" in contrary) ? whole(unsigned) : written;
  if ("stopped" in r) return null;
  const made = new Map(r.readings.map((x) => [x.identity, x]));
  for (const { input } of r.readings) if (input.atoms.some((a) => a.tetra)) { const x = reading(mirrored(input)); made.set(x.identity, made.get(x.identity) ?? x); }
  if (made.size > r.readings.length) return { readings: [...made.values()] };
  // (a known word without a hand is not taken apart because of a sign either)
  return known && !("stopped" in written) ? { readings: r.readings } : null;
}

/**
 * "(+-)-", "rac-" or "DL-" before a name that is one hand's by itself, or by its sign: the two compounds that name means after (+) and after (-), held as a racemate.
 * What is turned between them turns together, so the acid of a salt keeps its own hand. Null where the name after the word has no hand of its own
 * (one open centre is both hands by ./read, two or more stay open), and where it says the racemate already.
 */
function asRacemate(name: string, read: (name: string) => NameRead, asWritten: (name: string) => NameRead, reading: (m: IdentityInput) => Reading): NameRead | null {
  const m = BOTH.exec(name);
  if (!m || m.index || m[1]) return null;
  const written = asWritten(name);
  // (of a peptide such a word may say the one residue alone, which is refused)
  if ("stopped" in written && written.stopped.said === say.racemicResidue) return null;
  // (the capitals before a name that leaves one centre open: as the sign, and of two centres nothing)
  const withSign = `${RACEMIC_SIGN}-${m[3]}`;
  if ("stopped" in written && /^D/.test(m[2]) && !asRacemic(withSign)) {
    const signed = asWritten(withSign);
    if (!("stopped" in signed) && signed.readings.every((x) => x.input.groups?.length === 1 && x.input.groups[0].atoms.length === 1)) return signed;
  }
  if (!("stopped" in written) && written.readings.some((x) => x.input.groups?.length)) return null;
  const hands = ["+", "-"].map((sign) => read(`(${sign})-${m[3]}`));
  const both = new Map(hands.flatMap((r) => ("stopped" in r ? [] : r.readings)).map((x) => [x.identity, x]));
  const own = read(m[3]);
  const first = [...("stopped" in own ? [] : own.readings.filter((x) => both.has(x.identity))), ...both.values()];
  const made = new Map<string, Reading>();
  const done = new Set<string>();
  for (const x of first) {
    if (done.has(x.identity)) continue;
    const pair = [...both.values()].flatMap((y) => {
      const atoms = y.identity === x.identity ? [] : turnedBetween(x.input, y.input);
      return atoms.length && identity(mirrored(x.input, new Set(atoms))).text === y.identity ? [{ y, atoms }] : [];
    })[0];
    // (a reading without its mirror image is not one hand's)
    if (!pair) return null;
    done.add(x.identity).add(pair.y.identity);
    const r = reading({ ...x.input, groups: [{ kind: "and", atoms: pair.atoms }] });
    made.set(r.identity, r);
  }
  return made.size ? { readings: [...made.values()] } : null;
}

/** The centres that stand the other way in the second of two readings of one structure; none where they are not atom for atom the same. */
function turnedBetween(one: IdentityInput, two: IdentityInput): number[] {
  if (one.atoms.length !== two.atoms.length || one.atoms.some((a, i) => a.el !== two.atoms[i].el)) return [];
  return one.atoms.flatMap((a, i) => {
    const b = two.atoms[i].tetra;
    return a.tetra && b && a.tetra.volume !== b.volume && a.tetra.neighbours.join() === b.neighbours.join() ? [i] : [];
  });
}

/** A name such a word stands in, read; null where there is none, or none that says anything here; `asWritten` reads a name with its sign as it stands, and is null while it does. */
export function signRead(typed: string, read: (name: string) => NameRead, reading: (m: IdentityInput) => Reading, asWritten: ((name: string) => NameRead) | null): NameRead | null {
  const name = textOf(typed).as;
  const other = asRacemic(name);
  if (other) {
    const r = read(other);
    return "stopped" in r ? { stopped: { ...r.stopped, at: 0, to: name.length } } : r;
  }
  return (asWritten && asRacemate(name, read, asWritten, reading)) ?? ofKnownName(name, read, reading) ?? small(name, read) ?? bySign(name, read) ?? meso(name, read, reading) ?? (asWritten && ofUnknownSign(name, asWritten, read, reading));
}
