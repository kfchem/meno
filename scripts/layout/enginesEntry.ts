/**
 * What `npm run layout-engines` (./engines.ts) runs in each engine, built into one plain script: every molecule it is handed drawn as
 * layout-drawings draws it - a SMILES read by fromSmiles and laid out by layout2D, a complex's label placed by placedAbbreviation at a
 * bond length of 1 - and each number of the drawing written out to the last bit, one line a molecule.
 *
 * It runs in a bare engine too, which has no console and no modules: the molecules come in a global the script sets in front of it
 * (`menoAsked`), and the lines go out by the engine's own `print` where there is one.
 */
import { placedAbbreviation } from "../../src/lib/chem/abbreviationPlace";
import { layout2D } from "../../src/lib/layout/engine";
import { fromSmiles } from "../../src/lib/layout/testdata/fromSmiles";

/** A molecule to draw, from one of the lists. */
export type Asked = {
  list: string;
  name: string;
  smiles?: string;
  label?: string;
};

/** One molecule's drawing, each number as the 16 hex digits of its bits. */
export type ExactDrawing = {
  list: string;
  name: string;
  /** Each atom's place, depth (or null) and whether it is drawn solid. */
  atoms?: {
    el: string;
    x: string;
    y: string;
    depth: string | null;
    solid: boolean;
  }[];
  /** Each H the engine draws, on its atom. */
  hydrogens?: { on: number; x: string; y: string }[];
  /** Each wedge, from its narrow end. */
  wedges?: string[];
  error?: string;
  /** How long the drawing took, in milliseconds (a whole number: the bare engine's clock). */
  ms: number;
};

const BITS = new DataView(new ArrayBuffer(8));
/** A number's bits, as hex: two numbers are the same to the last bit where these are. */
export function bitsOf(v: number): string {
  BITS.setFloat64(0, v);
  return BITS.getUint32(0).toString(16).padStart(8, "0") + BITS.getUint32(4).toString(16).padStart(8, "0");
}

function drawn(m: Asked): ExactDrawing {
  const t = Date.now();
  try {
    if (m.smiles) {
      const g = fromSmiles(m.smiles);
      const out = layout2D(g);
      return {
        list: m.list,
        name: m.name,
        atoms: g.atoms.map((a, i) => ({
          el: a.el,
          x: bitsOf(out.x[i]),
          y: bitsOf(out.y[i]),
          depth: out.depth[i] == null ? null : bitsOf(out.depth[i]!),
          solid: !!out.solid[i],
        })),
        hydrogens: out.hydrogens.map((h) => ({
          on: h.on,
          x: bitsOf(h.at.x),
          y: bitsOf(h.at.y),
        })),
        wedges: out.wedges.map((w) => `${w.from}>${w.to}:${w.stereo}`),
        ms: Date.now() - t,
      };
    }
    const s = placedAbbreviation(m.label!, null, 1);
    if (!s)
      return {
        list: m.list,
        name: m.name,
        error: "label not read",
        ms: Date.now() - t,
      };
    return {
      list: m.list,
      name: m.name,
      atoms: s.atoms.map((a) => ({
        el: a.el,
        x: bitsOf(a.x),
        y: bitsOf(a.y),
        depth: a.z == null ? null : bitsOf(a.z),
        solid: !!a.stereoCentre,
      })),
      hydrogens: [],
      wedges: s.bonds.flatMap((b) =>
        b.stereo === "up" || b.stereo === "down" ? [`${b.narrow ?? b.a1}>${(b.narrow ?? b.a1) === b.a1 ? b.a2 : b.a1}:${b.stereo}`] : [],
      ),
      ms: Date.now() - t,
    };
  } catch (e) {
    return { list: m.list, name: m.name, error: String(e), ms: Date.now() - t };
  }
}

const g = globalThis as {
  menoAsked?: Asked[];
  print?: (line: string) => void;
  process?: unknown;
};
const say = typeof g.print === "function" && g.process === undefined ? g.print : (line: string) => console.log(line);
for (const m of g.menoAsked ?? []) say(JSON.stringify(drawn(m)));
