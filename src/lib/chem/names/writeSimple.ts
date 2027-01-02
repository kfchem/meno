/**
 * The names of small compounds that are known whole: one structure, one name, and no rule that makes it. Of `./table/simple` the names that are
 * written; of the other words those of an acid, its halide or amide, or a hydride without carbon ("sulfuric acid", "phosphane", "hydrazine").
 */
import { identity, type IdentityInput } from "../identity";
import { structureOf } from "./salts";
import { TABLE } from "./table/index";
import { WRITTEN } from "./table/simple";
import type { Row } from "./table";

/** The name that is written, with whether the rules give it as the preferred one, and one that stands after it or after the preferred name made by rule. */
export type Small = { name?: string; preferred?: boolean; second?: string };
type Entry = { structure: string; name: string; preferred?: true; second?: true };
let known: ReadonlyMap<string, Entry[]> | null = null;

/** The elements of a structure but hydrogen, each as often as it is there: what is compared before any identity is worked out. */
const formula = (els: readonly string[]) => els.filter((el) => el !== "H").sort().join(" ");
const elements = (smiles: string): string[] => smiles.match(/[A-Z][a-z]?/g) ?? [];
/** The words of other tables that are a whole compound without carbon. Hydrazine's row is read only, for its groups are written elsewhere. */
const ofOthers = (r: Row) => !r.ion && !r.ester && !!r.structure && !/\*|[a-z]1/.test(r.structure) && !elements(r.structure).includes("C") && (r.kind === "parent" || r.kind === "functional") && (r.status !== "read" || r.structure === "NN");

/** What is written, by the elements; the names of `./table/simple` before those of the others. */
function entries(): ReadonlyMap<string, Entry[]> {
  const all = new Map<string, Entry[]>();
  for (const e of [...WRITTEN, ...TABLE.filter(ofOthers).map((r): Entry => ({ structure: r.structure!, name: r.word.replace(/\((\w)\)/g, "$1") }))]) {
    const key = formula(elements(e.structure));
    all.set(key, [...(all.get(key) ?? []), e]);
  }
  return all;
}

/** The names a small compound is known by, or null. */
export function smallNames(m: IdentityInput): Small | null {
  if (!m.atoms.length || m.groups?.length || m.atoms.some((a) => a.isotope)) return null;
  const alike = (known ??= entries()).get(formula(m.atoms.map((a) => a.el)));
  if (!alike) return null;
  const key = identity(m).text;
  const own = alike.filter((e) => identity(structureOf({ structure: e.structure } as Row)).text === key);
  const first = own.find((e) => !e.second);
  const second = own.find((e) => e.second)?.name;
  return own.length ? { ...(first ? { name: first.name, preferred: !!first.preferred } : {}), ...(second ? { second } : {}) } : null;
}
