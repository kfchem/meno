/**
 * A sphingoid, a ceramide or a glycolipid of one, read by its name (P-107.4.3, lipids Lip-1.8 to Lip-1.11, glycolipids GL-3 and GL-5): the name says the chain,
 * 2S and the side of the OH at 3 with it; double bonds, OH and groups are read on it. A name that leaves the acid on nitrogen open is of no one compound.
 */
import { inputOf } from "./letters";
import { acidic, choices, linesOf, prefixes } from "./onPlaces";
import * as say from "./refusals";
import { closedRings } from "./ringNumbers";
import { branch, fault, NoSugar, type Of, type Read } from "./sugars";
import { GLYCOLIPID_CHAINS, HYDROXY, KETONES, NO_CERAMIDE, ON_FIRST, SPHINGOID_CHAIN, SPHINGOIDS } from "./table/sphingoids";
import { textOf } from "./words";

const oneOf = (words: Readonly<Record<string, unknown>>) => Object.keys(words).sort((a, b) => b.length - a.length).join("|");
const WORD = `(?:C\\(?(\\d\\d)\\)?[- ]|((?:hen|do|tri|tetra|penta|hexa|hepta|octa|nona)?(?:deca|(?:e?i)?cosa)))?(${oneOf(SPHINGOIDS)})`;
const PLACES = "\\d+[EZ]?(?:,\\d+[EZ]?)*";
/** The name, its double bonds ("sphing-4-enine", "4-sphingenine", "sphinga-(4E,14Z)-dienine"), and what is on O-1 after it. */
const NAME = new RegExp(`^(.*?)(?:(trans|cis)-)?(?:\\(?(${PLACES})\\)?-)?${WORD}(?:-?(?:\\(?(${PLACES})\\)?-)?((?:di|tri)?en)ine)?(?:[- ]\\(?1-?(?:O-)?\\)?\\(?(?:dihydrogen (?=phosphate(?:\\)|$)))?(${oneOf(ON_FIRST)})\\)?)?$`);
const LINKED = /-?\((?:\d'?)(?:<->|->|\u2194|\u2192)1'?\)-?/;
const LETTERS = "\\d*[RSEZ](?:,\\d*[RSEZ])*";
/** The letters of the whole name: first in it, or right before the sphingoid's own word. */
const HANDS = new RegExp(`(^)\\((${LETTERS})\\)-|(-)\\((${LETTERS})\\)-$`);

export function sphingoidNamed(typed: string, of: Of, anion = false): Read | null {
  const m = NAME.exec(textOf(typed).as.replace(/(^|[- (])([A-Z])(?=[a-z]{3})/g, (_, before: string, c: string) => before + c.toLowerCase()));
  if (!m || NO_CERAMIDE.test(m[0])) return null;
  const [, text, geometry, single, number, chainWord, word, places, much, onFirst] = m;
  const kind = SPHINGOIDS[word];
  // ("sphing" is no whole word: its double bonds come after it)
  if (/^sphinga?$/.test(word) !== !!much) return null;
  const end = onFirst ?? kind.end;
  if (anion && !(end && ON_FIRST[end].includes("~"))) return null;
  try {
    const length = number ? Number(number) : chainWord ? chainOf(chainWord, of) : SPHINGOID_CHAIN;
    const ene = new Map<number, string>();
    const listed = (places ?? single)?.split(",") ?? [];
    for (const l of listed) ene.set(parseInt(l, 10), l.replace(/\d+/, "") || (geometry ? (geometry === "cis" ? "Z" : "E") : ""));
    const asked = much === "en" ? 1 : much === "dien" ? 2 : 3;
    if (much && (ene.size !== asked || listed.length !== asked)) return null;
    if (!much && (places || single || geometry)) return null;
    if (kind.ene) ene.set(4, "E");
    // (the letters of the name's own centres may be said, and say nothing new: any other one is another compound's)
    const hands = HANDS.exec(text);
    const letters = [...((hands?.[2] ?? hands?.[4])?.split(",") ?? []), ...(places && single ? single.split(",") : [])];
    if (letters.some((l) => !/[RSEZ]$/.test(l))) return null;
    const front = (hands ? text.slice(0, hands.index) + text.slice(hands.index + hands[0].length) : text).replace(LINKED, "-").replace(/[- ]$/, "");
    const said = prefixes(front.replace(new RegExp(`(^|-)(?:\\(4R\\)|4R)-(?=${HYDROXY})`, "g"), "$14-").replace(/\((\d+[EZ](?:,\d+[EZ])*)-(?=[a-z])/g, "(($1)-"), typed);
    const hydroxy = kind.hydroxy || said.some((p) => p.word === HYDROXY && p.at.includes("4"));
    // (letters without places are of the double bonds in turn, one for each: "(E)-sphinganine" has none)
    const bare = letters.filter((l) => /^[EZ]$/.test(l)).length;
    if (bare && bare !== ene.size) return null;
    const turn = [...ene.keys()].sort((a, b) => a - b);
    for (const l of letters) {
      const at = parseInt(l, 10);
      if (/[EZ]$/.test(l) && !Number.isNaN(at) && !ene.has(at)) return null;
      if (/[EZ]$/.test(l)) ene.set(Number.isNaN(at) ? turn.shift()! : at, l.slice(-1));
      else if (![`2S`, hydroxy ? "3S" : "3R", ...(hydroxy ? ["4R"] : [])].includes(l)) return null;
    }
    if (much && ene.size !== asked) return null;
    for (const l of ene.keys()) if (l < 4 || l >= length || ene.has(l + 1)) return fault(say.noPlace(String(l), typed));
    const on = new Map<string, string[]>();
    const put = (place: string, ways: string[], name: string) => (on.has(place) ? fault(say.taken(place, name)) : on.set(place, ways));
    if (kind.hydroxy) put("4", ["O"], word);
    for (const p of said) {
      const bare = p.word.replace(/^\((.*)\)$/, "$1");
      const group = GLYCOLIPID_CHAINS[bare.replace(/^(?:beta|\u03b2)-/, "")] ?? p.word;
      if (p.on === "N" || (!p.at.length && !p.on && /(?:o|en|an)yl\)?$/.test(bare) && !/osyl$/.test(bare))) {
        if (p.at.length) return null;
        for (let n = 0; n < Math.max(1, p.onN); n++) put(on.has("N") ? "N'" : "N", linesOf(group, of, typed), p.word);
      } else if (!p.at.length && /osyl$/.test(bare)) put("O1", linesOf(group, of, typed), p.word);
      else if (!p.at.length) return fault(say.groupOn(p.word, typed));
      else for (const l of p.at) {
        if (Number(l) > length || l === "2" || Number(l) < 1) return fault(say.noPlace(l, typed));
        if (l === "3" && KETONES.includes(bare)) put("3", ["="], p.word);
        else if (l === "1" || l === "3") put(`O${l}`, p.on === "O" || /osyl$/.test(bare) ? linesOf(group, of, typed) : fault(say.groupOn(p.word, typed)), p.word);
        else if (p.on) return fault(say.groupOn(p.word, typed));
        else {
          // (one bond is left at a double one's carbon, and the chain's end has three)
          const ways = linesOf(p.word, of, typed);
          if ((ene.has(Number(l)) || ene.has(Number(l) - 1)) && (ways.some((w) => /^[=#]/.test(w)) || on.has(l))) return fault(say.noPlace(l, typed));
          put(l, ways, p.word);
        }
      }
    }
    if (end) put("O1", [acidic(ON_FIRST[end], anion)], end);
    if (ene.has(4) && hydroxy) return fault(say.noPlace("4", typed));
    if (kind.acyl && !on.has("N")) return fault(say.openAcyl(typed));
    // (4E is the one met with, and 4Z stands after it where the name has no letter)
    const open = ene.get(4) === "" && !kind.ene ? ["E", "Z"] : [ene.get(4) ?? ""];
    const keys = [...on.keys()];
    return { ways: open.flatMap((l) => choices([...on.values()]).map((w) => inputOf(closedRings(lineOf(length, new Map(ene.has(4) ? [...ene, [4, l]] : ene), new Map(keys.map((k, i) => [k, w[i]]))))))) };
  } catch (e) {
    if (e instanceof NoSugar) return { stopped: { said: e.message, at: 0, to: typed.length } };
    throw e;
  }
}

/** The atoms of a chain by its word, as the names' own reader has the alkane. */
function chainOf(word: string, of: Of): number {
  const read = of(`${word}ne`);
  return read && "ways" in read ? read.ways[0].atoms.filter((a) => a.el === "C").length : fault(say.groupOn(word, word));
}

/** The chain as a line from C-1. Written from there, 2S, 3R and the 4R of a third OH are all "@". */
function lineOf(length: number, ene: ReadonlyMap<number, string>, on: ReadonlyMap<string, string>): string {
  const put = (place: string) => (on.has(place) ? branch(on.get(place)!) : "");
  let line = `C(O${put("O1")})[C@H](N${put("N")}${put("N'")})${on.has("3") ? "C(=O)" : `[C@H](O${put("O3")})`}`;
  let mark = "";
  for (let i = 4; i <= length; i++) {
    const before = ene.get(i - 1);
    const here = ene.get(i);
    if (before !== undefined) line += "=";
    else {
      if (here && !mark) mark = "/";
      line += mark;
    }
    const own = mark;
    line += `${i === 4 && on.get("4") === "O" ? "[C@H]" : "C"}${put(String(i))}`;
    // (the bond after a double one has the same slash for E, the other for Z)
    mark = before ? (before === "E" ? own : own === "/" ? "\\" : "/") : before === undefined && here ? own : "";
  }
  return line;
}
