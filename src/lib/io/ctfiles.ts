/** Meno's reading of MOL, SD and RXN files (./structures, which gives it on, reads the others too), apart from what tells XYZ files' programs, which the plugins added say. */
import { buildEditorModelFromRXN, moleculesToEditorModel } from "../../utils/importers";
import type { Molecule } from "../chem/molecule";
import { readRxnfile } from "../chem/ctfile";
import { captionItem, cutShort, damaged, noMolecules, readCtRecords, unread } from "./ctRecords";
import type { StructureRead } from "./structures";

/**
 * What a MOL, SD or RXN file holds, as `readStructures` says of each. `laidOutWhereUnplaced`: its molecules, each it gives no coordinates
 * laid out (./unplaced) - handed in, so that what reads files with places alone runs without the layout engine.
 */
export function readCtfile(kind: "mol" | "sdf" | "rxn", filename: string, content: string, laidOutWhereUnplaced: (mols: readonly Molecule[]) => Molecule[]): StructureRead {
  const name = filename || "the file";
  if (kind === "rxn") {
    const reaction = readRxnfile(content);
    if (reaction.cut) throw cutShort(name);
    if (reaction.damaged) throw damaged(name, reaction.damaged);
    if (reaction.unread) throw unread(name, reaction.unread);
    // RXN format: uses pre-computed layout with arrow
    // (a molecule given no coordinates laid out before the scheme is: ./unplaced)
    const rxnLayout = buildEditorModelFromRXN(content, laidOutWhereUnplaced);
    if (!rxnLayout.model.atoms.length) throw noMolecules(name);
    return {
      model: rxnLayout.model,
      centroid: rxnLayout.centroid,
      ...(rxnLayout.arrow ? { arrow: rxnLayout.arrow } : {}),
      ...(rxnLayout.pluses ? { pluses: rxnLayout.pluses } : {}),
    };
  }
  // MOL and SD files: their records, each a drawing or a molecule in 3D
  const { read, noPlaces, items, flatAt, molecules3d, leftOut } = readCtRecords(kind, filename, content);
  // (a MOL or SD record given no coordinates: laid out, and flat whatever its header says - ./unplaced)
  const molecules = laidOutWhereUnplaced(read);
  const flat = flatAt.map((i) => molecules[i]);
  if (molecules3d.length && !flat.some((m) => m.atoms.length)) {
    return { model: { atoms: [], bonds: [] }, centroid: { x: 0, y: 0 }, molecules3d, ...leftOut };
  }
  const { model, centroid, records } = moleculesToEditorModel(flat, { laidOut: flatAt.every((i) => !molecules[i].atoms.length || noPlaces[i]) });
  // The MOL parser returns an empty molecule rather than nothing for
  // unrecognised text, so check atoms, not molecules.
  if (!model.atoms.length) throw noMolecules(name);
  // (those laid out just now, for the page to clear the labels at their metals: utils/io)
  const laidOut = records.flatMap((r, j) => (molecules[flatAt[j]] !== read[flatAt[j]] && r.atoms.length ? [r.atoms] : []));
  // (several records with atoms: each one's atoms and title, for a stack of them)
  const held = records.filter((r) => r.atoms.length);
  // (a record's text with its structure - each record a structure of its own on the page, not a stack's)
  const captions = held.length > 1 ? [] : records.flatMap((r, j) => {
    const text = r.atoms.length ? captionItem(items[flatAt[j]]) : null;
    return text ? [{ atoms: r.atoms, text }] : [];
  });
  return { model, centroid, ...(held.length > 1 ? { records: held } : {}), ...(laidOut.length ? { laidOut } : {}), ...(captions.length ? { captions } : {}), ...(molecules3d.length ? { molecules3d } : {}), ...leftOut };
}
