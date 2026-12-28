import { XMarkIcon } from "@heroicons/react/24/outline";
import { useDeferredValue, useEffect, useId, useMemo, useState } from "react";
import AbbreviationPicture from "../../abbreviations/AbbreviationPicture";
import { TEMPLATE_NAME_MOST, useAppSettings } from "../../../lib/settings/appSettings";
import { useEditor, useEditorStore } from "./store";
import { groupShape } from "./utils/groupShape";
import { saveTemplate, templateNameProblem, templateTaken, type TemplateOf } from "./utils/templates";
import { usePanelEscape } from "./usePanelEscape";

/**
 * The selected drawing kept as a template of the user's own, beside the
 * canvas: drawn as it is laid, and a name to give it - what is typed in
 * Quick Add's field to put it down again (utils/templates). What the
 * drawing is as it is kept is what it is then: moved or coloured while the
 * panel is open, it is shown and kept so.
 */
export default function SaveTemplatePanel({ of, more, onClose }: { of: TemplateOf; /** Whether anything else is selected, which is not kept (utils/templates `templateSelected`). */ more: boolean; onClose: () => void }) {
  usePanelEscape(onClose);
  const id = useId();
  const store = useEditorStore();
  const [name, setName] = useState("");
  // (a name taken while the panel is open - in Settings, in another tab - is said as it is taken)
  useAppSettings((s) => s.templates);
  const problem = name.trim() ? templateNameProblem(name) : null;
  const ready = !!name.trim() && !problem;
  // (an atom of it gone, or a bond changed: the drawing it was opened for is no more, and the panel goes with it, as Save as abbreviation's does)
  const shape = useEditor((s) => groupShape(s.model, of.atoms));
  const [opened] = useState(shape);
  useEffect(() => {
    if (shape !== opened) onClose();
  }, [shape, opened, onClose]);
  const model = useEditor((s) => s.model);
  const relations = useEditor((s) => s.relations);
  const ringFills = useEditor((s) => s.ringFills);
  const aromaticEnabled = useEditor((s) => s.aromaticEnabled);
  const aromaticRings = useEditor((s) => s.aromaticRings);
  const arrows = useEditor((s) => s.arrows);
  const pluses = useEditor((s) => s.pluses);
  const captions = useEditor((s) => s.captions);
  const docStyle = useEditor((s) => s.docStyle);
  // (drawn again after the canvas, never before it: a drag under way is not kept waiting for its picture here)
  const page = useDeferredValue(
    useMemo(
      () => ({ model, relations, ringFills, aromaticEnabled, aromaticRings, arrows, pluses, captions, docStyle }),
      [model, relations, ringFills, aromaticEnabled, aromaticRings, arrows, pluses, captions, docStyle],
    ),
  );
  const drawn = useMemo(() => templateTaken(page, of), [page, of]);
  return (
    <aside aria-label="Save as template" className="w-[25rem] max-w-[50vw] shrink-0 h-full border-l border-gh-line bg-white flex flex-col">
      <header className="flex items-center justify-between px-4 h-11 border-b border-gh-line">
        <h2 className="text-sm font-semibold text-gh-black">Save as template</h2>
        <button onClick={onClose} aria-label="Close Save as template" title="Close Save as template" className="h-7 w-7 rounded-md flex items-center justify-center hover:bg-gh-base">
          <XMarkIcon className="h-4 w-4" />
        </button>
      </header>
      <div className="flex-1 overflow-auto px-4 py-3">
        <p className="mb-3 text-xs leading-snug text-gh-gray">
          Keeps the selected drawing, as it is laid, in Settings › Dictionary. To put it down again, double-click empty space or press Space twice, and type
          its name.
        </p>
        {more && <p className="mb-3 text-xs leading-snug text-gh-black">Only the drawing is kept, not what else is selected.</p>}
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            const now = templateTaken(store.getState(), of);
            if (!ready || !now) return;
            saveTemplate(name, now);
            onClose();
          }}
        >
          <label className="block text-xs text-gh-gray" htmlFor={`${id}-name`}>
            Name
            <input
              id={`${id}-name`}
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={TEMPLATE_NAME_MOST}
              placeholder="e.g. steroid"
              autoFocus
              spellCheck={false}
              autoCorrect="off"
              autoCapitalize="off"
              autoComplete="off"
              className="mt-1 h-8 w-full rounded-md border border-gh-line bg-white px-2 text-sm text-gh-black focus:outline-none focus:ring-2 focus:ring-accel-base/40"
            />
            {problem && <p className="mt-1 text-xs text-accel-accent">{problem}</p>}
          </label>
          {drawn && <AbbreviationPicture drawn={drawn} style={page.docStyle} className="flex h-56 items-center justify-center rounded-md border border-gh-line bg-white p-2" />}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className="h-8 rounded-md border border-gh-line bg-white px-3 text-sm text-gh-black hover:bg-gh-base">
              Cancel
            </button>
            <button type="submit" disabled={!ready} className="h-8 rounded-md bg-accel-base px-3 text-sm text-white disabled:opacity-40">
              Save
            </button>
          </div>
        </form>
      </div>
    </aside>
  );
}
