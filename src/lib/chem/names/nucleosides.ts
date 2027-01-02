/**
 * A nucleoside or nucleotide read by its kept name (P-105, P-106). The places with primes are the sugar's and those without the base's, so the name is
 * written again as the base with the sugar's group on it, "9-(2-deoxy-beta-D-ribofuranosyl)adenine", and the sugars' reader reads that.
 */
import { identity, type IdentityInput } from "../identity";
import { inputOf, lineFrom } from "./letters";
import { closedRings, ownRings } from "./ringNumbers";
import { baseWith } from "./nucleobases";
import * as say from "./refusals";
import { group as groupLines, sugarNamed } from "./sugars";
import { AMINO_ACYLS } from "./table/amino";
import { CARBONATE, CYCLIC, HYDROGENS, NO_HYDROGEN, NUCLEOSIDES, NUCLEOTIDES, PHOSPHATE, PHOSPHATES, PHOSPHO, RESIDUES, RIBOSYL, RING_WORDS, THIO, TURNED } from "./table/nucleosides";
import { HOLDER, HOLDERS, SUGAR_ESTERS, TIMES, WITHOUT_O } from "./table/sugars";
import { textOf } from "./words";

type Read = { ways: IdentityInput[] } | { stopped: { said: string; at: number; to: number } };
const oneOf = (words: Readonly<Record<string, unknown>>) => Object.keys(words).sort((a, b) => b.length - a.length).join("|");

const PRIMED = "\\d'(?:,\\d')*";
const NUCLEOSIDE = new RegExp(`^(.*?)(${oneOf(NUCLEOSIDES)})((?: .+)?)$`, "i");
const NUCLEOTIDE = new RegExp(`^(.*?)(?:(\\d)'-)?(${oneOf(NUCLEOTIDES)})(ic acid|ate)$`, "i");
/** One ester said after the name: "5'-(dihydrogen phosphate)", "cyclic 3',5'-phosphate", "3',5'-cyclic phosphate", "2',3',5'-triacetate". */
const ESTER = new RegExp(`^ (${CYCLIC}[- ])?(${PRIMED})-(${CYCLIC} )?(\\()?(?:(${oneOf(HYDROGENS)}) )?((?!${oneOf(PHOSPHATES)})(?:${oneOf(TIMES)}))?\\(?(${oneOf(PHOSPHATES)}|${CARBONATE}|${oneOf(SUGAR_ESTERS)})\\)*(?= |$)`);
/** A group on the other end of the phosphates: "5'-(alpha-D-glucopyranosyl dihydrogen diphosphate)", "5'-(3-(...) dihydrogen diphosphate)". */
const BETWEEN = new RegExp(`^ (\\d)'-[([{](?:(\\d)-(?=\\())?([^ ]+yl|\\([^ ]+\\)) (?:(${oneOf(HYDROGENS)}) )?(${oneOf(PHOSPHATES)})[)\\]}](?= |$)`);
/** "bis(dihydrogen phosphate)", which ESTER has as "(dihydrogen bisphosphate)". */
const TIMES_FIRST = new RegExp(`^( ${PRIMED}-)(bis|tris)\\((${oneOf(HYDROGENS)}) `);
/** An ester's place joined to the nucleoside's word by a hyphen: "adenosine-5'-monophosphate". */
const HYPHEN = new RegExp(`(${oneOf(NUCLEOSIDES)})-(?=${PRIMED}-\\(?(?:(?:${oneOf(HYDROGENS)}) )?(?:${oneOf(PHOSPHATES)}))`, "i");
const SULFUR_FIRST = new RegExp(`^S-([a-z]+)-(\\d')-(?=${THIO})`);
const SHORT = new RegExp(`(\\d')-(?:O-)?(${oneOf(PHOSPHO)})-?(?=\\d|${oneOf(NUCLEOSIDES)})`, "g");
/** What is said without a place and means one in general use: "deoxyadenosine" is 2'-, "dideoxycytidine" 2',3'-, "adenosine triphosphate" 5'-. */
const UNPLACED_DEOXY = new RegExp(`^(.*?)(${oneOf(TIMES)})?${WITHOUT_O}-?$`);
const UNPLACED_PHOSPHATE = new RegExp(`^ (?=\\(?(?:(?:${oneOf(HYDROGENS)}) )?(?:${oneOf(PHOSPHATES)})\\)?$)`);
/** A nucleotide in a row of them and the places of the phosphate after it (P-106.3.4), "2'-deoxyguanylyl-(3'->5')-". */
const IN_ROW = new RegExp(`^((?:(?!-\\(\\d'(?:->|\u2192|-)).)*?)(${oneOf(RESIDUES)})-\\((\\d)'(?:->|\u2192|-)(\\d)'\\)-`, "i");
/** An amino acid's acyl group, before it what is on its nitrogen: "L-lysyl", "N-formyl-L-methionyl". */
const ACYLS = `((?:N-[a-z]+-)?(?:[DL]-)?)(${AMINO_ACYLS.filter((a) => !a.by && !a.front).map((a) => a.word).sort((a, b) => b.length - a.length).join("|")})`;
const AMINO_ACYL = new RegExp(`^(\\d-O-)\\(?${ACYLS}\\)?$`);
/** The same within a group's name, "((L-seryloxy)(hydroxy)phosphoryl)", "(L-tyrosylamino)". */
const ACYL_WITHIN = new RegExp(`^(\\d-(?:O-)?)(\\(.*?)${ACYLS}(?=\\)?(?:oxy|amino)\\))`);
/** An oxide of the base, said after the name: "adenosine 1-oxide". */
const OXIDE = new RegExp(`^ N?\\(?(\\d)\\)?-${RING_WORDS.oxide}(?= |$)`);
const SUGARS_GROUP = /^[^ ]*osyl$/;
/** A sugar acid\'s group, which has no name with "-ose" to be read by: "glucopyranuronosyl". */
const ACIDS_GROUP = /onosyl$/;
/** The other end of a group that is between two: the sugar has HOLDER's. */
const { el: OTHER_END, group: OTHER_GROUP } = HOLDERS[1];
/** A prefix begins after a hyphen where its places do: numbers, with a prime or without, or a letter. */
const BEGINS = /^(?:(?:N\d*|O\d|\d+'?)(?:,(?:N\d*|\d+'?))*)-/;
/** What goes on with a group's name after a number of its own, "prop-1-yn-1-yl". */
const GOES_ON = /^[\d,]+-(?:di)?(?:yl|yn|en|ol|on|oyl)/;

/** An ester of the phosphoric acid with `n` phosphorus atoms, its hydrogens all there, all gone (`charged`), or the one of a monophosphate's salt. */
function phosphoryl(n: number, charged: boolean, one: boolean): string {
  const o = charged ? "[O-]" : "O";
  return `[${HOLDER.el}H3]${`P(=O)(${o})O`.repeat(n - 1)}P(=O)(${one ? "O" : o})${o}`;
}

/** A group between two read from its other end: the stand-in there is now the one that the next reading looks for. */
const endsTurned = (way: IdentityInput): IdentityInput => ({ ...way, atoms: way.atoms.map((a) => (a.el === OTHER_END ? { ...a, el: HOLDER.el } : a)) });

/** `anion`: the name is that of a salt's anion, "adenosine 5'-phosphate" with no hydrogen left on it. */
export function nucleosideNamed(typed: string, of: (text: string) => Read | null, anion = false): Read | null {
  return named(typed, inOneWay(textOf(typed).as), of, anion);
}

/** The ways of writing that mean the same: capitals, "N(6)-", "O2'-methyl", "S-methyl-5'-thio-", "5'-phospho-", and a hyphen before an ester's place. */
const inOneWay = (text: string): string => text
  .replace(/[A-Z][A-Za-z]{2,}/g, (word) => word.toLowerCase())
  .replace(/\b([NO])\((\d'?)\)(?=[-,])/g, "$1$2")
  .replace(/\bO(\d')-/g, "$1-O-")
  .replace(SULFUR_FIRST, "$2-S-$1-$2-")
  .replace(SHORT, (_, place: string, word: string) => `${place}-O-${PHOSPHO[word]}`)
  .replace(HYPHEN, "$1 ");

/** What stands before a nucleoside in a row of nucleotides: its place, and the phosphate with all before it. */
type Before = { place: string; line: IdentityInput };

/** The name `text`; a nucleotide of a row (`to`) is given with a stand-in on the phosphorus atom at that place. */
function named(typed: string, text: string, of: (text: string) => Read | null, anion: boolean, before?: Before, to?: string): Read | null {
  const inRow = IN_ROW.exec(text);
  if (inRow) {
    const unit = named(typed, inRow[1] + RESIDUES[inRow[2].toLowerCase()], of, false, before, inRow[3]);
    if (!unit || "stopped" in unit) return unit;
    if (unit.ways.length !== 1 || to) return null;
    return named(typed, text.slice(inRow[0].length), of, anion, { place: inRow[4], line: endsTurned(unit.ways[0]) });
  }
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
  const said = new Set<number>();
  if (before) sugar.push(`${before.place}-O-${own(before.line)}`);
  if (to) sugar.push(`${to}-O-${own(inputOf(`[${HOLDER.el}H3]P(=O)(O)[${OTHER_END}H3]`))}`);
  const last = nucleotide ? null : UNPLACED_DEOXY.exec(m[1]);
  const twos = last && /^$|[a-z)]-?$/.test(last[1]) ? [[2], [2, 3]][last[2] ? TIMES[last[2]] - 1 : 0] : undefined;
  const unplaced = twos && last;
  for (const p of twos ?? []) said.add(p);
  if (!sorted(unplaced ? unplaced[1] : m[1], sugar, base, said)) return stop(notRead(typed));
  const bare = new Set<number>([...(row.deoxy ?? []), ...said]);
  // (an amino acid's group is read by its ester, P-103.2)
  for (const [i, s] of sugar.entries()) {
    const acyl = AMINO_ACYL.exec(s);
    const inside = acyl ? null : ACYL_WITHIN.exec(s);
    const [front, word] = acyl ? [acyl[2], acyl[3]] : inside ? [inside[3], inside[4]] : ["", ""];
    const read = word && of(`${HOLDER.group} ${front}${AMINO_ACYLS.find((a) => a.word === word)!.acid.replace(/e$/, "")}ate`);
    if (!read || "stopped" in read || read.ways.length !== 1) continue;
    const ester = lineFrom(read.ways[0], read.ways[0].atoms.findIndex((a) => a.el === HOLDER.el)).replace(/^(\[[^\]]*\])O/, "$1");
    if (acyl) sugar[i] = `${acyl[1]}${own(inputOf(ester))}`;
    else if (inside) {
      // (the group is read with a stand-in for the acyl group, which is then put in its place)
      const lines = groupLines(`${inside[2]}${OTHER_GROUP}${s.slice(inside[0].length)}`, 1, of);
      if (lines?.length === 1) sugar[i] = `${inside[1]}${own(inputOf(closedRings(`[${HOLDER.el}H3]${lines[0].replace(`[${OTHER_END}H3]`, ownRings(ester.replace(/^\[[^\]]*\]/, "")))}`)))}`;
    }
  }
  // (what is an ester's alone: a place, and the acid)
  let charged = false;
  let rest = nucleotide ? ` ${nucleotide[2]}'-${PHOSPHATE}` : /5'/.test(m[1]) ? m[3] : m[3].replace(UNPLACED_PHOSPHATE, " 5'-");
  while (rest) {
    const oxide = OXIDE.exec(rest);
    if (oxide) {
      base.push(`${oxide[1]}-${RING_WORDS.oxide}`);
      rest = rest.slice(oxide[0].length);
      continue;
    }
    const two = BETWEEN.exec(rest);
    if (two) {
      const n = PHOSPHATES[two[5]];
      if (two[2] && +two[2] !== 2 * n - 1) return stop(say.nucleosideEster(typed));
      const left = two[4] ? HYDROGENS[two[4]] : anion ? 0 : n;
      if (left !== n && !(anion && !left)) return stop(say.nucleotideHydrogens(typed));
      const o = left ? "O" : "[O-]";
      const acid = (end: string) => inputOf(`[${HOLDER.el}H3]${`P(=O)(${o})O`.repeat(n - 1)}P(=O)(${o})${end}`);
      let way: IdentityInput;
      if (SUGARS_GROUP.test(two[3]) && !ACIDS_GROUP.test(two[3])) {
        const word = `qz${lines.size}`;
        const joined = sugarNamed(`1-O-${word}-${two[3].replace(/yl$/, "e")}`, (w) => (w === `(${word})${HOLDER.word}` ? { ways: [acid(`[${OTHER_END}H3]`)] } : of(w)));
        if (!joined || "stopped" in joined || joined.ways.length !== 1) return stop(say.nucleosideEster(typed));
        way = endsTurned(joined.ways[0]);
      } else {
        const groups = groupLines(two[3], 1, of);
        if (groups?.length !== 1) return stop(say.nucleosideEster(typed));
        way = acid(closedRings(`O${groups[0]}`));
      }
      charged = charged || !left;
      sugar.push(`${two[1]}-O-${own(way)}`);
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
  const withSugar = (sugarWord: string): Read => {
    const ribosyl = `(${[...sugar.map((s) => `${s}-`), deoxy, sugarWord].join("")})`;
    const thio = base.filter((b) => new RegExp(`^\\d-${THIO}$`).test(b));
    const name = [...base.filter((b) => !thio.includes(b)), `${row.at}-${ribosyl}`, ...thio].join("-") + row.base;
    const asked = (word: string): Read | null => {
      const line = lines.get(word);
      return line ? { ways: [line] } : of(word);
    };
    const usual = sugarNamed(name, asked);
    // (the base's ring is changed by what stands on it: the base is made here, with the sugar's stand-in)
    const changed = base.length && (!usual || "stopped" in usual) ? baseWith(row.base, row.at, base, (g) => groupLines(g, 1, of)?.[0] ?? null) : null;
    const read = changed ? sugarNamed(`${row.at}-${ribosyl}${row.base}`, (word) => (word === `${row.at}-(${HOLDERS[0].group})${row.base}` ? { ways: [changed] } : asked(word))) : usual;
    if (!read) return stop(notRead(typed));
    // (in the words typed: the sugar is asked for under a name made here, its places without their primes)
    const inWords = (said: string) => (said.includes(ribosyl.slice(1, -1)) ? said.replace(ribosyl.slice(1, -1), typed).replace(/^(At \d|Locant O?\d|"[^"]*" at \d)/, "$1'") : said);
    return "stopped" in read ? stop(inWords(read.stopped.said)) : { ways: once(read.ways) };
  };
  const read = withSugar(RIBOSYL);
  if ("stopped" in read) return read;
  // (a group on a carbon that has no oxygen by the nucleoside's own name, "2'-fluorothymidine", makes a new centre, and no word of the name says
  //  its hand: it is open, and it is the one that differs on the sugar with that place turned. "2'-deoxy-2'-fluoro" puts the group in the oxygen's place)
  if (said.has(TURNED.at) || !bare.has(TURNED.at) || !sugar.some((s) => s.split("-")[0].split(",").includes(`${TURNED.at}`))) return read;
  const turned = withSugar(TURNED.sugar);
  if ("stopped" in turned) return read;
  return { ways: once(read.ways.map((way, i) => ({ ...way, atoms: way.atoms.map((a, k) => (a.tetra && a.tetra.volume !== turned.ways[i]?.atoms[k]?.tetra?.volume ? { ...a, tetra: undefined } : a)) }))) };
}

/** What is missing in a nucleoside's name that is not read. */
function notRead(typed: string): string {
  const low = inOneWay(textOf(typed).as).toLowerCase();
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
    const both = new RegExp(`^([N\\d',]+)-(O-)?(${oneOf(TIMES)})(.+)$`).exec(part);
    const places = both?.[1].split(",") ?? [];
    const sets = [places.filter((p) => p.endsWith("'")), places.filter((p) => !p.endsWith("'"))];
    if (!both || sets.some((of) => !of.length) || TIMES[both[3]] !== places.length) return [part];
    return sets.map((of) => `${of.join(",")}-${of === sets[0] ? both[2] ?? "" : ""}${of.length > 1 ? Object.keys(TIMES).find((t) => TIMES[t] === of.length) : ""}${both[4]}`);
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

/** The structures, each compound once. */
const once = (ways: readonly IdentityInput[]): IdentityInput[] => [...new Map(ways.map((w) => [identity(w).text, w])).values()];
