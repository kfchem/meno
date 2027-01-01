/**
 * Esters of a parent's own hydroxy groups with several acids: the senior acid is the word after the parent's, the others are acyloxy groups
 * (P-65.6.3.3.3.2, method (2)). Of carboxylic acids with one acid group each, one on a ring is senior to one on a chain (P-44.1.2.2), the
 * longer chain to the shorter (P-44.3.2). What these do not settle is not decided.
 */
import type { IdentityInput } from "../identity";
import { CLASS, type Group } from "../perception/locantGroups";

/** How senior the acid of an ester is, the greater first: its ring, or how long its chain is; null where it is no such acid. */
function rankOf(m: IdentityInput, near: (a: number) => readonly number[], inRings: readonly boolean[], g: Group): number | null {
  const start = g.carbon;
  if (g.rank !== CLASS.carboxylicEster || start == null || m.atoms[start].el !== "C" || inRings[start]) return null;
  const next = near(start).filter((x) => !g.atoms.includes(x));
  if (next.some((x) => m.atoms[x].el !== "C")) return null;
  if (next.some((x) => inRings[x])) return Infinity;
  const longest = (a: number, from: number): number => 1 + Math.max(0, ...near(a).filter((x) => x !== from && m.atoms[x].el === "C" && !inRings[x]).map((x) => longest(x, a)));
  return longest(start, -1);
}

/** The esters of the senior acid, of those whose acids have the names `acids`; null where the rules here do not settle which it is. */
export function ofSeniorAcid(m: IdentityInput, inRings: readonly boolean[], esters: readonly Group[], acids: readonly string[]): Group[] | null {
  const around = m.atoms.map((): number[] => []);
  for (const { a, b } of m.bonds) { around[a].push(b); around[b].push(a); }
  const ranks = new Map<string, number | null>();
  esters.forEach((g, i) => { if (!ranks.has(acids[i])) ranks.set(acids[i], rankOf(m, (a) => around[a], inRings, g)); });
  const all = [...ranks.values()];
  if (all.length === 1) return [...esters];
  if (all.some((r) => r == null)) return null;
  const top = Math.max(...(all as number[]));
  return all.filter((r) => r === top).length > 1 ? null : esters.filter((_, i) => ranks.get(acids[i]) === top);
}
