/**
 * What stands at brackets, written anew where it stands: a repeat unit's
 * count at the lower right (docs/EDITOR-2D.md, *Brackets round a repeat
 * unit*), or the word at the upper right of the page's own (docs/
 * PRESENTING.md, *Brackets*). Typed as a set's name is (pageGl/PageField):
 * Enter, or a press away, keeps it; Escape leaves it as it was.
 */
import { useMemo } from "react";
import PageField from "../pageGl/PageField";
import { pagePx } from "../pageGl/units";
import { bracketedGroups } from "../../../../lib/chem/layout2d";
import { shapeWord, shapeWordBox } from "../../../../lib/chem/shapeWords";
import { useEditor, useEditorStore } from "../store";
import { bracketsSaid } from "../utils/bracketsRound";
import { useDrawnLayout } from "./drawnLayoutContext";
import { countBox } from "./UnitBrackets2D";

export default function BracketWord2D() {
  const at = useEditor((s) => s.bracketTyping);
  if (!at) return null;
  return "unit" in at ? <Count key={`unit:${at.unit}`} id={at.unit} /> : <Word key={`shape:${at.shape}`} id={at.shape} />;
}

/** A field over the word in `box`, its letters `size` high on the page. */
function Field({ name, box, size, initial, label, keep }: { name: string; box: { x0: number; y0: number; y1: number }; size: number; initial: string; label: string; keep: (value: string) => void }) {
  const store = useEditorStore();
  return (
    <PageField
      fieldKey={name}
      x={box.x0}
      y={(box.y0 + box.y1) / 2}
      initial={initial}
      sizePx={size / pagePx(1)}
      label={label}
      onDone={(value) => {
        store.getState().setBracketTyping(null);
        if (value != null && value.trim() !== initial) keep(value.trim());
      }}
    />
  );
}

function Count({ id }: { id: number }) {
  const store = useEditorStore();
  const { atoms, bonds, opts, laidAt } = useDrawnLayout();
  const label = useEditor((s) => s.model.atoms.find((a) => a.sgroups?.some((g) => g.id === id))?.sgroups?.find((g) => g.id === id)?.label);
  // (as the drawing sets it, which leaves its place to the field while it is written: components/DrawnLayout)
  const g = useMemo(() => {
    const counted = atoms.map((a) => (a.sgroups?.some((x) => x.id === id) ? { ...a, sgroups: a.sgroups.map((x) => (x.id === id ? { ...x, label: label || "n" } : x)) } : a));
    return bracketedGroups(counted, bonds, opts, laidAt).find((x) => x.id === id);
  }, [atoms, bonds, opts, laidAt, id, label]);
  const box = g && countBox(g, opts);
  if (!g?.text || !box) return null;
  return <Field name={`count:${id}`} box={box} size={g.text.fontPx} initial={label ?? ""} label="Repeat count" keep={(count) => store.getState().updateUnit(id, { count })} />;
}

function Word({ id }: { id: number }) {
  const store = useEditorStore();
  const { opts } = useDrawnLayout();
  const s = useEditor((st) => st.shapes.find((x) => x.id === id));
  const model = useEditor((st) => st.model);
  // (what the brackets show by themselves: the charge inside, typed over as any word)
  const own = useMemo(() => (s ? bracketsSaid([{ ...s, word: undefined }], model).words.get(id) ?? "" : ""), [s, model, id]);
  if (!s) return null;
  const initial = s.word ?? own;
  // (nothing there yet: where its first letter will stand)
  const t = shapeWord({ ...s, word: initial || "n" }, opts);
  if (!t) return null;
  return (
    <Field
      name={`word:${id}`}
      box={shapeWordBox(t, opts)}
      size={t.fontPx}
      initial={initial}
      label="At the brackets"
      // (left empty where a charge would come by itself: nothing written there; the charge itself, as it comes)
      keep={(word) => store.getState().updateShape(id, { word: word === own ? null : word })}
    />
  );
}
