import clsx from "clsx";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import { RISE } from "../theme/motion";
import { useLeaving } from "../theme/leaving";
import { longPressMs } from "../features/Workspace/longPress";
import { shortcutLabel } from "../../lib/doc/shortcuts";
import SaveIcon from "./SaveIcon";
import { pressHold } from "./undoHistory";

/** One row of the save icon's menu: its name, its keys, and whether it can be chosen with the tab in front. */
export type SaveRow = { name: string; keys: string; run: () => void; disabled: boolean };

const nothing = () => {};

/**
 * What the save icon's menu holds (docs/WORKSPACE.md, *Saving*): Save and Save As… - for a workspace in front, else shown and not
 * to be chosen - and Open…, always; each with its keys, as they do the same.
 */
export function saveMenuRows(o: { save?: () => void; saveAs?: () => void; open: () => void }, mac?: boolean): SaveRow[] {
  return [
    { name: "Save", keys: shortcutLabel("S", false, mac), run: o.save ?? nothing, disabled: !o.save },
    { name: "Save As…", keys: shortcutLabel("S", true, mac), run: o.saveAs ?? nothing, disabled: !o.saveAs },
    { name: "Open…", keys: shortcutLabel("O", false, mac), run: o.open, disabled: false },
  ];
}

const stop = (e: MouseEvent) => e.stopPropagation();

/**
 * Save, in the title bar between Undo and Settings: a click saves the tab in front, as Ctrl/Cmd+S does - faint where it is no
 * workspace; held, or right-clicked, it opens a small menu under it, as Undo's history opens: Save, Save As… and Open….
 */
export default function SaveButton({ save, saveAs, open }: { save?: () => void; saveAs?: () => void; open: () => void }) {
  const [shown, setShown] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const press = useRef(pressHold({ wait: longPressMs, open: () => setShown(true) })).current;
  useEffect(() => press.cancel, [press]);
  return (
    <>
      <button
        ref={button}
        aria-label="Save"
        aria-disabled={!save}
        aria-haspopup="menu"
        aria-expanded={shown}
        data-guide="save"
        title={`Save (${shortcutLabel("S")})`}
        onMouseDown={stop}
        onPointerDown={(e) => {
          if (e.button === 0 && !shown) press.down();
        }}
        onPointerUp={press.cancel}
        onPointerLeave={press.cancel}
        onPointerCancel={press.cancel}
        onClick={() => {
          // (the click that ends a press held to open the menu saves nothing; one while it is open shuts it)
          if (!press.click()) return;
          if (shown) setShown(false);
          else save?.();
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          press.rightClick(true);
        }}
        style={{ touchAction: "manipulation" }}
        className="h-7 w-7 rounded-md flex items-center justify-center text-gh-gray transition-[color,background-color,opacity] duration-150 ease-meno hover:bg-gh-hover hover:text-gh-black aria-disabled:opacity-40 aria-disabled:hover:bg-transparent aria-disabled:hover:text-gh-gray aria-expanded:bg-gh-hover aria-expanded:text-gh-black aria-expanded:opacity-100"
      >
        <SaveIcon className="h-4.5 w-4.5" />
      </button>
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>{shown && <SaveMenu key="save" rows={saveMenuRows({ save, saveAs, open })} under={button.current} onClose={() => setShown(false)} />}</AnimatePresence>,
          document.body,
        )}
    </>
  );
}

/**
 * The save icon's menu, hanging from it, eased in and out as the app's menus are. Pointing at a row lights it; the arrow keys
 * light the next, Enter chooses it. Escape, a press elsewhere, a turn of the wheel or the window left closes it.
 */
export function SaveMenu({ rows, under, onClose }: { rows: SaveRow[]; under: HTMLElement | null; onClose: () => void }) {
  const { leaving, held } = useLeaving();
  const ref = useRef<HTMLDivElement>(null);
  const [lit, setLit] = useState<number | null>(null);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const b = under?.getBoundingClientRect();
    const w = ref.current?.offsetWidth ?? 0;
    if (!b) return;
    setPlace({ left: Math.max(8, Math.min(b.right - w, window.innerWidth - w - 8)), top: b.bottom + 4 });
  }, [under]);
  const choose = (row: SaveRow) => {
    if (row.disabled) return;
    onClose();
    row.run();
  };
  // (the keys and presses taken while it is up - not while it fades: the next press is the next thing done)
  useEffect(() => {
    if (leaving) return;
    const can = rows.flatMap((r, k) => (r.disabled ? [] : [k]));
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        e.stopPropagation();
        const at = lit == null ? -1 : can.indexOf(lit);
        const step = e.key === "ArrowDown" ? 1 : -1;
        setLit(can[at < 0 ? (step > 0 ? 0 : can.length - 1) : (at + step + can.length) % can.length] ?? null);
      } else if (e.key === "Enter" && lit != null) {
        e.preventDefault();
        e.stopPropagation();
        choose(rows[lit]);
      }
    };
    const onPress = (e: PointerEvent) => {
      if (ref.current?.contains(e.target as Node) || under?.contains(e.target as Node)) return;
      onClose();
    };
    const onWheel = (e: WheelEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onPress, true);
    window.addEventListener("wheel", onWheel, true);
    window.addEventListener("blur", onClose);
    // (the window's size changed: shut - it would stand where its button no longer is)
    window.addEventListener("resize", onClose);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onPress, true);
      window.removeEventListener("wheel", onWheel, true);
      window.removeEventListener("blur", onClose);
      window.removeEventListener("resize", onClose);
    };
  });
  return (
    <motion.div
      ref={ref}
      {...RISE}
      {...held}
      role="menu"
      aria-label="Save"
      className="fixed z-50 min-w-[12rem] rounded-md border border-gh-line bg-white py-1 shadow-lg text-sm text-gh-black outline-none"
      style={place ?? { left: 0, top: 0, visibility: "hidden" }}
      onContextMenu={(e) => e.preventDefault()}
      onPointerLeave={() => setLit(null)}
    >
      {rows.map((row, k) => (
        <button
          key={row.name}
          role="menuitem"
          tabIndex={-1}
          disabled={row.disabled}
          onPointerEnter={() => setLit(row.disabled ? null : k)}
          onClick={() => choose(row)}
          className={clsx(
            "w-full h-8 px-3 flex items-center justify-between gap-4 text-left whitespace-nowrap outline-none transition-colors duration-150 ease-meno hover:bg-gh-base disabled:text-gh-gray disabled:hover:bg-transparent",
            lit === k && "bg-gh-base",
          )}
        >
          <span>{row.name}</span>
          <kbd className="font-sans text-xs text-gh-gray">{row.keys}</kbd>
        </button>
      ))}
    </motion.div>
  );
}
