/**
 * Glycerol numbered in space, "sn-", and what stands on its oxygens (P-107.3, P-107.4.2): "1,2-di(octadecanoyl)-sn-glycerol",
 * "1-O-hexadecyl-sn-glycero-3-phosphocholine". A group's place is a carbon's, and the group is on the oxygen there: the name is read
 * with the letter said ("O1,O2-di..."), and refused where anything else than carbon or phosphorus would come to stand on an oxygen.
 */
import { HOLDERS } from "./table/sugars";
import type { IdentityInput } from "../identity";
import { ALONE, HAND_UNKNOWN, LIPIDS, NUMBERED_IN_SPACE, PHOSPHATE_AFTER, PHOSPHATE_WITHIN, PLACED } from "./table/lipids";
import { textOf } from "./words";

const WORDS = LIPIDS.map((r) => r.word).sort((a, b) => b.length - a.length);

/** The name with the oxygen of each place said, and where its parent begins; null where it is built on no such word. `placed`: a group has its place; `acyl`: an ether is not told from a group on carbon. */
export function onOxygens(typed: string): { name: string; from: number; acyl: boolean; placed: boolean } | null {
  const inSpace = textOf(typed).low.includes(NUMBERED_IN_SPACE);
  const plain = !inSpace && typed.length > typed.replace(ALONE, "").length && /[-)\]}a-z]/i.test(typed.replace(ALONE, "").slice(-1));
  if (!inSpace && !plain) return null;
  const name = plain ? typed.replace(ALONE, (w) => HAND_UNKNOWN + w) : typed.replace(PHOSPHATE_AFTER, PHOSPHATE_WITHIN);
  const low = textOf(name).low;
  const word = WORDS.find((w) => low.endsWith(w));
  const from = name.length - (word ?? "").length;
  if (!word || (from && !/[-)\]}a-z]/i.test(name[from - 1]))) return null;
  const front = name.slice(0, from);
  const depth = (at: number) => (front.slice(0, at).match(/[([{]/g)?.length ?? 0) - (front.slice(0, at).match(/[)\]}]/g)?.length ?? 0);
  let acyl = false;
  const said = front.replace(PLACED, (whole: string, before: string, places: string, many: string | undefined, o: string | undefined, at: number) => {
    if (depth(at + before.length)) return whole;
    acyl = acyl || (plain && !o);
    return `${before}${places.split(",").map((p) => `O${p}`).join()}-${(many ?? "").replace("-", "")}`;
  });
  // (without places the name says nothing of this: the reader's other ways have it)
  if (plain && said === front) return null;
  if (!from) return typed === name ? null : { name: word, from: typed.length, acyl, placed: true };
  return { name: said + word, from: Math.min(from, typed.length), acyl, placed: said !== front };
}

/** Whether what a name so read has on its oxygens is carbon or phosphorus (or the leaf a sugar's group is put in for), and where `acyl`, a carbon with =O: "2-methylglycerol" has its methyl group on carbon. */
export function onlyEsters({ atoms, bonds }: IdentityInput, acyl: boolean): boolean {
  const near = (i: number) => bonds.flatMap((b) => (b.a === i ? [{ to: b.b, order: b.order }] : b.b === i ? [{ to: b.a, order: b.order }] : []));
  const carbonyl = (i: number) => atoms[i].el !== "C" || near(i).some((n) => n.order === 2 && atoms[n.to].el === "O");
  const glycerol = atoms.slice(0, 6);
  return glycerol.every((a, i) => a.el !== "O" || near(i).every(({ to }) => (to < 6 ? true : (/^(C|P|S)$/.test(atoms[to].el) || HOLDERS.some((h) => h.el === atoms[to].el)) && (!acyl || carbonyl(to)))));
}
