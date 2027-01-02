/**
 * Glycerol with its groups, a phosphate and what that is joined to, read by its name (lipids Lip-1.12, Lip-1.13, Lip-2.3 to Lip-2.11; P-107.3): "1-palmitoyl-2-oleoyl-
 * sn-glycero-3-phosphoethanolamine", "1,2-dipalmitoyl-3-sn-phosphatidyl-L-serine", "1,3-bis(...phospho)glycerol", "tristearoylglycerol". Every group is on an oxygen.
 * A name that leaves an acyl group open ("phosphatidylcholine") is of no one compound.
 */
import { BOTH_WAYS, inputOf, lineFrom } from "./letters";
import { asOften, choices, prefixes } from "./onPlaces";
import { withoutLikePrimes } from "./primes";
import * as say from "./refusals";
import { closedRings, ownRings } from "./ringNumbers";
import { branch, fault, group, NoSugar, type Of, type Read } from "./sugars";
import { ACID_UNDERSTOOD, ACYL_MEANT, ETHER_CHAINS, FATTY, GLYCEROL_BY_USE, BOTH_HANDS, INOSITOL_ON_PHOSPHORUS, NITRIC, ON_GLYCEROL, PHOSPHATE, THREE_OF, PHOSPHATE_GROUP, PHOSPHO } from "./table/lipids";
import { TIMES } from "./table/sugars";
import { textOf } from "./words";

/** How carbon 2 stands: as the numbers in space say ("sn-"), both ways in equal parts ("rac-", Lip-1.13), or not said. */
type InSpace = boolean | "both";
/** A glycerol: the lines each of its oxygens may carry, and whether its carbons are numbered in space. */
type Glycerol = { on: Map<string, string[]>; inSpace: InSpace };
const spaceOf = (said: string | undefined, racemic: boolean): InSpace => (racemic || said === "rac" ? "both" : said === "sn");
/** What the phosphorus carries: its lines, still with "@" for the glycerol, and the lines on its nitrogen. */
type Head = { lines: readonly string[]; onN: string[][] };

const PARENT = /(?:(?:(sn|rac)|xi|\u039e|X)-)?glycer(?:(ol|ine?)(?![a-z])|o-([123])-(?=(?:di|pyro)?phosph))/g;
const PHOSPHATIDYL = /(?:(?:([123])(?!-lyso)|(?:([13])-sn|sn-([13])))-)?(?:(?:([12])-)?(lyso)-?)?(?:phosphatid|(plasm[ae]n))(?:yl-?|ic acid$)/g;
const PHOSPHATE_AFTER = /^[- ]([123])-(?:\((?:dihydrogen )?((?:di|pyro)?phosphate)\)|((?:di|pyro)?phosphate))$/;
/** "glycerol tristearate", "glyceryl trioctanoate", "glycerol 1,2-dibutanoate" (Lip-1.12): an ester by its acid, the places said or all three. */
const BY_ACID = /^(?:(sn|rac)-)?glycer(?:ol|yl|ine?)[- ]([123](?:,[123])*-)?(mono|di|tri)?([a-z]+)ate$/;
const CARDIOLIPIN = /^(?:(?:1,1',2,2'-)?tetra(?:kis)?-?(?:O-)?(.+?)[- ]?)?cardiolipin$/;
const ESTER_OF_N = /^(?:N-(.+)-)?O-(\(.+phospho\))-?((?:[DL]-)?serine|ethanolamine)$/;
const BUILT_ON = /glycer|phosphatid|cardiolipin|plasm[ae]n/;
/** "1-16:0-2-18:1-sn-glycero-...", "PC(16:0/18:1)": atoms and double bonds counted, and no place of a double bond. */
const SHORTHAND = /^(?:L?P[ACEGIS]|CL|[MDT]AG|[MDT]G)\((?:[OP]-)?\d+:\d|\d:\d.*(?:glycer|phosphatid|cardiolipin)/;
/** Words of salts and esters stand before a glycerol's name, each by itself. */
function wordsBefore(front: string): boolean {
  let depth = 0;
  return [...front.replace(/^(\d.*|.*oyl) $/, "$1")].some((c) => (depth += c === "(" ? 1 : c === ")" ? -1 : 0) === 0 && c === " ");
}
/** A group that is not read: the reader's other way says at which word. */
class NoGroup extends Error {}
const linesOf = (word: string, of: Of): string[] => {
  const lines = group(word, 1, of);
  if (!lines) throw new NoGroup(word);
  return lines;
};
/** A letter before the whole name is settled on the whole compound, which the reader's other way does. */
const LETTERED = /^\((?:\d*[RS],?)+\)-/;
const RACEMIC = /^(?:rac-|\((?:\+-|\+\/-|\u00b1|RS)\)-)/;

export function phospholipidNamed(typed: string, of: Of, anion = false): Read | null {
  const text = textOf(typed).as.replace(/[[{]/g, "(").replace(/[\]}]/g, ")").replace(/(^|[- (])([A-Z])(?=[a-z])/g, (_, before: string, c: string) => before + c.toLowerCase());
  if (SHORTHAND.test(text)) return { stopped: { said: say.lipidShorthand(typed), at: 0, to: typed.length } };
  if (!BUILT_ON.test(text) || (LETTERED.test(text) && !RACEMIC.test(text))) return null;
  try {
    const ways = wholeLines(GLYCEROL_BY_USE[text] ?? text.replace(RACEMIC, BOTH_HANDS), of, typed);
    if (!ways || (anion && !ways.some((w) => w.includes("~")))) return null;
    return { ways: ways.filter((w) => !anion || w.includes("~")).map((w) => inputOf(closedRings(w.replace(/~/g, anion ? "[O-]" : "O")))) };
  } catch (e) {
    if (e instanceof NoGroup) return null;
    if (e instanceof NoSugar) return { stopped: { said: e.message, at: 0, to: typed.length } };
    throw e;
  }
}

/** The compound's lines, "~" for each acid OH; null where the name is built on no glycerol this module knows. */
function wholeLines(said: string, of: Of, name: string): string[] | null {
  const racemic = said.startsWith(BOTH_HANDS);
  const text = racemic ? said.slice(BOTH_HANDS.length) : said;
  const four = CARDIOLIPIN.exec(text);
  if (four) return four[1] ? wholeLines(`1,3-bis(1,2-di(${chainsMeant(four[1])})-sn-glycero-3-phospho)-glycerol`, of, name) : fault(say.openLipid(name));
  const acid = BY_ACID.exec(text);
  const ester = acid && byAcid(acid, racemic, of);
  if (ester) return ester;
  const onN = ESTER_OF_N.exec(text);
  if (onN) {
    const head = headOf(`phospho-${onN[1] ? `(N-${inner(onN[1])})` : ""}${onN[3]}`, of, name);
    return head && phosphoOf(inner(onN[2]), of, name, head);
  }
  return phosphoOf(text, of, name, null, racemic) ?? glycerolOf(text, racemic, of, name);
}

/** The chains before "phosphatidyl" and "cardiolipin": acyl groups by that word, where no "O" and no acyl group beside them says that an ether is meant. */
const CHAIN_MEANT = new RegExp(`(${Object.keys(ACYL_MEANT).sort((a, b) => b.length - a.length).join("|")})(?=$|[-)])`, "g");
const chainsMeant = (front: string) => (/O-|oyl|acetyl/.test(front) ? front : front.replace(CHAIN_MEANT, (w) => ACYL_MEANT[w]));

const inner = (text: string) => {
  let depth = 0;
  const closed = [...text].findIndex((c) => (depth += c === "(" ? 1 : c === ")" ? -1 : 0) === 0);
  return text.startsWith("(") && closed === text.length - 1 ? text.slice(1, -1) : text;
};

/** The first match outside every bracket. */
function atTop(text: string, what: RegExp): RegExpExecArray | null {
  for (const m of text.matchAll(what)) {
    const before = text.slice(0, m.index);
    if ((before.match(/\(/g)?.length ?? 0) === (before.match(/\)/g)?.length ?? 0)) return m as RegExpExecArray;
  }
  return null;
}

/** A name with the glycerol's phosphate in it; `joined`, what the phosphorus is on where the name has ended there ("...-3-phospho"). */
function phosphoOf(text: string, of: Of, name: string, joined: Head | null, racemic = false): string[] | null {
  const class_ = atTop(text, PHOSPHATIDYL);
  if (class_) {
    const [all, plain, first, last, lysoAt, lyso, plasm] = class_;
    if (plasm) return fault(say.openLipid(name));
    const place = plain ?? first ?? last ?? "3";
    const rest = text.slice(class_.index + all.length);
    const head = all.endsWith("acid") ? { lines: ON_GLYCEROL.phosphate, onN: [] } : rest ? headOf(`phospho-${rest}`, of, name) : joined;
    if (!head) return null;
    const free = ["1", "2", "3"].filter((p) => p !== place);
    // (with "lyso" one of the two has no acyl group: which one is said, or is where the name puts none)
    const open = lyso ? (lysoAt ? [free.filter((p) => p !== lysoAt)] : free.map((p) => [p])) : [free];
    if (wordsBefore(text.slice(0, class_.index))) return null;
    const front = chainsMeant(text.slice(0, class_.index).replace(/[- ]$/, ""));
    if (!front) return fault(say.openLipid(name));
    const sets = open.flatMap((places) => filled(front, places, head, racemic ? "both" : place === "2" ? false : plain === undefined || place === "3", of, name, !!lyso && !lysoAt) ?? []);
    return sets.length ? [...new Set(sets.flatMap(({ glycerol, head: h }) => esters(glycerol, place, h)))] : fault(say.openLipid(name));
  }
  const m = atTop(text, PARENT);
  if (!m) return null;
  const rest = text.slice(m.index + m[0].length);
  const after = m[2] ? PHOSPHATE_AFTER.exec(rest) : null;
  if (m[2] && !after) return null;
  const place = after ? after[1] : m[3];
  const head = after ? { lines: ON_GLYCEROL[after[2] ?? after[3]], onN: [] } : rest !== "phospho" ? headOf(rest, of, name) : joined;
  if (!head) return null;
  if (wordsBefore(text.slice(0, m.index))) return null;
  const front = text.slice(0, m.index).replace(/[- ]$/, "");
  const free = ["1", "2", "3"].filter((p) => p !== place);
  const onIt: Head = { lines: head.lines, onN: [...head.onN] };
  return esters({ on: groupsOn(front, free, onIt, true, of, name), inSpace: spaceOf(m[1], racemic) }, place, onIt);
}

/** A phosphatidyl name's glycerol where its acyl groups are all there. `either`: the places are one way of two, and a place that is said settles it. */
function filled(front: string, places: string[], head: Head, inSpace: InSpace, of: Of, name: string, either: boolean): { glycerol: Glycerol; head: Head }[] | null {
  const placed = front.match(/^\(?([12])[-,]/);
  if (either && placed && placed[1] !== places[0]) return null;
  const h: Head = { lines: head.lines, onN: [...head.onN] };
  const on = groupsOn(front, places, h, true, of, name);
  return places.every((p) => on.has(p)) ? [{ glycerol: { on, inSpace }, head: h }] : null;
}

/** Glycerol itself with its groups, "1,2-dipalmitoyl-sn-glycerol". */
function glycerolOf(text: string, racemic: boolean, of: Of, name: string): string[] | null {
  const m = atTop(text, PARENT);
  if (!m?.[2] || m.index + m[0].length !== text.length) return null;
  const front = text.slice(0, m.index);
  if (front && !/(?:[- )]|yl|nitro)$/.test(front)) return null;
  const bare = front.replace(/[- ]$/, "");
  if (wordsBefore(front)) return null;
  // ("(...phospho)glycerol": a place not said is an end's, Lip-2.4)
  const on = /^\(.*phospho\)$/.test(bare) ? new Map([["1", groupLines(bare, of, name)]]) : groupsOn(bare, ["1", "2", "3"], null, m[1] === "sn", of, name);
  return choices([...on.values()]).map((w) => wrote({ on: new Map([...on.keys()].map((k, i) => [k, [w[i]]])), inSpace: spaceOf(m[1], racemic) }, ""));
}

function byAcid([, hand, places, much, stem]: RegExpExecArray, racemic: boolean, of: Of): string[] | null {
  const at = places ? places.slice(0, -1).split(",") : TIMES[much] === 3 ? ["1", "2", "3"] : null;
  if (!at || (TIMES[much] ?? 1) !== at.length) return null;
  // (the number of "trichloroacetate" can be that of its chlorine: how many acids there are is then not said, P-16.3.5; "tridecanoate" is the three of a fat)
  const whole = at.length > 1 && !THREE_OF.test(stem) ? of(`${much}${stem}ic acid`) : null;
  if (whole && !("stopped" in whole)) return null;
  const lines = stem === NITRIC.stem ? linesOf(NITRIC.group, of) : acylOf(`${stem}ic acid`, of);
  return lines && lines.map((l) => wrote({ on: new Map(at.map((p) => [p, [l]])), inSpace: spaceOf(hand, racemic) }, ""));
}

/** An acid's acyl group, from its own name: "capric acid" and "caproyl" are of two lengths. Null where it has not one acid group. */
function acylOf(acid: string, of: Of): string[] | null {
  const read = of(acid);
  if (!read || "stopped" in read) return null;
  const lines = read.ways.map((w) => {
    const near = (i: number) => w.bonds.flatMap((b) => (b.a === i ? [{ to: b.b, order: b.order }] : b.b === i ? [{ to: b.a, order: b.order }] : []));
    const oh = w.atoms.flatMap((a, i) => (a.el === "O" && near(i).length === 1 && near(i)[0].order === 1 && near(near(i)[0].to).some((n) => n.order === 2 && w.atoms[n.to].el === "O") ? [i] : []));
    return oh.length === 1 ? /^(?:O|\[OH\])(?=C)/.exec(lineFrom(w, oh[0])) && lineFrom(w, oh[0]).replace(/^(?:O|\[OH\])/, "") : null;
  });
  return lines.every((l): l is string => !!l) ? lines.map(ownRings) : null;
}

/** The groups named before the parent, each on the oxygens of its places; "N-" ones go to the head's nitrogen. `anyAlkyl`: an ether may leave its "O" out. */
function groupsOn(front: string, free: readonly string[], head: Head | null, anyAlkyl: boolean, of: Of, name: string): Map<string, string[]> {
  const on = new Map<string, string[]>();
  if (!front) return on;
  // (primes are those of a longer name's own numbering: all its places have them, or none)
  const plain = withoutLikePrimes(front);
  const primed = /^(?:\d+,)*(\d+'+)[,-]/.exec(plain);
  if (primed) return fault(say.noPlace(primed[1], name));
  for (const p of prefixes(plain.replace(/(^|-)mono-?(?=\(|[a-z])/g, "$1"), name)) {
    const places = p.at.length || p.onN ? p.at : free.filter((l) => !on.has(l));
    const word = p.at.length || p.onN ? p.word : asOften(p.word.replace(/-O-/, "-"), places.length);
    if (word === null || (!p.at.length && !p.onN && places.length !== 1 && word === p.word)) return fault(say.sugarPlaces(p.word, name));
    const lines = groupLines(word, of, name);
    if (p.onN && !head) return fault(say.nowhere(p.word, name));
    for (let n = 0; n < p.onN; n++) head!.onN.push(lines);
    for (const l of places) {
      if (!free.includes(l)) return fault(say.noPlace(l, name));
      if (on.has(l)) return fault(say.taken(l, name));
      if (lines.some((x) => !/^(?:%|[\\/]?(?:C(?![la-z])|\[C)|P|S|\[N\+\]\(=O\)|N\(=O\))/.test(x))) return fault(say.nowhere(word, name));
      const alkyl = !anyAlkyl && p.on !== "O" && !/osyl\)*$|nitro$/.test(word) && lines.some((x) => /^[\\/]?\[?C(?!\(=O\)|\(\[?[A-Z][^()]*\)=O)/.test(x) && !/=O$/.test(x));
      // (on carbon as the name says, or a ring's group with no "O", which is as often on carbon)
      if (p.on === "C" || (p.on !== "O" && !/osyl\)*$/.test(word) && lines.some((x) => /^(?:%|[\\/]?C[=%(]*\d)/.test(x)))) return fault(say.nowhere(word, name));
      if (alkyl && lines.some((x) => (x.match(/C(?!l)/g)?.length ?? 0) < FATTY)) return fault(say.nowhere(word, name));
      on.set(l, lines);
    }
  }
  return on;
}

/** A group's lines: another glycerol's phosphate, or any the reader knows, its word put as the rules have it. */
function groupLines(word: string, of: Of, name: string): string[] {
  const bare = inner(word);
  if (/phospho$|phosphatidyl$/.test(bare)) return phosphoOf(bare, of, name, { lines: [PHOSPHO], onN: [] }) ?? fault(say.groupOn(word, name));
  return linesOf(chainWord(ETHER_CHAINS[bare] ?? ACID_UNDERSTOOD[bare] ?? bare), of);
}

/** "1Z-hexadecenyl", "(9Z,12Z)-octadecadienoyl": the places of the double bonds are said with their letters, and stand before "en" by the rules. */
function chainWord(word: string): string {
  const m = /^\(?(\d+[EZ](?:,\d+[EZ])*)\)?-([a-z]+?(?:dec|cos|hex|hept|oct|non|pent|but|prop))(a)?(di|tri|tetra|penta|hexa)?en(o?yl)$/.exec(word);
  return m ? `(${m[1]})-${m[2]}${m[3] ?? ""}-${m[1].replace(/[EZ]/g, "")}-${m[4] ?? ""}en${m[5] === "yl" ? "-1-yl" : m[5]}` : word.replace(/(dec|cos)(?=-\d+(?:,\d+)+-(?:di|tri|tetra|penta|hexa)en)/, "$1a");
}

/** What is after the glycerol's place: "phosphocholine", "phospho-(N-palmitoyl)ethanolamine", "phospho-(1'-sn-glycerol)", "phospho-(1D-myo-inositol 4-phosphate)". */
function headOf(text: string, of: Of, name: string): Head | null {
  if (ON_GLYCEROL[text]) return { lines: ON_GLYCEROL[text], onN: [] };
  if (!/^phospho./.test(text)) return null;
  const rest = inner(text.replace(/^phospho-?/, ""));
  const word = /((?:[DL]-)?serine|ethanolamine|choline|methanol|ethanol)$/.exec(rest);
  if (word) {
    const lines = ON_GLYCEROL[`phospho${/^[DL]-/.test(word[1]) ? "-" : ""}${word[1]}`];
    const before = inner(rest.slice(0, word.index).replace(/-$/, ""));
    if (!before) return { lines, onN: [] };
    const onN = /^(N(?:,N)?)-(.+)$/.exec(before);
    const group = onN && lines[0].includes("#") ? asOften(onN[2], onN[1] === "N" ? 1 : 2) : null;
    return group ? { lines, onN: Array.from({ length: onN![1] === "N" ? 1 : 2 }, () => groupLines(group, of, name)) } : null;
  }
  const inositol = /^(?:1-)?(?:(?:1-?)?D-)?(?:myo-)?inositol(?:[ -]([2-6](?:,[2-6])*)-(bis|tris|di|tri)?(?:phosphate|\(phosphate\)))?$/.exec(withoutLikePrimes(rest));
  if (inositol) {
    const at = inositol[1]?.split(",") ?? [];
    if (at.length && asOften(`${inositol[2] ?? ""}phosphate`, at.length) !== PHOSPHATE) return fault(say.sugarPlaces(rest, name));
    return { lines: [PHOSPHO + ownRings(INOSITOL_ON_PHOSPHORUS.replace(/\{(\d)\}/g, (_, l: string) => (at.includes(l) ? branch(PHOSPHATE_GROUP) : "")))], onN: [] };
  }
  // (the other glycerol: its own groups, and its place with or without the prime)
  const other = /^(?:(.+?)-)??(?:([13])-)?(?:(sn|rac)-)?(?:([13])-)?glycerol(?:[ -]([13])-phosphate)?$/.exec(withoutLikePrimes(rest));
  if (!other) return null;
  const [, front = "", before, hand, after, more] = other;
  const place = before ?? after ?? "1";
  // (numbered in space, its two ends are not one and the same)
  if (hand === "sn" && !before && !after) return null;
  const on = groupsOn(front, ["1", "2", "3"].filter((p) => p !== place), null, true, of, name);
  if (more) {
    if (more === place || on.has(more)) return fault(say.taken(more, name));
    on.set(more, [PHOSPHATE_GROUP]);
  }
  return { lines: choices([...on.values()]).map((w) => `${PHOSPHO}O${wrote({ on: new Map([...on.keys()].map((k, i) => [k, [w[i]]])), inSpace: spaceOf(hand, false) }, place)}`), onN: [] };
}

/** Every line of a glycerol's phosphate: the heads in their order, each with every choice of the groups. */
function esters(g: Glycerol, place: string, head: Head): string[] {
  const keys = [...g.on.keys()];
  return head.lines.filter((l, i) => !i || !head.onN.length || l.includes("#")).flatMap((line) =>
    choices([...g.on.values()]).flatMap((w) =>
      choices(head.onN).map((n) => {
        const glycerol = `O${wrote({ on: new Map(keys.map((k, i) => [k, [w[i]]])), inSpace: g.inSpace }, place)}`;
        return line.replace("@)", () => `${glycerol})`).replace("#", () => n.map(branch).join(""));
      }),
    ),
  );
}

/** A glycerol as a line from carbon 1, or from the carbon at `from`, whose oxygen is before it. With carbon 1 on top the oxygen at 2 is to the left (P-107.3.2). */
function wrote({ on, inSpace }: Glycerol, from: string): string {
  const o = (place: string) => `O${on.has(place) ? branch(on.get(place)![0]) : ""}`;
  // (two ends alike: carbon 2 is no centre, and there is nothing that stands both ways)
  const alike = (!from || from === "2") && o("1") === o("3");
  const centre = (mark: string) => (!inSpace || (inSpace === "both" && alike) ? "C" : inSpace === "both" ? `[C${mark}H:${BOTH_WAYS}]` : `[C${mark}H]`);
  if (from === "2") return `${centre("@")}(C${o("1")})C${o("3")}`;
  if (from === "3") return `C${centre("@")}(${o("2")})C${o("1")}`;
  return `C${from ? "" : `(${o("1")})`}${centre("@@")}(${o("2")})C${o("3")}`;
}
