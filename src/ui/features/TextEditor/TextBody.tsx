/**
 * A text read in the column, its HTML half (docs/PDF.md, *A text*): see-
 * through, over the canvas, which draws the text under it (Workspace
 * components/ColumnText). It takes the pointer - a click puts the caret,
 * two select a word, three a line, a drag selects on - and the wheel, and
 * holds the field the text is typed through (typingField), kept out of
 * sight under the drawing. One growing at its end - a job's log - keeps its
 * last lines in view, unless it was scrolled up from them.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, type MouseEvent as ReactMouseEvent } from "react";
import type { ColumnTextEntry } from "./columnText";
import { FONT, LINE_PX, TAB } from "./linePictures";
import { hasEditContext, typingField, type TypingField } from "./typingField";
import { fieldTarget, useTextMenu } from "./textMenu";
import { usePage } from "../../page";
import { selFrom, selTo } from "../../../lib/text/editing";
import { BAR_HIT_PX, scrollOfThumb } from "./editor";
import { fingerScroll } from "../Workspace/components/fingerScroll";

/** `asRead`: its words are read and copied, and not changed. `write`: a text just made to be written in, given the keys as it shows - `onWrite` told once it has them. */
type Props = { entry: ColumnTextEntry; value: string; onChange: (v: string) => void; asRead?: boolean; write?: boolean; onWrite?: () => void; name?: string };

export default function TextBody({ entry, value, onChange, asRead = false, write = false, onWrite, name = "Text" }: Props) {
  const ed = entry.ed;
  ed.asRead = asRead;
  const boxRef = useRef<HTMLDivElement>(null);
  const textMenu = useTextMenu.on(usePage());
  // (typed through an EditContext on the text's own element, where the webview has one; else a textarea)
  const ec = useMemo(hasEditContext, []);
  const fieldRef = useRef<HTMLTextAreaElement & HTMLDivElement>(null);
  const field = useRef<TypingField | null>(null);
  // (a scroll bar's thumb being dragged: let go of if the text closes under it)
  const barDrag = useRef<(() => void) | null>(null);
  const changed = useRef(onChange);
  changed.current = onChange;

  // (typed: the workspace's text changed, one step to undo for a run of typing - its own coalescing)
  useEffect(() => {
    ed.onEdited = (t) => changed.current(t);
    return () => {
      ed.onEdited = () => {};
    };
  }, [ed]);
  // (anything drawn changed: the canvas asked to draw it again, the field laid at the caret)
  useEffect(() => {
    ed.onChange = () => {
      entry.redraw();
      field.current?.place();
    };
    return () => {
      ed.onChange = () => entry.redraw();
    };
  }, [ed, entry]);
  // (changed from outside - a job's log grown, an undo)
  useEffect(() => {
    ed.setText(value);
    field.current?.sync();
  }, [ed, value]);

  useLayoutEffect(() => {
    const f = typingField(fieldRef.current!, ed);
    field.current = f;
    return () => {
      f.dispose();
      field.current = null;
      ed.focused = false;
    };
  }, [ed]);
  // (a text just made to be written in - New text file: the keys its own as it shows, the caret at its start)
  const wrote = useRef(onWrite);
  wrote.current = onWrite;
  useEffect(() => {
    if (!write || !field.current) return;
    field.current.focus();
    wrote.current?.();
  }, [write]);

  useLayoutEffect(() => {
    const box = boxRef.current!;
    const sized = () => {
      ed.viewW = box.clientWidth;
      ed.viewH = box.clientHeight;
      ed.scrollTo(ed.scrollTop);
      ed.onChange();
    };
    const seen = new ResizeObserver(sized);
    seen.observe(box);
    sized();
    // (the wheel, and a trackpad's two fingers: the text scrolled, not the column)
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.ctrlKey) return;
      const k = e.deltaMode === 1 ? LINE_PX : e.deltaMode === 2 ? ed.viewH : 1;
      const dx = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX;
      const dy = e.shiftKey && !e.deltaX ? 0 : e.deltaY;
      ed.scrollTo(ed.scrollTop + dy * k, ed.scrollLeft + dx * k);
    };
    box.addEventListener("wheel", onWheel, { passive: false });
    // (a finger dragged: the text moved under it, gliding on as it is let go; a tap is a click, as ever)
    const offFinger = fingerScroll(box, { scrollBy: (dx, dy) => ed.scrollTo(ed.scrollTop + dy, ed.scrollLeft + dx) });
    return () => {
      offFinger();
      barDrag.current?.();
      seen.disconnect();
      box.removeEventListener("wheel", onWheel);
    };
  }, [ed]);

  // (a press on a scroll bar: its thumb taken and dragged, or the text paged towards the press where it is off the thumb)
  const onBar = (e: ReactMouseEvent, box: DOMRect): boolean => {
    const x = e.clientX - box.left;
    const y = e.clientY - box.top;
    const t = ed.thumbs;
    const along = t.v && x >= ed.viewW - BAR_HIT_PX ? "v" : t.h && y >= ed.viewH - BAR_HIT_PX && x >= ed.gutter ? "h" : null;
    if (!along) return false;
    const thumb = t[along]!;
    const pos = along === "v" ? y : x;
    if (pos < thumb.start || pos > thumb.start + thumb.len) {
      const dir = pos < thumb.start ? -1 : 1;
      if (along === "v") ed.scrollTo(ed.scrollTop + dir * ed.viewH);
      else ed.scrollTo(ed.scrollTop, ed.scrollLeft + dir * (ed.viewW - ed.gutter));
      return true;
    }
    const grab = pos - thumb.start;
    const onMove = (m: MouseEvent) => {
      const now = along === "v" ? m.clientY - box.top : m.clientX - box.left;
      const th = ed.thumbs[along];
      if (!th) return;
      if (along === "v") ed.scrollTo(scrollOfThumb(now - grab, th.len, th.track, ed.mostTop));
      else ed.scrollTo(ed.scrollTop, scrollOfThumb(now - grab - ed.gutter, th.len, th.track, ed.mostLeft));
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      barDrag.current = null;
    };
    barDrag.current = onUp;
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return true;
  };

  // (a press: the caret there, the field given the keys; a drag selects on, the text scrolling on past its edges)
  const onMouseDown = (e: ReactMouseEvent) => {
    // (another button: the keys kept where they are - a right-click's menu works on them)
    if (e.button !== 0) return e.preventDefault();
    e.preventDefault();
    field.current?.focus();
    const box = boxRef.current!.getBoundingClientRect();
    if (onBar(e, box)) return;
    const clicks = Math.min(e.detail || 1, 3);
    const from = ed.pressAt(e.clientX - box.left, e.clientY - box.top, clicks, e.shiftKey);
    field.current?.sync();
    const onMove = (m: MouseEvent) => {
      const y = m.clientY - box.top;
      if (y < 0) ed.scrollTo(ed.scrollTop + y / 2);
      else if (y > ed.viewH) ed.scrollTo(ed.scrollTop + (y - ed.viewH) / 2);
      ed.dragTo(m.clientX - box.left, y, from, clicks);
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      field.current?.sync();
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  // (a right-click: Meno's menu for the words - the caret put there first, where nothing is selected)
  const onContextMenu = (e: ReactMouseEvent) => {
    e.preventDefault();
    if (selFrom(ed.sel) === selTo(ed.sel)) {
      const box = boxRef.current!.getBoundingClientRect();
      ed.pressAt(e.clientX - box.left, e.clientY - box.top, 1, false);
      field.current?.sync();
    }
    textMenu.getState().open(e.clientX, e.clientY, { ...fieldTarget(ed, () => field.current), text: { whole: () => ed.text, name } });
  };

  return (
    <div
      ref={boxRef}
      className="relative w-full h-full overflow-hidden cursor-text"
      onMouseDown={onMouseDown}
      onContextMenu={onContextMenu}
      // (the field, laid at the caret, never scrolls the text's box to show itself)
      onScroll={(e) => {
        e.currentTarget.scrollTop = 0;
        e.currentTarget.scrollLeft = 0;
      }}
    >
      {ec ? (
        <div ref={fieldRef} data-text-field="" data-column-text="" tabIndex={-1} aria-label="Text" style={{ position: "absolute", inset: 0, outline: "none" }} />
      ) : (
        <textarea
          ref={fieldRef}
          data-text-field=""
          // (a text in the column: Escape lets its selection go, then goes on - lib/doc/shortcuts `isDeselectKey`)
          data-column-text=""
          aria-label="Text"
          spellCheck={false}
          autoCorrect="off"
          autoCapitalize="off"
          autoComplete="off"
          wrap="off"
          style={{
            position: "absolute",
            margin: 0,
            padding: 0,
            border: 0,
            outline: "none",
            resize: "none",
            overflow: "hidden",
            whiteSpace: "pre",
            font: FONT,
            lineHeight: `${LINE_PX}px`,
            tabSize: TAB,
            color: "transparent",
            background: "transparent",
            caretColor: "transparent",
            // (nothing of it seen - its selection, the IME's marks - over the drawing it lies on)
            opacity: 0,
            pointerEvents: "none",
          }}
        />
      )}
    </div>
  );
}
