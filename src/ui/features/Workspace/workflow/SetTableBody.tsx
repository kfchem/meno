import { useMemo, useRef } from "react";
import { DIGITS, ABOVE_DECIMALS, numberText } from "../../../../lib/calc/results";
import { ROOM_TEMPERATURE } from "../../../../lib/units";
import { useEditor, useEditorStore } from "../store";
import type { Molecule3D, WorkflowSet } from "../store/types";
import ColumnTable, { type ShownColumn } from "./ColumnTable";
import { setName } from "./doers";
import { holdsOf, setMolecules } from "./entries";
import { aboveSaid, chosenMolecules, foundColumns, tableRows, type FoundColumn, type TableRow } from "./setTable";
import { COPIES_WHY } from "./copies";
import { SYMMETRY_UNKNOWN } from "./forms";
import { cellText, decimalsInFull, headOf, numbersWidth, textWidth } from "./tableText";

/** The share of a compound a conformer is, as its molecule's chip writes one: "61.2", in per cent. */
const SHARE_DECIMALS = 1;

const numberOf = (v: number | undefined, decimals: number) => (v == null ? "" : numberText(v, decimals));
/** A number worked out for the table, copied as it is shown, its minus a hyphen. */
const asShown = (v: number | undefined, decimals: number) => (v == null ? "" : v.toFixed(decimals));

/** What the shares are of: those the step that made the set gave, and those of the energies at room temperature, as a chip shows them. */
function sharesAt(rows: readonly TableRow[]): string {
  const shared = rows.filter((r) => r.share != null || r.copies);
  const given = shared.filter((r) => r.molecule.shares?.length === 1 + (r.molecule.frames?.length ?? 0)).length;
  const own = `by its energy at ${ROOM_TEMPERATURE} K`;
  return !given ? own : given < shared.length ? `as the step that made the set gave it, or else ${own}` : "as the step that made the set gave it";
}

/** Said of these rows' shares, or their numbers of forms, where a compound's are without its conformers' own symmetry. */
const untoldSaid = (rows: readonly TableRow[]): string => (rows.some((r) => r.molecule.symmetryNumbers === "unknown") ? ` - of a compound with ${SYMMETRY_UNKNOWN}` : "");

/** What the numbers of forms are: beside the others of a compound, or as a search counted them. */
function formsSaid(rows: readonly TableRow[]): string {
  const counted = rows.filter((r) => r.degeneracy != null);
  const search = counted.filter((r) => r.molecule.countsFrom === "search").length;
  const beside = "Equal forms of it, beside the others of its compound: by its symmetry, and with its mirror image where that is counted in";
  const found = "how many forms of it its search found alike";
  const said = !search ? beside : search < counted.length ? `${beside} - or ${found}` : `${found.charAt(0).toUpperCase()}${found.slice(1)}`;
  return `${said}${untoldSaid(counted)}`;
}

/**
 * A set's columns after its place, as its rows have them: in a conformer
 * set its compound and conformer; its name; its energy, in hartrees, and
 * above its compound's lowest, in kcal/mol; its share, where its chip
 * shows one; why it did not finish; how many forms of it were found alike;
 * what worked its energy out; and each property found of it (setTable
 * `foundColumns`).
 */
function columnsOf(rows: readonly TableRow[], found: readonly FoundColumn[]): ShownColumn<TableRow>[] {
  const has = (k: keyof TableRow) => rows.some((r) => r[k] != null);
  const above = aboveSaid(rows);
  const from = (r: TableRow) => (r.energy != null ? r.from || "not stated" : "");
  const own: (ShownColumn<TableRow> | false)[] = [
    has("compound") && { key: "compound", name: "Compound", title: "Its compound, by its letter in the set", width: "6rem", value: (r) => r.compound ?? null, text: (r) => r.compound ?? "" },
    has("number") && { key: "number", name: "Conformer", title: "Its number among its compound's conformers", width: "6rem", numeric: true, value: (r) => r.number ?? null, text: (r) => (r.number != null ? String(r.number) : "") },
    has("name") && { key: "name", name: "Name", title: "Its name", width: textWidth("Name", rows.map((r) => r.name ?? "")), value: (r) => r.name ?? null, text: (r) => r.name ?? "" },
    has("energy") && { key: "energy", name: "E (Eh)", title: "Its energy, in hartrees", width: "7rem", numeric: true, value: (r) => r.energy ?? null, text: (r) => numberOf(r.energy, DIGITS.energy) },
    has("above") && {
      key: "above",
      name: above ? "ΔE (kcal/mol)*" : "ΔE (kcal/mol)",
      title: `Its energy above its compound's lowest, in kcal/mol, among energies worked out the same way${above ? ` - ${above}` : ""}`,
      width: "8rem",
      numeric: true,
      value: (r) => r.above ?? null,
      text: (r) => numberOf(r.above, ABOVE_DECIMALS),
      copied: (r) => asShown(r.above, ABOVE_DECIMALS),
    },
    (has("share") || has("copies")) && {
      key: "share",
      name: "Share (%)",
      title: `Its share of its compound's conformers, ${sharesAt(rows)}${rows.some((r) => r.copies === true) ? ` - none where ${COPIES_WHY}` : ""}${untoldSaid(rows.filter((r) => r.share != null && !r.molecule.shares))}`,
      width: "6rem",
      numeric: true,
      value: (r) => r.share ?? null,
      text: (r) => (r.share != null ? numberText(r.share * 100, SHARE_DECIMALS) : ""),
      copied: (r) => (r.share != null ? asShown(r.share * 100, SHARE_DECIMALS) : ""),
    },
    has("failed") && { key: "failed", name: "Failed", title: "Where it did not finish: why, in words - its energy no result", width: textWidth("Failed", rows.map((r) => r.failed ?? "")), quiet: true, value: (r) => r.failed ?? null, text: (r) => r.failed ?? "" },
    // (its place kept while its compound's symmetry is still being measured, where it has counts: empty until then)
    (has("degeneracy") || rows.some((r) => r.molecule.degeneracies)) && { key: "degeneracy", name: "Alike", title: formsSaid(rows), width: "5rem", numeric: true, value: (r) => r.degeneracy ?? null, text: (r) => (r.degeneracy != null ? String(r.degeneracy) : "") },
    has("energy") && { key: "from", name: "From", title: "What worked its energy out", width: textWidth("From", rows.map(from)), quiet: true, value: (r) => from(r) || null, text: from },
  ];
  return [
    ...own.filter((c) => c !== false),
    ...found.map(({ key, column, title, values }): ShownColumn<TableRow> => {
      const decimals = decimalsInFull(column, values);
      const numeric = column.kind === "number";
      const name = headOf(column);
      return { key: `found ${key}`, name, title, width: numeric ? numbersWidth(name) : textWidth(name, values.map((v) => cellText(v))), numeric, value: (r) => values[r.at], text: (r) => cellText(values[r.at], decimals) };
    }),
  ];
}

/** Whether two lists hold the same molecules, but for where they stand on the page: what a table reads of them is the same. */
const sameHeld = (a: readonly Molecule3D[], b: readonly Molecule3D[]) =>
  a.length === b.length &&
  a.every((m, k) => {
    const o = b[k];
    if (m === o) return true;
    const keys = new Set([...Object.keys(m), ...Object.keys(o)] as (keyof Molecule3D)[]);
    return [...keys].every((x) => x === "at" || m[x] === o[x]);
  });

/** The molecules in 3D a set holds, on the page or off it: the same list while they are the same - not another as one is moved. */
function useHeld(set: WorkflowSet): readonly Molecule3D[] {
  const store = useEditorStore();
  const molecules3d = useEditor((s) => s.molecules3d);
  const model = useEditor((s) => s.model);
  const last = useRef<readonly Molecule3D[]>([]);
  return useMemo(() => {
    const now = setMolecules({ ...store.getState(), molecules3d, model }, set);
    if (now !== last.current && !sameHeld(now, last.current)) last.current = now;
    return last.current;
  }, [store, molecules3d, model, set]);
}

/**
 * A set of molecules in 3D read as a table in the column
 * (docs/WORKFLOWS-FOUNDATION.md, *What a set shows*), whether they lie on
 * the page or are held off it: a row for each entry, in the step's order,
 * with what was found of it (./ColumnTable: sorted, chosen, copied) - and,
 * of a set held off the page, *Put on the page* puts the rows chosen there,
 * each a molecule of its own, as a set of their own beside it.
 */
export default function SetTableBody({ set }: { set: WorkflowSet }) {
  const store = useEditorStore();
  const steps = useEditor((s) => s.steps);
  const held = useHeld(set);
  const conformers = holdsOf(store.getState(), set) === "conformers";
  const rows = useMemo(() => tableRows(held, conformers ? "conformers" : "molecules"), [held, conformers]);
  const found = useMemo(() => foundColumns(rows), [rows]);
  const columns = useMemo(() => columnsOf(rows, found.columns), [rows, found]);
  const name = setName(set, steps);
  const above = aboveSaid(rows);
  const n = rows.length;

  const putOnPage = (chosen: ReadonlySet<number>) => {
    const ms = chosenMolecules(rows, chosen);
    const id = store.getState().placeAsSet(ms, { x: set.x1 + (set.x1 - set.x0) / 2, y: (set.y0 + set.y1) / 2 }, `From ${name}`);
    const made = id != null ? store.getState().sets.find((b) => b.id === id) : undefined;
    if (made) store.getState().requestShow(made);
  };

  return (
    <ColumnTable
      name={name}
      rows={rows}
      columns={columns}
      place={set.made ? "Its place in the set, in the step's order" : "Its place in the set"}
      said={`${n.toLocaleString("en-US")} ${conformers ? "conformer" : "molecule"}${n === 1 ? "" : "s"}`}
      note={[above ? `ΔE ${above}` : "", found.left.length ? `${found.left.length} not a column` : ""].filter(Boolean).join(" · ")}
      tip={found.left.map((l) => `${l.column}: ${l.why}`).join("\n")}
      of={rows}
      actions={
        set.collection
          ? (chosen) => (
              <button onClick={() => putOnPage(chosen)} disabled={!chosen.size} className="h-7 shrink-0 rounded-md px-2 transition-colors duration-150 ease-meno enabled:hover:bg-gh-base disabled:text-gh-gray">
                Put on the page
              </button>
            )
          : undefined
      }
    />
  );
}
