import { useThree } from "@react-three/fiber";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import {
  labelBox,
  labelSetOf,
  type Atom as LAtom,
  type LabelBox,
  type TextItem,
} from "../../../../lib/chem/layout2d";
import {
  MARK_HALF_HEIGHT,
  markFontPx,
  MARKS_APART,
  STEREO_GAP,
  notesBoxes,
  stereoPlaces,
  stereoTextEms,
  stereoTextItem,
  valenceMessage,
  type ChemMarks,
} from "../chem/marks";
import { useEditor } from "../store";
import type { Model } from "../store/types";
import { pointedSaid } from "../configuration/pointedSaid";
import { markGlideStep, type MarkGlides } from "../utils/markGlide";
import { useDrawnClock, useDrawnLayout, useDrawnZoom } from "./drawnLayoutContext";
import { atLevel } from "../pageGl/levels";
import { atomLevels, markLevel } from "../utils/pageOrder";
import { usePresence } from "../../../theme/presence";
import { MarkHold } from "./MarkHold2D";
import MarkBoxes2D from "./MarkBoxes2D";
import { markAtoms, marksDrawn } from "./marksHeld";
import { Texts2D } from "./Labels2D";
import PageTip from "./PageTip";
import { EITHER_SAID } from "../utils/layoutMarks";

/** Nothing worked out, for a drawing with nothing to mark. */
const NO_ATOMS = new Map<number, LAtom>();
const NO_MODEL: Model = { atoms: [], bonds: [] };

/** A mark's words sit over the drawing, and under the canvas's buttons and cards. */
const Z_RANGE: [number, number] = [20, 10];
/** R, S, E and Z over the drawing's bonds and labels, under the marks' boxes. */
const STEREO_ORDER = 35;




/**
 * The marks on the structure: a ring round each atom with more bonds than it
 * can have - saying what is wrong while the pointer is on it - and R, S, E
 * and Z beside stereocentres and double bonds (one asked for with none
 * saying why while the pointer is on it, and a Z or E that turns in the
 * mirror image saying so), each placed clear of
 * the bonds and labels, and written as the drawing's labels are - in its
 * typeface and its colour, in italics, in parentheses if its style says
 * so. They are the editor's, drawn by WebGL with the page - never lagging
 * a pan or a zoom (the maintainer, 2026-10-27; docs/LOOK.md) - over the
 * drawing where it stands this frame; only what a box says, while it is
 * pointed at, is HTML. A picture of the drawing has R, S, E and Z placed
 * and written as here (chem/marks `stereoPictureItems`, `stereoTextItem`,
 * 2026-10-21), never the rings; nor has a talk the rings.
 */
export default function ChemMarks2D({
  marks,
  unsure,
  read,
}: {
  marks: ChemMarks | null;
  /** What the drawing shows only by luck, by id - and, for an atom of a ring drawn in perspective that is not read, its own words. */
  unsure?: { atoms: Set<number>; bonds: Set<number>; said?: Map<number, string> };
  /** What Meno was unsure of as it read parts from a figure, still as read: each with what it says (utils/figures `readMarks`). */
  read?: { atoms: Map<number, string>; bonds: Map<number, string> };
}) {
  const { atoms, layout, opts, growing } = useDrawnLayout();
  const model = useEditor((s) => s.model);
  const hoveredAtom = useEditor((s) => s.hovered.atomId);
  const hoveredBond = useEditor((s) => s.hovered.bondId);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => invalidate(), [marks, invalidate]);

  // (nothing worked out over the drawing while there is nothing to mark -
  // every frame of a drag over a large drawing - and R, S, E and Z only
  // where there are any)
  const stereoWanted = !!marks && (marks.centres.size > 0 || marks.doubleBonds.size > 0);
  const wanted = stereoWanted || !!marks?.said?.size || !!marks?.valence.size || !!unsure?.atoms.size || !!unsure?.bonds.size || !!read?.atoms.size || !!read?.bonds.size;
  // (the view's zoom, where there is anything to mark: with nothing, a zoom
  // draws nothing here again - and marks fading out keep the size they had)
  const zoomWanted = useRef(1);
  const zoom = useDrawnZoom((z) => (wanted ? (zoomWanted.current = z) : zoomWanted.current));
  // each atom where it is drawn this frame: a dragged atom where it is
  const at = useMemo(() => (wanted ? new Map(atoms.map((a) => [a.id, a])) : NO_ATOMS), [wanted, atoms]);
  // the structure where it is drawn this frame
  const drawn: Model = useMemo(
    () =>
      stereoWanted
        ? {
            atoms: model.atoms.map((a) => {
              const d = at.get(a.id);
              return d ? { ...a, x: d.x, y: d.y } : a;
            }),
            bonds: model.bonds,
          }
        : NO_MODEL,
    [stereoWanted, at, model],
  );
  // (labels sized in the drawing's units are as big at any zoom: their boxes
  // are not worked out again as the view zooms)
  const labelZoom = opts.units === "px" ? zoom : null;
  const boxes = useMemo(() => {
    const set = labelSetOf(opts);
    const out = new Map<number, LabelBox>();
    if (!wanted) return out;
    for (const t of layout.texts) {
      const id = t.atom != null ? atoms[t.atom]?.id : undefined;
      if (id == null) continue;
      const size = labelZoom != null ? t.fontPx / Math.max(labelZoom, 1e-6) : t.fontPx;
      out.set(id, labelBox(t, size, set));
    }
    return out;
  }, [wanted, layout, atoms, opts, labelZoom]);
  // (and what is set beside the drawing - an atom's "and1", its map number - for R and S to keep off as well)
  const notes = useMemo(
    () => (wanted ? notesBoxes(layout.texts, (t) => (labelZoom != null ? t.fontPx / Math.max(labelZoom, 1e-6) : t.fontPx), labelSetOf(opts)) : []),
    [wanted, layout, opts, labelZoom],
  );

  const z = Math.max(zoom, 1e-6);
  const labelFont = opts.units === "px" ? opts.fontPx / z : opts.fontPx;
  // (as large on the page at every zoom: the labels' size times MARK_SCALE, its pixels on the screen this zoom)
  const fontPx = markFontPx(labelFont, z);
  // (R, S, E and Z as the drawing's style writes them)
  const parentheses = !!opts.stereoParentheses;
  const gap = opts.stereoGap ?? STEREO_GAP;

  // R, S, E and Z, each placed clear of the bonds, the labels and the
  // marks placed before it
  // (the marks as big on the page at every zoom go where they went: a zoom
  // does not place them all again)
  const markSize = (fontPx / z).toPrecision(12);
  // what each of R, S, E and Z is measured from - its atom, its bond's
  // middle - and those put by hand, where they were put
  const from = useMemo(() => {
    const out = new Map<string, { x: number; y: number }>();
    if (!marks || !stereoWanted) return out;
    for (const id of marks.centres.keys()) {
      const a = at.get(id);
      if (a) out.set(`centre-${id}`, { x: a.x, y: a.y });
    }
    for (const b of model.bonds) {
      if (!marks.doubleBonds.has(b.id)) continue;
      const p = at.get(b.a);
      const q = at.get(b.b);
      if (p && q) out.set(`bond-${b.id}`, { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
    }
    return out;
  }, [marks, stereoWanted, at, model.bonds]);
  const fixed = useMemo(() => {
    const out = new Map<string, { x: number; y: number }>();
    if (!marks || !stereoWanted) return out;
    const put = (key: string, by?: { x: number; y: number }) => {
      const f = from.get(key);
      if (f && by) out.set(key, { x: f.x + by.x * labelFont, y: f.y + by.y * labelFont });
    };
    for (const a of model.atoms) if (a.stereoAt && marks.centres.has(a.id)) put(`centre-${a.id}`, a.stereoAt);
    for (const b of model.bonds) if (b.stereoAt && marks.doubleBonds.has(b.id)) put(`bond-${b.id}`, b.stereoAt);
    return out;
  }, [marks, stereoWanted, model, from, labelFont]);
  // (placed with those put by hand where they were put: `fixed` - or, for where the drawing itself puts one, with it not among them)
  const placeWith = (put: ReadonlyMap<string, { x: number; y: number }>) => {
    // (none to place: nothing to keep them off)
    if (!marks || (!marks.centres.size && !marks.doubleBonds.size)) return [];
    return stereoPlaces({
      model: drawn,
      centres: marks.centres,
      doubleBonds: marks.doubleBonds,
      boxes,
      half: (cip) => ({
        x: (fontPx * stereoTextEms(cip, parentheses)) / 2 / z,
        y: (fontPx * MARK_HALF_HEIGHT) / z,
      }),
      // (a mark placed keeps the next a little way off, not just clear of
      // it: two side by side read as one, and as either atom's)
      apart: (MARKS_APART * fontPx) / z,
      off: gap * labelFont,
      bond: NOMINAL_BOND_LENGTH,
      fixed: put,
      notes,
    });
  };
  const placing = useRef(placeWith);
  placing.current = placeWith;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- fontPx, z: as far as they make markSize
  const stereo = useMemo(() => placeWith(fixed), [marks, drawn, boxes, notes, markSize, parentheses, labelFont, gap, fixed]);
  // (where the drawing itself puts one, its middle: where it stands, none put by hand there - else placed again without it; worked out
  //  only as a drag of it begins)
  const ownOf = (key: string) => () => {
    const without = new Map(fixed);
    const put = without.delete(key);
    const p = (put ? placing.current(without) : stereo).find((x) => x.key === key);
    return p ? { x: p.x, y: p.y } : null;
  };

  // Each mark where it goes, in the page's units: a valence problem's box
  // round its atom's label (or a ring round its atom), and the
  // stereodescriptors.
  const boxesOf: { key: string; id: number; x: number; y: number; w: number; h: number; round: boolean; message: string; bond?: boolean; dashed?: boolean }[] = [];
  for (const [id, problem] of marks ? [...marks.valence] : []) {
    const a = at.get(id);
    if (!a) continue;
    const box = boxes.get(id);
    const pad = 0.12 * labelFont;
    const r = box
      ? { left: box.left + pad, right: box.right + pad, top: box.top + pad, bottom: box.bottom + pad }
      : { left: 0.3 * labelFont, right: 0.3 * labelFont, top: 0.3 * labelFont, bottom: 0.3 * labelFont };
    boxesOf.push({
      key: `valence-${id}`,
      id,
      x: a.x + (r.right - r.left) / 2,
      y: a.y + (r.top - r.bottom) / 2,
      w: r.left + r.right,
      h: r.top + r.bottom,
      round: !box,
      // (read from a figure and unsure there too: said after - the one mark says both)
      message: [valenceMessage(a.el, problem), read?.atoms.get(id)].filter(Boolean).join(" "),
    });
  }
  // and, dashed, what the drawing says of its stereochemistry only by luck:
  // a centre - its box as a valence problem's - or a double bond, a ring
  // at its middle (the maintainer, 2026-10-11: never shown as if certain)
  // (an atom read from a figure says what was unsure of it; a stereocentre otherwise)
  const atomsSaid = new Map<number, string>([...(unsure?.atoms ?? [])].map((id) => [id, unsure?.said?.get(id) ?? "This stereocentre can be read either way as drawn."]));
  for (const [id, said] of read?.atoms ?? []) atomsSaid.set(id, said);
  const bondsSaid = new Map<number, string>([...(unsure?.bonds ?? [])].map((id) => [id, EITHER_SAID]));
  for (const [id, said] of read?.bonds ?? []) bondsSaid.set(id, said);
  for (const [id, said] of atomsSaid) {
    const a = at.get(id);
    if (!a || marks?.valence.has(id)) continue;
    const box = boxes.get(id);
    const pad = 0.12 * labelFont;
    const r = box
      ? { left: box.left + pad, right: box.right + pad, top: box.top + pad, bottom: box.bottom + pad }
      : { left: 0.3 * labelFont, right: 0.3 * labelFont, top: 0.3 * labelFont, bottom: 0.3 * labelFont };
    boxesOf.push({
      key: `unsure-${id}`,
      id,
      x: a.x + (r.right - r.left) / 2,
      y: a.y + (r.top - r.bottom) / 2,
      w: r.left + r.right,
      h: r.top + r.bottom,
      round: !box,
      message: said,
      dashed: true,
    });
  }
  const bondsHere = bondsSaid.size ? new Map(model.bonds.filter((b) => bondsSaid.has(b.id)).map((b) => [b.id, b])) : null;
  for (const [id, said] of bondsSaid) {
    const b = bondsHere?.get(id);
    const p = b && at.get(b.a);
    const q = b && at.get(b.b);
    if (!p || !q) continue;
    const d = 0.6 * labelFont;
    boxesOf.push({
      key: `unsure-bond-${id}`,
      id,
      x: (p.x + q.x) / 2,
      y: (p.y + q.y) / 2,
      w: d,
      h: d,
      round: true,
      message: said,
      bond: true,
      dashed: true,
    });
  }
  // (each comes into view and goes out of it, rather than appearing and
  // vanishing as the marks are worked out again after an edit)
  // (none of a structure on its way into view, while it grows: they are set at the page's size, not its own - they come in once
  //  it is at its size: components/marksHeld)
  const ends = (bond: number) => {
    const b = model.bonds.find((x) => x.id === bond);
    return b && [b.a, b.b];
  };
  // (nor any while a talk is given: they are Meno's word to the chemist - R, S, E and Z, asked for, stay: docs/PRESENTING.md)
  const talking = useEditor((s) => s.presenting != null);
  const valenceShown = usePresence(talking ? [] : marksDrawn(boxesOf, growing, ends), (m) => m.key);
  // (each glides to a new place rather than jump - one dragged by hand excepted, which follows the pointer - and a change of letters
  //  is one fading out as the other fades in, keyed by its letters too: utils/markGlide, the maintainer's report of 0.1.27)
  const held = useEditor((s) => s.panHold.active);
  const glides = useRef<MarkGlides>(new Map());
  const [glideFrame, setGlideFrame] = useState(0);
  // (counted by the clock the drawing goes by: a step in each frame, the same one - drawnLayoutContext `DrawnClock`)
  const [gliding, setGliding] = useState(false);
  const glideStep = useCallback(() => setGlideFrame((n) => n + 1), []);
  const clock = useDrawnClock(gliding, glideStep);
  const glided = useMemo(
    () => markGlideStep(glides.current, stereo, clock.now(), (key) => held && fixed.has(key)),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- glideFrame: a frame of a glide under way, drawn again
    [stereo, held, fixed, glideFrame, clock],
  );
  if (gliding !== glided.moving) setGliding(glided.moving);
  const stereoShown = usePresence(marks ? marksDrawn(glided.marks, growing, ends) : [], (m) => `${m.key}:${m.text}`);

  // R, S, E and Z as texts on the page, each its middle where it is placed,
  // as large as the drawing's labels times MARK_SCALE: set as a label is, in
  // the units the labels are set in
  const stereoKeys = stereoShown.map((s) => s.key);
  const stereoTexts = useMemo(
    () => stereoShown.map(({ item: m }) => stereoTextItem(m, fontPx / z, opts, opts.units === "px" ? fontPx : fontPx / z)),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fontPx, z: as far as they make markSize
    [stereoShown, markSize, opts],
  );
  // (each on the level of the page its structure is on, so that what covers it covers them: utils/pageOrder)
  const levels = atomLevels(model);
  const levelOfMark = (key: string) => markLevel(key, levels, model);
  const stereoByLevel = useMemo(() => {
    const by = new Map<number, { texts: TextItem[]; keys: string[] }>();
    stereoTexts.forEach((t, i) => {
      const level = levelOfMark(stereoKeys[i]);
      const on = by.get(level) ?? { texts: [], keys: [] };
      by.set(level, on);
      on.texts.push(t);
      on.keys.push(stereoKeys[i]);
    });
    return [...by];
    // eslint-disable-next-line react-hooks/exhaustive-deps -- stereoKeys: as stereoTexts; levelOfMark: as levels and the bonds
  }, [stereoTexts, levels, model.bonds]);
  const stereoLeaving = useMemo(() => new Set(stereoShown.filter((s) => s.leaving).map((s) => s.key)), [stereoShown]);
  // (one new since the last set fades in; the rest are set again as they are, at once. The last set drawn, not the last worked out: worked
  // out twice for one drawing, as a mark is first shown, the second found nothing new, and the mark was there at once)
  const stereoWere = useRef(new Set<string>());
  const stereoArriving = useMemo(
    () => new Set(stereoKeys.filter((k) => !stereoWere.current.has(k) && !stereoLeaving.has(k))),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- stereoKeys: as stereoShown
    [stereoShown, stereoLeaving],
  );
  useLayoutEffect(() => {
    stereoWere.current = new Set(stereoKeys);
  });
  const boxesLeaving = useMemo(() => new Set(valenceShown.filter((s) => s.leaving).map((s) => s.key)), [valenceShown]);
  const boxesNow = useMemo(() => valenceShown.map(({ item }) => item), [valenceShown]);
  const pointed = valenceShown.find(({ item: m, leaving }) => !leaving && (m.bond ? hoveredBond === m.id : hoveredAtom === m.id))?.item;
  // (a stereocentre or double bond asked for, pointed at, with words of its own - why it has no R or S, E or Z, or that its Z or E
  //  turns in the mirror image: said under it as a box's words are, with no box)
  const saidPointed = (() => {
    if (pointed) return null;
    // (each atom where it is drawn this frame - looked up here, not from `at`, which is empty while nothing is marked)
    const said = pointedSaid(model, marks, hoveredAtom, hoveredBond, (id) => at.get(id) ?? atoms.find((a) => a.id === id));
    return said && { ...said, size: 0.6 * labelFont };
  })();
  // (drawn while nothing is marked too: a tip going keeps its own fade - PageTip)

  return (
    <group>
      {/* each R, S, E and Z taken hold of on its letters, and moved by hand */}
      {stereoShown.map(({ item: m, leaving }) => {
        const key = m.key;
        const base = from.get(key);
        if (leaving || !base) return null;
        const id = Number(key.slice(key.indexOf("-") + 1));
        return (
          <group key={`hold-${key}`} userData={atLevel(levelOfMark(key))}>
            <MarkHold
              of={key.startsWith("bond-") ? { bond: id } : { atom: id, kind: "stereo" }}
              at={m}
              halfW={(fontPx * stereoTextEms(m.text, parentheses)) / 2 / z}
              halfH={(fontPx * MARK_HALF_HEIGHT) / z}
              from={base}
              em={labelFont}
              own={ownOf(key)}
            />
          </group>
        );
      })}
      {boxesNow.length > 0 && <MarkBoxes2D boxes={boxesNow} leaving={boxesLeaving} atomsOf={(key) => markAtoms(key, ends)} />}
      {/* what the box pointed at says, under it: words over the page, while it is pointed at */}
      <PageTip
        at={
          pointed
            ? { key: pointed.key, x: pointed.x, y: pointed.y, w: pointed.w, h: pointed.h, text: pointed.message }
            : saidPointed && { key: `said-${saidPointed.key}`, x: saidPointed.x, y: saidPointed.y, w: saidPointed.w + saidPointed.size, h: saidPointed.h + saidPointed.size, text: saidPointed.text }
        }
        zoom={z}
        zIndexRange={Z_RANGE}
      />
      {stereoByLevel.map(([level, on]) => (
        <group key={level} userData={atLevel(level)}>
          <Texts2D
            texts={on.texts}
            renderOrder={STEREO_ORDER}
            fade={false}
            keyOf={(_, i) => on.keys[i]}
            leaving={stereoLeaving}
            arriving={stereoArriving}
            away={(_, key, ink) => markAtoms(key, ends).some(ink.atom)}
          />
        </group>
      ))}
    </group>
  );
}
