/**
 * A slide's notes, typed under its steps in the list (./StepList; docs/PRESENTING.md, *Notes*): what whoever gives the talk reads while
 * the slide is shown, never on the page or the slide. The words are the workspace's as they are typed, a run of typing one step to undo;
 * the field is as tall as they are. Escape lets go of it.
 */
import { memo } from "react";
import clsx from "clsx";
import { useEditorStore } from "../store";

const WORDS = "px-2 py-1.5 text-xs leading-[1.5] whitespace-pre-wrap break-words";

export const SlideNotes = memo(function SlideNotes({ slide, n, notes }: { slide: number; n: number; notes: string }) {
  const store = useEditorStore();
  return (
    <div className="px-3 py-2 bg-white">
      <div className="grid">
        {/* (the same words unseen, for their height: a field is not as tall as what is in it by itself) */}
        <div aria-hidden className={clsx(WORDS, "[grid-area:1/1] invisible border border-transparent min-h-[4.25rem]")}>{`${notes}\n`}</div>
        <textarea
          aria-label={`Notes of slide ${n}`}
          placeholder="Presenter's notes"
          value={notes}
          rows={1}
          onChange={(e) => store.getState().noteSlide(slide, e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key !== "Escape" || e.nativeEvent.isComposing) return;
            e.preventDefault();
            e.stopPropagation();
            e.currentTarget.blur();
          }}
          className={clsx(WORDS, "[grid-area:1/1] w-full resize-none overflow-hidden select-text rounded-md border border-gh-line bg-white text-gh-black placeholder:text-gh-gray outline-none transition-colors duration-150 ease-meno focus:border-accel-base")}
        />
      </div>
    </div>
  );
});
