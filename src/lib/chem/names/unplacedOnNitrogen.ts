/**
 * Groups that have no place, or only the letter of their atom, before a compound whose own amino or hydroxy group is a prefix:
 * "benzoyl-4-aminophenol", "N-acetyl-p-aminophenol", "O-methyl-4-hydroxybenzoic acid". The rules leave a place out only where no isomer can come of it
 * (P-14.3.4.4), and a letter is a place of the parent's own nitrogen (P-62.2.4.1.2), so that such names follow general use alone: an acyl group is on
 * the nitrogen, where that compound is acylated, then on sulfur, then on oxygen. Every other place the name can mean is given after it, and none is given where they are very many.
 */
import type { IdentityInput } from "../identity";
import { condensed } from "./derive";
import type { NameRead } from "./read";
import * as say from "./refusals";
import { beside } from "./salts";
import { ONLY_ON_HETERO } from "./table/protecting";

type Read = (name: string) => NameRead;
type Said = { /** A word before it, an ester's or a salt's: "methyl N-acetyl-4-aminobenzoate". */ front: string; letter: string; n: number; word: string; rest: string };
type Group = { of: IdentityInput; lost: number; /** "residue": of an amino acid, which the reader has on nitrogen itself (P-103.3.1); "held": a silyl group or one of toluene, which hold on to N and O as an acyl group does. */ kind: "acyl" | "residue" | "held" | "other" };
type Place = { atom: number; rank: number };

/** More ways than these are not offered: the place is asked for. */
const MOST_OFFERED = 8;

const LETTERED = /^((?:[a-z][a-z-]* )?)([NOS])(,\2)?-(.+)$/;
/** "N-acetylbenzohydrazide", in one word. */
const ON_HYDRAZIDE = /^N-((?:[a-z]*oyl|acetyl|formyl|tosyl|mesyl|[a-z]+sulfonyl))([a-z]+hydrazide)$/i;
const FRONT = /^[a-z][a-z-]* /i;
/** What a part begins with that is a compound by itself: its first place or hand, or its own amino group. */
const A_PART = /^(?:\((?:\d*[RS],?)+\)-|[DL]-|DL-)?(?:\d|[omp]-|amino)/;
const TWICE = /^(?:di-?|bis(?=[([]))/i;
/** Chains that have an isomer, whose "n-" is written "N-" on many a bottle. */
const N_ALKYL = /^(?:prop|but|pent|am|hex|hept|oct|non|dec|undec|dodec|cet|laur)yl$/i;

/** Each way to part a name after a hyphen outside brackets. */
function parted(text: string): [word: string, rest: string][] {
  const out: [string, string][] = [];
  let deep = 0;
  for (let i = 0; i < text.length; i++) {
    if (/[([{]/.test(text[i])) deep++;
    else if (/[)\]}]/.test(text[i])) deep--;
    else if (text[i] === " ") break;
    else if (text[i] === "-" && !deep && i) out.push([text.slice(0, i), text.slice(i + 1)]);
  }
  return out;
}

function saidOf(name: string): Said[] {
  const one = ON_HYDRAZIDE.exec(name);
  if (one) return [{ front: "", letter: "N", n: 1, word: one[1], rest: one[2] }];
  const m = LETTERED.exec(name);
  if (m) return parted(m[4]).flatMap(([word, rest]) => (!m[3] ? [{ front: m[1], letter: m[2], n: 1, word, rest }] : m[2] === "N" && TWICE.test(word) ? [{ front: m[1], letter: m[2], n: 2, word: word.replace(TWICE, ""), rest }] : []));
  const first = FRONT.exec(name)?.[0] ?? "";
  return (first ? ["", first] : [""]).flatMap((front) => parted(name.slice(front.length)).filter(([word, rest]) => A_PART.test(rest) || ONLY_ON_HETERO.test(word.replace(TWICE, "")))
    .flatMap(([word, rest]) => [{ front, letter: "", n: 1, word, rest }, ...(TWICE.test(word) ? [{ front, letter: "", n: 2, word: word.replace(TWICE, ""), rest }] : [])]));
}

const near = (m: IdentityInput, i: number) => m.bonds.flatMap((b) => (b.a === i ? [{ to: b.b, order: b.order }] : b.b === i ? [{ to: b.a, order: b.order }] : []));
const hs = (m: IdentityInput, i: number) => m.atoms[i].hs ?? 0;
const el = (m: IdentityInput, i: number) => m.atoms[i].el;
const oxo = (m: IdentityInput, i: number) => near(m, i).some((n) => n.order === 2 && /^[OS]$/.test(el(m, n.to)));
const double = (m: IdentityInput, i: number) => near(m, i).some((n) => n.order > 1);

function inRing(m: IdentityInput, i: number, to?: number): boolean {
  return near(m, i).filter((n) => to == null || n.to === to).some(({ to: first }) => {
    const seen = new Set([first]);
    for (const x of seen) for (const { to: next } of near(m, x)) if (!(x === first && next === i)) { if (next === i) return true; seen.add(next); }
    return false;
  });
}

/** The group of a word: what it is on phosphane, which no word of these has in itself. */
function groupOf(word: string, read: Read): Group | null {
  const bare = word.replace(/^\((.*)\)$/, "$1");
  if (!/[a-z]{3}/i.test(bare)) return null;
  const alone = (text: string) => { const r = read(`(${text})phosphane`); return "stopped" in r || r.readings.length !== 1 ? null : r.readings[0]; };
  const r = alone(bare);
  if (!r) return null;
  // (a number that says nothing of the group itself is a place on what follows: "1-hexadecanoyl-")
  const unnumbered = bare.replace(/^\d+[a-z]?'*-/, "");
  if (unnumbered !== bare && alone(unnumbered)?.identity === r.identity) return null;
  const of = r.input;
  const held = of.atoms.flatMap((a, i) => (a.el === "P" && hs(of, i) === 2 && near(of, i).length === 1 ? [i] : []));
  if (held.length !== 1 || of.atoms.filter((a) => a.el === "P").length !== 1) return null;
  const on = near(of, held[0])[0].to;
  const ringed = near(of, on).some((n) => n.to !== held[0] && double(of, n.to) && inRing(of, n.to));
  const residue = el(of, on) === "C" && near(of, on).some((n) => el(of, n.to) === "C" && !double(of, n.to) && near(of, n.to).some((x) => el(of, x.to) === "N"));
  return { of, lost: held[0], kind: oxo(of, on) ? (residue ? "residue" : "acyl") : el(of, on) === "Si" || (!double(of, on) && ringed) ? "held" : "other" };
}

/** The nitrogens a group can be on, the one that is acylated first before the others: of a saturated ring, of an amine, the inner one of a hydrazine, of an aromatic ring. An amide's or an amidine's are the parent's to say. */
function nitrogens(m: IdentityInput, n: number): Place[] {
  return m.atoms.flatMap((a, atom) => {
    if (a.el !== "N" || a.charge || hs(m, atom) < n || double(m, atom)) return [];
    const around = near(m, atom).map((x) => x.to);
    if (around.some((x) => oxo(m, x) || near(m, x).some((y) => y.order === 2 && el(m, y.to) === "N" && !inRing(m, x, y.to)))) return [];
    const ring = inRing(m, atom);
    const inner = !ring && hs(m, atom) === 1 && around.some((x) => el(m, x) === "N" && hs(m, x));
    return [{ atom, rank: ring ? (around.every((x) => double(m, x)) ? 3 : 0) : inner ? 2 : 1 }];
  });
}
/** ... and the oxygens (or sulfurs) of its hydroxy groups on carbon, a phenol's first; an acid's are none. */
const hydroxys = (m: IdentityInput, element: string): Place[] => m.atoms.flatMap((a, atom) => {
  const [c] = near(m, atom);
  return a.el !== element || a.charge || hs(m, atom) !== 1 || !c || el(m, c.to) !== "C" || oxo(m, c.to) ? [] : [{ atom, rank: double(m, c.to) ? 4 : 5 }];
});

/** ... and the nitrogens of an amide, a sulfonamide or a hydrazide that are beside its C=O or SO2. */
const amides = (m: IdentityInput, n: number): Place[] => m.atoms.flatMap((a, atom) => (a.el === "N" && !a.charge && hs(m, atom) >= n && near(m, atom).some((x) => oxo(m, x.to)) ? [{ atom, rank: 6 }] : []));
/** An amino acid's own nitrogen, beside the carbon of its acid group or of that one's amide: the one the letter means (P-103.2.1). */
const ofAminoAcid = (m: IdentityInput): boolean => m.atoms.some((a, i) => a.el === "N" && near(m, i).some((c) => near(m, c.to).some((x) => el(m, x.to) === "C" && oxo(m, x.to) && near(m, x.to).filter((y) => /^[NO]$/.test(el(m, y.to))).length === 2)));

const isIon = (m: IdentityInput) => m.atoms.reduce((sum, a) => sum + (a.charge ?? 0), 0) !== 0;

const byRank = (places: Place[]) => [...places].sort((a, b) => a.rank - b.rank).map((p) => p.atom);

function put(m: IdentityInput, atom: number, { of, lost }: Group, n: number): IdentityInput {
  const left = hs(m, atom) - n;
  let made = m;
  for (let k = 0; k < n; k++) made = condensed(beside([made, of]), [atom, made.atoms.length + lost]);
  return { ...made, atoms: made.atoms.map((a, i) => (i === atom ? { ...a, hs: left } : a)) };
}

/** The ways such a name is meant, in their order; `all`, as it stands, for any other name. `once` gives each structure once. */
export function onTheirNitrogen(name: string, all: NameRead, read: Read, once: (ways: IdentityInput[]) => Extract<NameRead, { readings: unknown }>["readings"]): NameRead {
  const has = "stopped" in all ? [] : all.readings;
  for (const { front, letter, n, word, rest } of saidOf(name)) {
    if (letter && has.length && !(letter === "N" && /amin|hydrazid/i.test(rest))) continue;
    const group = groupOf(word, read);
    const r = group && read(front + rest);
    if (!group || !r || "stopped" in r) continue;
    // (a number before an alkyl group is a place on what follows: "4-dodecyl-2,6-dimethylmorpholine")
    if (!letter && group.kind !== "acyl" && /^(?:\([^)]*\)-)?\d/.test(word)) continue;
    if (group.kind === "residue" && has.length) continue;
    const bases = r.readings.map((x) => x.input);
    const on = (places: (m: IdentityInput) => Place[]) => once(bases.flatMap((m) => byRank(places(m)).map((atom) => put(m, atom, group, n))));
    /** The group twice: on two places first, then twice on one nitrogen. */
    const onTwo = () => once(bases.flatMap((m) => {
      const places = byRank([...nitrogens(m, 1), ...hydroxys(m, "S"), ...hydroxys(m, "O")]);
      const two = places.flatMap((a, i) => places.slice(i + 1).map((b) => put(put(m, a, group, 1), b, group, 1)));
      return [...two, ...byRank(nitrogens(m, 2)).map((atom) => put(m, atom, group, 2))];
    }));
    const known = (made: typeof has) => made.length > 0 && made.every((x) => has.some((y) => y.identity === x.identity));
    if (letter && !has.length) {
      // (the nitrogen of an acylamino prefix too: "N-hydroxy-4-acetylaminobiphenyl"; not one of a peptide's own)
      const made = on((m) => (letter === "N" ? [...nitrogens(m, n), ...(ofAminoAcid(m) ? [] : amides(m, n))] : hydroxys(m, letter)));
      // (and "N-butyl-" before an ester's word is as often the "n-" of butyl)
      const ester = letter === "N" && n === 1 && !front && N_ALKYL.test(word) && /ate$/i.test(rest) ? read(`${word} ${rest}`) : null;
      if (made.length && made.length <= MOST_OFFERED) return { readings: ester && !("stopped" in ester) ? once([...ester.readings.map((x) => x.input), ...made.map((x) => x.input)]) : made };
      continue;
    }
    const onN = on((m) => nitrogens(m, n));
    if (letter) {
      // (a letter is the place of an amine's, an amide's or an amino acid's nitrogen; a ring's atoms have numbers, and there it may be either)
      const ofRing = once(bases.flatMap((m) => m.atoms.flatMap((a, i) => (a.el === "N" && hs(m, i) >= n && inRing(m, i) ? [put(m, i, group, n)] : []))));
      const ofAmine = on((m) => nitrogens(m, n).filter((p) => !inRing(m, p.atom)));
      if (!onN.length) continue;
      if (ofAmine.some((x) => x.identity === has[0].identity)) {
        // (the short names are written with the letter wherever they stand: "N-Boc-4-aminobenzylamine", "N-Boc-piperidin-4-amine")
        if (!ONLY_ON_HETERO.test(word) || known(onN) || bases.some(ofAminoAcid)) continue;
        return { readings: once([...has, ...onN].map((x) => x.input)) };
      }
      if (ofRing.some((x) => x.identity === has[0].identity)) return { readings: once([...(group.kind === "acyl" ? onN : has), ...onN, ...has].map((x) => x.input)) };
      // (an amide that names its amine as a prefix has the letter for its own nitrogen alone, by the rule: "N-acetyl-4-aminobenzamide", P-66.1.1.3.1.1; the short names know no such rule)
      // (a hydrazide is acylated on its outer nitrogen, N' by the rule, and the prime is often left out: that way after the rule's, P-66.3.3.1)
      if (group.kind === "acyl" && /hydrazid/i.test(rest)) return { readings: once([...has, ...onN].map((x) => x.input)) };
      if (group.kind === "acyl" && (!/amino/i.test(rest) || ONLY_ON_HETERO.test(word))) return { readings: once([...onN, ...has].map((x) => x.input)) };
      continue;
    }
    const short = ONLY_ON_HETERO.test(word);
    const tooMany: NameRead = { stopped: { said: say.whereOn(word, rest), at: 0, to: name.length } };
    if (group.kind === "other") {
      // (an ester's word without its space is the ester; and where the name as it stands is not read, it is not for this to read)
      // (two groups on an anion of one acid group are no esters)
      const ions = has.filter((x) => isIon(x.input)).length;
      if (!has.length || !onN.length || (/(?:ate|ite)$/i.test(rest) ? n === 1 || ions < has.length : ions || bases.some(isIon))) continue;
      const more = [...onN, ...(n === 1 ? on((m) => [...hydroxys(m, "S"), ...amides(m, 1)]) : [])];
      if (known(more)) continue;
      // (two alkyl groups without a place are on the amine: "dimethyl-4-aminobenzaldehyde"; one may as well be on the ring)
      const ways = once((n === 2 ? [...more, ...has] : [...has, ...more]).map((x) => x.input));
      return ways.length > MOST_OFFERED ? tooMany : { readings: ways };
    }
    // (an amino acid's own word and a peptide's have been read with the group on each of their nitrogens)
    if (short && has.length && !A_PART.test(rest) && bases.some(ofAminoAcid)) continue;
    if (group.kind === "held" && /(?:ate|ite)$/i.test(rest)) continue;
    if (n === 2) {
      const two = onTwo();
      if (!two.length || known(two)) continue;
      const ways = once([...two, ...(short ? [] : has)].map((x) => x.input));
      return ways.length > MOST_OFFERED ? tooMany : { readings: ways };
    }
    const onS = on((m) => hydroxys(m, "S"));
    const onO = on((m) => hydroxys(m, "O"));
    const first = [onN, onS, onO].find((made) => made.length);
    if (!first) continue;
    if (known(first) && has.length === 1) return all;
    // (a short name that stands on nitrogen or oxygen only has no place on carbon to offer)
    const ways = once([...onN, ...onS, ...onO, ...(onN.length ? [] : on((m) => amides(m, 1))), ...(short ? [] : has)].map((x) => x.input));
    return ways.length > MOST_OFFERED ? (known(first) && !short ? { readings: once([...first, ...has].map((x) => x.input)) } : tooMany) : { readings: ways };
  }
  return all;
}
