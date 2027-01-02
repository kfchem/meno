/**
 * Esters of a whole sugar or polyol said after its own word. Where a number is said without places it is that of all its OH groups (P-102.5.6.1.1 has the
 * places for any other number): "sucrose octaacetate", "D-mannitol hexanitrate". Places are those of the sugar's two rings, the primed ones of the ring that
 * is a group of the other: of the glucose in lactose, maltose and cellobiose; sucrose has them on its glucose without and on its fructose with a prime.
 */
import type { IdentityInput } from "../identity";
import { acidic, alcoholic, condensed } from "./derive";
import { sayable } from "./onHydroxy";
import * as say from "./refusals";
import { beside, structureOf } from "./salts";
import type { Row } from "./table";
import { NITRIC } from "./table/lipids";
import { ALL_ALIKE, DISACCHARIDES, INORGANIC, OF_TWO, ON_ALL, ONE_ON_CH2OH, POLYOLS, SUGAR_ESTERS, TIMES } from "./table/sugars";

type Read = { ways: IdentityInput[] } | { stopped: { said: string; at: number; to: number } };

const WORD = new RegExp(`^((?:[dl]-)?(?:${[...Object.keys(DISACCHARIDES), ...POLYOLS].join("|")})) (.+)$`, "i");
const ESTERS_COUNTED = new RegExp(`^(mono|${ON_ALL}|${Object.keys(TIMES).join("|")})-?([a-z]+)ate$`, "i");
const PLACED = /^(\d'?(?:,\d'?)*)-(di|tri|tetra)?([a-z]+)$/i;
const MANY = Object.fromEntries(Object.entries(TIMES).map(([word, n]) => [n, word] as const).reverse());

/** The carbon of an OH group that has one carbon beside it. */
const primary = (m: IdentityInput, o: number): boolean => {
  const next = (i: number) => m.bonds.flatMap((b) => (b.a === i ? [b.b] : b.b === i ? [b.a] : []));
  return next(next(o)[0]).filter((i) => m.atoms[i].el === "C").length === 1;
};

/** The disaccharide's name made by the rule, with the groups on its rings. */
function placed(sugar: string, places: string[], group: string): string {
  const made = DISACCHARIDES[sugar];
  const on = (prime: boolean) => {
    const own = places.filter((p) => p.endsWith("'") === prime).map((p) => p[0]);
    return own.length ? `${own.join(",")}-${own.length > 1 ? MANY[own.length] : ""}-O-`.replace("--", "-") + `${/^[a-z]+$/.test(group) ? group : `(${group})`}-` : "";
  };
  const split = /^(.+?yl(?:-\(1->4\)-| ))(.+)$/.exec(made)!;
  return on(true) + split[1] + on(false) + split[2].replace("?", "");
}

/** What a name of two such words is of, or null where it is none. `read`: a compound or a sugar by its name. */
export function estersOfWhole(name: string, read: (text: string) => Read): Read | null {
  const [, word, rest] = WORD.exec(name) ?? [];
  if (!word) return null;
  const of = word.toLowerCase().replace(/^[dl]-/, "");
  const stopped = (said: string): Read => ({ stopped: { said, at: word.length + 1, to: name.length } });
  const [, at, often, ester] = PLACED.exec(rest) ?? [];
  const group = ester && ({ ...SUGAR_ESTERS, ...INORGANIC } as Record<string, string>)[ester.toLowerCase()];
  if (group && DISACCHARIDES[of] && of === word.toLowerCase()) {
    const places = at.split(",");
    if (OF_TWO.has(name.toLowerCase())) return stopped(say.ofTwo(name));
    if (places.length !== (often ? TIMES[often.toLowerCase()] : 1)) return stopped(say.groupsForPlaces(often ? TIMES[often.toLowerCase()] : 1, places.length, word));
    const r = read(placed(of, places, group));
    return "stopped" in r ? stopped(r.stopped.said) : r;
  }
  const [, many, acid] = ESTERS_COUNTED.exec(rest) ?? [];
  if (!many) return null;
  const nitric = acid.toLowerCase() === NITRIC.stem;
  const [base, made] = [read(word), nitric ? { ways: [structureOf({ structure: NITRIC.acid } as Row)] } : read(`${acid}ic acid`)];
  if ("stopped" in base || "stopped" in made || made.ways.length !== 1) return null;
  const [way] = made.ways;
  const lost = acidic(way)[0] ?? way.atoms.findIndex((a) => a.el === "O" && a.hs === 1);
  if (lost < 0 || acidic(way).length > 1) return null;
  const has = alcoholic(base.ways[0]).length;
  const n = many.toLowerCase() === ON_ALL ? has : TIMES[many.toLowerCase()] ?? 1;
  if (many.toLowerCase() !== ON_ALL && !sayable(rest, n, read)) return stopped(say.notOnAll(word, has, 1));
  const one = n === 1 && ONE_ON_CH2OH.has(of.replace(/^1,4-/, ""));
  const alike = ALL_ALIKE.has(of) && n < has;
  if (n !== has && !one && !alike) return stopped(say.notOnAll(word, has, n));
  return { ways: base.ways.map((m) => alcoholic(m).filter((o, i) => (!one || primary(m, o)) && (!alike || i < n)).reduceRight((w, o) => condensed(beside([w, way]), [o, w.atoms.length + lost]), m)) };
}
