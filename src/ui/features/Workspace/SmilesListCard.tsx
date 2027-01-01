import { useState } from "react";
import { listedAgain, type ListedSmiles, type SmilesList } from "./utils/smilesList";
import FoundCard, { FoundFormula, FoundNote, FoundRow, useFoundRows } from "./FoundCard";

/** A row's height: its name, and its SMILES under it. */
const ROW_PX = 48;
/** How many columns left out are named. */
const NAMED = 3;

/** What of the text is not in the rows: its heading line, and the columns that are neither a SMILES nor a name. */
export function leftOfList({ heading, left }: Pick<SmilesList, "heading" | "left">): string[] {
  const n = left.named.length + left.more;
  const named = left.named.slice(0, NAMED);
  const more = n - named.length;
  const which = [...named, ...(more && named.length ? [`${more} more`] : [])];
  const columns = !named.length
    ? n === 1 ? "1 other column is left out." : `${n} other columns are left out.`
    : `${n === 1 ? "Another column is" : "Other columns are"} left out: ${which.length > 1 ? `${which.slice(0, -1).join(", ")} and ${which[which.length - 1]}` : which[0]}.`;
  return [...(heading ? [`The first line is left out as a heading: ${heading.replace(/[.:]+$/, "")}.`] : []), ...(n ? [columns] : [])];
}

/**
 * The structures of a list of SMILES pasted on the page (utils/smilesList), before any is placed: each with its name - to be changed -,
 * its formula and its SMILES, one that does not read unticked with why, its SMILES a field to put it right in - read again as it is typed,
 * and ticked as it reads; those ticked placed as a set, laid out, as one step, or the list put on the page as words (./FoundCard).
 */
export default function SmilesListCard({ list, onPlace, onText, onCancel }: { list: SmilesList; onPlace: (chosen: ListedSmiles[]) => void; onText: () => void; onCancel: () => void }) {
  const [rows, setRows] = useState(list.rows);
  // (one that does not read is not ticked, and its tick cannot be put)
  const { ticked, names, tick, rename } = useFoundRows(rows.map((r) => ({ ticked: !r.why, name: r.name })));
  const chosen = () => rows.flatMap((r, i) => (ticked[i] ? [{ ...r, smiles: r.smiles.trim(), name: names[i].trim() }] : []));
  const retype = (i: number, smiles: string) => {
    const now = listedAgain(rows[i], smiles);
    setRows((all) => all.map((r, k) => (k === i ? now : r)));
    // (ticked as it comes to read, not again where the person took that tick away)
    if (!now.why !== !rows[i].why) tick(i, !now.why);
  };
  const unread = rows.filter((r) => r.why).length;
  const said = [...(unread ? [`${unread} of ${rows.length} lines ${unread === 1 ? "does" : "do"} not read as a SMILES.`] : []), ...leftOfList(list)];
  return (
    <FoundCard
      id="smiles-list"
      title={list.of === "names" ? "Structures from names" : "Structures from SMILES"}
      rows={rows.length}
      rowPx={ROW_PX}
      row={(i) => {
        const r = rows[i];
        return (
          <FoundRow name={names[i]} called={names[i].trim() || r.smiles} ticked={ticked[i]} placeless={!!r.why} onTick={(on) => tick(i, on)} onName={(name) => rename(i, name)} beside={<FoundFormula formula={r.formula} />}>
            <div className="flex gap-2 text-xs">
              {/* (one that did not read as the list came is open to the hand, and stays so once it does) */}
              {list.rows[i].why ? (
                <input
                  className="min-w-0 w-3/5 shrink-0 bg-white rounded px-1 -mx-1 text-gh-black outline-none ring-1 ring-gh-line focus:ring-accel-base placeholder:text-gh-gray truncate"
                  aria-label="SMILES"
                  placeholder="SMILES"
                  spellCheck={false}
                  autoCorrect="off"
                  autoCapitalize="off"
                  autoComplete="off"
                  value={r.smiles}
                  onChange={(e) => retype(i, e.target.value)}
                />
              ) : (
                <span className="min-w-0 truncate text-gh-gray" title={r.smiles}>
                  {r.smiles}
                </span>
              )}
              {r.why && (
                <span className="min-w-0 truncate text-accel-accent" title={r.why}>
                  {r.why}
                </span>
              )}
            </div>
          </FoundRow>
        );
      }}
      note={said.length > 0 && <FoundNote>{said.join(" ")}</FoundNote>}
      placing={ticked.filter(Boolean).length}
      onPlace={() => onPlace(chosen())}
      onText={onText}
      onCancel={onCancel}
    />
  );
}
