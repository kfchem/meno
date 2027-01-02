/**
 * Which compound a structure drawn is, as a step's run keeps it (flow `ranOn`), so that one drawn another way is known to be the one the
 * step ran on. It is Meno's identity, as Remove duplicates has it (entries `drawnHash`), and where that takes two for one that a
 * calculation does not, it is told apart, or not said at all - the drawing itself is then what is compared:
 * - the charges its atoms are drawn with: a sulfoxide with its charges and without is one compound to identity, and two structures to
 *   the program it is given to;
 * - double bonds that shift are a compound's two Kekule structures in a ring of 4n + 2 of them alone. A cyclooctatetraene's, of 4n,
 *   make another compound, and in a large ring they carry its cis and trans, which identity leaves out there (perception/aromatic
 *   `aromaticForm`).
 */
import { aromaticForm, AROMATIC, huckelBonds } from "../../../../lib/chem/perception/aromatic";
import { smallestRings } from "../../../../lib/chem/perception/rings";
import type { IdentityInput } from "../../../../lib/chem/identity";
import { partOf } from "../chem/structuresIn";
import type { Model } from "../store/types";
import { drawingKey, drawnHash, drawnHashUntied, hash, structureInputOf } from "./entries";

/** The most atoms of a ring whose double bonds may shift with no cis or trans of theirs lost. */
const SMALL = 7;
/** The most steps spent looking for one bond's ring of 4n + 2: past it, its double bonds are not said to be free to shift. */
const STEPS = 2_000;

/** Whether the double bonds identity lets shift are each in a small ring of 4n + 2: the structure's Kekule structures, and no other compound. */
function onlyKekule(input: IdentityInput): boolean {
  const free = aromaticForm(input).bonds.filter((b) => b.order === AROMATIC);
  if (!free.length) return true;
  const key = (a: number, b: number) => `${Math.min(a, b)},${Math.max(a, b)}`;
  const n = input.atoms.length;
  const of4n2 = huckelBonds(n, input.bonds.map(({ a, b, order }) => ({ a, b, order })), STEPS);
  const small = new Set(smallestRings(n, input.bonds.map((b) => [b.a, b.b] as const)).flatMap((r) => (r.length <= SMALL ? r.map((x, k) => key(x, r[(k + 1) % r.length])) : [])));
  return free.every((b) => of4n2.has(key(b.a, b.b)) && small.has(key(b.a, b.b)));
}

/** What each drawing says besides its identity: its charges, or null where its identity does not tell which compound it is. By its key, each worked out once. */
const besides = new Map<string, string | null>();
const KEPT = 4096;

/** The compound the structure `ids` is, as a short key: undefined while its identity is not known, null where the drawing does not say it for certain. */
export function compoundHash(model: Model, ids: readonly number[]): string | null | undefined {
  const is = drawnHash(model, ids);
  if (is == null) return undefined;
  const drawing = drawingKey(model, ids);
  let said = besides.get(drawing);
  if (said === undefined) {
    const { input } = structureInputOf(partOf(model, new Set(ids)));
    said = onlyKekule(input) ? input.atoms.flatMap((a) => (a.charge ? [`${a.el}${a.charge}`] : [])).sort().join(",") : null;
    if (besides.size >= KEPT) besides.clear();
    besides.set(drawing, said);
  }
  return said == null ? null : hash(`${is}|${said}`).toString(36);
}

/** The key (`compoundHash`) versions to 0.1.39 gave the compound, where they gave it another (./entries `drawnHashUntied`): none where not. */
export function compoundHashUntied(model: Model, ids: readonly number[]): string | undefined {
  if (compoundHash(model, ids) == null) return undefined;
  const was = drawnHashUntied(model, ids);
  return was && hash(`${was}|${besides.get(drawingKey(model, ids))}`).toString(36);
}
