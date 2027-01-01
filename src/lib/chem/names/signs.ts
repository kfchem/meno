/**
 * What a word before a name says of the compound as a whole: the sign of its rotation, where the compound's own is known (./table/sugars SIGN_OF_D);
 * "DL-" and the words that say the same; "meso-". Elsewhere a sign says nothing of the configuration, and all the name allows is given: of a word with hands of its own, its mirror image too.
 */
import { cipLabels } from "../cip";
import { identity, type IdentityInput } from "../identity";
import type { NameRead, Reading } from "./read";
import * as say from "./refusals";
import { TABLE } from "./table/index";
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
const mirrored = (m: IdentityInput): IdentityInput => ({ ...m, atoms: m.atoms.map((a) => (a.tetra ? { ...a, tetra: { ...a.tetra, volume: -a.tetra.volume as 1 | -1 } } : a)) });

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

/**
 * A name whose hands stand in its word alone ("3-methoxymorphinan", "testosterone") after a sign that is not known here to be that compound's:
 * it may be the mirror image that is meant, so both are given, the word's own first.
 */
function ofUnknownSign(name: string, read: (name: string) => NameRead, reading: (m: IdentityInput) => Reading): NameRead | null {
  const m = SIGNED.exec(name);
  const unsigned = m && name.slice(0, m.index) + m[1] + name.slice(m.index + m[0].length);
  if (!m || !unsigned || SAID.test(unsigned)) return null;
  const r = read(name);
  const contrary = `${name.slice(0, m.index)}${m[1]}(${m[2] === "+" ? "-" : "+"})-${name.slice(m.index + m[0].length)}`;
  if ("stopped" in r || ids(r) !== ids(read(contrary))) return null;
  const made = new Map(r.readings.map((x) => [x.identity, x]));
  for (const { input } of r.readings) if (input.atoms.some((a) => a.tetra)) { const x = reading(mirrored(input)); made.set(x.identity, made.get(x.identity) ?? x); }
  return made.size > r.readings.length ? { readings: [...made.values()] } : null;
}

/** A name such a word stands in, read; null where there is none, or none that says anything here; `asWritten` reads a name with its sign as it stands, and is null while it does. */
export function signRead(typed: string, read: (name: string) => NameRead, reading: (m: IdentityInput) => Reading, asWritten: ((name: string) => NameRead) | null): NameRead | null {
  const name = textOf(typed).as;
  const other = asRacemic(name);
  if (other) {
    const r = read(other);
    return "stopped" in r ? { stopped: { ...r.stopped, at: 0, to: name.length } } : r;
  }
  return small(name, read) ?? bySign(name, read) ?? meso(name, read, reading) ?? (asWritten && ofUnknownSign(name, asWritten, reading));
}
