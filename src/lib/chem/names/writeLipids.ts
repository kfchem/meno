/**
 * The names of phosphatidic acids and their esters of choline and 2-aminoethanol (P-107.3; lipids Lip-1.13, Lip-2.3, Lip-2.10) and of coenzyme A with a
 * group on its sulfur, on the words the reader knows them by. What is on the two other oxygens of the glycerol, or on the sulfur, is taken off, and what
 * is left has to be the very compound that the word is read as: nothing of it is looked for here atom by atom. The groups stand by the alphabet, one that
 * is no acyl group with the "O" it is on. A hand of the glycerol that is not stated leaves its "sn" out (P-107.3.2); an inner salt whose word is read
 * as the compound without charges as well has no such name.
 */
import { identity, type IdentityInput } from "../identity";
import { readName } from "./read";
import { ON_SULFUR, THIOL_WRITTEN } from "./table/coenzymes";
import { glyceroWord, HEADS_WRITTEN, NUMBER_FIRST, WRITTEN_ALONE } from "./table/lipids";
import { nearOf } from "./writeMultiplied";
import { partWith } from "./writeNucleosides";
import { partsOf } from "./writeSalts";
import type { Groups } from "./writeSugars";

type Near = ReturnType<typeof nearOf>;
type Bond = IdentityInput["bonds"][number];
type Head = { word: string; place: 1 | 3; alone: boolean };

/** What a word is read as: of an ester of 2-aminoethanol the inner salt too, so that its name is known for one of this class though it is not given. */
const keysOf = (word: string): string[] => {
  const r = readName(word);
  return "readings" in r ? r.readings.map((way) => way.identity) : [];
};
let coenzyme: string | null = null;
let heads: ReadonlyMap<string, Head> | null = null;
/** The esters without groups on the glycerol, by what they are; with no hand said the phosphorus is on 3. */
const headsByKey = () => (heads ??= new Map(HEADS_WRITTEN.flatMap((h) => ([[3, true], [1, true], [3, false]] as const).flatMap(([place, inSpace]) => {
  const word = glyceroWord(h, place, inSpace);
  return keysOf(word).map((key) => [key, { word, place, alone: h === WRITTEN_ALONE }] as const);
}))));

const between = (b: Bond, x: number, y: number) => (b.a === x && b.b === y) || (b.a === y && b.b === x);
/** What is left where each group of `off` is taken from the atom it is on, a hydrogen in its place: the parts by what they are. */
function without(m: IdentityInput, off: readonly (readonly [number, number])[]): string[] {
  const freed = (i: number) => off.filter(([on]) => on === i).length;
  const cut: IdentityInput = { ...m, atoms: m.atoms.map((a, i) => (freed(i) ? { ...a, hs: (a.hs ?? 0) + freed(i) } : a)), bonds: m.bonds.filter((b) => !off.some(([on, x]) => between(b, on, x))) };
  return partsOf(cut).map((p) => identity(p).text);
}

/** The group at `x` as its acid or alcohol has it: with an OH in place of the oxygen or sulfur `on`, which everything else went with. */
function groupAlone(m: IdentityInput, near: Near, x: number, on: number): IdentityInput {
  const alone = partWith(m, x, (b) => near[on].some((n) => n.to !== x && between(b, on, n.to)));
  return { ...alone, atoms: alone.atoms.map((a, i) => (i === on ? { el: "O", hs: 1 } : a)) };
}

export function lipidNamed(m: IdentityInput, groups: (m: IdentityInput) => Groups): string | null {
  const near = nearOf(m);
  return thioester(m, near, groups) ?? glycerophospho(m, near, groups);
}

function thioester(m: IdentityInput, near: Near, groups: (m: IdentityInput) => Groups): string | null {
  // (three phosphates and one thiol: nothing else is compared)
  if (m.atoms.filter((a) => a.el === "P").length < 3) return null;
  coenzyme ??= keysOf(THIOL_WRITTEN)[0];
  for (const [s, a] of m.atoms.entries()) {
    if (a.el !== "S" || a.charge) continue;
    if (a.hs === 1 && without(m, []).includes(coenzyme)) return THIOL_WRITTEN;
    if (near[s].length !== 2) continue;
    for (const { to } of near[s]) {
      if (m.atoms[to].el !== "C" || !without(m, [[s, to]]).includes(coenzyme)) continue;
      const say = groups(groupAlone(m, near, to, s));
      const part = say.part(to, s);
      return `${ON_SULFUR}${part.plain ? part.text : say.bracketed(part.text)}${THIOL_WRITTEN}`;
    }
  }
  return null;
}

/** A carbon of a glycerol: `hs` hydrogens, one oxygen on a single bond, and nothing but carbon beside that. The oxygen, or -1. */
function oxygenOf(m: IdentityInput, near: Near, c: number, hs: number): number {
  const on = near[c].filter((n) => m.atoms[n.to].el === "O" && n.order === 1).map((n) => n.to);
  return m.atoms[c].el === "C" && (m.atoms[c].hs ?? 0) === hs && on.length === 1 && near[c].length === 4 - hs ? on[0] : -1;
}

function glycerophospho(m: IdentityInput, near: Near, groups: (m: IdentityInput) => Groups): string | null {
  for (const [middle] of m.atoms.entries()) {
    const second = oxygenOf(m, near, middle, 1);
    const ends = second < 0 ? [] : near[middle].filter((n) => n.to !== second).map((n) => ({ c: n.to, o: oxygenOf(m, near, n.to, 2) }));
    if (ends.length !== 2 || ends.some((e) => e.o < 0)) continue;
    for (const [from, other] of [ends, [ends[1], ends[0]]]) {
      if (!near[from.o].some((n) => m.atoms[n.to].el === "P")) continue;
      const on = [[other.o, other.c], [second, middle]].flatMap(([o, c]) => near[o].filter((n) => n.to !== c).map((n) => ({ o, x: n.to })));
      if (on.some((g) => m.atoms[g.x].el !== "C")) continue;
      const head = without(m, on.map((g) => [g.o, g.x] as const)).map((k) => headsByKey().get(k)).find((h) => h);
      if (!head || (!on.length && !head.alone)) continue;
      const items = on.map(({ o, x }) => {
        const say = groups(groupAlone(m, near, x, o));
        const acyl = near[x].some((n) => n.order === 2 && m.atoms[n.to].el === "O");
        return { place: o === second ? 2 : 4 - head.place, part: say.part(x, o), acyl, say };
      });
      // (the hyphen stands before "sn-" only, as it parts numbers and letters from words: "1-octadecanoylglycero-3-phosphate", P-16.2.4.1)
      return (/^[a-z]+-[a-z]/.test(head.word) ? placed(items) : placed(items).replace(/-$/, "")) + head.word;
    }
  }
  return null;
}

/** The groups on the oxygens, by the alphabet (Lip-2.10, "2-acyl-1-alkyl-"); two alike as in P-107.3.5, "1,2-di(hexadecanoyl)-". */
function placed(items: { place: number; part: ReturnType<Groups["part"]>; acyl: boolean; say: Groups }[]): string {
  const text = ({ part, say }: (typeof items)[number]) => (part.plain ? part.text : say.bracketed(part.text));
  const order = [...items].sort((p, q) => (p.say.letters(p.part) < q.say.letters(q.part) ? -1 : p.say.letters(p.part) > q.say.letters(q.part) ? 1 : p.place - q.place));
  const [one, two] = order;
  if (two && one.part.text === two.part.text) {
    const many = one.say.times(2, one.part.grouped);
    // ("1,2-di-O-hexadecyl-": the "O" parts the two numbers already, as in P-107.4.2)
    const word = one.acyl && NUMBER_FIRST.test(one.part.text) ? one.say.bracketed(one.part.text) : text(one);
    return `${order.map((i) => i.place).sort().join()}-${many}${one.acyl ? "" : "-O-"}${word}-`;
  }
  return order.map((i) => `${i.place}-${i.acyl ? "" : "O-"}${text(i)}-`).join("");
}
