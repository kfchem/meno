/**
 * A molfile's or an RXN file's drawing as the app opens it on an empty page (hooks/useStructureEvents, ./io), each atom where the file has
 * it, about its middle - read here, where there is no file and no page: for what only shows it (src/web/workspace).
 */
import type { Molecule } from "../../../../lib/chem/molecule";
import { readCtfile } from "../../../../lib/io/ctfiles";
import type { Drawn } from "../store/types";
import { editorModelOf, openedPlace, schemeRead } from "./fileDrawn";
import { joinsSettled } from "./joinedParts";
import { linksRead, relationsOpened } from "./relations";

/**
 * The drawing `text`, a file of `kind` called `name`, holds: one structure or one reaction, whole, and flat. Refused in the reader's words
 * where it does not read, and where it holds more than one drawing shows - several records, or a molecule in 3D - never shown in part: that
 * refusal says that the app's page shows it (`onPage`).
 * `laidOut`: its molecules, each it gives no coordinates laid out (lib/io/unplaced `laidOutWhereUnplaced`).
 */
export function ctfileDrawn(text: string, kind: "mol" | "rxn", name: string, laidOut: (mols: readonly Molecule[]) => Molecule[]): Drawn {
  const read = readCtfile(kind, name, text, laidOut);
  if (read.molecules3d?.length) throw Object.assign(new Error(`${name} holds a molecule in 3D: only a flat drawing is shown here.`), { onPage: true });
  if (read.records || read.recordsLeftOut) throw Object.assign(new Error(`${name} holds more than one structure: only one is shown here.`), { onPage: true });
  const { dx, dy } = openedPlace(true, [], read);
  const model = linksRead(editorModelOf({ atoms: read.model.atoms.map((a) => ({ ...a, x: a.x + dx, y: a.y + dy })), bonds: read.model.bonds }));
  const { arrows, pluses } = schemeRead(read, dx, dy);
  return {
    ...joinsSettled({ atoms: model.atoms, bonds: model.bonds }),
    arrows: arrows.map((a, i) => ({ id: i + 1, ...a })),
    pluses: pluses.map((p, i) => ({ id: i + 1, ...p })),
    relations: relationsOpened((model as Drawn).relations, model).relations,
  };
}
