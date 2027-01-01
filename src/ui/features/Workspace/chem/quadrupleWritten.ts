/**
 * What is said of a quadruple bond where it is written for another program: no kind of file here has one, and each is written as a triple
 * bond with data on its two atoms (lib/chem/quadrupleSgroup), which Meno reads back between two metals alone. A file says it as it is saved,
 * a copy as it is made: the same MOL file goes with both.
 */
import { isQuadruple } from "../../../../lib/chem/perception/graph";
import { readsQuadruple } from "../../../../lib/chem/quadrupleSgroup";
import type { Carried3D, Drawn, Model, Molecule3D } from "../store/types";
import { bondsAt } from "../utils/molecule3d";
import { seenDrawing } from "../utils/stacks";
import { labelsDrawnOut } from "./identityOf";

/** A drawing with its molecules in 3D, as they are written. */
type Written = Model & Pick<Drawn, "held"> & { molecules3d?: readonly (Pick<Molecule3D, "atoms" | "bonds"> & Partial<Pick<Carried3D, "frames" | "frame" | "bondsFrom">>)[] };

/** Whether each quadruple bond of a drawing is read back from a file as one, by the elements it joins, those within a group's label with them, the labels drawn out as a file has them. */
function ofDrawing(m: Model): boolean[] {
  if (![...m.bonds, ...m.atoms.flatMap((a) => a.abbrev?.bonds ?? [])].some(isQuadruple)) return [];
  const { atoms, bonds } = labelsDrawnOut(m);
  const el = new Map(atoms.map((a) => [a.id, a.el]));
  return bonds.filter(isQuadruple).map((b) => readsQuadruple(el.get(b.a) ?? "", el.get(b.b) ?? ""));
}

/** The same of molecules in 3D, each in the frame it shows. */
const of3d = (molecules: Written["molecules3d"] = []): boolean[] =>
  molecules.flatMap((m) => bondsAt(m, m.frame).filter(isQuadruple).map((b) => readsQuadruple(m.atoms[b.a1].el, m.atoms[b.a2].el)));

/**
 * What a MOL, SD or RXN file says of the quadruple bonds in what is written (`drawn`; `every`, an SD file's: its molecules in 3D and the
 * structures held off the page too). None where there is no such bond.
 */
export function quadrupleSaid(drawn: Written, every: boolean): string | null {
  const back = every ? [...[drawn, ...Object.values(drawn.held ?? {}).flat()].flatMap(ofDrawing), ...of3d(drawn.molecules3d)] : ofDrawing(seenDrawing(drawn));
  const n = back.length;
  if (!n) return null;
  const one = n === 1;
  const again = back.every(Boolean)
    ? `Meno opens ${one ? "it" : "them"} as quadruple again, and another program may show ${one ? "a triple bond" : "triple bonds"}`
    : back.some(Boolean)
      ? "Meno opens those between two metals as quadruple again, and the others, as another program may all of them, as triple bonds"
      : `Meno, as another program may, opens ${one ? "it as a triple bond" : "them as triple bonds"}, since only one between two metals is read as quadruple`;
  return `This kind of file has no quadruple bond. ${one ? "The one here was written as a triple bond with a note on it" : `The ${n.toLocaleString("en-US")} here were written as triple bonds, each with a note on it`}: ${again}.`;
}

/** The same of a copy (utils/copyPaste `clipItems`), whose MOL file is of what is drawn, or, of molecules in 3D alone, of those: pasted in Meno, from its own record, each is as it was. */
export function quadrupleCopied(part: Written): string | null {
  const n = (part.atoms.length ? ofDrawing(part) : of3d(part.molecules3d)).length;
  if (!n) return null;
  return n === 1
    ? "Pasted in Meno, the bond is quadruple as here. Another program may show a triple bond."
    : `Pasted in Meno, the ${n.toLocaleString("en-US")} bonds are quadruple as here. Another program may show triple bonds.`;
}
