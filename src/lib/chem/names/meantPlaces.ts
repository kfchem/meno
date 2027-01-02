import type { Group } from "./grammar";
import type { Piece } from "./build";

/**
 * Where a group without a place on a short chain is meant to be when that chain stands on N, O or S. "Hydroxyethyl" there is the 2- one in general
 * use, and OH, NH2 or SH at 1 would be half of an acetal or an aminal, which falls apart: "never". With a halogen or an alkoxy group at 1 there are
 * such compounds, and they come after the 2- ones: "second". "Hydroxypropyl" is what propylene oxide gives, the 2- one, before the 3- one; an amino
 * or a mercapto group is at 3 first.
 */
export type Meant = "first" | "second" | "never";
const ACTIVE = /^\*[OSN]$/;
const HALOGEN_OR_ETHER = /^\*(F|Cl|Br|I|OC.*)$/;

const isChainOf = ({ base, unsaturated }: Group["core"], size: number) => "size" in base && base.size === size && !base.ring && !base.atoms.length && !unsaturated.length;

/** How `p`, made of `g`, is meant where N, O or S holds it; null where the name says the place or is no such chain. */
export function meantPlace(g: Group, p: Piece): { meant: Meant; /** The chain has its oxygen in its own word, "hydroxyethoxy". */ own: boolean } | null {
  const [item, more] = g.items;
  if (!p.join || p.join.order !== 1 || !item || more || item.n !== 1 || item.locants || item.bridge || item.group === "acid hydrogen") return null;
  const by = "row" in item.group.core.base && !item.group.core.end ? item.group.core.base.row.structure ?? "" : "size" in item.group.core.base && item.group.core.end?.row.structure === "*O" ? "*OC" : "";
  const size = [2, 3].find((n) => isChainOf(g.core, n));
  const end = g.core.end?.row.structure;
  if (!size || (end && end !== "*O") || !(ACTIVE.test(by) || (size === 2 && HALOGEN_OR_ETHER.test(by)))) return null;
  const chain = (a: number) => a < size;
  const { atom } = p.join;
  const near = (x: number) => p.bonds.flatMap(({ a, b }) => (a === x ? [b] : b === x ? [a] : []));
  const first = end ? near(atom).find(chain) : atom;
  const on = [...Array(size).keys()].find((a) => near(a).some((x) => !chain(x) && x !== atom));
  if (first == null || on == null) return null;
  const at = Math.abs(on - first) + 1;
  const meant: Meant = at === 1 ? (ACTIVE.test(by) ? "never" : "second") : size === 2 || at === (by === "*O" ? 2 : 3) ? "first" : "second";
  return { meant, own: !!end };
}
