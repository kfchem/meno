/**
 * The names of small compounds that are known whole: one structure, one name, and no rule that makes it. Of `./table/simple` the names that are
 * written; of the other words those of an acid, its halide or amide, or a hydride without carbon ("sulfuric acid", "phosphane", "hydrazine").
 */
import { hydrogensFolded, identity, type IdentityInput } from "../identity";
import { symbolOf } from "./isotopes";
import { readName } from "./read";
import { structureOf } from "./salts";
import { FIRST_ELEMENT } from "./table/heavyWords";
import { TABLE } from "./table/index";
import { WRITTEN } from "./table/simple";
import type { Row } from "./table";
import { withoutIsotopes } from "./writeIsotopes";

/** The name that is written, with whether the rules give it as the preferred one, and one that stands after it or after the preferred name made by rule. */
export type Small = { name?: string; preferred?: boolean; second?: string };
type Entry = { structure: string; name: string; preferred?: true; second?: true };
let known: ReadonlyMap<string, Entry[]> | null = null;

/** No compound with a name here has more atoms, those of hydrogen with isotopes counted. */
const MOST_MARKED = 20;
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

/** The symbols of some isotopes in their brackets, by letter and then by mass (P-82.3); how many there are is said of hydrogen where it could be another number (P-82.2.1). */
function symbolsOf(all: readonly { el: string; mass: number }[], hydrogens: number): string {
  const kinds = [...new Map(all.map((x) => [symbolOf(x), x])).values()].sort((p, q) => (p.el < q.el ? -1 : p.el > q.el ? 1 : p.mass - q.mass));
  const said = kinds.map((k) => { const n = all.filter((x) => symbolOf(x) === symbolOf(k)).length; return `${symbolOf(k)}${n > 1 || (k.el === "H" && hydrogens > 1) ? n : ""}`; });
  return said.length ? `(${said.join(",")})` : "";
}
/** The names of a small compound with isotopes: before its word, or before that of its two which is the element's (P-82.2.1, P-82.2.4): "(2H2)water", "hydrogen (36Cl)chloride". Only those that say which atoms have them: null where a place would have to be said. */
function smallMarked(m: IdentityInput): Small | null {
  const light = withoutIsotopes(hydrogensFolded(m));
  // (of dihydrogen the isotopes are its own atoms)
  const plain = light?.plain ?? (m.atoms.every((a) => a.el === "H") ? { ...m, atoms: m.atoms.map(({ isotope: _, ...a }) => a) } : null);
  const small = plain && smallNames(plain);
  if (!small) return null;
  const all = m.atoms.flatMap((a) => (a.isotope ? [{ el: a.el, mass: a.isotope }] : []));
  const hydrogens = m.atoms.reduce((n, a) => n + (a.hs ?? 0) + Number(a.el === "H"), 0), key = identity(m).text;
  const marked = (name: string | undefined): string | undefined => {
    const [, first, second] = (name && /^([a-z]+) ([a-z]+ide)$/.exec(name)) || [];
    if (!name || (second && !FIRST_ELEMENT[first])) return undefined;
    const own = (x: { el: string }) => !second || x.el === FIRST_ELEMENT[first];
    const made = second ? `${symbolsOf(all.filter(own), hydrogens)}${first} ${symbolsOf(all.filter((x) => !own(x)), hydrogens)}${second}` : symbolsOf(all, hydrogens) + name;
    const read = readName(made);
    return "readings" in read && read.readings.length === 1 && read.readings[0].identity === key ? made : undefined;
  };
  const name = marked(small.name), other = marked(small.second);
  return name || other ? { ...(name ? { name } : {}), ...(other ? { second: other } : {}) } : null;
}

/** The names a small compound is known by, or null. */
export function smallNames(m: IdentityInput): Small | null {
  if (!m.atoms.length || m.groups?.length) return null;
  const marked = m.atoms.some((a) => a.isotope);
  if (marked && m.atoms.length > MOST_MARKED) return null;
  const alike = (known ??= entries()).get(formula(m.atoms.map((a) => a.el)));
  if (!alike) return null;
  const key = identity(m).text;
  const own = alike.filter((e) => identity(structureOf({ structure: e.structure } as Row)).text === key);
  const first = own.find((e) => !e.second);
  const second = own.find((e) => e.second)?.name;
  // (the ions of hydrogen's isotopes have words of their own, P-81.3)
  if (marked && !own.length) return smallMarked(m);
  return own.length ? { ...(first ? { name: first.name, preferred: !!first.preferred } : {}), ...(second ? { second } : {}) } : null;
}
