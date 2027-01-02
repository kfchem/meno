/** Thioesters of coenzyme A and of pantetheine, "3-oxohexadecanoyl-CoA", "S-acetylcoenzyme A": the acyl group on the one thiol that there is. */
import type { IdentityInput } from "../identity";
import { inputOf, lineFrom } from "./letters";
import { closedRings, ownRings } from "./ringNumbers";
import { group } from "./sugars";
import { ACYL_ENDS, BESIDE_SUGAR, ESTER_ENDS, MEANT_ON_THIOL, OLDER_OXO, ON_NEXT, ON_SULFUR, THIOLS } from "./table/coenzymes";
import { HOLDER } from "./table/sugars";
import { textOf } from "./words";

type Read = { ways: IdentityInput[] } | { stopped: { said: string; at: number; to: number } };
type Of = (text: string) => Read | null;

const NAME = new RegExp(`^(${ON_SULFUR})?(.+?)[- ]?(${Object.keys(THIOLS).sort((a, b) => b.length - a.length).join("|")})$`, "i");
const MEANT = new RegExp(`(?<![a-z])(?:${Object.keys(MEANT_ON_THIOL).join("|")})$`, "i");
/** A group's line that begins at a carbon with a doubled oxygen. */
const onCarbonyl = (line: string): boolean => {
  const m = inputOf(closedRings(`[${HOLDER.el}H3]${line}`));
  const on = m.bonds.flatMap((b) => (b.a === 0 ? [b.b] : b.b === 0 ? [b.a] : []))[0];
  return m.atoms[on].el === "C" && m.bonds.some((b) => b.order === 2 && (b.a === on || b.b === on) && m.atoms[b.a === on ? b.b : b.a].el === "O");
};

/** The acyl group by its acid's ester, where the group has no row of its own: "oleoyl", and "succinyl", one end of an acid of two. */
function byEster(acyl: string, of: Of): string[] {
  const acid = acyl.replace(ACYL_ENDS, ESTER_ENDS.whole);
  for (const between of [" ", ESTER_ENDS.between]) {
    const read = of(`${HOLDER.group}${between}${acid}`);
    if (!read || "stopped" in read) continue;
    const held = `[${HOLDER.el}H3]O`;
    const lines = read.ways.map((w) => lineFrom(w, w.atoms.findIndex((a) => a.el === HOLDER.el))).filter((l) => l.startsWith(held)).map((l) => ownRings(l.slice(held.length))).filter(onCarbonyl);
    if (lines.length) return lines;
  }
  return [];
}

/** A group with a sugar in it, whose own reader takes the first stand-ins for itself: read as a compound of the last one. */
function withSugar(text: string, whole: Of): string[] {
  const { el, word } = BESIDE_SUGAR;
  const read = /osyl/.test(text) ? whole(`(${text})${word}`) : null;
  const held = `[${el}H3]`;
  return !read || "stopped" in read ? [] : read.ways.map((w) => lineFrom(w, w.atoms.findIndex((a) => a.el === el))).filter((l) => l.startsWith(`${held}C`)).map((l) => ownRings(l.slice(held.length)));
}

/** The thiols' lines from their sulfur atom, each read once from its semisystematic name. */
const fromSulfur = new Map<string, string>();

/** The hydrogens of the phosphates and of the acids gone, as an ion's name with its charge has them. */
export function withoutAcids(m: IdentityInput): IdentityInput {
  const next = (i: number) => m.bonds.flatMap((b) => (b.a === i ? [b.b] : b.b === i ? [b.a] : []));
  const acid = (i: number) => next(i).some((n) => m.atoms[n].el === "P" || (m.atoms[n].el === "C" && m.bonds.some((b) => b.order === 2 && (b.a === n || b.b === n) && m.atoms[b.a === n ? b.b : b.a].el === "O")));
  return { ...m, atoms: m.atoms.map((a, i) => (a.el === "O" && a.hs === 1 && !a.charge && acid(i) ? { ...a, hs: 0, charge: -1 } : a)) };
}

/** `of`: a group's or an ester's name read; `whole`: any compound's. Null where it is no such name or its group is not read. */
export function coenzymeNamed(typed: string, of: Of, whole: Of, anion = false): Read | null {
  const text = textOf(typed).as;
  const alone = THIOLS[text.toLowerCase()];
  const m = alone ? null : NAME.exec(text);
  const name = alone ?? (m && THIOLS[m[3].toLowerCase()]);
  if (!name || (alone && !anion)) return null;
  let line = fromSulfur.get(name);
  if (!line) {
    const thiol = whole(name);
    if (!thiol || "stopped" in thiol || thiol.ways.length !== 1) return null;
    line = lineFrom(thiol.ways[0], thiol.ways[0].atoms.findIndex((a) => a.el === "S"));
    fromSulfur.set(name, line);
  }
  const told = m?.[2].replace(/^[A-Z](?=[a-z]{2})/, (c) => c.toLowerCase()).replace(OLDER_OXO.said, OLDER_OXO.is).replace(ON_NEXT, "").replace(MEANT, (w) => MEANT_ON_THIOL[w.toLowerCase()]) ?? "";
  // (a group that is no acyl group is on the sulfur only where the name says so)
  const read = m ? group(told, 1, of) ?? withSugar(told, whole) : [];
  const groups = m ? read.filter((l) => !!m[1] || onCarbonyl(l)) : [""];
  const lines = groups.length ? groups : byEster(told.replace(/^\((.*)\)$/, "$1"), of);
  if (!lines.length) return null;
  const ways = lines.map((l) => inputOf(closedRings(l ? `S(${l})${ownRings(line!.slice(1))}` : line!)));
  return { ways: anion ? ways.map(withoutAcids) : ways };
}
