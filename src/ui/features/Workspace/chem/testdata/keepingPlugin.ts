/**
 * A stand-in for a plugin that makes stereoisomers and conformers, for tests, answering as versions still installed do: what it made of a
 * request it keeps and gives again for one that looks the same to it, and the configuration of a double bond is not among what it looks at -
 * only the blocks, the centres, and how many are asked. And a wavy bond stands over what is given beside it: a double bond is left with no
 * configuration, a centre is given one way whichever was asked.
 */
import type { ChemClient } from "../../../../../lib/roles/client";
import type { ConfiguredCentre, ConfiguredDouble, IsomerConfiguration } from "../../../../../lib/chem/perception/stereo/configuration";

type Asked = { molblocks?: string[]; molblock?: string; configured?: IsomerConfiguration; isomers?: IsomerConfiguration[]; open?: { atoms: number[]; bonds: number[] }; most?: number; drawings?: boolean };
type Drawn = { order: number; a: number; b: number; marked: boolean };

/** The bonds of V3000 blocks, one block after another: each one's order, its atoms, and whether it is marked as not known (CFG=2). */
function bondsIn(molblocks: readonly string[]): Drawn[] {
  let before = 0;
  return molblocks.flatMap((b) => {
    const own = [...b.matchAll(/^M {2}V30 \d+ (\d) (\d+) (\d+)( .*)?$/gm)].map((m) => ({ order: Number(m[1]), a: before + Number(m[2]) - 1, b: before + Number(m[3]) - 1, marked: / CFG=2\b/.test(m[4] ?? "") }));
    before += Number(/COUNTS (\d+)/.exec(b)![1]);
    return own;
  });
}

/** What it takes `given` for on such blocks. */
function taken(bonds: readonly Drawn[], given: IsomerConfiguration): IsomerConfiguration {
  const wavyAt = (atom: number) => bonds.some((b) => b.order === 1 && b.marked && (b.a === atom || b.b === atom));
  return {
    centres: given.centres.map((c): ConfiguredCentre => (wavyAt(c.atom) ? { ...c, sense: 1 } : c)),
    doubles: given.doubles.filter((d) => !wavyAt(bonds[d.bond].a) && !wavyAt(bonds[d.bond].b)),
  };
}

/** Every configuration of the double bonds of `open` that `given` leaves out, with `given`: a wavy bond beside one leaves it none. */
function everyWay(bonds: readonly Drawn[], given: IsomerConfiguration, open: readonly number[]): IsomerConfiguration[] {
  const beside = (atom: number, not: number) => bonds.flatMap((b) => (b.a === atom && b.b !== not ? [b.b] : b.b === atom && b.a !== not ? [b.a] : []))[0];
  const rest = open.filter((k) => !given.doubles.some((d) => d.bond === k));
  return rest.reduce<IsomerConfiguration[]>((ways, k) => {
    const { a, b } = bonds[k];
    const way = (cis: boolean): ConfiguredDouble => ({ bond: k, ends: [beside(a, b), beside(b, a)], cis });
    return ways.flatMap((c) => [true, false].map((cis) => ({ ...c, doubles: [...c.doubles, way(cis)] })));
  }, [given]).map((c) => taken(bonds, c));
}

/** The plugin, and what it was asked. */
export function keepingPlugin() {
  const kept = new Map<string, IsomerConfiguration[]>();
  const asked: { op: string; args: Asked }[] = [];
  const chem = {
    request: async (op: string, args: Asked) => {
      asked.push({ op, args });
      const molblocks = args.molblocks ?? [args.molblock!];
      const bonds = bondsIn(molblocks);
      if (op === "conformers") return { isomers: args.isomers!.map((c) => ({ taken: taken(bonds, c) })) };
      if (op !== "stereoisomers") throw new Error(`no ${op} here`);
      const key = JSON.stringify([molblocks, args.configured!.centres, args.most]);
      if (!kept.has(key)) kept.set(key, everyWay(bonds, args.configured!, args.most === 1 ? [] : args.open!.bonds).slice(0, args.most));
      const made = kept.get(key)!;
      const read = (c: IsomerConfiguration): IsomerConfiguration => ({ centres: c.centres.filter((x) => args.open!.atoms.includes(x.atom)), doubles: c.doubles.filter((x) => args.open!.bonds.includes(x.bond)) });
      const name = molblocks[0].split("\n")[0];
      return { isomers: made.map((c) => ({ configured: read(c), smiles: JSON.stringify(c), ...(args.drawings ? { molblock: `${name}\n${JSON.stringify(c)}`, configuration: c } : {}) })), free: false };
    },
  } as unknown as ChemClient;
  return { chem, asked };
}
