import { useMemo } from "react";
import { WHAT_COLUMN, type TableColumn } from "../../../../lib/table";
import { useEditor, useEditorStore } from "../store";
import type { WorkflowSet } from "../store/types";
import { setName } from "./doers";
import { SMILES_DRAWING_COLUMN, SMILES_RECORD_COLUMN } from "./structuresTable";
import { setStructuresSeen } from "./structuresSeen";
import TableInFull from "./TableInFull";
import { constitutionKnown, useIdentitiesAnswered } from "../chem/identityOff";

/** SMILES's column is the widest. */
const widthOf = (c: TableColumn) => (c.name === SMILES_RECORD_COLUMN || c.name === SMILES_DRAWING_COLUMN ? "minmax(224px, 2fr)" : undefined);
/** (its id and what it is, said by # and on pointing: not columns of their own) */
const hidden = (c: TableColumn) => c.kind === "entry" || c.name === WHAT_COLUMN;

/**
 * A set of structures drawn read as a table in the column (docs/WORKFLOWS.md,
 * *A structures set as a table*): a row for each structure it holds - on
 * the page and off it, all of them - its place, its number where that is
 * another, its SMILES, its state where it has one to tell, why it was set
 * aside where it was, and each value its record holds, under its own name
 * and unit (./TableInFull).
 */
export default function StructuresTableBody({ set }: { set: WorkflowSet }) {
  const store = useEditorStore();
  const steps = useEditor((s) => s.steps);
  // (of a stack of drawings, every record: what the set holds, and a step takes)
  const model = useEditor((s) => s.fullModel);
  // (worked out again as the set changes, or the drawing it reads)
  // (a structure's record read as it stands now, its identity worked out off the drawing thread: the table made again as each answer lands)
  const answered = useIdentitiesAnswered((s) => s.answered);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `answered` is what makes it again
  const table = useMemo(() => setStructuresSeen({ ...store.getState(), model }, set, constitutionKnown), [store, model, set, answered]);
  return <TableInFull name={setName(set, steps)} table={table} row="structure" place="Its place in the set, in the step's order" of={set} hidden={hidden} width={widthOf} />;
}
