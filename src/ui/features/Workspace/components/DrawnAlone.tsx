import { useEffect, useRef, type ReactNode } from "react";
import { ErrorBoundary } from "../../../layouts/ErrorBoundary";
import { useNotices } from "../../../notices";
import { usePage } from "../../../page";
import { useEditor } from "../store";

/** What of the page can fail by itself, as the log names it (lib/log), and as a notice does. */
const PARTS = { selection: "The selection", marks: "The marks on the drawing" } as const;

/**
 * What is laid over the drawing and is not it - the selection's shade, the
 * marks - drawn by itself: should it fail, nothing is in its place and the
 * rest of the page is as it was, a notice saying what is not shown (docs/
 * ARCHITECTURE.md, *When a part fails*). It is drawn anew as soon as the
 * drawing or what is selected has changed.
 */
export default function DrawnAlone({ part, of, children }: { part: keyof typeof PARTS; /** The workspace's tab. */ of: string; children: ReactNode }) {
  return (
    <ErrorBoundary part={part} fallback={({ reload }) => <NotShown part={part} of={of} again={reload} />}>
      {children}
    </ErrorBoundary>
  );
}

function NotShown({ part, of, again }: { part: keyof typeof PARTS; of: string; again: () => void }) {
  const page = usePage();
  const model = useEditor((s) => s.model);
  const sel = useEditor((s) => s.sel);
  const failed = useRef({ model, sel });
  useEffect(() => {
    useNotices.on(page).getState().show({ id: `not-shown:${part}:${of}`, title: `${PARTS[part]} cannot be shown`, text: "Everything on the page is kept.", of });
  }, [page, part, of]);
  useEffect(() => {
    if (failed.current.model !== model || failed.current.sel !== sel) again();
  }, [model, sel, again]);
  return null;
}
