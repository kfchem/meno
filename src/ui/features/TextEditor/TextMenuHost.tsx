/**
 * Meno's own right-click menu on words typed or read in place (./textMenu):
 * one for the whole window, opened where it was asked for, as the canvas's
 * menus look. It never takes the keys: the words keep them - words on the
 * page are kept as soon as their field lets them go - and Escape closes it
 * alone, the words not let go of. A press elsewhere only closes it, as any
 * menu's does (Workspace utils/press `swallowPress`). On words being
 * written on the page, Typeface opens a list beside it of the typefaces to
 * set what is selected in, each shown in itself.
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CheckIcon, ChevronRightIcon } from "@heroicons/react/24/outline";
import { RISE } from "../../theme/motion";
import { useSystemTypefaces } from "../../fonts/typefaces";
import { swallowPress } from "../Workspace/utils/press";
import { clipboardHasText, letterMenuItems, outputIn, runLetterMenu, runTextMenu, structuresIn, textMenuItems, typefaceGroups, useTextMenu, type TextTypeface } from "./textMenu";

export default function TextMenuHost() {
  const at = useTextMenu((s) => s.at);
  return <AnimatePresence>{at && <TextMenu key={`${at.x},${at.y}`} {...at} />}</AnimatePresence>;
}

function TextMenu({ x, y, target }: NonNullable<ReturnType<typeof useTextMenu.getState>["at"]>) {
  const close = useTextMenu((s) => s.close);
  const ref = useRef<HTMLDivElement>(null);
  // (Paste as the clipboard is found to hold text: not to be pressed till then)
  const [pasteable, setPasteable] = useState(false);
  useEffect(() => {
    let gone = false;
    void clipboardHasText().then((yes) => !gone && setPasteable(yes));
    return () => {
      gone = true;
    };
  }, []);
  // (all of it in the window, where it was asked for as nearly as it can be)
  const [place, setPlace] = useState({ left: x, top: y });
  useLayoutEffect(() => {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return;
    setPlace({ left: Math.max(4, Math.min(x, window.innerWidth - box.width - 8)), top: Math.max(4, Math.min(y, window.innerHeight - box.height - 8)) });
  }, [x, y]);
  useEffect(() => {
    // (Escape the menu's, before the words' field hears it: they are not let go of)
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      close();
    };
    const onPress = (e: PointerEvent) => {
      if (ref.current?.contains(e.target as Node)) return;
      swallowPress(e);
      close();
    };
    // (the view turned elsewhere: closed - but for the list of typefaces scrolled in it)
    const onWheel = (e: WheelEvent) => {
      if (ref.current?.contains(e.target as Node)) return;
      close();
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onPress, true);
    window.addEventListener("wheel", onWheel, true);
    window.addEventListener("blur", close);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onPress, true);
      window.removeEventListener("wheel", onWheel, true);
      window.removeEventListener("blur", close);
    };
  }, [close]);
  const items = textMenuItems(target, pasteable);
  // (how the letters are set, on words being written on the page: as they are as it opens)
  const [letters] = useState(() => letterMenuItems(target));
  // (3D Structures, on a column's text holding coordinates, where the workspace takes them)
  const take = useTextMenu((s) => s.structures);
  const [found] = useState(() => (take ? structuresIn(target) : []));
  // (a calculation's output: read as one opened is, by its reader - never in part as coordinates)
  const takeOutput = useTextMenu((s) => s.output);
  const [output] = useState(() => (takeOutput ? outputIn(target) : null));
  // (the list of typefaces beside it: opened as Typeface is pointed at, shut as another item is)
  const [faces, setFaces] = useState(false);
  return (
    <motion.div
      ref={ref}
      {...RISE}
      role="menu"
      aria-label="Text"
      className="fixed z-50 min-w-[12rem] rounded-md border border-gh-line bg-white py-1 shadow-lg text-sm text-gh-black"
      style={place}
      // (the words keep the keys: nothing in it takes them)
      onMouseDown={(e) => e.preventDefault()}
      onContextMenu={(e) => e.preventDefault()}
    >
      {items.map((item) => (
        <button
          key={item.kind}
          role="menuitem"
          tabIndex={-1}
          disabled={!item.enabled}
          onClick={() => {
            close();
            void runTextMenu(item.kind, target);
          }}
          onMouseEnter={() => setFaces(false)}
          className="w-full h-8 px-3 flex items-center justify-between gap-4 text-left whitespace-nowrap transition-colors duration-150 ease-meno hover:bg-gh-base outline-none disabled:text-gh-line disabled:hover:bg-transparent"
        >
          <span>{item.name}</span>
          <kbd className={`font-sans text-xs ${item.enabled ? "text-gh-gray" : "text-gh-line"}`}>{item.keys}</kbd>
        </button>
      ))}
      {letters.length > 0 && <div className="my-1 border-t border-gh-line" role="separator" />}
      {letters.map((item) => (
        <button
          key={item.side}
          role="menuitemcheckbox"
          aria-checked={item.checked}
          tabIndex={-1}
          onClick={() => {
            close();
            runLetterMenu(item.side, target);
          }}
          onMouseEnter={() => setFaces(false)}
          className="w-full h-8 px-3 flex items-center justify-between gap-4 text-left whitespace-nowrap transition-colors duration-150 ease-meno hover:bg-gh-base outline-none"
        >
          <span>{item.name}</span>
          {/* (ticked where all its letters are so, as the words' own menu ticks: the keys shown otherwise) */}
          {item.checked ? <CheckIcon aria-label="Chosen" className="h-4 w-4 text-gh-gray" /> : <kbd className="font-sans text-xs text-gh-gray">{item.keys}</kbd>}
        </button>
      ))}
      {target.typeface && (
        <>
          {/* (with how the letters are set, under Subscript; a rule of its own only where there are none of those) */}
          {items.length > 0 && letters.length === 0 && <div className="my-1 border-t border-gh-line" role="separator" />}
          <TypefaceItem
            face={target.typeface}
            open={faces}
            onOpen={setFaces}
            onPick={(family) => {
              close();
              target.typeface!.set(family);
              target.after?.();
            }}
          />
        </>
      )}
      {((take && found.length > 0) || (takeOutput && output != null)) && target.text && (
        <>
          {/* (a rule only between it and what is above it: none at the top) */}
          {items.length > 0 && <div className="my-1 border-t border-gh-line" role="separator" />}
          <button
            role="menuitem"
            tabIndex={-1}
            onClick={() => {
              close();
              if (output != null) takeOutput!(output, target.text!.name);
              else take!(found, target.text!.name);
            }}
            className="w-full h-8 px-3 flex items-center text-left whitespace-nowrap transition-colors duration-150 ease-meno hover:bg-gh-base outline-none"
          >
            3D structures
          </button>
        </>
      )}
    </motion.div>
  );
}

/** How wide the list of typefaces beside the menu is, in pixels. */
const FACES_WIDTH = 240;

/**
 * Typeface, on words being written: the one what is selected is set in,
 * and, pointed at, a list beside the menu to pick another from - those
 * offered first, then those on this computer, each shown in itself, the one
 * set now ticked. On the side of the menu the window has room on.
 */
function TypefaceItem({ face, open, onOpen, onPick }: { face: TextTypeface; open: boolean; onOpen: (open: boolean) => void; onPick: (family: string) => void }) {
  const row = useRef<HTMLDivElement>(null);
  const system = useSystemTypefaces();
  const groups = typefaceGroups(face.suggested, system);
  // (as it was when the menu opened: what is selected does not change under it)
  const [now] = useState(() => face.now());
  const [side, setSide] = useState<{ left: boolean; dy: number }>({ left: false, dy: 0 });
  const list = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!open) return;
    const r = row.current?.getBoundingClientRect();
    const l = list.current?.getBoundingClientRect();
    if (!r || !l) return;
    const menu = row.current?.parentElement?.getBoundingClientRect() ?? r;
    // (beside the menu, on the right where it fits, else on the left; and up as far as it must be to be seen whole)
    setSide({ left: menu.right + FACES_WIDTH + 8 > window.innerWidth, dy: Math.min(0, window.innerHeight - 8 - (r.top + l.height)) });
  }, [open]);
  return (
    <div ref={row} className="relative" onMouseEnter={() => onOpen(true)}>
      <button
        role="menuitem"
        tabIndex={-1}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => onOpen(!open)}
        className={`w-full h-8 px-3 flex items-center justify-between gap-4 text-left whitespace-nowrap transition-colors duration-150 ease-meno hover:bg-gh-base outline-none ${open ? "bg-gh-base" : ""}`}
      >
        <span>Typeface</span>
        <span className="flex items-center gap-1 min-w-0 text-xs text-gh-gray">
          {now && <span className="truncate max-w-[8rem]">{now}</span>}
          <ChevronRightIcon className="h-3.5 w-3.5 shrink-0" />
        </span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            ref={list}
            {...RISE}
            role="menu"
            aria-label="Typeface"
            className={`absolute z-50 rounded-md border border-gh-line bg-white py-1 shadow-lg max-h-72 overflow-auto ${side.left ? "right-full mr-1" : "left-full ml-1"}`}
            style={{ width: FACES_WIDTH, top: -5 + side.dy }}
          >
            {groups.map((g) => (
              <div key={g.title} role="group" aria-label={g.title}>
                <div className="px-3 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-gh-gray">{g.title}</div>
                {g.families.map((family) => (
                  <button
                    key={family}
                    role="menuitemradio"
                    aria-checked={family === now}
                    tabIndex={-1}
                    onClick={() => onPick(family)}
                    className="w-full h-8 px-3 flex items-center justify-between gap-2 text-left whitespace-nowrap transition-colors duration-150 ease-meno hover:bg-gh-base outline-none"
                  >
                    <span className="truncate" style={{ fontFamily: `'${family}'` }}>
                      {family}
                    </span>
                    {family === now && <CheckIcon className="h-4 w-4 shrink-0 text-accel-base" />}
                  </button>
                ))}
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
