/**
 * A structure's MOL blocks as a plugin is asked about one of its stereoisomers, given by its configuration beside them
 * (./perception/stereo/configuration `IsomerConfiguration`), and whether what came back is that one.
 *
 * What is given stands in the blocks too, so that no plugin takes the drawing's word over it ("CTfile Formats", the bond block's stereo
 * and V3000's CFG): a wavy bond at a centre given is a plain one, and a wavy bond beside a double bond of two ways is a plain one, the
 * double bond marked as of either - the same thing said of the double bond itself. And the first block is named (a MOL file's first line)
 * by which of the double bonds given are cis: two stereoisomers of one drawing differ there in nothing else a block holds, and a plugin that
 * keeps its answers by the block it was asked about tells them apart by it.
 */
import { parity } from "./perception/stereo/geometry";
import type { IsomerConfiguration } from "./perception/stereo/configuration";
import { movingCN, stereoGraphOf } from "./stereoOpen";

/** A bond of a MOL block's table: its line there, its order, its two atoms by their places in the block, and whether it is drawn wavy. */
type Row = { at: number; order: number; a: number; b: number; wavy: boolean };
/** A MOL block's bonds, its lines, how many atoms it has, and how a bond's line is written plain, or marked as of either. */
type Table = { lines: string[]; atoms: number; bonds: Row[]; marked: (line: string, either: boolean) => string };

/** The most characters a MOL file's first line, its name, has. */
const NAME_MOST = 80;

/** A MOL block's table, V3000 or V2000; null for text that is neither. */
function tableOf(molblock: string): Table | null {
  const lines = molblock.split("\n");
  const counts = lines[3] ?? "";
  if (/V3000/.test(counts)) {
    const from = lines.findIndex((l) => /^M {2}V30 BEGIN BOND/.test(l));
    const to = lines.findIndex((l) => /^M {2}V30 END BOND/.test(l));
    const atoms = Number(/^M {2}V30 COUNTS +(\d+)/.exec(lines.find((l) => /^M {2}V30 COUNTS/.test(l)) ?? "")?.[1] ?? NaN);
    if (Number.isNaN(atoms)) return null;
    const bonds = lines.flatMap((l, at): Row[] => {
      const m = at > from && at < to ? /^M {2}V30 +\d+ +(\d+) +(\d+) +(\d+)/.exec(l) : null;
      return m ? [{ at, order: Number(m[1]), a: Number(m[2]) - 1, b: Number(m[3]) - 1, wavy: Number(m[1]) === 1 && / CFG=2\b/.test(l) }] : [];
    });
    return { lines, atoms, bonds, marked: (l, either) => l.replace(/ CFG=\d/, "").replace(/^M {2}V30 +\d+ +\d+ +\d+ +\d+/, (row) => (either ? `${row} CFG=2` : row)) };
  }
  if (!/V2000/.test(counts)) return null;
  const field = (l: string, k: number) => Number(l.slice(3 * k, 3 * k + 3));
  const atoms = field(counts, 0);
  const bonds = lines.slice(4 + atoms, 4 + atoms + field(counts, 1)).map((l, k): Row => ({ at: 4 + atoms + k, order: field(l, 2), a: field(l, 0) - 1, b: field(l, 1) - 1, wavy: field(l, 2) === 1 && field(l, 3) === 4 }));
  return { lines, atoms, bonds, marked: (l, either) => `${l.slice(0, 9)}  ${either ? 3 : 0}${l.slice(12)}` };
}

/**
 * `molblocks`, read as one, as a plugin is asked of them what `given` configures (one stereoisomer's configuration, or several's of one
 * drawing): no wavy bond at any of its centres, nor beside its double bonds or those of `open`, which have two ways too - each of those
 * double bonds marked as of either in its place, and so is a C=N beside it whose E/Z is none of its own (`movingCN`).
 */
export function unmarked(molblocks: readonly string[], given: readonly IsomerConfiguration[], open: readonly number[] = []): string[] {
  const centres = new Set(given.flatMap((c) => c.centres.map((x) => x.atom)));
  const twoWays = new Set([...given.flatMap((c) => c.doubles.map((x) => x.bond)), ...open]);
  let moving: ReadonlyMap<number, unknown> | null = null;
  const moves = (bond: number) => {
    const graph = moving ? null : stereoGraphOf(molblocks);
    moving ??= graph ? movingCN(graph.atoms, graph.bonds) : new Map();
    return moving.has(bond);
  };
  let [atomsBefore, bondsBefore] = [0, 0];
  return molblocks.map((molblock) => {
    const table = tableOf(molblock);
    if (!table) return molblock;
    const { lines, bonds } = table;
    for (const wavy of bonds.filter((b) => b.wavy)) {
      const beside = bonds.flatMap((d, k) => (d.order === 2 && [d.a, d.b].some((x) => x === wavy.a || x === wavy.b) ? [{ at: d.at, bond: bondsBefore + k }] : []));
      if (!beside.some((d) => twoWays.has(d.bond)) && !centres.has(atomsBefore + wavy.a) && !centres.has(atomsBefore + wavy.b)) continue;
      lines[wavy.at] = table.marked(lines[wavy.at], false);
      for (const d of beside) if (twoWays.has(d.bond) || moves(d.bond)) lines[d.at] = table.marked(lines[d.at], true);
    }
    atomsBefore += table.atoms;
    bondsBefore += bonds.length;
    return lines.join("\n");
  });
}

/** `molblocks` as a plugin is asked for the one stereoisomer `given` (`unmarked`), the first named by the double bonds it gives: each that is cis by the two atoms it is cis of, by number. */
export function askedAs(molblocks: readonly string[], given: IsomerConfiguration, open: readonly number[] = []): string[] {
  const [first, ...rest] = unmarked(molblocks, [given], open);
  if (first == null || !given.doubles.length) return first == null ? [] : [first, ...rest];
  const cis = given.doubles.filter((d) => d.cis).map((d) => d.ends.map((x) => x + 1).join("-"));
  return [named(first, (cis.length ? `cis ${cis.join(" ")}` : "all trans").slice(0, NAME_MOST)), ...rest];
}

/**
 * `molblocks` with nothing said of the centres `turned`, those of AND and OR groups a stereoisomer is given whole of (./isomers
 * `isomersOfGroups`): their wedges plain bonds, and no group (V3000's collections) - what is given beside the blocks says which hand each
 * has, and no reader turns the group again.
 */
export function withoutGroups(molblocks: readonly string[], turned: readonly number[]): string[] {
  const centres = new Set(turned);
  let atomsBefore = 0;
  return molblocks.map((molblock) => {
    const table = tableOf(molblock);
    if (!table) return molblock;
    const { lines, bonds } = table;
    for (const b of bonds) if (b.order === 1 && centres.has(atomsBefore + b.a)) lines[b.at] = table.marked(lines[b.at], false);
    atomsBefore += table.atoms;
    const from = lines.findIndex((l) => /^M {2}V30 BEGIN COLLECTION/.test(l));
    const to = lines.findIndex((l) => /^M {2}V30 END COLLECTION/.test(l));
    return lines.filter((_, k) => from < 0 || k < from || k > to).join("\n");
  });
}

/** `molblocks` with none of the double bonds `given` marked as of either configuration: what is given beside the blocks says which each has, and a mark would say neither. */
export function withoutEither(molblocks: readonly string[], given: readonly number[]): string[] {
  const doubles = new Set(given);
  let bondsBefore = 0;
  return molblocks.map((molblock) => {
    const table = tableOf(molblock);
    if (!table) return molblock;
    const { lines, bonds } = table;
    bonds.forEach((b, k) => {
      if (b.order === 2 && doubles.has(bondsBefore + k)) lines[b.at] = table.marked(lines[b.at], false);
    });
    bondsBefore += bonds.length;
    return lines.join("\n");
  });
}

/** A MOL block's name, its first line. */
const nameOf = (molblock: string) => /^[^\r\n]*/.exec(molblock)![0];
/** A MOL block with `name` for its name. */
const named = (molblock: string, name: string) => name + molblock.slice(nameOf(molblock).length);

/** A MOL block that came back of `asked`, the blocks `molblocks` were asked about as (`askedAs`): named as the first of `molblocks`, where it has the name we gave it. */
export const namedBack = (molblock: string, asked: readonly string[], molblocks: readonly string[]): string =>
  asked.length && nameOf(molblock) === nameOf(asked[0]) ? named(molblock, nameOf(molblocks[0])) : molblock;

/**
 * Whether a stereoisomer that came back (`got`, its configuration as the plugin reads it) is the one asked for (`asked`): no centre given
 * has the other sense, no double bond given is trans for cis or cis for trans - it may be said of the other atom at an end, which turns
 * it - and none of those the choice is of (`open`: the places the drawing leaves open) has come back with no configuration. One of the
 * others may have: two methyls on one end of a double bond are cis and trans alike.
 */
export function isAsAsked(got: IsomerConfiguration, asked: IsomerConfiguration, open: { atoms: readonly number[]; bonds: readonly number[] }): boolean {
  return (
    asked.centres.every((c) => {
      const g = got.centres.find((x) => x.atom === c.atom);
      return g ? g.sense * parity(g.neighbours) === c.sense * parity(c.neighbours) : !open.atoms.includes(c.atom);
    }) &&
    asked.doubles.every((d) => {
      const g = got.doubles.find((x) => x.bond === d.bond);
      return g ? (g.cis === d.cis) === (g.ends.filter((x) => d.ends.includes(x)).length !== 1) : !open.bonds.includes(d.bond);
    })
  );
}
