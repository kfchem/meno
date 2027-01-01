import {
  ArrowUturnLeftIcon,
  MagnifyingGlassIcon,
} from "@heroicons/react/24/outline";
import clsx from "clsx";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { flushSync } from "react-dom";
import {
  baseOf,
  inPoints,
  presetById,
  styleOf,
  type DrawingStyle,
  type Length,
  type StyleChoice,
} from "../../../lib/chem/style";
import {
  automaticValue,
  drawingStyleNameTaken,
  freshDrawingStyleName,
  OWN_NAME_MOST,
  ownChoice,
  STYLE_FIELDS,
  STYLE_GROUPS,
  withOwnRenamed2d,
  withOwnStyle2d,
  withSetting,
  type ShareOf,
  type StyleField,
} from "../../../lib/chem/styleFields";
import { useAppSettings } from "../../../lib/settings/appSettings";
import {
  arrowSampleSvg,
  SAMPLE_BONDS,
  SAMPLE_MOLECULE,
  sampleSvg,
} from "../../../lib/chem/styleSamples";
import { useTypefaces } from "../../fonts/typefaces";
import { useAtLeastWide } from "./sideBySide";
import CardMenu from "./CardMenu";
import { exportStyles } from "./exportStyle";
import { chosenCard, presetCards } from "./styleMenus";
import TypefacePicker from "./TypefacePicker";
import PageOver from "../../controls/PageOver";
import { Leaving } from "../../theme/leaving";
import { LEAVE } from "../../theme/motion";
import Checkbox from "../../controls/Checkbox";
import { KEPT_ON_LEAVING } from "../../controls/keptOnLeaving";
import Select from "../../controls/Select";
import { requestTypeface, useLabelFonts } from "../../fonts/typefaces";
import { boldMadeUp, weightName, weightSet, weightsOf } from "../../../lib/chem/labelFonts";
import Takes from "../../controls/Takes";
import { takesSaid, typedNumber } from "../../controls/number";
import { useRefused } from "../../controls/refused";

/**
 * Every drawing setting, grouped, with a preview drawn by the same layout as
 * the canvas. Used for the application's style in Settings and for a
 * document's own on the canvas; either way it edits a `StyleChoice` - a
 * preset and what was changed from it - and hands each change on.
 */
export type StyleEditorProps = {
  choice: StyleChoice;
  /** The style as it is drawn now, where that is still on its way to `choice`: what the settings show. */
  now?: StyleChoice;
  /**
   * A changed choice. `setting` names the setting a change is to, so that a
   * run of changes to one setting - a slider being dragged - can be taken as
   * one.
   */
  onChange: (next: StyleChoice, setting?: string) => void;
  /** Side by side with the preview where there is room (`SIDE_BY_SIDE_PX`), or stacked for a narrow panel. */
  layout?: "wide" | "narrow";
};

export default function StyleEditor({
  choice,
  now = choice,
  onChange,
  layout = "wide",
}: StyleEditorProps) {
  const style = useMemo(() => styleOf(now), [now]);
  const chosen = useMemo(() => styleOf(choice), [choice]);
  // (a setting under the hand - a slider, a number typed - is followed as it goes; a style chosen or gone back to goes over: Preview)
  const [byHand, setByHand] = useState<StyleChoice | null>(null);
  const resetRoom = useRef<HTMLDivElement>(null);
  const cutOff = (overflow: "clip" | "") => {
    if (resetRoom.current) resetRoom.current.style.overflow = overflow;
  };
  const onHand: StyleEditorProps["onChange"] = (next, setting) => {
    setByHand(next);
    onChange(next, setting);
  };
  // (side by side with the preview only where there is room for both: else as in a narrow panel)
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const roomy = useAtLeastWide(box);
  const narrow = layout === "narrow" || !roomy;
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = (f: StyleField) =>
    !q ||
    f.label.toLowerCase().includes(q) ||
    f.description.toLowerCase().includes(q);
  const changedCount = Object.keys(choice.changes).length;

  const fields = (
    <div className="min-w-0 flex-1">
      <PresetPicker choice={choice} onChange={onChange} />
      <div className="mt-5 flex items-center gap-2">
        <label className="relative flex-1">
          <MagnifyingGlassIcon className="h-4 w-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-gh-gray" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find a setting"
            aria-label="Find a setting"
            className="w-full h-8 rounded-md border border-gh-line bg-white pl-8 pr-2 text-sm outline-none focus:border-accel-base focus:ring-2 focus:ring-accel-lightbase"
          />
        </label>
        {/* (its room, and the gap before it, come and go with it: the field gives way evenly) */}
        <AnimatePresence initial={false}>
          {changedCount > 0 && (
            <Leaving key="reset">
              {(held, leaving) => (
                <motion.div
                  {...held}
                  inert={leaving}
                  initial={NO_RESET}
                  animate={{ width: "auto", marginLeft: 0, opacity: 1 }}
                  exit={NO_RESET}
                  transition={LEAVE}
                  ref={resetRoom}
                  // (cut off at its room's edge only meanwhile: there, it and the ring of its focus are whole)
                  onAnimationStart={() => cutOff("clip")}
                  onAnimationComplete={() => cutOff("")}
                >
                  <button
                    onClick={() => onChange({ ...choice, changes: {} })}
                    className="h-8 px-3 rounded-md border border-gh-line bg-white text-xs text-gh-black hover:bg-gh-base whitespace-nowrap"
                    title={`Take all ${changedCount} changes back to ${baseOf(choice).name}`}
                  >
                    Reset all ({changedCount})
                  </button>
                </motion.div>
              )}
            </Leaving>
          )}
        </AnimatePresence>
      </div>
      {STYLE_GROUPS.map((group) => {
        const inGroup = STYLE_FIELDS.filter(
          (f) => f.group === group && shown(f),
        );
        if (!inGroup.length) return null;
        const sizes = inGroup.filter((f) => !f.rule);
        const rules = inGroup.filter((f) => f.rule);
        return (
          <section key={group} id={groupId(group)} className="mt-6 scroll-mt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-gh-gray">
              {group}
            </h3>
            <div className="mt-2 rounded-lg border border-gh-line divide-y divide-gh-line bg-white">
              {sizes.map((f) => (
                <FieldRow
                  key={f.key}
                  field={f}
                  choice={choice}
                  style={style}
                  onChange={onChange}
                  onHand={onHand}
                  stacked={narrow}
                />
              ))}
              {rules.length > 0 && (
                <div className="px-3 pt-2.5 pb-1 bg-gh-base/60 text-[11px] font-medium text-gh-gray">
                  How the drawing decides
                </div>
              )}
              {rules.map((f) => (
                <FieldRow
                  key={f.key}
                  field={f}
                  choice={choice}
                  style={style}
                  onChange={onChange}
                  onHand={onHand}
                  stacked={narrow}
                />
              ))}
            </div>
          </section>
        );
      })}
      {STYLE_FIELDS.every((f) => !shown(f)) && (
        <p className="mt-6 text-sm text-gh-gray">
          No setting matches “{query}”.
        </p>
      )}
    </div>
  );

  // (one tree at either width, only its classes changing - the preview put
  // above the fields when narrow by its order, not by moving it - so that
  // crossing from one to the other keeps the fields and the preview as they
  // are, and the search box its caret)
  return (
    // (two columns, the settings and the preview, sharing the section's width: a list of the
    // groups beside them left the settings too narrow to read once Settings was centred -
    // the maintainer, 2026-10-18; the groups are headed in the column, and found by the search)
    <div ref={setBox} className={narrow ? "flex flex-col" : "flex gap-8 items-start"}>
      <div className={narrow ? "pt-3" : "contents"}>{fields}</div>
      {/* (narrow, a little wider than the settings it lies over: a chosen preset's ring, scrolled under it, no longer shows at its sides) */}
      <div className={narrow ? "order-first sticky top-0 z-10 -mx-1 px-1 bg-white pb-3 border-b border-gh-line" : "w-[26rem] shrink-0 sticky top-4"}>
        <Preview style={chosen} byHand={choice === byHand} compact={narrow} />
      </div>
    </div>
  );
}

/** Where *Reset all* comes from and goes to: no room, nor the gap before it (`gap-2`). */
const NO_RESET = { width: 0, marginLeft: -8, opacity: 0 };

const groupId = (g: string) =>
  `style-${g.toLowerCase().replace(/[^a-z]+/g, "-")}`;

// --- Presets -------------------------------------------------------------------


/**
 * The styles to pick from: the built-in presets, the user's own (their
 * styles in Settings, in every workspace) and - where the workspace is drawn
 * in an own style this computer does not have - that one, as the workspace
 * carries it. A right-click on one duplicates it into the user's own, and
 * renames or deletes one of theirs; Save as style keeps the style as it is
 * set as one of theirs.
 */
function PresetPicker({
  choice,
  onChange,
}: {
  choice: StyleChoice;
  onChange: StyleEditorProps["onChange"];
}) {
  const own = useAppSettings((s) => s.ownDrawingStyles);
  const setOwn = useAppSettings((s) => s.setOwnDrawingStyles);
  const cards = presetCards(own, choice);
  const chosen = chosenCard(own, choice);
  const card = (key: string) => cards.find((c) => c.key === key);
  // (a card's choice: a built-in preset's by its id; an own style's carrying it whole)
  const choiceOf = (key: string): StyleChoice => {
    const c = card(key);
    return !c || c.whose === "built" ? { preset: key, changes: {} } : { preset: c.id, changes: {}, own: { name: c.name, style: c.style } };
  };
  // Picking another preset with changes made asks what to do with them.
  const [asking, setAsking] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ id: string; x: number; y: number; byKey: boolean } | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const changes = Object.keys(choice.changes).length;
  const pick = (key: string) => {
    if (key === chosen) return;
    if (changes > 0) setAsking(key);
    else onChange(choiceOf(key));
  };
  const nameOf = (key: string) => card(key)?.name ?? presetById(key).name;
  const save = (name: string) => {
    const made = withOwnStyle2d(own, name, styleOf(choice));
    setOwn(made.own);
    onChange(ownChoice(made.own.find((o) => o.id === made.id)!));
  };
  return (
    <div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-2" role="radiogroup" aria-label="Styles">
        {cards.map((p) => {
          const on = p.key === chosen;
          return (
            <div
              key={p.key}
              role="radio"
              aria-checked={on}
              tabIndex={0}
              onClick={() => pick(p.key)}
              onKeyDown={(e) => {
                if (renaming === p.key) return;
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  pick(p.key);
                } else if (e.key === "ContextMenu" || (e.key === "F10" && e.shiftKey)) {
                  e.preventDefault();
                  const b = e.currentTarget.getBoundingClientRect();
                  setMenu({ id: p.key, x: b.left + 12, y: b.bottom - 8, byKey: true });
                }
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                setMenu({ id: p.key, x: e.clientX, y: e.clientY, byKey: false });
              }}
              title={p.description || undefined}
              className={clsx(
                "text-left rounded-lg border px-3 py-2 transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-accel-base",
                on
                  ? "border-accel-base bg-accel-lightbase/40 ring-1 ring-accel-base"
                  : "border-gh-line bg-white hover:bg-gh-base",
              )}
            >
              {renaming === p.key ? (
                <NameField
                  name={p.name}
                  taken={(n) => drawingStyleNameTaken(own, n, p.id)}
                  onDone={(n) => {
                    setRenaming(null);
                    if (n != null) {
                      const next = withOwnRenamed2d(own, p.id, n);
                      setOwn(next);
                      // (the workspace's carried copy takes the name too - where it is this card's, as it is)
                      if (chosen === p.key && choice.own) onChange({ ...choice, own: { name: next.find((o) => o.id === p.id)!.name, style: choice.own.style } });
                    }
                  }}
                />
              ) : (
                <div className="text-sm font-medium text-gh-black truncate">{p.name}</div>
              )}
              <div className="text-[11px] leading-snug text-gh-gray line-clamp-2">
                {p.whose === "built" ? p.description : p.whose === "own" ? "Your own" : "In this workspace"}
              </div>
              <div className="mt-1 text-[11px] text-gh-black/70 tabular-nums">
                {summary(p.style)}
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex items-center gap-2">
        {saving ? (
          <div className="flex items-center gap-2 text-xs text-gh-gray">
            Save as
            <NameField
              name={freshDrawingStyleName(own, `${nameOf(chosen)} copy`)}
              taken={(n) => drawingStyleNameTaken(own, n)}
              onDone={(n) => {
                setSaving(false);
                if (n != null) save(n);
              }}
            />
          </div>
        ) : (
          <button
            onClick={() => setSaving(true)}
            className="h-7 px-2.5 rounded-md border border-gh-line bg-white text-xs text-gh-black hover:bg-gh-base"
            title="Keep this style, as it is set, as one of your own, offered in every workspace"
          >
            Save as style…
          </button>
        )}
      </div>
      {problem && <p className="mt-2 text-xs text-red-700">{problem}</p>}
      {menu && (
        <CardMenu
          at={menu}
          label="Style"
          onClose={() => setMenu(null)}
          items={[
            {
              name: "Duplicate",
              run: () => {
                const c = card(menu.id)!;
                setOwn(withOwnStyle2d(own, `${c.name} copy`, c.style).own);
              },
            },
            {
              name: "Export style…",
              run: () => {
                const c = card(menu.id)!;
                exportStyles({ drawing: [{ name: c.name, style: c.style }], molecules3d: [] }).catch((e) =>
                  setProblem(`The style could not be exported: ${e instanceof Error ? e.message : String(e)}`),
                );
              },
            },
            ...(card(menu.id)?.whose === "own"
              ? [
                  { name: "Rename", run: () => setRenaming(menu.id) },
                  { name: "Delete", run: () => setOwn(own.filter((o) => o.id !== menu.id)) },
                ]
              : []),
          ]}
        />
      )}
      {asking && (
        <div
          role="alertdialog"
          className="mt-2 rounded-lg border border-gh-line bg-gh-base px-3 py-2 text-sm flex flex-wrap items-center gap-2 meno-fade-in"
        >
          <span className="flex-1 min-w-[12rem] text-gh-black">
            {changes === 1 ? "One setting is" : `${changes} settings are`}{" "}
            changed from {nameOf(chosen)}. Keep{" "}
            {changes === 1 ? "it" : "them"} on {nameOf(asking)}?
          </span>
          <button
            onClick={() => {
              onChange({ ...choiceOf(asking), changes: choice.changes });
              setAsking(null);
            }}
            className="h-7 px-2.5 rounded-md border border-gh-line bg-white text-xs hover:bg-gray-100"
          >
            Keep changes
          </button>
          <button
            onClick={() => {
              onChange(choiceOf(asking));
              setAsking(null);
            }}
            className="h-7 px-2.5 rounded-md bg-accel-base text-white text-xs hover:opacity-90"
          >
            Use {nameOf(asking)} as it is
          </button>
          <button
            onClick={() => setAsking(null)}
            className="h-7 px-2 rounded-md text-xs text-gh-gray hover:text-gh-black"
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}

/** A style's name, being typed: Enter keeps it, Escape the old one; an empty name, or another style's, is said under it and not kept. */
export function NameField({ name, taken, onDone }: { name: string; taken: (name: string) => boolean; onDone: (name: string | null) => void }) {
  const [text, setText] = useState(name);
  const field = useRef<HTMLInputElement>(null);
  const n = text.trim();
  const wrong = !n ? "A style needs a name." : taken(n) ? "Another style has this name." : null;
  return (
    <>
      <input
        ref={field}
        autoFocus
        value={text}
        maxLength={OWN_NAME_MOST}
        aria-label="Style name"
        aria-invalid={!!wrong}
        onFocus={(e) => e.currentTarget.select()}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter" && !wrong) onDone(n);
          else if (e.key === "Escape") onDone(null);
        }}
        onBlur={() => onDone(wrong ? null : n)}
        className={clsx("h-7 rounded-md border bg-white px-2 text-sm font-medium text-gh-black outline-none", wrong ? "border-red-500" : "border-accel-base")}
      />
      <Takes field={field} refused={!!wrong} said={wrong ?? ""} />
    </>
  );
}

/** A style's size at a glance: its bond, its line and its labels. */
function summary(style: DrawingStyle): string {
  return (
    `${fmt(style.bondLengthPt, 1)} pt bond · ` +
    `${fmt(inPoints(style.lineThickness, style), 2)} pt line · ` +
    `${style.fontFamily} ${fmt(inPoints(style.fontSize, style), 1)}`
  );
}

// --- Preview -------------------------------------------------------------------

/** "fit" scales the drawing to the box; a number is that many times its size on the page. */
type Magnification = "fit" | 1 | 2 | 4;
const MAGNIFICATIONS: Magnification[] = ["fit", 1, 2, 4];

/**
 * What the style draws: a molecule, and the kinds of bond and an arrow.
 * Another style - one chosen, or gone back to - goes over the one before,
 * and what lies under it goes along with its height (controls/PageOver); a
 * setting under the hand (`byHand`) is followed as it goes.
 */
function Preview({ style, byHand, compact = false }: { style: DrawingStyle; byHand: boolean; compact?: boolean }) {
  const [mag, setMag] = useState<Magnification>("fit");
  const [shown, setShown] = useState({ style, turn: 0 });
  if (shown.style !== style) setShown({ style, turn: shown.turn + (byHand ? 0 : 1) });
  return (
    <div>
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-gh-gray">
          Preview
        </span>
        <div
          className="flex rounded-md border border-gh-line overflow-hidden"
          role="group"
          aria-label="Magnification"
        >
          {MAGNIFICATIONS.map((m) => (
            <button
              key={m}
              onClick={() => setMag(m)}
              aria-pressed={m === mag}
              title={
                m === "fit"
                  ? "Scaled to the box"
                  : m === 1
                    ? "The size it has on the page"
                    : `${m} times the size it has on the page`
              }
              className={clsx(
                "h-6 px-2 text-[11px] border-l border-gh-line first:border-l-0",
                m === mag
                  ? "bg-accel-base text-white"
                  : "bg-white text-gh-gray hover:bg-gh-base",
              )}
            >
              {m === "fit" ? "Fit" : m === 1 ? "Actual" : `${m}×`}
            </button>
          ))}
        </div>
      </div>
      <PageOver page={String(shown.turn)}>
        <Drawings style={style} mag={mag} compact={compact} />
      </PageOver>
    </div>
  );
}

function Drawings({ style, mag, compact }: { style: DrawingStyle; mag: Magnification; compact: boolean }) {
  // placed by the typeface's own letters once they have been read
  const fonts = useTypefaces(style.fontFamily);
  const molecule = useMemo(
    // Fitted, it is drawn large and scaled down to the box.
    () => sampleSvg(SAMPLE_MOLECULE, style, mag === "fit" ? 4 : mag),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fonts: see above
    [style, mag, fonts],
  );
  const bonds = useMemo(
    () => [
      ...SAMPLE_BONDS.map((s) => ({
        name: s.name,
        svg: sampleSvg(s, style, 2),
      })),
      { name: "Reaction arrow", svg: arrowSampleSvg(style, 2) },
    ],
    [style],
  );
  // (beside a narrow panel's molecule, the arrow alone)
  const arrow = useMemo(() => arrowSampleSvg(style, 1.5), [style]);
  return (
    <>
      <div
        className={clsx(
          "mt-2 rounded-lg border border-gh-line bg-white flex overflow-auto p-3 [&>svg]:m-auto [&>svg]:shrink-0",
          mag === "fit" &&
            "[&>svg]:max-w-full [&>svg]:w-auto [&>svg]:h-auto [&>svg]:shrink",
          mag === "fit" && (compact ? "[&>svg]:max-h-40" : "[&>svg]:max-h-64"),
        )}
        style={{ minHeight: compact ? 120 : 200 }}
        // The SVG comes from our own layout, not from outside; what a
        // document's style gives it - a typeface's name - is escaped there.
        dangerouslySetInnerHTML={{ __html: molecule }}
      />
      {compact && (
        <div
          aria-label="Reaction arrow"
          className="mt-1.5 rounded-lg border border-gh-line bg-white flex justify-center py-1.5 [&>svg]:max-w-full [&>svg]:h-auto"
          dangerouslySetInnerHTML={{ __html: arrow }}
        />
      )}
      {!compact && (
        <div className="mt-2 grid grid-cols-4 gap-1.5">
          {bonds.map((b) => (
            <figure
              key={b.name}
              className="rounded-md border border-gh-line bg-white flex flex-col items-center justify-end px-1 pt-2 pb-1 min-h-[3.5rem]"
            >
              <div
                className="flex-1 flex items-center [&>svg]:max-w-full [&>svg]:max-h-12 [&>svg]:w-auto [&>svg]:h-auto"
                dangerouslySetInnerHTML={{ __html: b.svg }}
              />
              <figcaption className="text-[10px] text-gh-gray mt-1 max-w-2xl">
                {b.name}
              </figcaption>
            </figure>
          ))}
        </div>
      )}
    </>
  );
}

// --- One setting ---------------------------------------------------------------

function FieldRow({
  field,
  choice,
  style,
  onChange,
  onHand,
  stacked,
}: {
  field: StyleField;
  choice: StyleChoice;
  style: DrawingStyle;
  onChange: StyleEditorProps["onChange"];
  /** A value set here, by hand. */
  onHand: StyleEditorProps["onChange"];
  /** The control below the words rather than beside them, for a narrow panel. */
  stacked: boolean;
}) {
  const key = field.key;
  const preset = baseOf(choice);
  return (
    <SettingRow
      field={field}
      style={style}
      changed={key in choice.changes}
      onSet={(value) => onHand(withSetting(choice, key, value), key)}
      onReset={() => onChange(withSetting(choice, key, preset.style[key] as never), key)}
      resetTitle={`Back to ${preset.name}'s value`}
      stacked={stacked}
    />
  );
}

/**
 * One setting: its name and what it does, and a control for its value in
 * `style`. `changed` marks it as set where it is shown, over what it would
 * otherwise be, which `onReset` goes back to; `onSet` is given undefined
 * for Automatic.
 */
export function SettingRow({
  field,
  style,
  changed,
  onSet,
  onReset,
  resetTitle,
  stacked,
}: {
  field: StyleField;
  style: DrawingStyle;
  changed: boolean;
  onSet: (value: DrawingStyle[keyof DrawingStyle] | undefined) => void;
  onReset: () => void;
  resetTitle: string;
  stacked: boolean;
}) {
  const key = field.key;
  const set = (value: DrawingStyle[typeof key] | undefined) => onSet(value);
  const raw = style[key];
  const auto = field.automatic ? automaticValue(key, style) : undefined;
  const isAuto = field.automatic !== undefined && raw === undefined;
  const value = isAuto ? auto : raw;

  return (
    <div
      className={clsx(
        "px-3 py-2.5 relative",
        changed && "bg-accel-lightbase/15",
      )}
    >
      {changed && (
        <span
          aria-hidden
          className="absolute left-0 top-2 bottom-2 w-0.5 rounded-full bg-accel-base"
        />
      )}
      <div
        className={clsx(
          "flex gap-3",
          stacked ? "flex-col items-stretch gap-2" : "items-start",
        )}
      >
        <div className="min-w-0 flex-1">
          <div className="text-sm text-gh-black">{field.label}</div>
          <p className="text-xs leading-snug text-gh-gray mt-0.5 max-w-2xl">
            {field.description}
          </p>
          {field.automatic && (
            <Checkbox
              checked={isAuto}
              onChange={(on) => set(on ? undefined : (auto as never))}
              className="mt-1.5 gap-1.5 text-xs text-gh-gray select-none"
            >
              Automatic: {field.automatic}
            </Checkbox>
          )}
        </div>
        <div
          className={clsx(
            "shrink-0 flex items-center gap-1.5",
            stacked ? "justify-end" : "pt-0.5",
          )}
        >
          <Control
            field={field}
            value={value}
            style={style}
            disabled={isAuto}
            onSet={set}
          />
          <button
            onClick={onReset}
            disabled={!changed}
            aria-label={`Reset ${field.label}`}
            title={changed ? resetTitle : "Not changed"}
            className="h-6 w-6 rounded-md flex items-center justify-center text-gh-gray hover:bg-gh-base hover:text-gh-black disabled:opacity-0"
          >
            <ArrowUturnLeftIcon className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

const SHARE_SUFFIX: Record<ShareOf, string> = {
  bond: "% of bond",
  "font size": "% of font",
  "ring radius": "% of radius",
  "arrowhead length": "% of head",
};

function Control({
  field,
  value,
  style,
  disabled,
  onSet,
}: {
  field: StyleField;
  value: unknown;
  style: DrawingStyle;
  disabled: boolean;
  onSet: (v: never) => void;
}) {
  const k = field.kind;
  const set = onSet as (v: unknown) => void;
  switch (k.type) {
    case "points": {
      const v = value as number;
      return (
        <div className="flex flex-col items-end gap-0.5">
          <Numeric
            value={v}
            min={k.min}
            max={k.max}
            step={k.step}
            digits={1}
            unit="pt"
            disabled={disabled}
            onChange={set}
            label={field.label}
          />
          <span className="text-[10px] text-gh-gray">
            = {fmt((v / 72) * 25.4, 2)} mm
          </span>
        </div>
      );
    }
    case "length": {
      const len = value as Length;
      const L = style.bondLengthPt;
      const inPt = len.unit === "pt";
      const shown = inPt ? len.value : len.value * 100;
      return (
        <div className="flex items-center gap-1">
          <Numeric
            value={shown}
            min={inPt ? k.min : (k.min / L) * 100}
            max={inPt ? k.max : (k.max / L) * 100}
            step={inPt ? k.step : 0.5}
            digits={inPt ? 2 : 1}
            disabled={disabled}
            onChange={(n) => set({ value: inPt ? n : n / 100, unit: len.unit })}
            label={field.label}
          />
          <Select
            value={len.unit}
            disabled={disabled}
            label={`${field.label}: unit`}
            options={[
              { value: "pt", label: "pt" },
              { value: "bond", label: "% of bond" },
            ]}
            onChange={(unit: Length["unit"]) => {
              if (unit === len.unit) return;
              // The same length, given the other way.
              const pts = inPt ? len.value : len.value * L;
              set(
                unit === "pt"
                  ? { value: round(pts, 2), unit }
                  : { value: round(pts / L, 4), unit },
              );
            }}
          />
        </div>
      );
    }
    case "share":
      return (
        <Numeric
          value={(value as number) * 100}
          min={k.min * 100}
          max={k.max * 100}
          step={k.step * 100}
          digits={1}
          unit={SHARE_SUFFIX[k.of]}
          disabled={disabled}
          onChange={(n) => set(n / 100)}
          label={field.label}
        />
      );
    case "angle":
      return (
        <Numeric
          value={value as number}
          min={k.min}
          max={k.max}
          step={k.step}
          digits={0}
          unit="°"
          disabled={disabled}
          onChange={set}
          label={field.label}
        />
      );
    case "colour":
      return (
        <label className="flex items-center gap-1.5">
          <input
            type="color"
            value={value as string}
            aria-label={field.label}
            onChange={(e) => set(e.target.value)}
            className="h-7 w-9 rounded-md border border-gh-line bg-white p-0.5"
          />
          <span className="font-mono text-xs text-gh-gray w-16">
            {value as string}
          </span>
        </label>
      );
    case "typeface":
      return (
        <TypefacePicker
          value={value as string}
          suggested={k.suggested}
          label={field.label}
          onChange={set}
        />
      );
    case "weight":
      return <WeightPicker label={field.label} family={style.fontFamily} value={value as number} onChange={set} />;
    case "choice":
      return (
        <Segmented
          label={field.label}
          value={value as string}
          options={k.options}
          onChange={set}
        />
      );
  }
}

/** The weights `family` has, by name, the one letters set in `value` are drawn in chosen: a weight it has not stays the style's, for a typeface that has it. */
function WeightPicker({ label, family, value, onChange }: { label: string; family: string; value: number; onChange: (v: number) => void }) {
  // (what it has is known once its file is read)
  useEffect(() => requestTypeface(family), [family]);
  useLabelFonts((s) => s.version);
  const options = weightsOf(family).map((w) => ({ value: `${w}`, label: weightName(w, boldMadeUp(family)) }));
  return <Select label={label} value={`${weightSet(family, value)}`} options={options} onChange={(v) => onChange(Number(v))} className="shrink-0" />;
}

function Segmented({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly { value: string; label: string }[];
  onChange: (v: string) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="flex rounded-md border border-gh-line overflow-hidden"
    >
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={clsx(
            "h-7 px-3 text-xs border-l border-gh-line first:border-l-0",
            o.value === value
              ? "bg-accel-base text-white"
              : "bg-white text-gh-black hover:bg-gh-base",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/**
 * A number to type or slide. What is typed is taken as soon as it is a
 * number in range, so the preview follows; one it does not take goes back,
 * as the box is left, to the number before, and the box says what it takes.
 */
export function Numeric({
  value,
  min,
  max,
  step,
  digits,
  unit,
  disabled,
  onChange,
  label,
}: {
  value: number;
  min: number;
  max: number;
  step: number;
  digits: number;
  unit?: ReactNode;
  disabled?: boolean;
  onChange: (n: number) => void;
  label: string;
}) {
  const [text, setText] = useState(fmt(value, digits));
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    if (!editing) setText(fmt(value, digits));
  }, [value, digits, editing]);
  const field = useRef<HTMLInputElement>(null);
  const [refused, refuse] = useRefused(field);
  // (the number as its field was taken: what it goes back to from one it does not take, the drawing having followed what was typed till then)
  const began = useRef(value);
  const read = (t: string) => {
    const n = typedNumber(t);
    return n >= min && n <= max ? n : null;
  };
  return (
    <div className="flex items-center gap-2">
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={Math.min(max, Math.max(min, value))}
        disabled={disabled}
        aria-label={`${label}: slider`}
        onChange={(e) => onChange(round(Number(e.target.value), digits + 1))}
        className="w-24 h-1 accent-accel-base disabled:opacity-40"
      />
      <span className="flex items-center gap-1">
        <input
          ref={field}
          type="text"
          inputMode="decimal"
          value={text}
          disabled={disabled}
          aria-label={label}
          aria-invalid={refused || undefined}
          {...KEPT_ON_LEAVING}
          onFocus={() => {
            setEditing(true);
            began.current = value;
          }}
          onChange={(e) => {
            setText(e.target.value);
            refuse(false);
            const n = read(e.target.value);
            if (n != null) onChange(n);
          }}
          onBlur={() => {
            setEditing(false);
            // (as it shows the number, or one it takes: taken as it was typed)
            if (text === fmt(value, digits) || read(text) != null) return;
            if (began.current !== value) onChange(began.current);
            refuse(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
            if (e.key === "Escape") {
              flushSync(() => setText(fmt(value, digits)));
              (e.target as HTMLInputElement).blur();
            }
          }}
          className={clsx("w-16 h-7 rounded-md border bg-white px-2 text-right text-sm tabular-nums outline-none transition-colors duration-150 ease-meno focus:ring-2 focus:ring-accel-lightbase disabled:opacity-50", refused ? "border-accel-accent" : "border-gh-line focus:border-accel-base")}
        />
        <Takes field={field} refused={refused} said={takesSaid({ min, max })} />
        {unit && (
          <span className="text-xs text-gh-gray min-w-[1.25rem]">{unit}</span>
        )}
      </span>
    </div>
  );
}

function round(n: number, digits: number): number {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}

/** A number with at most `digits` decimals, and no trailing zeros. */
function fmt(n: number, digits: number): string {
  return String(round(n, digits));
}
