/**
 * The name of an anthocyanidin or an anthocyanin on the word flavylium (Flv-3.5.1, Flv-3.5.2; P-73.3.2): "3,3',4',5,7-pentahydroxyflavylium",
 * "3-(beta-D-glucopyranosyloxy)-3',4',5,7-tetrahydroxyflavylium". The cation is senior to every class with a suffix (P-41), so each group is a
 * prefix. The places are those of the table's row.
 */
import type { IdentityInput } from "../identity";
import { structureOf } from "./salts";
import { TABLE } from "./table/index";
import { nearOf } from "./writeNucleosides";
import type { Groups } from "./writePeptides";

/** The one cation of the table with a ring on its ring: its places have primes. */
const ROW = TABLE.find((r) => r.kind === "parent" && r.ion === "cation" && r.status === "general" && !!r.locants?.includes("1'"))!;
/** What stands for the charged oxygen where a writer takes no charge: as many bonds, and the same numbers. */
const STAND_IN = "N";

/** The structure with its one charge, on the oxygen of a ring, out of sight; null for any other. */
export function flavyliumPlain(m: IdentityInput): IdentityInput | null {
  const charged = m.atoms.filter((a) => a.charge);
  if (charged.length !== 1 || charged[0].el !== "O" || charged[0].charge !== 1 || charged[0].hs) return null;
  return { ...m, atoms: m.atoms.map((a) => (a === charged[0] ? { ...a, el: STAND_IN, charge: 0 } : a)) };
}

/** Every way the parent's atoms lie in the structure, in the order of the row: two where the phenyl group can be turned over. */
function laid(m: IdentityInput, near: ReturnType<typeof nearOf>): number[][] {
  const parent = structureOf(ROW), around = nearOf(parent);
  const found: number[][] = [];
  const lay = (image: number[]) => {
    const k = image.length;
    if (k === parent.atoms.length) { found.push(image); return; }
    const el = parent.atoms[k].charge ? STAND_IN : parent.atoms[k].el;
    const held = around[k].filter((n) => n.to < k).map((n) => image[n.to]);
    const from = held.length ? near[held[0]].map((n) => n.to) : m.atoms.map((_, i) => i);
    for (const a of from) if (m.atoms[a].el === el && !image.includes(a) && held.every((h) => near[a].some((n) => n.to === h))) lay([...image, a]);
  };
  lay([]);
  // (as unsaturated as it can be: one double bond at each atom, inside the parent)
  return found.filter((image) => image.every((a) => near[a].filter((n) => n.order === 2 && image.includes(n.to)).length === 1));
}

const rank = (locant: string) => 2 * parseInt(locant, 10) + (locant.endsWith("'") ? 1 : 0);
const lower = (p: readonly number[], q: readonly number[]) => p.map((x, i) => x - q[i]).find((d) => d) ?? 0;

/** The name of what `flavyliumPlain` gives, or null where the structure is none or a group on it is joined to it twice. */
export function flavyliumWritten(m: IdentityInput, { cited }: Groups): string | null {
  const near = nearOf(m);
  const ways = laid(m, near).map((image) => {
    const items = image.flatMap((from, k) => near[from].flatMap((n) => (image.includes(n.to) ? [] : [{ locant: ROW.locants![k], x: n.to, from }])));
    return { image, items, places: items.map((i) => rank(i.locant)).sort((p, q) => p - q) };
  });
  if (!ways.length) return null;
  const [{ image, items }] = ways;
  for (const { x, from } of items) {
    const group = new Set([x]);
    for (const a of group) for (const n of near[a]) if (!(a === x && n.to === from)) { if (image.includes(n.to)) return null; group.add(n.to); }
  }
  // (all the places together as low as they can be, then those cited first, P-31.1.4.3.4)
  const best = ways.reduce((p, q) => (lower(q.places, p.places) < 0 ? q : p)).places;
  const names = ways.filter((w) => !lower(w.places, best)).map((w) => cited(w.items));
  const inOrder = (name: string) => (name.match(/\d+'?/g) ?? []).map(rank);
  return names.reduce((p, q) => (lower(inOrder(q), inOrder(p)) < 0 ? q : p)) + ROW.word;
}
