import { formulaOf, type CoordinateStructure } from "../../../lib/io/coordinates";
import FoundCard, { FoundFormula, FoundNote, FoundRow, useFoundRows } from "./FoundCard";

/**
 * The structures found in coordinates pasted, dropped or selected in a PDF
 * (lib/io/coordinates), before any is placed: each with its name - to be
 * changed - its atoms and formula, and what looks wrong; those ticked
 * placed in 3D, a set of them, as one step (./FoundCard). Atoms mixed with another column's cannot be ticked. Text
 * pasted on the page may go there as words instead (`onText`).
 */
/** A structure not to be placed: its atoms mixed with another column's, a line among them that does not read, or a table only a plugin not added reads. */
const placeless = (s: CoordinateStructure) => !!s.mixed || !!s.broken?.length || !!s.unread;

export default function CoordinatesCard({
  structures,
  onPlace,
  onText,
  onCancel,
}: {
  structures: CoordinateStructure[];
  onPlace: (chosen: { structure: CoordinateStructure; name: string }[]) => void;
  onText?: () => void;
  onCancel: () => void;
}) {
  const { ticked, names, tick, rename } = useFoundRows(structures.map((s) => ({ ticked: !placeless(s), name: s.name })));
  const chosen = structures.flatMap((structure, i) => (ticked[i] && !placeless(structure) ? [{ structure, name: names[i].trim() || structure.name }] : []));
  return (
    <FoundCard
      id="coordinates"
      title="3D structures"
      rows={structures.length}
      row={(i) => {
        const s = structures[i];
        return (
          <FoundRow
            name={names[i]}
            unnamed={s.name || undefined}
            ticked={ticked[i]}
            placeless={placeless(s)}
            onTick={(on) => tick(i, on)}
            onName={(name) => rename(i, name)}
            beside={
              <>
                <span className="shrink-0 text-gh-gray tabular-nums">{s.atoms.length === 1 ? "1 atom" : `${s.atoms.length} atoms`}</span>
                <FoundFormula formula={formulaOf(s.atoms)} />
              </>
            }
          >
            {s.notes.length > 0 && <div className="text-xs text-gh-gray truncate">{s.notes.join(" · ")}</div>}
            {s.continues && s.continues.length > 0 && <div className="text-xs text-gh-gray">{`Continues across a page break (${s.continues.join(", ")})`}</div>}
            {s.skipped && s.skipped.length > 0 && (
              <div className="text-xs text-gh-gray truncate" title={s.skipped.join("\n")}>
                {`${s.skipped.length === 1 ? "1 line" : `${s.skipped.length} lines`} not read: ${s.skipped.join(" · ")}`}
              </div>
            )}
            {s.warnings.map((w) => (
              <div key={w} className="text-xs text-accel-accent">
                {w}
              </div>
            ))}
          </FoundRow>
        );
      }}
      note={structures.some((s) => s.bohr) && <FoundNote>Lengths given in bohr are placed in ångströms.</FoundNote>}
      placing={chosen.length}
      onPlace={() => onPlace(chosen)}
      onText={onText}
      onCancel={onCancel}
    />
  );
}
