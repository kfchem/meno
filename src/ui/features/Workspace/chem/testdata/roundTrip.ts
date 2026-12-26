/**
 * Meno's own SMILES read back by Meno's own reader (the maintainer's ruling of 2026-12-03), for the tests that hold every structure the
 * page draws to it (../smilesRoundTrip.test.ts, ../smilesRoundTripBench.test.ts): a SMILES drawn as the page draws it, written as the page
 * writes it (`drawnWritten`), read strictly, and compared, atom by atom in the order the text writes them, with the drawing in the form
 * the writer takes it (`lentFormDrawn`: a lent bond between two main-group atoms with its charges, one to a metal an arrow from its donor).
 */
import { readSmiles } from "../../../../../lib/chem/smiles";
import { lentBond } from "../../../../../lib/chem/perception/lentBond";
import { ofTheStructure } from "../../../../../lib/chem/perception/graph";
import { valenceCounts } from "../../../../../lib/chem/perception/hydrogens";
import { smilesInput } from "../../../../../lib/layout/smilesInput";
import { drawnFromSmiles } from "../../utils/smilesDrawn";
import type { Model } from "../../store/types";
import { drawnWritten } from "../drawnSmiles";
import { lentFormDrawn } from "../identityOf";
import { undrawnHydrogens } from "../drawing";

/**
 * A SMILES as the page holds it: drawn (`drawnFromSmiles`), or, where the layout refuses it - one atom on another - its atoms and bonds
 * as the page takes them, unplaced, with no wedge.
 */
export function held(smiles: string): { model: Model; laid: boolean } {
  try {
    return { model: drawnFromSmiles(smiles), laid: true };
  } catch (e) {
    if (!/could not be laid out without putting one atom on another/.test((e as Error).message)) throw e;
  }
  const s = readSmiles(smiles);
  const input = smilesInput(smiles);
  const counts = valenceCounts(
    s.atoms.map((a) => ({ el: a.el, ...(a.charge ? { charge: a.charge } : {}) })),
    input.bonds.map((b) => ({ a: b.a, b: b.b, order: b.order })),
  );
  const written = (i: number) => (s.atoms[i].hs == null || s.atoms[i].hs === counts.hs[i] ? {} : { valence: Math.round(counts.drawn[i]) + s.atoms[i].hs! });
  const model = {
    atoms: s.atoms.map((a, i) => ({ id: i + 1, el: a.el, x: 0, y: 0, r: 0.9, ...(a.charge ? { charge: a.charge } : {}), ...(a.isotope ? { isotope: a.isotope } : {}), ...written(i) })),
    bonds: input.bonds.map((b, k) => ({ id: 1000 + k, a: b.a + 1, b: b.b + 1, order: b.order as 1 | 2 | 3 })),
  } as Model;
  return { model, laid: false };
}

/** A SMILES drawn as the page draws it, each bond the reader reads as lent (`<-`) drawn as an arrow from its donor. */
export function drawnWithArrows(smiles: string): Model {
  const model = drawnFromSmiles(smiles);
  const read = readSmiles(smiles);
  const lent = new Map(read.bonds.flatMap((b) => (b.coordination ? [[`${Math.min(b.a1, b.a2) + 1},${Math.max(b.a1, b.a2) + 1}`, b.a1 + 1] as const] : [])));
  return {
    ...model,
    bonds: model.bonds.map((b) => {
      const donor = lent.get(`${Math.min(b.a, b.b)},${Math.max(b.a, b.b)}`);
      return donor == null ? b : { ...b, a: donor, b: donor === b.a ? b.b : b.a, dative: true };
    }),
  };
}

/**
 * How a drawing's SMILES, as Meno writes it, reads back: null where it reads to the same atoms - element, charge, isotope, H as the page
 * counts them - and the same bonds - order, and the donor of each lent one - else what differs.
 */
export function roundTrip(model: Model): string | null {
  const { smiles, order } = drawnWritten(model);
  let read: ReturnType<typeof readSmiles>;
  try {
    read = readSmiles(smiles);
  } catch (e) {
    return `${smiles}: ${(e as Error).message}`;
  }
  const drawn = lentFormDrawn(model);
  const atomOf = new Map(drawn.atoms.map((a) => [a.id, a]));
  const hs = undrawnHydrogens(drawn);
  if (read.atoms.length !== order.length) return `${smiles}: ${read.atoms.length} atoms read, ${order.length} written`;
  for (const [i, r] of read.atoms.entries()) {
    const a = atomOf.get(order[i])!;
    const was = `${a.el} ${a.charge ?? 0} ${a.isotope ?? 0} H${hs.get(a.id) ?? 0}`;
    const is = `${r.el} ${r.charge ?? 0} ${r.isotope ?? 0} H${read.hydrogens[i]}`;
    if (was !== is) return `${smiles}: its atom ${i + 1} was ${was}, read ${is}`;
  }
  const bondsOf = (list: { p: number; q: number; kind: string }[]) => list.map(({ p, q, kind }) => `${Math.min(p, q)}-${Math.max(p, q)} ${kind}`).sort();
  const was = bondsOf(drawn.bonds.filter(ofTheStructure).map((b) => ({ p: b.a, q: b.b, kind: lentBond(b) ? `lent by ${b.a}` : String(b.order) })));
  const is = bondsOf(read.bonds.map((b) => ({ p: order[b.a1], q: order[b.a2], kind: b.coordination ? `lent by ${order[b.a1]}` : String(b.order) })));
  return was.join() === is.join() ? null : `${smiles}: bonds were ${was.filter((x) => !is.includes(x)).join(", ")}; read ${is.filter((x) => !was.includes(x)).join(", ")}`;
}

/**
 * Each SMILES of `list` that does not read back, with what differs - none where all do; and how many the layout refuses, held unplaced.
 * Every one of them must read: one that does not is said as such.
 */
export function notReadBack(list: readonly string[]): { differ: string[]; unplaced: number } {
  const differ: string[] = [];
  let unplaced = 0;
  for (const smiles of list) {
    try {
      readSmiles(smiles);
    } catch (e) {
      differ.push(`${smiles}: not read - ${(e as Error).message}`);
      continue;
    }
    const { model, laid } = held(smiles);
    if (!laid) unplaced++;
    const said = roundTrip(model);
    if (said) differ.push(said);
  }
  return { differ, unplaced };
}
