/**
 * Sugar nucleotides by the short name they are spoken of with, "UDP-alpha-D-glucose", "GDP-mannose", "CMP-N-acetylneuraminic acid": read as the full
 * name each stands for, "uridine 5'-(alpha-D-glucopyranosyl dihydrogen diphosphate)" (P-106.3.2). Where the anomer is not said, the one that cells
 * make is first, alpha of a D sugar and beta of an L one, which have the same side of the ring; the other is the next reading. The ring is of six
 * atoms where none is said, as in all of them but the few that say "furanose".
 */
import { bothHands, sialic, type Of, type Read } from "./sugars";
import { withoutAcids } from "./coenzymes";
import { nucleosideNamed } from "./nucleosides";
import { L_ON_NUCLEOTIDES, PHOSPHATES_BEFORE, RIBOSE_BY_5, SHORT_NUCLEOSIDES, SHORT_PHOSPHATES, SHORT_SUGARS } from "./table/nucleosides";
import { COMMON_RINGS, KEPT_SUGARS, WITHOUT_O } from "./table/sugars";
import { textOf } from "./words";

const any = (words: Readonly<Record<string, unknown>>) => Object.keys(words).sort((a, b) => b.length - a.length).join("|");
const SHORT = new RegExp(`^(d?)([${Object.keys(SHORT_NUCLEOSIDES).join("")}])(${any(SHORT_PHOSPHATES)})-(.+)$`);
const IN_WORDS = new RegExp(`^(d|(?:2'-)?${WITHOUT_O}-?)?(${Object.values(SHORT_NUCLEOSIDES).join("|")})[ -](?:5'-)?(${any(PHOSPHATES_BEFORE)})[ -]?(.+)$`, "i");
const SUGAR = new RegExp(`^(.*?)(?:(alpha|beta|[\u03b1\u03b2])-)?(?:([DL])-)?(${any(KEPT_SUGARS)})(?:o(${COMMON_RINGS.join("|")}))?(ose|osamine|uron(?:ic acid|ate))$`);
const SIALIC = /^(.*?)(?:-?(alpha|beta|[\u03b1\u03b2])-)?neuramin(?:ic acid|ate)$/;
const ENDS: Readonly<Record<string, string>> = { ose: "osyl", osamine: "osaminyl", "uronic acid": "uronosyl", uronate: "uronosyl" };
const OTHER: Readonly<Record<string, string>> = { alpha: "beta", beta: "alpha" };

/** The sugar's group by its name, the likelier anomer first; none where it is no sugar that can be joined so. */
function groupsOf(said: string): string[] {
  const sialicAcid = SIALIC.exec(said);
  if (sialicAcid) {
    const front = sialicAcid[1].replace(/([^-])$/, "$1-");
    // (the anomer of CMP-sialic acid is beta: the phosphate stands where an L sugar of its ring has it)
    return (sialicAcid[2] ? [sialicAcid[2]] : ["beta", "alpha"]).map((anomer) => sialic(`${front}${anomer}-neuraminyl`));
  }
  const m = SUGAR.exec(said);
  if (!m) return [];
  const [, before, anomer, letter, stem, ring, end] = m;
  const front = before.replace(/([^-])$/, "$1-");
  const hand = letter ?? (L_ON_NUCLEOTIDES.includes(stem) ? "L" : /(?:^|-)([DL])-/.exec(bothHands(`${stem}ose`)![0])![1]);
  if (stem === "rib" && end === "ose" && !front && !anomer && !ring && hand === "D") return [RIBOSE_BY_5];
  const usual = hand === "D" ? "alpha" : "beta";
  return (anomer ? [anomer] : [usual, OTHER[usual]]).map((a) => `${front}${a}-${hand}-${stem}o${ring ?? COMMON_RINGS[0]}${ENDS[end]}`);
}

/** `anion`: the name is that of the ion without the acids' hydrogens, "UDP-alpha-D-glucuronate". Null where it is no such name. */
export function sugarNucleotideNamed(typed: string, of: Of, anion = false): Read | null {
  const text = textOf(typed).as;
  const short = SHORT.exec(text);
  const words = short ? null : IN_WORDS.exec(text);
  const m = short ?? words;
  if (!m) return null;
  const salt = /ate$/.test(m[4]);
  if (salt !== anion) return null;
  const nucleoside = short ? SHORT_NUCLEOSIDES[m[2]] : m[2].toLowerCase();
  const phosphates = SHORT_PHOSPHATES[short ? m[3] : PHOSPHATES_BEFORE[m[3].toLowerCase()]];
  // ("dTDP" says what thymidine is already)
  const bare = m[1] && nucleoside !== SHORT_NUCLEOSIDES.T ? `2'-${WITHOUT_O}` : "";
  const name = (group: string) => `${bare}${nucleoside} 5'-(${/^\(/.test(group) ? `(${group})` : group} ${phosphates})`;
  const ways = groupsOf(SHORT_SUGARS[m[4]] ?? m[4]).flatMap((group) => {
    const read = nucleosideNamed(name(group), of);
    return read && !("stopped" in read) ? read.ways : [];
  });
  return ways.length ? { ways: anion ? ways.map(withoutAcids) : ways } : null;
}
