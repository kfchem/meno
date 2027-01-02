/**
 * An inositol read by its name (P-104, cyclitols I-1 to I-10): the prefix says on which side of the ring each OH stands, 1D or 1L which way the numbers
 * run, and groups on O and C, or in place of OH after "deoxy", leave both as they were (I-7.1). Without D or L a name is read as both, 1D first, and the two are
 * one where the compound is its own mirror image.
 */
import { inputOf } from "./letters";
import { acidic, asOften, choices, linesOf, prefixes } from "./onPlaces";
import * as say from "./refusals";
import { closedRings, ownRing } from "./ringNumbers";
import { branch, fault, group, NoSugar, type Of, type Read } from "./sugars";
import { CYCLIC_PHOSPHATE, INOSITOL, INOSITOLS, ON_OXYGENS, PHYTIC, PLAIN_INOSITOL } from "./table/cyclitols";
import { KETONES } from "./table/sphingoids";
import { TOO_MANY_HYDROGENS, WITHOUT_O } from "./table/sugars";
import { textOf } from "./words";

const NAME = new RegExp(`^(.*?)(?:(${Object.keys(INOSITOLS).join("|")})-?)?${INOSITOL}(?:$|[- ](?=[a-z\\d(])(.*)$)`, "i");
const SIX = ["1", "2", "3", "4", "5", "6"];
/** What is at one place: `x`, the atom in place of H and its group; `c`, a group in place of the ring's own H. */
type Place = { x: string; on: string; c: string; bare: boolean };

export function inositolNamed(typed: string, of: Of, anion = false): Read | null {
  const plain = textOf(typed).as;
  const m = NAME.exec(PHYTIC[plain.toLowerCase()] ?? plain);
  if (!m || / (?![^(]*\))/.test(m[1])) return null;
  const kind = m[2]?.toLowerCase();
  const { hand, centre, front } = handOf(m[1]);
  // ("D-inositol" was the chiro one's name: with a hand and no prefix it is not known which is meant)
  if (!kind && hand) return null;
  // (a sign, and R and S, are for the readers of their own)
  if (/^\((?:[+\u00b1-]|rac\)|\d?[RS][,)])/.test(front)) return null;
  try {
    const ways = placesOf(front, m[3] ?? "", of, anion, typed);
    if (!ways || (anion && !ways.some((w) => w.some((p) => p.on.includes("[O-]"))))) return null;
    // (D and L are said of the first centre, I-10: a later one only where there is none before it)
    if (ways.some((w) => w.slice(0, centre - 1).some((p) => p.x && p.on !== "="))) return null;
    return { ways: (hand ? [hand] : ["D", "L"]).flatMap((h) => ways.map((w) => inputOf(closedRings(ringOf(INOSITOLS[kind ?? PLAIN_INOSITOL], h === "D", centre, w))))) };
  } catch (e) {
    if (e instanceof NoSugar) return { stopped: { said: e.message, at: 0, to: typed.length } };
    throw e;
  }
}

/** "1D-" first in the name or right before the inositol's own word, and the groups without it. */
function handOf(text: string): { hand: string; centre: number; front: string } {
  const last = /^(|.*-)([1-6]?)'?([DL])-$/.exec(text);
  const first = last ? null : /^([1-6]?)([DL])-(?=\d|O-)(.*)$/.exec(text);
  const [hand, centre, front] = last ? [last[3], last[2], last[1]] : first ? [first[2], first[1], first[3]] : ["", "", text];
  return { hand, centre: Number(centre || 1), front: front.replace(/-$/, "").replace(/(^|-)([A-Z])(?=[a-z]{3})/g, (_, before: string, c: string) => before + c.toLowerCase()) };
}

/** Each way the six places can be filled as the name says. */
function placesOf(front: string, rest: string, of: Of, anion: boolean, name: string): Place[][] | null {
  // ("alpha-D-galactosyl-(1->3)-": the link says the place)
  const link = /^(.*)-\((\d'?->|\d'?\u2192)([1-6])\)$/.exec(front);
  const said = prefixes(link ? `${link[3]}-O-(${link[1]})` : front, name);
  const start = SIX.map((): Place => ({ x: "O", on: "", c: "", bare: false }));
  const at = (locant: string) => start[Number(locant) - 1] ?? fault(say.noPlace(locant, name));
  for (const p of said) if (p.word === WITHOUT_O) for (const l of p.at) Object.assign(at(l), { x: "", bare: true });
  const puts: ((w: Place[], line: string) => void)[] = [];
  const lines: string[][] = [];
  const put = (locants: readonly string[], how: "O" | "C" | "", ways: string[], word: string) => {
    for (const l of locants) at(l);
    lines.push(ways);
    puts.push((w, line) => {
      for (const l of locants) {
        const p = w[Number(l) - 1];
        if (how === "C") p.c = p.c ? fault(say.taken(l, name)) : line;
        else if (how === "O") p.on = p.x !== "O" || p.on ? fault(say.taken(l, name)) : line;
        else p.x = !p.bare || p.x ? fault(say.sugarDeoxy(word, l, name)) : line;
      }
    });
  };
  for (const { at: places, on, word } of said) {
    if (word === WITHOUT_O) continue;
    if (!places.length || on === "N") return fault(say.groupOn(word, name));
    if (KETONES.includes(word) && !on) {
      put(places, "O", ["="], word);
      continue;
    }
    const acid = ON_OXYGENS[word.replace(/^\((.*)\)$/, "$1")];
    const onO = on === "O" || (!on && (!!acid || /(?:os|amin)yl\)?$/.test(word)) && places.every((l) => !at(l).bare));
    put(places, onO ? "O" : on === "C" ? "C" : "", onO && acid ? [acidic(acid, anion)] : linesOf(word, of, name), word);
  }
  for (const word of wordsOf(rest)) {
    const m = /^(?:(\d(?:[,:]\d)*)-)?(.+)$/.exec(word)!;
    const places = m[1]?.split(/[,:]/) ?? SIX;
    const inner = (text: string) => text.replace(/^\((.*)\)$/, "$1");
    if (inner(m[2]) === CYCLIC_PHOSPHATE && places.length === 2) {
      const ring = ownRing();
      put([places[0]], "O", [`P${ring}(=O)${acidic("~", anion)}`], word);
      put([places[1]], "O", [ring], word);
      continue;
    }
    if (TOO_MANY_HYDROGENS.test(m[2])) return null;
    const once = m[1] || /^hexa/.test(m[2]) ? asOften(m[2], places.length) : null;
    const acid = once === null ? undefined : ON_OXYGENS[inner(once).replace(/^(?:(?:di|tri|tetra)?hydrogen )/, "")];
    const diester = once === null || acid ? null : /^(.+) hydrogen phosphate$/.exec(inner(once));
    const alcohol = diester && group(`(${diester[1]})`, 1, of);
    if (acid) put(places, "O", [acidic(acid, anion)], word);
    else if (alcohol) put(places, "O", alcohol.map((l) => `P(=O)(${acidic("~", anion)})O${branch(l)}`), word);
    else return null;
  }
  return choices(lines).map((chosen) => {
    const w = start.map((p) => ({ ...p }));
    chosen.forEach((line, i) => puts[i](w, line));
    return w;
  });
}

/** The words after the name, parted at spaces outside brackets; a "cyclic" before the acid's word, or before its places, goes with it. */
function wordsOf(rest: string): string[] {
  const words: string[] = [""];
  let depth = 0;
  for (const c of rest.replace(/^cyclic[ -](\d[,:]\d)-/, "$1-cyclic ").replace(/(\d)-\(?cyclic[ -](\w+)\)?/, "$1-(cyclic $2)")) {
    depth += c === "(" ? 1 : c === ")" ? -1 : 0;
    if (c === " " && !depth) words.push("");
    else words[words.length - 1] += c;
  }
  return words.filter(Boolean);
}

/** The ring as a line from place 1: each centre from the one before it, its H, what is on it, the next. Seen from above with the numbers running with the clock, "@@" is up. */
function ringOf(side: string, D: boolean, centre: number, places: readonly Place[]): string {
  const ring = ownRing();
  const withCentre = (locant: string) => side.includes(locant) === side.includes(String(centre));
  return places.map(({ x, on, c }, i) => {
    const end = i === 0 || i === 5;
    const closes = end ? ring : "";
    const subs = [c && `(${c})`, x && `(${x}${on && branch(on)})`].filter(Boolean);
    if (!subs.length || on === "=") return `C${closes}${on === "=" ? "(=O)" : ""}${c && `(${c})`}`;
    const up = withCentre(SIX[i]) !== D;
    // (the ring's bond is written before the one group of its two ends: the order is then the other one)
    const turned = up !== (end && subs.length === 1);
    return `[C${turned ? "@@" : "@"}${subs.length === 1 ? "H" : ""}]${closes}${subs.join("")}`;
  }).join("");
}
