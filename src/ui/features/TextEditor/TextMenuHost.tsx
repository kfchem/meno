/**
 * Meno's own right-click menu on words typed or read in place (./textMenu):
 * one for the whole window, opened where it was asked for, as the canvas's
 * menus look. It never takes the keys: the words keep them - words on the
 * page are kept as soon as their field lets them go - and Escape closes it
 * alone, the words not let go of. A press elsewhere only closes it, as any
 * menu's does (Workspace utils/press `swallowPress`). On words being
 * written on the page, Typeface is one row that eases open in place, as a
 * choice of one of several does everywhere in Meno (Workspace MenuChoice):
 * the typefaces to set what is selected in, each shown in itself - those
 * offered first, then those on this computer in a list that scrolls. On a
 * link in a Markdown text read, the link's row comes first, a rule under it
 * (./markdownLinks).
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CheckIcon } from "@heroicons/react/24/outline";
import { heardAt, usePage } from "../../page";
import { RISE } from "../../theme/motion";
import { useSystemTypefaces } from "../../fonts/typefaces";
import { useMenuAt } from "../Workspace/useMenuAt";
import { swallowPress } from "../Workspace/utils/press";
import MenuChoice from "../Workspace/MenuChoice";
import { clipboardHasText, letterMenuItems, menuInWindow, outputIn, runLetterMenu, runTextMenu, structuresIn, textMenuItems, typefaceChoice, typefaceGroups, useTextMenu, type TextTypeface } from "./textMenu";
import { useHost } from "../../../lib/page/host";

export default function TextMenuHost() {
  const at = useTextMenu((s) => s.at);
  return <AnimatePresence>{at && <TextMenu key={`${at.x},${at.y}`} {...at} />}</AnimatePresence>;
}

/** The menu itself, where it was asked for, on what (`TextMenuHost`). */
export function TextMenu({ x, y, target, onPage }: NonNullable<ReturnType<typeof useTextMenu.getState>["at"]>) {
  const host = useHost();
  const close = useTextMenu((s) => s.close);
  const ref = useRef<HTMLDivElement>(null);
  const on = usePage();
  // (Paste as the clipboard is found to hold text: not to be pressed till then)
  const [pasteable, setPasteable] = useState(false);
  useEffect(() => {
    let gone = false;
    void clipboardHasText().then((yes) => !gone && setPasteable(yes));
    return () => {
      gone = true;
    };
  }, []);
  // (on the page's words: at its point on the page, the view easing along for it, as the page's other menus - in its canvas's own places)
  const page = useTextMenu((s) => s.page);
  const [canvas] = useState(() => (onPage ? (page?.canvas()?.getBoundingClientRect() ?? null) : null));
  useMenuAt(ref, { x: x - (canvas?.left ?? 0), y: y - (canvas?.top ?? 0) }, canvas ? page?.anchor : undefined);
  // (elsewhere: all of it in the window, where it was asked for as nearly as it can be - and so as a row opens in it)
  const [place, setPlace] = useState({ left: x, top: y });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || canvas) return;
    // (as tall as it is whole, not as what is left below it lets it be)
    const fit = () => setPlace((was) => {
      const now = menuInWindow({ x, y }, { width: el.offsetWidth, height: el.scrollHeight + el.offsetHeight - el.clientHeight }, { width: window.innerWidth, height: window.innerHeight });
      return now.left === was.left && now.top === was.top ? was : now;
    });
    fit();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(fit);
    for (const row of el.children) ro.observe(row);
    return () => ro.disconnect();
  }, [x, y, canvas]);
  useEffect(() => {
    // (Escape the menu's, before the words' field hears it: they are not let go of)
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      close();
    };
    const onPress = (e: PointerEvent) => {
      if (ref.current?.contains(heardAt(e) as Node)) return;
      if (on.has(e)) swallowPress(e);
      close();
    };
    // (the view turned elsewhere: closed - but for the list of typefaces scrolled in it)
    const onWheel = (e: WheelEvent) => {
      if (ref.current?.contains(heardAt(e) as Node)) return;
      close();
    };
    host.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onPress, true);
    host.addEventListener("wheel", onWheel, true);
    host.addEventListener("blur", close);
    return () => {
      host.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onPress, true);
      host.removeEventListener("wheel", onWheel, true);
      host.removeEventListener("blur", close);
    };
  }, [close, on, host]);
  const items = textMenuItems(target, pasteable);
  // (how the letters are set, on words being written on the page: as they are as it opens)
  const [letters] = useState(() => letterMenuItems(target));
  // (3D Structures, on a column's text holding coordinates, where the workspace takes them)
  const take = useTextMenu((s) => s.structures);
  const [found] = useState(() => (take ? structuresIn(target) : []));
  // (a calculation's output: read as one opened is, by its reader - never in part as coordinates)
  const takeOutput = useTextMenu((s) => s.output);
  const [output] = useState(() => (takeOutput ? outputIn(target) : null));
  const menu = (
    <motion.div
      ref={ref}
      {...RISE}
      role="menu"
      aria-label="Text"
      className={`${canvas ? "absolute" : "fixed"} z-50 min-w-[12rem] rounded-md border border-gh-line bg-white py-1 shadow-lg text-sm text-gh-black`}
      // (taller than there is room for: it scrolls inside, the choices brought into view)
      style={{ ...(canvas ? { left: x - canvas.left, top: y - canvas.top } : place), maxHeight: canvas ? canvas.height - 16 : `calc(100vh - ${place.top + 8}px)`, overflowY: "auto" }}
      // (the words keep the keys: nothing in it takes them)
      onMouseDown={(e) => e.preventDefault()}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* (right-clicked on a link in a Markdown text read: it followed - a click never follows one - first, a rule under it) */}
      {target.link && (
        <>
          <button
            role="menuitem"
            tabIndex={-1}
            // (where it goes, as the pointer rests on it: a link's address - Workspace components/IconTips)
            data-tip={target.link.tip}
            onClick={() => {
              close();
              target.link!.run();
            }}
            className="w-full h-8 px-3 flex items-center text-left whitespace-nowrap transition-colors duration-150 ease-meno hover:bg-gh-base outline-none"
          >
            {target.link.name}
          </button>
          <div className="my-1 border-t border-gh-line" role="separator" />
        </>
      )}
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
          className="w-full h-8 px-3 flex items-center justify-between gap-4 text-left whitespace-nowrap transition-colors duration-150 ease-meno hover:bg-gh-base outline-none"
        >
          <span>{item.name}</span>
          {/* (ticked where all its letters are so, as the words' own menu ticks: the keys shown otherwise) */}
          {item.checked ? <CheckIcon aria-label="Chosen" className="h-4 w-4 text-gh-gray" /> : <kbd className="font-sans text-xs text-gh-gray">{item.keys}</kbd>}
        </button>
      ))}
      {target.number && "run" in target.number && (
        <button
          role="menuitem"
          tabIndex={-1}
          onClick={() => {
            close();
            (target.number as { run: () => void }).run();
            target.after?.();
          }}
          className="w-full h-8 px-3 flex items-center text-left whitespace-nowrap transition-colors duration-150 ease-meno hover:bg-gh-base outline-none"
        >
          {target.number.name}
        </button>
      )}
      {/* (a number no compound of the page has: the page's numbers, easing open in place) */}
      {target.number && "pick" in target.number && (
        <MenuChoice
          set={{
            name: target.number.name,
            now: "",
            options: target.number.pick.map((o) => ({
              name: o.name,
              on: false,
              pick: () => {
                close();
                o.run();
                target.after?.();
              },
            })),
          }}
        />
      )}
      {target.typeface && (
        <>
          {/* (with how the letters are set, under Subscript; a rule of its own only where there are none of those) */}
          {items.length > 0 && letters.length === 0 && <div className="my-1 border-t border-gh-line" role="separator" />}
          <TypefaceItem
            face={target.typeface}
            onPick={(family) => {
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
  return canvas ? (
    <div className="fixed z-50" style={{ left: canvas.left, top: canvas.top }}>
      {menu}
    </div>
  ) : (
    menu
  );
}

/**
 * Typeface, on words being written: one row saying the one what is selected
 * is set in, easing open in place to pick another - those offered first,
 * then those on this computer, in a list that scrolls - each shown in
 * itself, the one set now in the accent colour. One picked is given at once
 * and the row eases shut saying it; the menu stays open, to see it or to try
 * another.
 */
function TypefaceItem({ face, onPick }: { face: TextTypeface; onPick: (family: string) => void }) {
  return <TypefaceRow face={face} system={useSystemTypefaces()} onPick={onPick} />;
}

/** Typeface's row, given the typefaces on this computer (`system`). */
export function TypefaceRow({ face, system, onPick }: { face: TextTypeface; system: readonly string[]; onPick: (family: string) => void }) {
  // (as it was when the menu opened, and as each pick sets it)
  const [now, setNow] = useState(() => face.now());
  const pick = (family: string) => {
    setNow(family);
    onPick(family);
  };
  const set = typefaceChoice(now, face.suggested, pick);
  const others = typefaceGroups(face.suggested, system).find((g) => g.title === "On this computer")?.families ?? [];
  return (
    <MenuChoice
      set={set}
      more={(shut) =>
        others.length > 0 && (
          <div role="group" aria-label="On this computer">
            <div className="pl-6 pr-3 pt-2 pb-1 text-[11px] text-gh-gray">On this computer</div>
            <SystemTypefaces
              families={others}
              now={now}
              onPick={(family) => {
                shut();
                if (family !== now) pick(family);
              }}
            />
          </div>
        )
      }
    />
  );
}

/** How tall one typeface of this computer's list is, and how many are seen at once, the list scrolling through the rest. */
const FACE_ROW = 32;
const FACES_SEEN = 6;

/**
 * The typefaces on this computer, each shown in itself, in a list that scrolls: only those in view - and a few either side - are
 * laid out, so that a computer's hundreds of typefaces, each to be read before it is drawn, never hold the row up as it opens.
 */
export function SystemTypefaces({ families, now, onPick }: { families: readonly string[]; now: string | null; onPick: (family: string) => void }) {
  const [top, setTop] = useState(0);
  const first = Math.max(0, Math.floor(top / FACE_ROW) - 2);
  const last = Math.min(families.length, Math.ceil(top / FACE_ROW) + FACES_SEEN + 2);
  return (
    <div className="overflow-y-auto" style={{ maxHeight: FACE_ROW * FACES_SEEN }} onScroll={(e) => setTop(e.currentTarget.scrollTop)}>
      <div className="relative" style={{ height: families.length * FACE_ROW }}>
        {families.slice(first, last).map((family, k) => (
          <button
            key={family}
            role="menuitemradio"
            aria-checked={family === now}
            tabIndex={-1}
            onClick={() => onPick(family)}
            className={`absolute inset-x-0 pl-6 pr-3 flex items-center text-left whitespace-nowrap transition-colors duration-150 ease-meno hover:bg-gh-base outline-none ${family === now ? "text-accel-base" : "text-gh-black"}`}
            style={{ top: (first + k) * FACE_ROW, height: FACE_ROW }}
          >
            <span className="min-w-0 truncate" style={{ fontFamily: `'${family}'` }}>
              {family}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
