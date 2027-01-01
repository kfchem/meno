/**
 * The base of a nucleoside with what its name says of its ring: carbon or nitrogen in place of the other, hydrogens put on, an oxygen or sulfur where
 * there was none, and a group on an atom that has no hydrogen to give in the base's usual form, where another form of the base has one for it.
 */
import type { IdentityInput } from "../identity";
import { inputOf } from "./letters";
import { closedRings } from "./ringNumbers";
import type { Row } from "./table";
import { BASES, FORMS, RING_WORDS } from "./table/nucleosides";
import { HOLDERS, TIMES } from "./table/sugars";

type Atom = { before: string; el: string; rings: string; on: string[] };
const CHANGES: readonly string[] = Object.values(RING_WORDS);
const PLACE = "(?:[NO]\\(?\\d\\)?|N|\\d)";
const PART = new RegExp(`^(${PLACE}(?:,${PLACE})*)-(?:(${Object.keys(TIMES).join("|")})(?=[a-z(]))?(.+)$`);

/** The base of a row with the prefixes `parts` on it and a stand-in where its sugar is; null where one of them has no place there. `groupOf`: a group's line. */
export function baseWith(word: string, at: string, parts: readonly string[], groupOf: (name: string) => string | null): IdentityInput | null {
  const row = BASES.find((b) => b.word.replace(/[()]/g, "") === word)!;
  const said: { at: string; what: string }[] = [];
  for (const part of parts) {
    const m = PART.exec(part);
    const places = m?.[1].replace(/[()]/g, "").split(",") ?? [];
    if (!m || (TIMES[m[2]] ?? 1) !== places.length) return null;
    for (const p of places) said.push({ at: p === "N" ? row.also?.N ?? "" : p, what: m[3] });
  }
  const forms = FORMS[word] ?? {};
  // (the nitrogen atoms of the ring are said by their numbers alone too)
  for (const s of said) if (!row.locants!.includes(s.at) && !(s.at in forms)) s.at = s.at.replace(/^N/, "");
  const wanted = said.filter((s) => !CHANGES.includes(s.what) && s.at in forms);
  if (new Set(wanted.map((s) => s.at)).size > 1) return null;
  const form: Pick<Row, "structure" | "locants"> & { cation?: true } = wanted.length ? forms[wanted[0].at] : row;
  const atoms: Atom[] = [];
  const end = form.structure!.replace(/([^A-Z]*)([A-Z])(\d*)/g, (_, before: string, el: string, rings: string) => (atoms.push({ before, el, rings, on: [] }), ""));
  const index = (place: string) => (place ? form.locants!.indexOf(place) : -1);
  const double = (i: number) => /^\)?=$/.test(atoms[i]?.before ?? "");
  /** The double bond from atom `i` to the next or the last one, made single. */
  const single = (i: number, j: number): boolean => {
    const later = Math.max(i, j);
    // (a methyl group may stand between the two in the line)
    const between = form.locants!.slice(Math.min(i, j) + 1, later);
    if (i === j || !double(later) || between.some((l) => l)) return false;
    atoms[later].before = atoms[later].before.replace("=", "");
    return true;
  };
  const hydro = said.filter((s) => s.what === RING_WORDS.hydro).map((s) => index(s.at));
  if (hydro.length % 2) return null;
  for (let k = 0; k < hydro.length; k += 2) if (hydro[k] < 0 || hydro[k + 1] < 0 || !single(hydro[k], hydro[k + 1])) return null;
  for (const s of said) {
    const i = index(s.at);
    const atom = atoms[i];
    if (!atom) return null;
    const oxygen = atoms[i + 1]?.before === "(=" && atoms[i + 1].el === "O" ? atoms[i + 1] : atoms[i + 1]?.before === "=" && i + 2 === atoms.length && atoms[i + 1].el === "O" ? atoms[i + 1] : null;
    if (s.what === RING_WORDS.hydro) continue;
    if (s.what === RING_WORDS.aza || s.what === RING_WORDS.deaza) {
      const [from, to] = s.what === RING_WORDS.aza ? ["C", "N"] : ["N", "C"];
      if (atom.el !== from || s.at === at || !(double(i) || double(i + 1) || atom.before === "(=")) return null;
      atom.el = to;
    } else if (s.what === RING_WORDS.thio) {
      if (!oxygen) return null;
      oxygen.el = "S";
    } else if (s.what === RING_WORDS.oxo) {
      // (the hydrogen that an oxo group brings to the nitrogen beside it is often not said: "8-oxoguanosine")
      if (atom.el !== "C" || oxygen) return null;
      if (!hydro.includes(i) && !(atoms[i + 1]?.el === "N" && single(i, i + 1))) return null;
      atom.on.push("=O");
    } else if (s.what === RING_WORDS.oxide) {
      if (atom.el !== "N" || !(double(i) || double(i + 1))) return null;
      atom.el = "[N+]";
      atom.on.push("[O-]");
    } else {
      const line = groupOf(s.what);
      if (!line) return null;
      // (not where a hydro has made the place one with a hydrogen to give)
      if (form.cation && s.at === wanted[0].at && (double(i) || double(i + 1))) atom.el = "[N+]";
      atom.on.push(line);
    }
  }
  const sugar = atoms[index(at)];
  sugar.on.push(`[${HOLDERS[0].el}H3]`);
  const line = atoms.map((a) => a.before + a.el + a.rings + a.on.map((g) => `(${g})`).join("")).join("") + end;
  // (an atom with more bonds than it takes is no structure: what was said has no place there)
  try {
    return inputOf(closedRings(line));
  } catch {
    return null;
  }
}
