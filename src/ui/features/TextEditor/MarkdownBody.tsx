/**
 * A Markdown text read in the column, formatted, its HTML half (docs/
 * PDF.md, *Markdown*): see-through, over the canvas, which draws it under
 * it (Workspace components/MarkdownText). It takes the wheel - the text
 * moves - and the pointer: a drag selects its words, two clicks a word,
 * three a paragraph - on a link too, which only its right-click menu
 * follows (./markdownLinks: a heading of the text's, gone to; the web's and
 * mail's, opened by the system) - and the keys: Cmd/Ctrl+C copies what is
 * selected, Cmd/Ctrl+A selects it all, the arrows, Page Up and Down, Home
 * and End move it.
 */
import { useEffect, useLayoutEffect, useRef, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent } from "react";
import { writeClipboard } from "../../../lib/clipboard";
import { useTextMenu } from "./textMenu";
import { usePage } from "../../page";
import { followMarkdownLink, markdownLinkHint, markdownLinkRow } from "./markdownLinks";
import type { ColumnTextEntry } from "./columnText";
import type { MarkdownReader } from "./markdownReader";
import { LINE } from "./markdownLayout";
import { fingerScroll } from "../Workspace/components/fingerScroll";

/** How far a press may move and still be a click, in pixels: past it, a drag that selects. */
const CLICK_PX = 4;
/** How far an arrow key moves the text, in pixels; Page Up or Down, as a share of what is seen. */
const ARROW_PX = 3 * LINE;
const PAGE_SHARE = 0.9;

type Props = { entry: ColumnTextEntry; reader: MarkdownReader; value: string; name?: string };

export default function MarkdownBody({ entry, reader, value, name = "Text" }: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const textMenu = useTextMenu.on(usePage());
  // (anything drawn changed: the canvas asked to draw it again)
  useEffect(() => {
    reader.onChange = () => entry.redraw();
    return () => {
      reader.onChange = () => {};
      reader.focused = false;
    };
  }, [reader, entry]);
  useEffect(() => reader.setText(value), [reader, value]);

  useLayoutEffect(() => {
    const box = boxRef.current!;
    const sized = () => reader.setView(box.clientWidth, box.clientHeight);
    const seen = new ResizeObserver(sized);
    seen.observe(box);
    sized();
    // (the wheel, and a trackpad's two fingers: the text moved, not the column)
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.ctrlKey) return;
      const k = e.deltaMode === 1 ? LINE : e.deltaMode === 2 ? reader.viewH : 1;
      reader.scrollTo(reader.scrollTop + (e.shiftKey && !e.deltaX ? 0 : e.deltaY) * k);
    };
    box.addEventListener("wheel", onWheel, { passive: false });
    // (a finger dragged: the text moved under it, gliding on as it is let go; a tap is a click, as ever)
    const offFinger = fingerScroll(box, { scrollBy: (_dx, dy) => reader.scrollTo(reader.scrollTop + dy) });
    return () => {
      offFinger();
      seen.disconnect();
      box.removeEventListener("wheel", onWheel);
    };
  }, [reader]);

  const point = (e: { clientX: number; clientY: number }) => {
    const r = boxRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  /** A heading of the text's named by a link to it: its name as it reads. */
  const headingNamed = (slug: string) => reader.headingNamed(slug);

  // (a press: what is selected let go, or drawn on with Shift; a drag selects on, the text moving on past its edges - on a link
  //  too, with a key or without one: its right-click menu alone follows it)
  const onMouseDown = (e: ReactMouseEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    boxRef.current!.focus();
    reader.focused = true;
    const p0 = point(e);
    const clicks = Math.min(e.detail || 1, 3);
    const from = reader.pressAt(p0.x, p0.y, clicks, e.shiftKey);
    let moved = false;
    const onMove = (m: MouseEvent) => {
      const p = point(m);
      if (!moved && Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) < CLICK_PX) return;
      moved = true;
      if (p.y < 0) reader.scrollTo(reader.scrollTop + p.y / 2);
      else if (p.y > reader.viewH) reader.scrollTo(reader.scrollTop + (p.y - reader.viewH) / 2);
      reader.dragTo(p.x, p.y, from, clicks);
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  // (over a link, what its right-click menu does, said - the pointer the text cursor, as over the words there, never the hand)
  const onMouseMove = (e: ReactMouseEvent) => {
    const p = point(e);
    const link = reader.linkAt(p.x, p.y);
    const hint = link ? markdownLinkHint(link, headingNamed) : "";
    if (boxRef.current!.title !== hint) boxRef.current!.title = hint;
  };

  const onKeyDown = (e: ReactKeyboardEvent) => {
    const mod = e.metaKey || e.ctrlKey;
    const key = e.key.toLowerCase();
    const at = (top: number) => {
      e.preventDefault();
      reader.scrollTo(top);
    };
    if (mod && key === "c") {
      e.preventDefault();
      const words = reader.selected;
      if (words) void writeClipboard([{ flavor: "text", text: words }]).catch(() => {});
    } else if (mod && key === "a") {
      e.preventDefault();
      reader.selectAll();
    } else if (e.key === "Escape" && reader.sel.anchor !== reader.sel.head) {
      // (words selected let go first, the column left open; with none, Escape goes on to shut it)
      e.preventDefault();
      reader.select({ anchor: reader.sel.head, head: reader.sel.head });
    }
    else if (e.key === "Home" || (mod && e.key === "ArrowUp")) at(0);
    else if (e.key === "End" || (mod && e.key === "ArrowDown")) at(reader.mostTop);
    else if (e.key === "ArrowDown") at(reader.scrollTop + ARROW_PX);
    else if (e.key === "ArrowUp") at(reader.scrollTop - ARROW_PX);
    else if (e.key === "PageDown" || (e.key === " " && !e.shiftKey)) at(reader.scrollTop + reader.viewH * PAGE_SHARE);
    else if (e.key === "PageUp" || (e.key === " " && e.shiftKey)) at(reader.scrollTop - reader.viewH * PAGE_SHARE);
  };

  return (
    <div
      ref={boxRef}
      // (its keys its own: Meno's shortcuts let a text field's be)
      data-text-field=""
      // (a text read: Escape here lets its words go, then goes on - lib/doc/shortcuts `isDeselectKey`)
      data-column-text=""
      tabIndex={-1}
      aria-label="Text"
      className="relative w-full h-full overflow-hidden cursor-text outline-none"
      onMouseDown={onMouseDown}
      onMouseMove={onMouseMove}
      onKeyDown={onKeyDown}
      // (a right-click: Meno's menu for the words - read, so Copy and Select All alone - and on a link, the one way to follow it,
      //  first)
      onContextMenu={(e) => {
        e.preventDefault();
        const p = point(e);
        const link = reader.linkAt(p.x, p.y);
        const row = link ? markdownLinkRow(link, headingNamed) : null;
        textMenu.getState().open(e.clientX, e.clientY, {
          ...(link && row ? { link: { ...row, run: () => followMarkdownLink(link, reader) } } : {}),
          selected: () => reader.selected,
          hasText: () => value.length > 0,
          selectAll: () => reader.selectAll(),
          after: () => entry.redraw(),
          text: { whole: () => value, name },
        });
      }}
      onFocus={() => {
        reader.focused = true;
        entry.redraw();
      }}
      onBlur={() => {
        reader.focused = false;
        entry.redraw();
      }}
    />
  );
}
