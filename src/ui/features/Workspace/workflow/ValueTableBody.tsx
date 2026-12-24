import type { Table } from "../../../../lib/table";
import { useEditor } from "../store";
import type { WorkflowSet } from "../store/types";
import { setName } from "./doers";
import TableInFull from "./TableInFull";

/**
 * A set that holds a table read in full in the column (docs/WORKFLOWS.md,
 * *Tables*): every row and every column of what its frame on the page shows
 * the first of (./ValueBody `TableBody`).
 */
export default function ValueTableBody({ set, table }: { set: WorkflowSet; table: Table }) {
  const steps = useEditor((s) => s.steps);
  return <TableInFull name={setName(set, steps)} table={table} row="row" place="Its place in the table" of={table} />;
}
