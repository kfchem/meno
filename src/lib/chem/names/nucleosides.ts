/**
 * A nucleoside or nucleotide read by its kept name (P-105, P-106). The places with primes are the sugar's and those without the base's, so the name is
 * written again as the base with the sugar's group on it, "9-(2-deoxy-beta-D-ribofuranosyl)adenine", and the sugars' reader reads that.
 */
import { identity, type IdentityInput } from "../identity";
import { readSmiles } from "../smiles";
import * as say from "./refusals";
import { sugarNamed } from "./sugars";
import { CARBONATE, CYCLIC, HYDROGENS, NO_HYDROGEN, NUCLEOSIDES, NUCLEOTIDES, PHOSPHATE, PHOSPHATES, RIBOSYL, THIO } from "./table/nucleosides";
import { HOLDER, SUGAR_ESTERS, TIMES, WITHOUT_O } from "./table/sugars";
import { textOf } from "./words";

type Read = { ways: IdentityInput[] } | { stopped: { said: string; at: number; to: number } };
const oneOf = (words: Readonly<Record<string, unknown>>) => Object.keys(words).sort((a, b) => b.length - a.length).join("|");

const PRIMED = "\\d'(?:,\\d')*";
const NUCLEOSIDE = new RegExp(`^(.*?)(${oneOf(NUCLEOSIDES)})((?: .+)?)$`, "i");
const NUCLEOTIDE = new RegExp(`^(.*?)(?:(\\d)'-)?(${oneOf(NUCLEOTIDES)})(ic acid|ate)$`, "i");
/** One ester said after the name: "5'-(dihydrogen phosphate)", "cyclic 3',5'-phosphate", "3',5'-cyclic phosphate", "2',3',5'-triacetate". */
const ESTER = new RegExp(`^ (${CYCLIC}[- ])?(${PRIMED})-(${CYCLIC} )?(\\()?(?:(${oneOf(HYDROGENS)}) )?((?!${oneOf(PHOSPHATES)})(?:${oneOf(TIMES)}))?\\(?(${oneOf(PHOSPHATES)}|${CARBONATE}|${oneOf(SUGAR_ESTERS)})\\)*(?= |$)`);
/** A sugar on the other end of the phosphates: "5'-(alpha-D-glucopyranosyl dihydrogen diphosphate)". */
const BETWEEN = new RegExp(`^ (\\d)'-\\(([^ ]+osyl) (?:(${oneOf(HYDROGENS)}) )?(${oneOf(PHOSPHATES)})\\)(?= |$)`);
/** "bis(dihydrogen phosphate)", which ESTER has as "(dihydrogen bisphosphate)". */
const TIMES_FIRST = new RegExp(`^( ${PRIMED}-)(bis|tris)\\((${oneOf(HYDROGENS)}) `);
/** The other end of a group that is between two: the sugar has HOLDER's. */
const OTHER_END = "Sn";
/** A prefix begins after a hyphen where its places do: numbers, with a prime or without, or a letter. */
const BEGINS = /^(?:(?:N\d*|\d+'?)(?:,(?:N\d*|\d+'?))*)-/;
/** What goes on with a group's name after a number of its own, "prop-1-yn-1-yl". */
const GOES_ON = /^[\d,]+-(?:di)?(?:yl|yn|en|ol|on|oyl)/;

/** An ester of the phosphoric acid with `n` phosphorus atoms, its hydrogens all there, all gone (`charged`), or the one of a monophosphate's salt. */
function phosphoryl(n: number, charged: boolean, one: boolean): string {
  const o = charged ? "[O-]" : "O";
  return `[${HOLDER.el}H3]${`P(=O)(${o})O`.repeat(n - 1)}P(=O)(${one ? "O" : o})${o}`;
}

/** `anion`: the name is that of a salt's anion, "adenosine 5'-phosphate" with no hydrogen left on it. */
export function nucleosideNamed(typed: string, of: (text: string) => Read | null, anion = false): Read | null {
  const text = textOf(typed).as;
  const nucleotide = NUCLEOTIDE.exec(text);
  const m = nucleotide ?? NUCLEOSIDE.exec(text);
  if (!m) return null;
  const stop = (said: string): Read => ({ stopped: { said, at: 0, to: typed.length } });
  if (nucleotide && /^ate$/i.test(nucleotide[4]) !== anion) return null;
  if (nucleotide && !nucleotide[2]) return stop(say.nucleotidePlace(typed));
  const row = NUCLEOSIDES[nucleotide ? NUCLEOTIDES[nucleotide[3].toLowerCase()] : m[2].toLowerCase()];
  if (/ /.test(m[1].replace(/\(.*\)/g, ""))) return null;
  // (a group of an ester is asked for by the sugars' reader: by a word of this reader's own)
  const lines = new Map<string, IdentityInput>();
  const own = (line: IdentityInput): string => {
    const word = `qz${lines.size}`;
    lines.set(`(${word})${HOLDER.word}`, line);
    return word;
  };
  const sugar: string[] = [];
  const base: string[] = [];
  const bare = new Set<number>(row.deoxy);
  if (!sorted(m[1], sugar, base, bare)) return stop(notRead(typed));
  // (what is an ester's alone: a place, and the acid)
  let charged = false;
  let rest = nucleotide ? ` ${nucleotide[2]}'-${PHOSPHATE}` : m[3];
  while (rest) {
    const two = BETWEEN.exec(rest);
    if (two) {
      const n = PHOSPHATES[two[4]];
      const left = two[3] ? HYDROGENS[two[3]] : anion ? 0 : n;
      if (left !== n && !(anion && !left)) return stop(say.nucleotideHydrogens(typed));
      const o = left ? "O" : "[O-]";
      const acid = inputOf(`[${HOLDER.el}H3]${`P(=O)(${o})O`.repeat(n - 1)}P(=O)(${o})[${OTHER_END}H3]`);
      const word = `qz${lines.size}`;
      const joined = sugarNamed(`1-O-${word}-${two[2].replace(/yl$/, "e")}`, (w) => (w === `(${word})${HOLDER.word}` ? { ways: [acid] } : of(w)));
      if (!joined || "stopped" in joined || joined.ways.length !== 1) return stop(say.nucleosideEster(typed));
      const [way] = joined.ways;
      charged = charged || !left;
      sugar.push(`${two[1]}-O-${own({ ...way, atoms: way.atoms.map((a) => (a.el === OTHER_END ? { ...a, el: HOLDER.el } : a)) })}`);
      rest = rest.slice(two[0].length);
      continue;
    }
    const e = ESTER.exec(rest.replace(TIMES_FIRST, "$1($3 $2"));
    if (!e) return null;
    rest = rest.replace(TIMES_FIRST, "$1($3 $2").slice(e[0].length);
    const places = e[2].replace(/'/g, "").split(",");
    const cyclic = !!(e[1] ?? e[3]);
    const acid = e[7];
    const ion = anion && acid in PHOSPHATES;
    // ("3',5'-diphosphate": one on each place; "3',5'-bis(diphosphate)": two on each)
    const each = !e[6] && acid in PHOSPHATES && places.length > 1 && PHOSPHATES[acid] === places.length && !cyclic;
    const n = each ? 1 : PHOSPHATES[acid];
    const number = e[6] ? (TIMES[e[6]] ?? 0) : each ? places.length : 1;
    const ring = places.length === 2 && number === 1 && (acid === CARBONATE || n === 1);
    if (cyclic ? !ring : !ring && number !== places.length) return stop(say.nucleosideEster(typed));
    if (acid === CARBONATE && !ring) return stop(say.nucleosideEster(typed));
    let group: string;
    if (acid in SUGAR_ESTERS) group = SUGAR_ESTERS[acid];
    else if (acid === CARBONATE) group = own(inputOf(`[${HOLDER.el}H2]=C=O`));
    else {
      // (a salt's anion says by its hydrogens which it has; of several phosphorus atoms it does not say on which they are)
      const all = ring ? 1 : n + 1;
      const said = e[5] ? HYDROGENS[e[5]] : ion ? 0 : all;
      if (said !== all && !(ion && (said === 0 || (n === 1 && said === 1 && !ring && number === 1)))) return stop(say.nucleotideHydrogens(typed));
      const gone = ion && said < all;
      charged = charged || gone;
      group = own(inputOf(ring ? `[${HOLDER.el}H2]=P(=O)${gone ? "[O-]" : "O"}` : phosphoryl(n, gone, said === 1)));
    }
    const times = ring || places.length === 1 ? "" : `${Object.keys(TIMES).find((t) => TIMES[t] === places.length)}-`;
    sugar.push(`${places.join(",")}-${times}O-${group}`);
  }
  if (anion && !charged) return null;
  const less = [...bare].sort((a, b) => a - b);
  const deoxy = less.length ? `${less.join(",")}-${less.length > 1 ? Object.keys(TIMES).find((t) => TIMES[t] === less.length) : ""}${WITHOUT_O}-` : "";
  const ribosyl = `(${[...sugar.map((s) => `${s}-`), deoxy, RIBOSYL].join("")})`;
  const thio = base.filter((b) => new RegExp(`^\\d-${THIO}$`).test(b));
  const name = [...base.filter((b) => !thio.includes(b)), `${row.at}-${ribosyl}`, ...thio].join("-") + row.base;
  const asked = (word: string): Read | null => {
    const line = lines.get(word);
    return line ? { ways: [line] } : of(word);
  };
  const read = sugarNamed(name, asked);
  if (!read) return stop(notRead(typed));
  // (in the words typed: the sugar is asked for under a name made here, its places without their primes)
  const inWords = (said: string) => (said.includes(ribosyl.slice(1, -1)) ? said.replace(ribosyl.slice(1, -1), typed).replace(/^(At \d|Locant O?\d|"[^"]*" at \d)/, "$1'") : said);
  return "stopped" in read ? stop(inWords(read.stopped.said)) : { ways: once(read.ways) };
}

/** What is missing in a nucleoside's name that is not read. */
function notRead(typed: string): string {
  const low = typed.toLowerCase();
  if (new RegExp(`(?:^|[a-z]-?)${WITHOUT_O}`).test(low)) return say.nucleosideOxygen(typed);
  const [own, none] = Object.entries(NO_HYDROGEN).find(([w]) => low.endsWith(w)) ?? ["", ""];
  const at = [...none].find((l) => new RegExp(`(?:^|[^'\\d,])${l}-[a-z(]`).test(low));
  return at ? say.nucleosideNitrogen(at, own) : say.nucleosideGroup(typed);
}

/** The prefixes of a name to the sugar or the base they are on; false where one is on neither. */
function sorted(front: string, sugar: string[], base: string[], bare: Set<number>): boolean {
  const parts: string[] = [];
  let depth = 0;
  let from = 0;
  const text = front.replace(/-$/, "");
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "(") depth++;
    else if (text[i] === ")") depth--;
    else if (text[i] === "-" && !depth && BEGINS.test(text.slice(i + 1)) && !GOES_ON.test(text.slice(i + 1))) {
      parts.push(text.slice(from, i));
      from = i + 1;
    }
  }
  if (text) parts.push(text.slice(from));
  const sulfur = new Set<string>();
  // (one word for the base and the sugar, "2',5-difluoro": to each its own)
  const apart = parts.flatMap((part) => {
    const both = new RegExp(`^([N\\d',]+)-(${oneOf(TIMES)})(.+)$`).exec(part);
    const places = both?.[1].split(",") ?? [];
    const sets = [places.filter((p) => p.endsWith("'")), places.filter((p) => !p.endsWith("'"))];
    if (!both || sets.some((of) => !of.length) || TIMES[both[2]] !== places.length) return [part];
    return sets.map((of) => `${of.join(",")}-${of.length > 1 ? Object.keys(TIMES).find((t) => TIMES[t] === of.length) : ""}${both[3]}`);
  });
  for (const part of apart) {
    const m = new RegExp(`^(${PRIMED})-(.+)$`).exec(part);
    if (!m) {
      // (a deoxy without its place may be any)
      if (new RegExp(WITHOUT_O).test(part.replace(/\(.*\)/g, ""))) return false;
      base.push(part);
      continue;
    }
    const places = m[1].replace(/'/g, "").split(",");
    const less = new RegExp(`^(${oneOf(TIMES)})?${WITHOUT_O}$`).exec(m[2]);
    if (less) {
      if ((less[1] ? TIMES[less[1]] : 1) !== places.length) return false;
      for (const p of places) bare.add(+p);
      continue;
    }
    if (m[2] === THIO) for (const p of places) sulfur.add(p);
    // (sulfur first: a group stands on it)
    sugar[m[2] === THIO ? "unshift" : "push"](`${places.join(",")}-${m[2]}`);
  }
  // (the sugars' reader puts "O-" on whatever is in the oxygen's place: "S-" is the same where sulfur is)
  return sugar.every((s, i) => {
    const on = /^(\d)-([SO])-/.exec(s);
    if (!on) return true;
    if ((on[2] === "S") !== sulfur.has(on[1])) return false;
    sugar[i] = s.replace(/^(\d)-S-/, "$1-O-");
    return true;
  });
}

function inputOf(line: string): IdentityInput {
  const s = readSmiles(line);
  return { atoms: s.atoms.map((a, i) => ({ el: a.el, hs: s.hydrogens[i], ...(a.charge ? { charge: a.charge } : {}) })), bonds: s.bonds.map((b) => ({ a: b.a1, b: b.a2, order: b.order })) as IdentityInput["bonds"] };
}

/** The structures, each compound once. */
const once = (ways: readonly IdentityInput[]): IdentityInput[] => [...new Map(ways.map((w) => [identity(w).text, w])).values()];
