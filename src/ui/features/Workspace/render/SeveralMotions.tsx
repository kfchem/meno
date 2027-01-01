import { useState } from "react";
import { AnimatePresence, Reorder, useDragControls } from "motion/react";
import { Bars3Icon, XMarkIcon } from "@heroicons/react/24/outline";
import { FormulaText } from "../../../abbreviations/FormulaText";
import { DURATION, EASE } from "../../../theme/motion";
import { ChoicesOpen } from "../choicesOpen";
import MenuChoice, { ChoicesEasing, type ChoiceSet } from "../MenuChoice";
import { changesAfter, movedStop, shownBy, withStop, type FilmList, type MoleculeName, type StepChoice, type StepsOffered, type Stop } from "./filmSteps";

const NOTHING = "Nothing";
/** The choices of a row, and none of them. */
const orNothing = (choices: readonly StepChoice[]): StepChoice[] => [{ id: "", label: NOTHING }, ...choices];

/**
 * A film of several motions, as the Render card asks for it (docs/RENDER.md, *Several motions in one film*): its molecules, top
 * to bottom, each a name to take hold of and move, with how it is shown and how it becomes the next in rows that open in place;
 * what the film opens with on the first and closes with on the last - neither where it loops; and a molecule once more.
 */
export default function SeveralMotions({ list, names, offered, loop, onChange }: { list: FilmList; names: readonly MoleculeName[]; offered: StepsOffered; loop: boolean; onChange: (list: FilmList) => void }) {
  // (one row open at a time, in all of them)
  const [open, setOpen] = useState<{ of: string; row: string } | null>(null);
  const rows = (of: string) => ({ open: open?.of === of ? open.row : null, setOpen: (row: string | null) => setOpen(row === null ? null : { of, row }) });
  const joins = list.stops.map((_, i) => changesAfter(list, i, loop));
  const several = joins.filter(Boolean).length > 1;
  const labelOf = (choices: readonly StepChoice[], id: string) => choices.find((c) => c.id === id)?.label ?? NOTHING;
  const set = (name: string, choices: readonly StepChoice[], id: string, pick: (id: string) => void): ChoiceSet => ({ name, now: labelOf(choices, id), options: choices.map((c) => ({ name: c.label, on: c.id === id, pick: () => pick(c.id) })) });
  const change = (key: number, patch: Partial<Stop>) => onChange({ ...list, stops: list.stops.map((s) => (s.key === key ? { ...s, ...patch } : s)) });

  return (
    <div
      className="text-sm"
      // (Escape shuts the row open, and only then is the card's)
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !open) return;
        e.preventDefault();
        e.stopPropagation();
        setOpen(null);
      }}
    >
      {/* (how every molecule becomes the next, said once - and beside a molecule, where one is to differ) */}
      <ChoicesEasing open={several} name="Every change">
        <ChoicesOpen value={rows("all")}>
          <MenuChoice set={set("Every change", offered.changes, list.change, (id) => onChange({ ...list, change: id }))} />
        </ChoicesOpen>
      </ChoicesEasing>
      <Reorder.Group as="ol" axis="y" values={list.stops.map((s) => s.key)} onReorder={(keys) => onChange({ ...list, stops: keys.flatMap((key) => list.stops.find((s) => s.key === key) ?? []) })} aria-label="The film, from its beginning">
        <AnimatePresence initial={false}>
          {list.stops.map((s, i) => {
          const first = i === 0 && !loop;
          const last = i === list.stops.length - 1 && !loop;
          const next = list.stops[i + 1] ?? list.stops[0];
          const becomes = `Becomes ${names[next.molecule]?.text ?? ""}`;
          const shown = shownBy(list, i, loop, offered);
          return (
            <StopRow
              key={s.key}
              at={s.key}
              name={names[s.molecule]}
              onMove={(by) => onChange(movedStop(list, i, i + by))}
              onRemove={list.stops.length > 1 ? () => onChange({ ...list, stops: list.stops.filter((x) => x.key !== s.key) }) : undefined}
            >
              <ChoicesOpen value={rows(String(s.key))}>
                <ChoicesEasing open={first && offered.opens.length > 0} name="Opens with">
                  <MenuChoice set={set("Opens with", orNothing(offered.opens), list.opens, (id) => onChange({ ...list, opens: id }))} />
                </ChoicesEasing>
                {offered.shows.length > 0 && <MenuChoice set={set("Shows", orNothing(offered.shows), shown, (id) => change(s.key, { shows: id }))} />}
                <ChoicesEasing open={joins[i] && offered.changes.length > 0} name={becomes}>
                  {several ? (
                    <MenuChoice
                      set={{
                        name: becomes,
                        now: labelOf(offered.changes, s.by ?? list.change),
                        options: [{ name: "As every change", on: s.by === undefined, pick: () => change(s.key, { by: undefined }) }, ...offered.changes.map((c) => ({ name: c.label, on: s.by === c.id, pick: () => change(s.key, { by: c.id }) }))],
                      }}
                    />
                  ) : (
                    <MenuChoice set={set(becomes, offered.changes, s.by ?? list.change, (id) => onChange({ ...list, change: id, stops: list.stops.map((x) => ({ ...x, by: undefined })) }))} />
                  )}
                </ChoicesEasing>
                <ChoicesEasing open={last && offered.closes.length > 0} name="Closes with">
                  <MenuChoice set={set("Closes with", orNothing(offered.closes), list.closes, (id) => onChange({ ...list, closes: id }))} />
                </ChoicesEasing>
              </ChoicesOpen>
            </StopRow>
          );
          })}
        </AnimatePresence>
      </Reorder.Group>
      <ChoicesOpen value={rows("more")}>
        {/* (the same molecule more than once: each choice a molecule rendered, put last) */}
        <MenuChoice set={{ name: "Show one again", now: "", options: names.map((n, m) => ({ name: n.text, on: false, pick: () => onChange(withStop(list, m)) })) }} />
      </ChoicesOpen>
    </div>
  );
}

/** How a molecule is put in and taken out: as the card's rows open and shut (MenuChoice). */
const ROW_EASE = { duration: 0.18, ease: [0.4, 0, 0.2, 1] as [number, number, number, number] };

/** One molecule of the film: its name, what it is taken hold of by - dragged, or moved by the arrows - and what takes it out, over its rows. */
function StopRow({ at, name, onMove, onRemove, children }: { at: number; name: MoleculeName | undefined; onMove: (by: -1 | 1) => void; onRemove?: () => void; children: React.ReactNode }) {
  const drag = useDragControls();
  const said = name?.text ?? "";
  return (
    <Reorder.Item
      value={at}
      dragListener={false}
      dragControls={drag}
      // (put in and taken out by its height, moved by its place alone: its words are never stretched)
      layout="position"
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ ...ROW_EASE, layout: { duration: DURATION.move, ease: EASE } }}
      className="relative overflow-hidden border-t border-gh-line bg-white"
    >
      <div className="mt-1 flex h-8 items-center gap-2 px-3">
        <button
          type="button"
          aria-label={`Move ${said}`}
          title="Drag to move it, or press the up and down arrows"
          onPointerDown={(e) => {
            e.preventDefault();
            e.currentTarget.focus();
            drag.start(e);
          }}
          onKeyDown={(e) => {
            if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
            e.preventDefault();
            onMove(e.key === "ArrowUp" ? -1 : 1);
          }}
          className="-ml-1 grid h-6 w-6 shrink-0 cursor-grab touch-none place-items-center rounded-md text-gh-gray outline-none transition-colors duration-150 ease-meno hover:bg-gh-base hover:text-gh-black focus-visible:ring-2 focus-visible:ring-accel-lightbase active:cursor-grabbing"
        >
          <Bars3Icon aria-hidden className="h-4 w-4" />
        </button>
        <span className="min-w-0 flex-1 truncate font-medium">{name?.formula ? <FormulaText text={said} counts /> : said}</span>
        {onRemove && (
          <button
            type="button"
            aria-label={`Take ${said} out of the film`}
            title="Take it out of the film"
            onClick={onRemove}
            className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-gh-gray outline-none transition-colors duration-150 ease-meno hover:bg-gh-base hover:text-gh-black focus-visible:ring-2 focus-visible:ring-accel-lightbase"
          >
            <XMarkIcon aria-hidden className="h-4 w-4" />
          </button>
        )}
      </div>
      <div className="mb-1 pl-5">{children}</div>
    </Reorder.Item>
  );
}
