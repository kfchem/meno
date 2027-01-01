/**
 * Simple molecules and reagents (`table/simple.ts`): an element, a compound of two elements, or a small molecule by a word of its own, each as the
 * whole of a name. A salt whose metal is said by an older word ("stannous"), by the number of its anions ("iron trichloride") or by nothing where
 * one is meant ("cobalt chloride") is the salt that the name with the charge is of.
 */
import type { IdentityInput } from "../identity";
import { structureOf } from "./salts";
import type { Row } from "./table";
import { BY_CHARGE, CHARGE_MEANT, COUNTED, HALIDES, ION_OF, NUMERALS, SIMPLE, SPELLINGS } from "./table/simple";

const plain = (name: string) => SPELLINGS.reduce((s, [from, to]) => s.replace(from, to), name.trim().toLowerCase().replace(/\s+/g, " "));

/** The name with the metal's charge in it, or the name as it is. */
function withChargeSaid(name: string): string {
  const space = name.indexOf(" ");
  const [metal, rest] = [name.slice(0, space), name.slice(space + 1)];
  if (space < 0 || rest === "acid") return name;
  if (Object.prototype.hasOwnProperty.call(BY_CHARGE, metal)) return `${BY_CHARGE[metal]} ${rest}`;
  const meant = CHARGE_MEANT.find(([m, anion]) => m.test(metal) && anion.test(rest));
  if (meant) return `${metal}(${meant[2]}) ${rest.replace(/^(?:di|tri)/, "")}`;
  const n = COUNTED.findIndex((w, i) => i > 0 && rest.startsWith(w) && Object.prototype.hasOwnProperty.call(HALIDES, rest.slice(w.length)));
  return n > 0 && ION_OF.get(metal)?.includes(n) ? `${metal}(${NUMERALS[n]}) ${rest.slice(COUNTED[n].length)}` : name;
}

/** The structure such a name is of, or null. `salt` reads a salt's name whose metal has its charge said. */
export function simpleNamed(typed: string, salt: (name: string) => { ways: IdentityInput[] } | { stopped: unknown } | null): { ways: IdentityInput[] } | null {
  const name = plain(typed);
  const said = withChargeSaid(name);
  const structure = SIMPLE.get(name) ?? SIMPLE.get(said);
  if (structure) return { ways: [structureOf({ structure } as Row)] };
  const read = said === name ? null : salt(said);
  return read && "ways" in read ? read : null;
}
