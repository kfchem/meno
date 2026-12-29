/**
 * The numbers of R atoms in a label that holds them. A label may say an R atom and more in one: an amine's N with the substituent R(2) is
 * written R2N, the N and the R atom behind it (`AtomChem.abbrev`). An R atom's number is raised (IUPAC 2008, GR-9.1: a lowered one is
 * read as a count), so the 2 is raised there too: lowered, the label would be an N with two R's, another compound. Which a figure is, the
 * label's letters do not say; what stands behind the label does. With no R atom behind it, R2N is an N with two R's, as anyone types it.
 */
import { labelRuns } from "./abbreviations";
import type { TextRun } from "./layout2d";
import type { AbbreviationStructure } from "./molecule";

/** An R in a label with a figure behind it: its R atom's number or numbers, raised, and how often it is there, lowered (none, once). */
export type RNumber = { number: string; count: string };

/**
 * The letters that stand for an R with its figures while a label is split into its units and turned round: capitals, as the R is, of a
 * script no label is written in, so that R(2) is one unit and no reading takes its figure for a count. None of them leaves this module's
 * callers: `raisedRuns` writes each out again.
 */
const FIRST = 0x13a0;
const MOST = 32;
const STANDS = /[\u13a0-\u13bf]/;

/** The atom's numbers in one order: R with 2 and 1 is R with 1 and 2. */
const sorted = (numbers: readonly number[]): string => [...numbers].sort((p, q) => p - q).join(",");

/** How often each stretch of a label's text is there: its places inside parentheses with a count, (R1O)2CH, by that count. */
function timesAt(text: string): number[] {
  const times = Array.from({ length: text.length }, () => 1);
  const open: number[] = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "(") open.push(i);
    const from = text[i] === ")" ? open.pop() : undefined;
    const n = from == null ? 0 : Number(/^\d+/.exec(text.slice(i + 1))?.[0] ?? 1);
    for (let k = from ?? i; n > 1 && k < i; k++) times[k] *= n;
  }
  return times;
}

/** The ways the figures behind an R read - 12: the R atom 12, or R atom 1 twice, or twelve R's of no number (`number` empty) -, an R atom's longest number first. */
function waysOf(figures: string): RNumber[] {
  const cut = figures.lastIndexOf(",") + 1;
  const [before, last] = [figures.slice(0, cut), figures.slice(cut)];
  const ways: RNumber[] = [];
  for (let k = last.length; k > 0; k--) {
    const [number, count] = [last.slice(0, k), last.slice(k)];
    if (count === "" || (!count.startsWith("0") && Number(count) > 1)) ways.push({ number: before + number, count });
  }
  return before ? ways : [...ways, { number: "", count: last }];
}

/**
 * The label `el` with each R whose number is an R atom's of the group behind it (`abbrev`) as one letter, and what each of those letters
 * stands for, in order; null where none is, and the label is set as its letters alone say. Read so only where the label's words name the
 * numbered R atoms behind it, each as often as it is there: R2N over an N with R(1) and R(2) is its two R's, counted, and R1N over an N
 * with an R atom that is 1 or 2 does not say so. An R with a figure may be a count beside a number, where R's of no number are behind the
 * label too: R2NCHR1.
 */
export function rNumbersIn(el: string, abbrev: Pick<AbbreviationStructure, "atoms"> | undefined): { el: string; numbers: RNumber[] } | null {
  if (!abbrev?.atoms.some((a) => a.rgroups?.length) || STANDS.test(el)) return null;
  const behind = new Map<string, number>();
  let plain = 0;
  for (const a of abbrev.atoms) {
    if (a.rgroups?.length) behind.set(sorted(a.rgroups), (behind.get(sorted(a.rgroups)) ?? 0) + 1);
    else if (a.el === "R#" || a.el === "R") plain++;
  }
  const times = timesAt(el);
  // (each R with its figures as written, and how often the label has it)
  const written = new Map<string, number>();
  for (const m of el.matchAll(/R(\d+(?:,\d+)*)/g)) written.set(m[1], (written.get(m[1]) ?? 0) + times[m.index]);
  const texts = [...written.keys()];
  if (!texts.length || texts.length > MOST) return null;
  const chosen: RNumber[] = [];
  const read = (k: number): boolean => {
    if (k === texts.length) return plain >= 0 && [...behind.values()].every((n) => n === 0);
    return waysOf(texts[k]).some((way) => {
      const n = written.get(texts[k])! * Number(way.count || 1);
      const key = way.number && sorted(way.number.split(",").map(Number));
      const left = key ? (behind.get(key) ?? 0) : plain;
      if (left < n) return false;
      if (key) behind.set(key, left - n);
      else plain -= n;
      chosen[k] = way;
      if (read(k + 1)) return true;
      if (key) behind.set(key, left);
      else plain = left;
      return false;
    });
  };
  if (!read(0)) return null;
  const at = new Map(texts.flatMap((t, k) => (chosen[k].number ? [[t, k] as const] : [])));
  const numbers = texts.map((_, k) => chosen[k]);
  return { el: el.replace(/R(\d+(?:,\d+)*)/g, (as, t: string) => (at.has(t) ? String.fromCharCode(FIRST + at.get(t)!) : as)), numbers };
}

/**
 * `runs`, of a label's text as `rNumbersIn` gives it, with each letter that stands for an R written out: the R, its number raised, part of
 * the label as an R atom's own is, and its count lowered. `at`: where the run that was at a place is now, by its first letters.
 */
export function raisedRuns(runs: readonly TextRun[], numbers: readonly RNumber[]): { runs: TextRun[]; at: (k: number) => number } {
  const out: TextRun[] = [];
  const places: number[] = [];
  for (const run of runs) {
    places.push(out.length);
    let text = "";
    for (const ch of run.text) {
      const r = STANDS.test(ch) ? numbers[ch.charCodeAt(0) - FIRST] : undefined;
      if (!r) {
        text += ch;
        continue;
      }
      out.push({ ...run, text: `${text}R` }, { text: r.number, sup: true, part: true }, ...(r.count ? [{ text: r.count, sub: true }] : []));
      text = "";
    }
    if (text || !run.text) out.push({ ...run, text });
  }
  return { runs: out, at: (k) => places[k] ?? out.length };
}

/** A label's runs in the order typed (./abbreviations `labelRuns`), the numbers of the R atoms behind it (`abbrev`) raised. */
export function labelRunsOver(el: string, abbrev: Pick<AbbreviationStructure, "atoms"> | undefined): TextRun[] {
  const r = rNumbersIn(el, abbrev);
  return r ? raisedRuns(labelRuns(r.el), r.numbers).runs : labelRuns(el);
}
