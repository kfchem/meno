/**
 * The mark "which donors are next to each other is not given" (./arrangement) in a MOL, SD or RXN file: written as data on its centre, and
 * read back as the mark (lib/chem/arrangementSgroup), so that a file never states an arrangement its drawing says nobody gave. Pure.
 */
import { NOT_GIVEN_FIELD, saysNotGiven } from "../../../../lib/chem/arrangementSgroup";
import { greatest } from "../../../../lib/chem/lists";
import type { SgroupMark } from "../../../../lib/chem/molecule";
import type { WriterModel } from "../../../../lib/chem/molWriter";
import { arrangedCentre } from "../../../../lib/chem/perception/elements";
import type { Model } from "../store/types";
import { arrangementAs, arrangementMarked, arrangementSaid } from "./arrangement";

/** `written`, the drawing `model` as a file is to hold it, with each centre still marked so said to be: `written` itself where there is none. */
export function notGivenWritten(written: WriterModel, model: Model): WriterModel {
  const open = new Set(model.atoms.flatMap((a) => (arrangementMarked(a, model.atoms, model.bonds) ? [a.id] : [])));
  if (!open.size) return written;
  let next = greatest([...written.atoms, ...written.atoms.flatMap((a) => a.sgroups ?? []), ...model.bonds].map((x) => x.id)) + 1;
  const mark = (): SgroupMark => ({ id: next++, type: "DAT", field: NOT_GIVEN_FIELD });
  return { ...written, atoms: written.atoms.map((a) => (open.has(a.id) ? { ...a, sgroups: [...(a.sgroups ?? []), mark()] } : a)) };
}

/** `model`, a file read, with each centre its file says that of marked so. On an atom that is no such centre now - changed by another program - the words stay data. */
export function notGivenRead(model: Model): Model {
  if (!model.atoms.some((a) => a.sgroups?.some(saysNotGiven))) return model;
  const donors = (id: number) => model.bonds.filter((b) => b.a === id || b.b === id).length;
  return {
    ...model,
    atoms: model.atoms.map((a) => {
      if (!a.sgroups?.some(saysNotGiven) || !arrangedCentre(a.el, donors(a.id))) return a;
      const { sgroups, ...rest } = a;
      const others = sgroups!.filter((g) => !saysNotGiven(g));
      return { ...rest, ...(others.length ? { sgroups: others } : {}), unsure: { said: [arrangementSaid(a.el)], as: arrangementAs(a, model.atoms, model.bonds) } };
    }),
  };
}
