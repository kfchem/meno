/**
 * The name of a compound that a sugar is a group on (P-102.6.1): a glycoside whose other part has the senior class (P-102.6.1.2), a sugar on a
 * ring's or an amide's nitrogen (P-102.6.1.3) or on carbon (P-102.6.1.4). Each sugar is a leaf with a word of its own, "beta-D-glucopyranosyl",
 * and the rest is named as any compound is.
 */
import type { IdentityInput } from "../identity";
import { SUGAR_IN_ESTER } from "./table/nucleosides";
import { nearOf, partWith } from "./writeNucleosides";
import { sugarDrafted, type Groups } from "./writeSugars";

/** What stands for a sugar in the rest: an element that is never the parent of a name. */
const LEAF = "I";
/** The structure that a part is of, its atoms and bonds first in it, and the words of those that stand for more. */
export type Whole = { seen: IdentityInput; words: ReadonlyMap<number, string> };
type Named = { name: string } | { none: string };

/** The name before it is read back, or null where no sugar here is such a group; `rest` names a part of the whole. */
export function glycosylDrafted(m: IdentityInput, groupsIn: (m: IdentityInput) => Groups, rest: (part: IdentityInput, whole: Whole) => Named): { names: string[] } | null {
  const near = nearOf(m);
  const found: { c: number; x: number; held: Set<number>; word: string }[] = [];
  for (const b of m.bonds) for (const [c, x] of [[b.a, b.b], [b.b, b.a]]) {
    if (b.order !== 1 || m.atoms[c].el !== "C" || !near[c].some((n) => n.to !== x && n.order === 1 && m.atoms[n.to].el === "O" && near[n.to].length === 2)) continue;
    const { atoms, bonds } = partWith({ ...m, atoms: m.atoms.map((a, i) => (i === x ? { el: "O", hs: 1 } : a)) }, c, (y) => y !== b && (y.a === x || y.b === x));
    const held = new Set(bonds.flatMap((y) => [y.a, y.b]));
    if (near[x].some((n) => n.to !== c && held.has(n.to))) continue;
    held.delete(x);
    const alone = { atoms, bonds };
    const made = sugarDrafted(alone, () => groupsIn(alone));
    if (made && !("none" in made) && SUGAR_IN_ESTER.free.test(made.names[0])) found.push({ c, x, held, word: made.names[0].replace(SUGAR_IN_ESTER.free, SUGAR_IN_ESTER.group) });
  }
  // (a sugar that holds another has it in its own word)
  const sugars: typeof found = [];
  for (const s of found.sort((p, q) => q.held.size - p.held.size)) if (!sugars.some((t) => t.held.has(s.c) || t.held.has(s.x))) sugars.push(s);
  const inRest = m.atoms.map((_, i) => !sugars.some((s) => s.held.has(i)));
  if (!sugars.length || !m.atoms.some((a, i) => inRest[i] && a.el === "C")) return null;
  // (on an amine's nitrogen the sugar is the parent, a glycosylamine, P-102.6.1.3: not written)
  const doubled = (a: number) => near[a].some((n) => n.order === 2 && m.atoms[n.to].el === "O");
  const ring = (a: number) => near[a].length > 2 || near[a].some((n) => n.order === 2);
  if (sugars.some(({ c, x }) => m.atoms[x].el === "N" && !ring(x) && !near[x].some((n) => n.to !== c && doubled(n.to)))) return null;
  const order = [...m.atoms.keys()].filter((i) => inRest[i]).concat(sugars.map((s) => s.c));
  const size = order.length;
  const kept = new Set(order);
  for (let i = 0; i < m.atoms.length; i++) if (!kept.has(i)) order.push(i);
  const to = m.atoms.map(() => -1);
  order.forEach((i, k) => { to[i] = k; });
  const at = (i: number) => (i < 0 ? i : to[i]);
  const seen: IdentityInput = {
    atoms: order.map((i) => { const a = m.atoms[i]; return a.tetra ? { ...a, tetra: { ...a.tetra, neighbours: a.tetra.neighbours.map(at) as typeof a.tetra.neighbours } } : a; }),
    bonds: m.bonds.map((b) => ({ ...b, a: at(b.a), b: at(b.b), ...(b.stereo ? { stereo: { ...b.stereo, refs: [at(b.stereo.refs[0]), at(b.stereo.refs[1])] as [number, number] } } : {}) })),
  };
  const leaves = size - sugars.length;
  const ofPart = (b: IdentityInput["bonds"][number]) => b.a < size && b.b < size;
  seen.bonds = [...seen.bonds.filter(ofPart), ...seen.bonds.filter((b) => !ofPart(b))];
  const part: IdentityInput = { atoms: seen.atoms.slice(0, size).map((a, i) => (i < leaves ? a : { el: LEAF, hs: 0 })), bonds: seen.bonds.filter(ofPart) };
  const made = rest(part, { seen, words: new Map(sugars.map((s, k) => [leaves + k, s.word])) });
  return "none" in made ? null : { names: [made.name] };
}
