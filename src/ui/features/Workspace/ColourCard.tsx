import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { heardAt } from "../../page";
import { RISE } from "../../theme/motion";
import { useLeaving } from "../../theme/leaving";
import { useAppSettings } from "../../../lib/settings/appSettings";
import { forFillsOnly, setInUse } from "../../../lib/chem/palette";
import { useEditor, useEditorStore } from "./store";
import { colourTargetGone } from "./utils/menuTarget";
import { stylesOf } from "../../../lib/chem/captions";
import { twoPhased } from "../../../lib/chem/orbitals";
import { isFilled, tintOf } from "../../../lib/chem/shapes";
import { markerColour } from "../../../lib/chem/ink";
import { useHost } from "../../../lib/page/host";

/** What a colour card is for: the atoms and bonds it colours or highlights, the rings it fills, by key, the electron-pushing arrows, arrows, words on the page, writing by hand and catalytic cycles it colours, the shapes whose line it colours and which it fills, and the chains of a PDB entry whose ribbon it colours. */
export type ColourTarget = { atoms: number[]; bonds: number[]; rings: string[]; pushes?: number[]; arrows?: number[]; captions?: number[]; shapes?: number[]; inks?: number[]; cycles?: number[]; ribbons?: { molecule: number; chains: string[] } };

type Row = "color" | "highlight" | "ring" | "line" | "fill" | "tint" | "phase" | "other" | "ribbon";
const ROW_NAME: Record<Row, string> = { color: "Colour", highlight: "Highlight", ring: "Fill ring", line: "Line", fill: "Fill", tint: "Light fill", phase: "Filled", other: "Open", ribbon: "Ribbon" };
/** The rows that colour lines and letters, where a colour for fills alone is not offered (palette `fillsOnly`). */
const INK_ROWS: readonly Row[] = ["color", "line"];
/** A swatch struck through: a colour not offered here. */
const STRUCK = "linear-gradient(145deg, transparent 46%, var(--color-gh-gray) 46%, var(--color-gh-gray) 54%, transparent 54%)";
/** How far toward white a light fill is: a quarter of its colour. */
const TINT = 0.25;
/** Each swatch's square, in px. */
const SWATCH = 22;

/**
 * A card of colours where a right-click's menu was, for the part it was
 * opened on: a row for its colour, one for its highlight, and - where it
 * holds rings whole, or is one - one for the rings' fill. A swatch pressed
 * is given at once, one step each; the one given now is ringed. Closes on
 * Escape, on a press elsewhere and on a turn of the wheel.
 */
export default function ColourCard({
  target,
  x,
  y,
  within,
  onClose,
}: {
  target: ColourTarget;
  x: number;
  y: number;
  within: { width: number; height: number };
  onClose: () => void;
}) {
  const host = useHost();
  const store = useEditorStore();
  // (the set in use, chosen in Settings - and any other colour by the system's own chooser)
  const set = setInUse(useAppSettings((s) => s.colours));
  const palette = set.colours;
  const model = useEditor((s) => s.model);
  const ringFills = useEditor((s) => s.ringFills);
  const ref = useRef<HTMLDivElement>(null);
  // (going, it does nothing more as it fades - theme/leaving)
  const { leaving, held } = useLeaving();
  // what it is for undone away, or deleted: the card goes with it
  const gone = useEditor((s) => colourTargetGone(target, s));
  // (the keys given to it as it opens, once: not again each time the canvas
  // round it is drawn, which took them from wherever they had been put)
  useEffect(() => {
    ref.current?.focus();
  }, []);
  useEffect(() => {
    if (gone) onClose();
  }, [gone, onClose]);
  useEffect(() => {
    if (leaving) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // (taken: nothing behind it - the column - answers it too)
      e.preventDefault();
      onClose();
    };
    const onPress = (e: PointerEvent) => {
      if (!ref.current?.contains(heardAt(e) as Node)) onClose();
    };
    host.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPress, true);
    host.addEventListener("wheel", onClose, true);
    return () => {
      host.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPress, true);
      host.removeEventListener("wheel", onClose, true);
    };
  }, [onClose, leaving, host]);

  const parts = target.atoms.length + target.bonds.length > 0;
  const arrows = target.pushes ?? [];
  const pushes = useEditor((s) => s.relations);
  // (arrows - a reaction's, or any: their colour)
  const lines = target.arrows ?? [];
  const drawnArrows = useEditor((s) => s.arrows);
  // (catalytic cycles: their arrows' colour)
  const cycleIds = target.cycles ?? [];
  const cycles = useEditor((s) => s.cycles).filter((c) => cycleIds.includes(c.id));
  // (words on the page: their letters' colour)
  const words = target.captions ?? [];
  const captions = useEditor((s) => s.captions);
  // (an arrow has a colour, not a highlight; nor have words)
  // (shapes: their line's colour - none, no line - and, boxes among them, their fill, a colour or a light one)
  const shapeIds = target.shapes ?? [];
  const shapes = useEditor((s) => s.shapes).filter((x) => shapeIds.includes(x.id));
  const boxes = shapes.filter((x) => isFilled(x.kind));
  // (writing by hand: its colour)
  const inkIds = target.inks ?? [];
  const inks = useEditor((s) => s.inks).filter((k) => inkIds.includes(k.id));
  // (chains of a PDB entry: their ribbon's colour, in the look the entry is drawn in)
  const chainsOf = target.ribbons;
  const entry = useEditor((s) => (chainsOf ? s.molecules3d.find((m) => m.id === chainsOf.molecule) : undefined));
  // (writing in a marker alone: given none, it is in its own colour - the set's first - so none is shown as that, and it is not listed twice, as in the pen's card)
  const markerOwn = inks.length > 0 && inks.every((k) => k.pen === "marker") && !parts && !arrows.length && !lines.length && !words.length && !cycles.length ? markerColour(set) : null;
  // (orbitals alone: a colour to fill the phase drawn filled, and one for the other, where they have two - docs/EDITOR-2D.md, *Orbital lobes*)
  const orbitals = !parts && arrows.length ? pushes.filter((p) => p.kind === "orbital" && arrows.includes(p.id)) : [];
  const phases = orbitals.length > 0 && orbitals.length === arrows.length;
  const rows: Row[] = phases ? (orbitals.some((p) => twoPhased(p.shape!.form!)) ? ["phase", "other"] : ["phase"]) : [
    ...(parts ? (["color", "highlight"] as const) : arrows.length || lines.length || words.length || inks.length || cycles.length ? (["color"] as const) : []),
    ...(target.rings.length ? (["ring"] as const) : []),
    ...(shapes.length ? (["line"] as const) : []),
    ...(boxes.length ? (["fill", "tint"] as const) : []),
    ...(chainsOf ? (["ribbon"] as const) : []),
  ];
  // (the colour each row has now, where all it is for have the same one; null, none; undefined, several)
  const now = (row: Row): string | null | undefined => {
    const atoms = new Set(target.atoms);
    const bonds = new Set(target.bonds);
    if (row === "line" || row === "fill" || row === "tint") {
      const had = row === "line" ? shapes.map((x) => (x.stroke === "none" ? null : (x.stroke ?? ""))) : boxes.map((x) => x.fill ?? null);
      return had.every((c) => c === had[0]) ? had[0] : undefined;
    }
    if (row === "ribbon") {
      const said = entry?.chainsDrawn?.[entry.look ?? "primary"]?.chains ?? [];
      const own = (chainsOf?.chains ?? []).map((c) => said.find((x) => x.chain === c)?.colour ?? null);
      return own.every((c) => c === own[0]) ? own[0] : undefined;
    }
    if (row === "phase" || row === "other") {
      const had = orbitals.map((p) => (row === "phase" ? p.color : p.shape?.other) ?? null);
      return had.every((c) => c === had[0]) ? had[0] : undefined;
    }
    const had =
      row === "ring"
        ? target.rings.map((k) => ringFills[k] ?? null)
        : [
            ...model.atoms.filter((a) => atoms.has(a.id)),
            ...model.bonds.filter((b) => bonds.has(b.id)),
            ...(row === "color" ? pushes.filter((p) => arrows.includes(p.id)) : []),
            ...(row === "color" ? drawnArrows.filter((a) => lines.includes(a.id)) : []),
            ...(row === "color" ? cycles : []),
          ]
            .map((p) => (p as { color?: string; highlight?: string })[row as "color" | "highlight"] ?? null)
            .concat(row === "color" ? captions.filter((c) => words.includes(c.id)).flatMap((c) => stylesOf(c.text.length, c.marks).map((st) => st?.color ?? null)) : [])
            .concat(row === "color" ? inks.map((k) => k.color ?? null) : []);
    return had.every((c) => c === had[0]) ? had[0] : undefined;
  };
  // (a colour chosen in the system's chooser is given as it changes there, all of it one step)
  const [opened] = useState(() => `card-${performance.now()}`);
  const give = (row: Row, color: string | null, gesture?: string) => {
    const s = store.getState();
    if (row === "ring") s.fillRings(target.rings, color, gesture);
    else if (row === "ribbon") s.setChainsDrawn([chainsOf!.molecule], { chains: chainsOf!.chains, colour: color }, gesture);
    else if (row === "line") s.colourShapes(shapes.map((x) => x.id), "stroke", color ?? "none", gesture);
    else if (row === "fill" || row === "tint") s.colourShapes(boxes.map((x) => x.id), "fill", color, gesture);
    else if (row === "phase" || row === "other") s.updateOrbitals(orbitals.map((p) => p.id), row === "phase" ? { color } : { other: color }, gesture);
    else if (row === "highlight") s.colourParts({ atoms: target.atoms, bonds: target.bonds, pushes: arrows }, row, color, gesture);
    // (all of it, one step)
    else s.colourTogether({ atoms: target.atoms, bonds: target.bonds, pushes: arrows, words, arrows: lines, inks: inks.map((k) => k.id), cycles: cycles.map((c) => c.id) }, color, gesture);
  };
  // (a marker's own colour not listed twice: a swatch fewer)
  const width = 92 + (palette.length + 2 - (markerOwn && palette.includes(markerOwn) ? 1 : 0)) * (SWATCH + 4) + 12;
  const height = rows.length * (SWATCH + 10) + 12;
  return (
    <motion.div
      ref={ref}
      {...RISE}
      {...held}
      role="dialog"
      aria-label="Colour"
      tabIndex={-1}
      className="absolute z-50 rounded-md border border-gh-line bg-white px-2 py-1.5 shadow-lg text-sm text-gh-black outline-none"
      style={{ left: Math.max(0, Math.min(x, within.width - width - 8)), top: Math.max(0, Math.min(y, within.height - height - 8)), width }}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      {rows.map((row) => {
        const has = now(row);
        const own = row === "color" ? markerOwn : null;
        const ring = (c: string | null) => (has === c || (c === null && own != null && has === own) ? "ring-2 ring-offset-1 ring-gh-gray" : "");
        // (a light fill's row: the colours toward white; neither fill's own an other colour)
        const tints = palette.map((c) => tintOf(c, TINT));
        const swatches = row === "tint" ? tints : own ? palette.filter((c) => c !== own) : palette;
        const known = row === "fill" || row === "tint" ? [...palette, ...tints] : palette;
        const other = !!has && !known.includes(has) && row !== "tint";
        return (
          <div key={row} role="group" aria-label={ROW_NAME[row]} className="flex items-center gap-1 py-1">
            <span className="w-[88px] shrink-0 text-gh-gray">{ROW_NAME[row]}</span>
            <button
              aria-label={own ? "The marker's own" : "None"}
              title={own ? "The marker's own" : "None"}
              aria-pressed={!!ring(null)}
              onClick={() => give(row, null)}
              className={`shrink-0 rounded-full border border-gh-line bg-white transition-shadow duration-150 ease-meno ${ring(null)}`}
              style={own ? { width: SWATCH, height: SWATCH, background: own } : { width: SWATCH, height: SWATCH, backgroundImage: "linear-gradient(135deg, transparent 46%, #c0c0c0 46%, #c0c0c0 54%, transparent 54%)" }}
            />
            {swatches.map((c) => {
              // (a colour for fills alone, in a row of lines and letters: shown, struck through, not given)
              const struck = INK_ROWS.includes(row) && forFillsOnly(set, c);
              return (
                <button
                  key={c}
                  aria-label={struck ? `${c}, for fills and highlights only` : c}
                  title={struck ? `${c}: for fills and highlights only` : c}
                  aria-pressed={!!ring(c)}
                  disabled={struck}
                  onClick={() => give(row, c)}
                  className={`shrink-0 rounded-full transition-shadow duration-150 ease-meno ${struck ? "cursor-default" : ""} ${ring(c)}`}
                  style={{ width: SWATCH, height: SWATCH, backgroundColor: c, ...(struck ? { backgroundImage: STRUCK } : {}) }}
                />
              );
            })}
            {/* any other, by the system's own chooser */}
            {row !== "tint" && (
            <label
              title="Other colour"
              data-chosen={other}
              className={`relative shrink-0 rounded-full cursor-pointer overflow-hidden transition-shadow duration-150 ease-meno ${other ? "ring-2 ring-offset-1 ring-gh-gray" : ""}`}
              style={{ width: SWATCH, height: SWATCH, background: other ? has : "conic-gradient(#d55e00, #f0e442, #009e73, #56b4e9, #0072b2, #cc79a7, #d55e00)" }}
            >
              <input
                type="color"
                aria-label="Other colour"
                className="absolute inset-0 opacity-0 cursor-pointer"
                value={has || "#000000"}
                onChange={(e) => give(row, e.target.value.toLowerCase(), `${opened}:${row}`)}
              />
            </label>
            )}
          </div>
        );
      })}
    </motion.div>
  );
}
