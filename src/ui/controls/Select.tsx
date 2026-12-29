import { CheckIcon, ChevronUpDownIcon } from "@heroicons/react/24/outline";
import clsx from "clsx";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { heardAt, usePage } from "../page";
import { DURATION } from "../theme/motion";
import { listKey, opensList } from "./keys";
import { listStyle, placeList, pressedAway, type ListPlace } from "./place";
import { useHost } from "../../lib/page/host";

/** A choice of a Select: its value, and what it is called. */
export type SelectOption<T extends string = string> = { value: T; label: string };

/**
 * Meno's own pull-down (docs/LOOK.md, *Controls*): a button showing the
 * choice, and a list opening under it drawn as Meno's menus are - white,
 * a line round it, a shadow, rows lit as the pointer or the keys come over
 * them, the chosen one ticked. Opened by a press, or by Enter, Space or an
 * arrow; arrows, Home, End and a letter go through it; Enter or Space
 * chooses, Escape, Tab or a press elsewhere closes it (./keys, listKey), as
 * does the window's or a pane's scrolling under it. It fades in and out, and
 * is drawn over everything, a dialog's own pull-down included (dialogs are
 * at z 100 and 110).
 */
export default function Select<T extends string>({
  value,
  options,
  onChange,
  label,
  placeholder,
  className,
  disabled = false,
  size = "xs",
  variant = "field",
  onLit,
}: {
  /** The choice made - none, where none is yet (`placeholder` shown). */
  value: T | null;
  options: readonly SelectOption<T>[];
  onChange: (value: T) => void;
  /** What it says while nothing is chosen: "Choose…", or what choosing does. */
  placeholder?: string;
  /** What it chooses, for a reader that cannot see the label beside it. */
  label: string;
  /** Its width and where it sits, as its place asks. */
  className?: string;
  disabled?: boolean;
  /** Its letters: a control's (`xs`), or a form's whose fields are set larger (`sm`), to match those beside it. */
  size?: "xs" | "sm";
  /** A form's field, framed (`field`); or, in a header among tabs and icon buttons, as quiet as they are - no frame, their height and hover (`quiet`). Its list the same either way. */
  variant?: "field" | "quiet";
  /** Told which of its open list's rows the pointer or the keys are on, and null as the list shuts: for what a row names to be shown meanwhile. */
  onLit?: (value: T | null) => void;
}) {
  const host = useHost();
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const id = useId();
  const page = usePage();
  const [open, setOpen] = useState(false);
  // (kept a moment after it closes, as it fades out)
  const [shown, setShown] = useState(false);
  const [lit, setLit] = useState(0);
  const [place, setPlace] = useState<ListPlace | null>(null);
  const chosen = options.findIndex((o) => o.value === value);
  const told = useRef(onLit);
  useEffect(() => {
    told.current = onLit;
  });
  const litValue = open ? (options[lit]?.value ?? null) : null;
  useEffect(() => {
    if (litValue == null) return;
    told.current?.(litValue);
    return () => told.current?.(null);
  }, [litValue]);
  const current = chosen >= 0 ? options[chosen] : null;

  const openList = () => {
    if (disabled || !options.length) return;
    setLit(Math.max(0, chosen));
    // (measured afresh as it opens: at its own height, not the room it was held to last - ./place, listStyle)
    setPlace(null);
    setOpen(true);
    setShown(true);
  };
  const close = (back = true) => {
    setOpen(false);
    if (back) button.current?.focus();
  };
  const choose = (i: number) => {
    const o = options[i];
    close();
    if (o && o.value !== value) onChange(o.value);
  };

  useEffect(() => {
    if (open || !shown) return;
    const t = window.setTimeout(() => {
      setShown(false);
      setPlace(null);
    }, DURATION.quick * 1000);
    return () => window.clearTimeout(t);
  }, [open, shown]);

  // (under the button, as wide at least; above it where the window has no room below)
  useLayoutEffect(() => {
    if (!open) return;
    const b = button.current?.getBoundingClientRect();
    const l = list.current?.getBoundingClientRect();
    if (!b || !l) return;
    setPlace(placeList(b, l, { width: window.innerWidth, height: window.innerHeight }));
    list.current?.focus();
  }, [open]);

  // (opened: the chosen row in the middle, those either side of it seen; moved through by the keys, only as far as it must)
  const centred = useRef(false);
  useEffect(() => {
    if (!open) {
      centred.current = false;
      return;
    }
    const box = list.current;
    const row = box?.querySelector<HTMLElement>(`[data-row="${lit}"]`);
    // (the list itself scrolled, nothing round it: a scroll of the page under it would shut it)
    if (box && row && !centred.current) box.scrollTop = Math.max(0, row.offsetTop - (box.clientHeight - row.offsetHeight) / 2);
    else row?.scrollIntoView({ block: "nearest" });
    centred.current = true;
  }, [open, lit]);

  useEffect(() => {
    if (!open) return;
    const onPress = (e: PointerEvent) => {
      if (pressedAway(heardAt(e), [list.current, button.current])) close(false);
    };
    // (the list stays where it was put: anything scrolled under it but the list itself leaves it where its button no longer is)
    const onScroll = (e: Event) => {
      if (pressedAway(heardAt(e), [list.current])) close(false);
    };
    const onAway = () => close(false);
    window.addEventListener("pointerdown", onPress, true);
    // (a scroll in a root of the page's own is heard there alone; in the app it is the window's, once)
    const scrolls = new Set<EventTarget>([window, page.within]);
    for (const on of scrolls) on.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onAway);
    host.addEventListener("blur", onAway);
    return () => {
      window.removeEventListener("pointerdown", onPress, true);
      for (const on of scrolls) on.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onAway);
      host.removeEventListener("blur", onAway);
    };
  }, [open, page, host]);

  return (
    <>
      <button
        ref={button}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        // (what it chooses and what is chosen, as the browser's own says both)
        aria-label={`${label}: ${current?.label ?? placeholder ?? "none chosen"}`}
        onClick={() => (open ? close() : openList())}
        onKeyDown={(e) => {
          if (opensList(e.key)) {
            e.preventDefault();
            openList();
          }
        }}
        className={clsx(
          "h-7 inline-flex min-w-0 items-center justify-between gap-1.5 rounded-md px-2 text-gh-black outline-none",
          size === "sm" ? "text-sm" : "text-xs",
          variant === "quiet"
            ? clsx("hover:bg-gh-base focus-visible:ring-2 focus-visible:ring-accel-lightbase disabled:opacity-50", open && "bg-gh-base")
            : clsx("border bg-white hover:bg-gh-base focus-visible:border-accel-base disabled:opacity-50 disabled:hover:bg-white", open ? "border-accel-base" : "border-gh-line"),
          className,
        )}
      >
        <span className={clsx("truncate", !current && "text-gh-gray")}>{current?.label ?? placeholder ?? ""}</span>
        <ChevronUpDownIcon aria-hidden className="h-3.5 w-3.5 shrink-0 text-gh-gray" />
      </button>
      {shown &&
        createPortal(
          <div
            ref={list}
            id={id}
            role="listbox"
            aria-label={label}
            aria-activedescendant={open ? `${id}-${lit}` : undefined}
            tabIndex={-1}
            className={clsx(
              "fixed z-[120] overflow-y-auto rounded-md border border-gh-line bg-white py-1 shadow-lg text-sm text-gh-black outline-none",
              open ? "meno-fade-in" : "meno-fade-out pointer-events-none",
            )}
            // (nine rows whole at most, or half the tenth showing there is more, and no taller than the room on the side it
            // opens: ./place, listStyle)
            style={listStyle(place)}
            onKeyDown={(e) =>
              listKey(
                e,
                lit,
                options.map((o) => o.label),
                { close, choose, light: setLit },
              )
            }
            onContextMenu={(e) => e.preventDefault()}
          >
            {options.map((o, i) => (
              <div
                key={o.value}
                id={`${id}-${i}`}
                data-row={i}
                role="option"
                aria-selected={i === chosen}
                onPointerEnter={() => setLit(i)}
                onClick={() => choose(i)}
                className={clsx(
                  "h-8 px-3 flex items-center justify-between gap-4 cursor-default select-none whitespace-nowrap transition-colors duration-150 ease-meno",
                  i === lit && "bg-gh-base",
                )}
              >
                <span>{o.label}</span>
                {i === chosen ? <CheckIcon aria-label="Chosen" className="h-4 w-4 text-gh-gray" /> : <span className="h-4 w-4" />}
              </div>
            ))}
          </div>,
          page.layer,
        )}
    </>
  );
}
