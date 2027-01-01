import { motion } from "motion/react";
import { DROP } from "../../theme/motion";
import { useLeaving } from "../../theme/leaving";
import { useEffect, useRef, useState } from "react";
import { EXPORT_ROLE, optionsFor, writeRole, type Writer } from "../../../lib/io/writers";
import type { Holds } from "./fileActions";
import { rememberable, valuesOf, type Known, type OptionValues } from "../../../lib/options";
import { useAppSettings } from "../../../lib/settings/appSettings";
import PageOver from "../../controls/PageOver";
import OptionsForm from "../../options/OptionsForm";
import { useInFront } from "../../layouts/inFront";
import { skeletonWhy } from "../../../lib/chem/skeleton";
import { AS_DRAWN, namedSaid, type PictureDrawn } from "../../../lib/picture/askedWidth";
import ExportSize from "./ExportSize";
import { tooLarge } from "./utils/pictureTooLarge";
import type { CardNote } from "./utils/leftOutOfFile";
import { NamedText } from "../../abbreviations/FormulaText";
import { exportCardStyle, type CardBeside } from "./components/cardBeside";
import { useHost } from "../../../lib/page/host";

/** Meno's writers that write molecules in 3D: their atoms as they are, with no hydrogens added. */
const WRITES_3D = new Set(["sdf", "xyz", "pdb"]);

/**
 * Export, asked before the file's name (docs/FILE-IO.md, *Save and
 * Export*): the kind of file - those the canvas can be written as, Meno's
 * and the plugins' added; first the kind of the file it came from, else the
 * one chosen last time, where it is among them - and that kind's options, as
 * its writer declares them (lib/io/writers), the last chosen remembered.
 * A writer given one molecule is given the molecules in 3D selected - one
 * system, where several are: Export is for the selection (the maintainer,
 * 2026-10-10), and a plugin's writer is offered only where it holds some.
 * Options that start from what is written (lib/options `Known`) start from
 * those. A picture's are how large it is written, with what that makes of the
 * drawing (./ExportSize). A card over the canvas, as Ask3D is, beside what is written where
 * there is room, so that it stays in view (utils/besideExported) - or, asked for by a button
 * outside it, under that button. Whole in the window, wherever that is (components/cardBeside `exportCardStyle`).
 */
export default function ExportCard({
  writers,
  from,
  what,
  selected,
  known,
  skeletons,
  hydrogensAdded,
  bare,
  said,
  measure,
  ownWidth,
  beside,
  cover = 0,
  overWords = false,
  onExport,
  onCancel,
}: {
  /** What the canvas can be written as, the fittest first. */
  writers: readonly Writer[];
  /** What is on the canvas: a writer's options about what it does not hold are not shown. */
  what: Holds;
  /** The kind of the file the canvas came from, where it can be written as it. */
  from?: string;
  /** The molecules in 3D selected, by id. */
  selected: readonly number[];
  /** What Meno knows of the molecules in 3D written, by their ids. */
  known: (ids: readonly number[]) => Partial<Record<Known, string | number>>;
  /** How many of the molecules in 3D, by their ids, are skeletons - their hydrogens not there (lib/chem/skeleton). */
  skeletons: (ids: readonly number[]) => number;
  /** Of the skeletons among them, those that can take their hydrogens in one way only, which a writer given molecules writes with them: how many, and what is added, in words (chem/hydrogensOneWay). */
  hydrogensAdded?: (ids: readonly number[]) => { count: number; said?: string };
  /** What is said of the skeletons among them as they are written, and whether the file marks them as such (utils/completeness `skeletonsWritten`). */
  bare: (ids: readonly number[], marked: boolean) => string | null;
  /** What is to be known of a kind of file before it is written, as its options (`values`) now are, in plain words over them, a sentence for each thing: how many records it has, what it does not hold or say. None where it says it all. */
  said?: (writerId: string, values: OptionValues) => readonly CardNote[];
  /** How a kind of picture draws what is written, before it is made: how large, and the sizes on it. */
  measure?: (writerId: string) => Promise<PictureDrawn>;
  /** The width of the column of the page that is written, as it is said (presenting/columnPicture): it is the picture's, with none to choose. */
  ownWidth?: string;
  /** Where it stands: beside what is written, or under the button that asked for it. None: over the middle of the canvas. */
  beside?: CardBeside;
  /** How much of the canvas's right side the column covers, in px: the card keeps clear of it. */
  cover?: number;
  /** Over other words than the page's, where it is solid. */
  overWords?: boolean;
  onExport: (writer: Writer, values: OptionValues, molecules: number[]) => void;
  onCancel: () => void;
}) {
  const host = useHost();
  const remembered = useAppSettings((s) => s.options);
  const rememberOptions = useAppSettings((s) => s.rememberOptions);
  const last = remembered[EXPORT_ROLE]?.kind;
  const [kind, setKind] = useState<string>(from ?? writers.find((w) => w.id === last)?.id ?? writers[0].id);
  const writer = writers.find((w) => w.id === kind) ?? writers[0];
  // (the molecules in 3D written by a writer given one: those selected)
  const given = writer.takes !== "molecule" ? [] : [...selected];
  // (each kind's options as chosen in this card, or as they were last time - or as what is written says)
  const [chosen, setChosen] = useState<Partial<Record<string, OptionValues>>>({});
  const picked = chosen[writer.id] ?? valuesOf(writer.options, remembered[writeRole(writer.id)], known(given));
  // (a column of the page is written at its own width, whatever was chosen for another picture)
  const values = ownWidth && picked.width !== undefined ? { ...picked, width: AS_DRAWN } : picked;
  const shown = optionsFor(writer, { drawing: what.drawn || what.reaction, molecules3d: what.solid });
  // (skeletons among what is written: a writer given one molecule - its charge and spin - takes none; Meno's write them as they are)
  const added = writer.takes === "molecule" ? hydrogensAdded?.(given) : undefined;
  const lacking = writer.takes === "molecule" ? skeletons(given) - (added?.count ?? 0) : what.solid && WRITES_3D.has(writer.id) ? skeletons(selected) : 0;
  const refused = writer.takes === "molecule" && lacking > 0;
  const asks = shown.length > 0 && !refused;
  // (a picture's size, measured once as its kind is first chosen: said once it is known)
  const picture = writer.options.some((o) => o.id === "width");
  const [measured, setMeasured] = useState<Partial<Record<string, PictureDrawn>>>({});
  const asked = useRef(new Set<string>());
  useEffect(() => {
    if (!picture || !measure || asked.current.has(writer.id)) return;
    asked.current.add(writer.id);
    measure(writer.id).then(
      (d) => setMeasured((m) => ({ ...m, [writer.id]: d })),
      // (what it cannot be drawn for is said as it is exported)
      () => undefined,
    );
  }, [picture, measure, writer.id]);
  const drawn = measured[writer.id];
  const ready = (writer.takes !== "molecule" || given.length > 0) && !refused && !tooLarge(writer, values, drawn);
  // (an SVG's words set in a typeface of the computer's own: named in it, never carried)
  const named = writer.by === "meno" && writer.id === "svg" ? namedSaid(drawn?.named ?? []) : null;
  const notes = refused ? [] : [...(said?.(writer.id, values) ?? []), ...(named ? [named] : [])];

  const exportRef = useRef<HTMLButtonElement>(null);
  // (the keys given to Export as it opens, once: given again each time the
  // canvas round it was drawn, they left a number field as it was typed in,
  // and the next Enter exported)
  useEffect(() => {
    exportRef.current?.focus();
  }, []);
  // (going, it is answered no more as it fades - theme/leaving)
  const { leaving, held } = useLeaving();
  // (Escape cancels while its tab is in front: in another tab it is that tab's, the card waiting)
  const inFront = useInFront();
  useEffect(() => {
    if (!inFront || leaving) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      onCancel();
    };
    host.addEventListener("keydown", onKey);
    return () => host.removeEventListener("keydown", onKey);
  }, [onCancel, inFront, leaving, host]);

  const go = () => {
    if (!ready) return;
    rememberOptions(EXPORT_ROLE, { kind: writer.id });
    if (writer.options.length) rememberOptions(writeRole(writer.id), rememberable(writer.options, picked));
    onExport(writer, values, given);
  };

  return (
    <motion.div
      role="dialog"
      aria-labelledby="export-title"
      layout
      {...DROP}
      {...held}
      className={`absolute z-50 overflow-y-auto rounded-lg border border-gh-line shadow-lg p-3 text-sm text-gh-black ${overWords ? "bg-white" : "bg-white/95"}`}
      style={exportCardStyle(beside, cover)}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <h2 id="export-title" className="font-semibold mb-2">
        Export
      </h2>
      <div role="radiogroup" aria-label="Kind of file" className="flex flex-wrap gap-1.5 mb-3">
        {writers.map((w) => (
          <button
            key={w.id}
            role="radio"
            aria-checked={w.id === writer.id}
            onClick={() => setKind(w.id)}
            className={`rounded-md border px-2.5 py-1 text-xs transition-colors duration-150 ease-meno ${
              w.id === writer.id ? "border-accel-base bg-accel-lightbase text-gh-black" : "border-gh-line text-gh-gray hover:bg-gray-100"
            }`}
          >
            {w.name}
          </button>
        ))}
      </div>
      {/* (said first, above the options: in view however many there are) */}
      {lacking > 0 && (
        <p role="note" className={`mb-3 text-xs ${refused ? "text-red-700" : "text-gh-gray"}`}>
          {refused ? skeletonWhy(lacking) : bare(selected, writer.id === "sdf")}
        </p>
      )}
      {!refused && added?.said && (
        <p role="note" className="mb-3 text-xs text-gh-gray">
          {added.said}
        </p>
      )}
      {/* (what this kind cannot hold of it, and so leaves out: said before it is written, never silently) */}
      {notes.length > 0 && (
        <div role="note" className="mb-3 space-y-1.5 text-xs text-gh-gray">
          {notes.map((s) => (
            <p key={typeof s === "string" ? s : `${s.named}${s.then}`}>{typeof s === "string" ? s : <><NamedText text={s.named} />{s.then}</>}</p>
          ))}
        </div>
      )}
      {/* (another kind's own go over these, or their room shuts where it has none, the buttons below going along) */}
      <PageOver page={asks ? `${writer.id}:${given.join(",")}` : "none"}>
        {asks && (
          <div className="mb-3">
            {picture ? (
              <ExportSize writer={writer} values={values} drawn={drawn} own={ownWidth} onChange={(v) => setChosen((c) => ({ ...c, [writer.id]: v }))} />
            ) : (
              <OptionsForm options={shown} values={values} onChange={(v) => setChosen((c) => ({ ...c, [writer.id]: v }))} />
            )}
          </div>
        )}
      </PageOver>
      {/* (kept in view at the card's foot, however many options there are above) */}
      <div className={`sticky -bottom-3 -mx-3 -mb-3 flex justify-end gap-2 px-3 pb-3 pt-2 ${overWords ? "bg-white" : "bg-white/95"}`}>
        <button onClick={onCancel} className="rounded-md border border-gh-line px-3 py-1.5 hover:bg-gray-100">
          Cancel
        </button>
        <button
          ref={exportRef}
          onClick={go}
          disabled={!ready}
          className="rounded-md border border-accel-base bg-accel-lightbase px-3 py-1.5 hover:brightness-95 disabled:opacity-50"
        >
          Export…
        </button>
      </div>
    </motion.div>
  );
}
