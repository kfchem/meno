/**
 * Writes src/lib/chem/perception/classSkeletons.ts: the parent skeletons of natural products with their classes' numbers.
 *
 *   npx tsx scripts/chem/class-skeletons.mts <first readings> <second readings>
 *
 * Each folder holds one reading of every parent, made apart from the other's: a JSON file a parent - its atoms by locant ("?1" an atom
 * without one, "h8" a hydrogen drawn on 8), each with its place and its element where not carbon, and its bonds, each with its order and
 * its mark ("wedge" or "hash", narrow at the first atom). A parent is written only where both readings give the same atoms, bonds and
 * hands; the others are named. The hands are read as a drawing's are (chem/identityOf).
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { structureInputOf } from "../../src/ui/features/Workspace/chem/identityOf";
import type { Model } from "../../src/ui/features/Workspace/store/types";
import { threeFirst } from "../../src/lib/chem/perception/classLocants";

type Read = { name: string; class: string; atoms: { n: string; el?: string; x: number; y: number }[]; bonds: [string, string, number?, string?][] };
type Row = { atoms: string[]; bonds: string[]; hands: string[] };

/**
 * Left to the systematic numbers: menthane, one ring and its chains, which any such ring would be; fenchane, whose two methyls on one
 * carbon the source has on 5, so that fenchone's C=O, 2 in its name, would be 6.
 */
const NOT_TAKEN = new Set(["menthane", "fenchane"]);
/** Numbers the source prints the other way round from its other parents of the class: the atoms are kept, and given none. */
const NOT_SAID: Record<string, readonly string[]> = { labdane: ["17", "20"] };
/**
 * Hands the appendix's figure has the other way than the class's own text and figure: bufanolide's 14-H is beta, and the name implies it
 * (The Nomenclature of Steroids, Recommendations 1989, 3S-3.2), as cardanolide's is in both.
 */
const OTHER_HAND: Record<string, readonly string[]> = { bufanolide: ["14"] };

const byLocant = (p: string, q: string) => p.localeCompare(q, "en", { numeric: true });

/** The numbers the source leaves out because they can be no others: of an atom it numbers not, between the atoms n - 1 and n + 1, where no atom has n. */
function leftOut(p: Read): Map<string, string> {
  const out = new Map<string, string>();
  for (const { n } of p.atoms) {
    if (!n.startsWith("?")) continue;
    const beside = p.bonds.flatMap(([a, b]) => (a === n ? [Number(b)] : b === n ? [Number(a)] : [])).sort((x, y) => x - y);
    const own = String(beside[0] + 1);
    if (beside.length === 2 && beside[1] - beside[0] === 2 && p.atoms.every((a) => a.n !== own)) out.set(n, own);
  }
  return out;
}

function read(path: string, name: string): Read {
  const p = JSON.parse(readFileSync(path, "utf8")) as Read;
  const own = leftOut(p);
  const said = (n: string) => (NOT_SAID[name]?.includes(n) ? `?${n}` : (own.get(n) ?? n));
  return { ...p, atoms: p.atoms.map((a) => ({ ...a, n: said(a.n) })), bonds: p.bonds.map(([a, b, ...rest]) => [said(a), said(b), ...rest]) };
}

function rowOf(p: Read): Row {
  const at = new Map(p.atoms.map((a, i) => [a.n, i]));
  const hydrogen = (n: string) => n.startsWith("h");
  const long = p.bonds.map(([a, b]) => Math.hypot(p.atoms[at.get(a)!].x - p.atoms[at.get(b)!].x, p.atoms[at.get(a)!].y - p.atoms[at.get(b)!].y)).sort((x, y) => x - y);
  const unit = long[long.length >> 1];
  const model = {
    atoms: p.atoms.map((a, i) => ({ id: i + 1, x: a.x / unit, y: -a.y / unit, el: a.el ?? "C", r: 0 })),
    bonds: p.bonds.map(([a, b, order, mark], i) => ({ id: i + 1, a: at.get(a)! + 1, b: at.get(b)! + 1, order: order ?? 1, stereo: mark === "wedge" ? "up" : mark === "hash" ? "down" : "none", ...(mark ? { narrow: at.get(a)! + 1 } : {}) })),
  } as unknown as Model;
  const { input } = structureInputOf(model);
  const hands = input.atoms.flatMap((a, i) => {
    if (!a.tetra) return [];
    const three = a.tetra.neighbours.filter((k) => k >= 0 && !hydrogen(p.atoms[k].n)).sort((x, y) => byLocant(p.atoms[x].n, p.atoms[y].n)).slice(0, 3);
    return three.length < 3 ? [] : [`${p.atoms[i].n}:${three.map((k) => p.atoms[k].n).join(",")}${threeFirst(a.tetra, three)! > 0 ? "+" : "-"}`];
  });
  return {
    atoms: p.atoms.filter((a) => !hydrogen(a.n)).sort((a, b) => byLocant(a.n, b.n)).map((a) => a.n + (a.el && a.el !== "C" ? `:${a.el}` : "")),
    bonds: p.bonds.filter(([a, b]) => !hydrogen(a) && !hydrogen(b)).map(([a, b, order]) => [a, b].sort(byLocant).join((order ?? 1) > 1 ? "=" : "-")).sort(byLocant),
    hands: hands.sort(byLocant),
  };
}

const [first, second] = process.argv.slice(2);
const rows: { name: string; class: string; row: Row }[] = [];
for (const f of readdirSync(first).filter((x) => x.endsWith(".json")).sort()) {
  const name = f.replace(".json", "");
  if (NOT_TAKEN.has(name)) continue;
  if (!existsSync(join(second, f))) { console.log(name, "read once"); continue; }
  const [p, q] = [first, second].map((d) => read(join(d, f), name));
  const [a, b] = [rowOf(p), rowOf(q)];
  // (which atom without a locant is "?1" is the reader's own: compared without that; a Kekule form either way is the same)
  const plain = (r: Row) => JSON.stringify([[...r.atoms].map((x) => x.replace(/\?\d+/, "?")).sort(), r.bonds.map((x) => x.replace(/\?\d+/g, "?").split(/[-=]/).sort().join("-")).sort(), r.hands.map((x) => (x.includes("?") ? x.split(":")[0].replace(/\?\d+/, "?") : x)).sort()]);
  if (plain(a) !== plain(b)) { console.log(name, "read two ways"); continue; }
  const turned = (hand: string) => (OTHER_HAND[name]?.includes(hand.split(":")[0]) ? hand.slice(0, -1) + (hand.endsWith("+") ? "-" : "+") : hand);
  rows.push({ name, class: p.class, row: { ...a, hands: a.hands.map(turned) } });
}
writeFileSync(
  "src/lib/chem/perception/classSkeletons.ts",
  `/**
 * The parent skeletons of natural products, each atom with the number its class gives it. Written by scripts/chem/class-skeletons.mts from
 * two readings made apart; read by ./classLocants. Source: Nomenclature of Organic Chemistry, IUPAC Recommendations and Preferred Names
 * 2013, P-101 and Appendix 3, "Structures for alkaloids, steroids, terpenoids and similar compounds".
 *
 * A row: the name, the class, the atoms (":N" an element other than carbon; "24^1" the number 24 with a superscript 1; "?1" an atom that is
 * given no number), the bonds ("=" a double bond), and the hands: a centre, three of its neighbours, and the sign of the volume they span,
 * seen from the centre, as the source draws it (bufanolide's at 14 as The Nomenclature of Steroids, Recommendations 1989, 3S-3.2 has it).
 */
export const CLASS_SKELETONS: readonly (readonly [name: string, kind: string, atoms: string, bonds: string, hands: string])[] = [
${rows.map(({ name, class: kind, row }) => `  [${[name, kind, row.atoms.join(" "), row.bonds.join(" "), row.hands.join(" ")].map((x) => JSON.stringify(x)).join(", ")}],`).join("\n")}
];
`,
);
console.log(rows.length, "written");
