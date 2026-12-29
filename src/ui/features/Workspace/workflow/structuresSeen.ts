/** A set's structures as the table its column shows. */
import type { WorkspaceDocument } from "../document";
import type { WorkflowSet } from "../store/types";
import type { DrawnEntry } from "./entries";
import { structuresAsTable, structuresTableSeen } from "./structuresTable";
import type { ConstitutionOf, Table } from "../../../../lib/table";
import { setStructures } from "./setsLaid";

/** A set of structures drawn as a table (structuresTable): every structure it holds (`setStructures`), each row's id the set's and its place. */
export function setStructuresTable(doc: Pick<WorkspaceDocument, "model" | "molecules3d" | "pictures"> & Partial<Pick<WorkspaceDocument, "arrows" | "pluses">>, set: WorkflowSet, constitutionOf?: ConstitutionOf): Table {
  return tableOf(setStructures(doc, set), set, constitutionOf);
}
const tableOf = (entries: readonly DrawnEntry[], set: WorkflowSet, constitutionOf?: ConstitutionOf): Table => structuresAsTable(entries, (k) => `structure:${set.id}#${k}`, constitutionOf);
/** A set's table as the column shows it (structuresTable `structuresTableSeen`): a structure's state told where a step gave the set, or the record says one. */
export function setStructuresSeen(doc: Parameters<typeof setStructures>[0], set: WorkflowSet, constitutionOf?: ConstitutionOf): Table {
  const entries = setStructures(doc, set);
  return structuresTableSeen(tableOf(entries, set, constitutionOf), (k) => !!set.made || entries[k].record?.status != null);
}
