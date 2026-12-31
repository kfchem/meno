import * as THREE from "three";
import { holdsWith, longPressMs } from "../longPress";
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useThree } from "@react-three/fiber";
import { captionPlace, captionPlaces, captionWords, wordsFontPx, wordsLabelSet, wordsLineEms, wordsSet, type CaptionSet, type WordsMark } from "../../../../lib/chem/captions";
import { labelSetOf, type LabelSet, type LayoutOptions, type TextItem } from "../../../../lib/chem/layout2d";
import { useTypefaces } from "../../../fonts/typefaces";
import type { Arrow } from "../store/types";
import { selectedOf } from "../store/slices/selectionSlice";
import { copyTakesOver, dragCopy, pressWithKeys, withKeys } from "../utils/dragCopy";
import { asksForMenu, copiesOnDrag, IS_MAC } from "../../../../lib/doc/shortcuts";
import { waitsToSee } from "../utils/pressKeys";
import { COLORS } from "../../../theme/colors";
import { DURATION, TAU, easeOut, follow, frameStep } from "../../../theme/motion";
import { DOUBLE_CLICK_MS, MOV_PX } from "../constants";
import { useEditor, useEditorStore } from "../store";
import { useConversationLit } from "./conversationLit";
import { guideMove, guideWidth } from "../utils/guiding";
import { dragSelection } from "../utils/dragSelection";
import { holdLight } from "../utils/holdPress";
import { seenWithWordsAlone, wordsClick, wordsDrag, wordsFound, wordsSelectedAlone, type WordsFound } from "../utils/wordsPress";
import { pageAt } from "../utils/page";
import { useDrawnClock, useDrawnLayout, useDrawnZoom } from "./drawnLayoutContext";
import { GLIDE_MS } from "./DrawnLayout";
import { pressHeld } from "./pressHeld";
import { markGlideStep, type MarkGlides } from "../utils/markGlide";
import { useArrowsAsLaid, useWordsAsLaid } from "./drawnArrows";
import { itemsOnWay, linesPast, roomNow, standing, wayFrom, type Lines, type Room, type WordsWay } from "./wordsOnWay";
import { asTyped, pressedIn, seenArrow, type PartBox, type Laid as InLines } from "../utils/arrowWords";
import { branchDropped } from "../utils/cycles";
import { type Held } from "./held";
import { HeldGlow } from "./HeldLight";
import { WholeTexts2D, type SeenAs } from "./Labels2D";
import { SELECTION_SHADE } from "./selectionShade";
import { holdCursor, setCursor, type CursorName } from "../../../theme/cursors";
import { captionPointer } from "./captionPointer";
import { EDGE_HOLD_PX, EDGE_PX, EDGE_STRENGTH, TableEdges2D, type EdgePress } from "./TableEdges2D";
import { TableRules2D } from "./TableRules2D";
import { cellsOnWay, MOST_EASED, NEW_TABLE, tableLaid, tableSet, type CellsWay, type TableLaid } from "../../../../lib/chem/tableWords";
import { useMarks } from "./markPresence";
import { usePageSeen } from "./pageSeen";
import { markWay } from "../utils/markPresence";
import { useWayWith, wayOf } from "./wayWith";
import { NO_RAYCAST, PartFramesProvider, SQUARE, UNSEEN, usePartFrame, usePartFrames } from "./partFrames";
import { pageLength, reachAt } from "../utils/pageScale";
import { numbersAlone } from "../utils/mentions";
import { hasMentions } from "../utils/tiedCaptions";
import { numberAtPoint, placesAbout, type NumberInWords } from "../utils/numbersLit";
import { CompoundsLit2D, NumbersLit2D } from "./NumbersLit2D";
import { useNumbersLit } from "./numbersTogether";
import { useThingRef } from "../presenting/talkAway";
import { atLevel, OVER_ALL, UNDER_INK } from "../pageGl/levels";
import { useNoPaper } from "../pageParts";
import { cutOut } from "./cutOut";
import { useHost } from "../../../../lib/page/host";

type Pt = { x: number; y: number };

/** How far round its words a caption is taken hold of, and lit as the pointer is on it, in ems. */
const MARGIN = 0.3;
/** How far the light and the shade of words over an arrow and under it reach toward it, in ems: short of its head, its two lines or a letter's drop. */
const TO_ARROW = 0.1;
/** How strongly the light behind a caption under the pointer shows. */
const LIT = 0.16;
/** How narrow a caption may be made by its edges, in ems. */
const NARROWEST_EMS = 2;

/** The selection's shade, as a colour to go over to from the page's white. */
const SHADE_COLOR = new THREE.Color(SELECTION_SHADE);
/** A caption's edges, as they are held and as they are seen: the same for all. */
const EDGE_HELD = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false });

/** A caption as it is set about its middle, and the room it takes. */
type Laid = { c: InLines; fs: number } & CaptionSet;

/**
 * The words on the page (lib/chem/captions), set as the drawing sets its
 * labels, each lit from behind while the pointer is on it - as what is
 * under the pointer is - and with the selection's shade while it is
 * selected. Pressed as any thing on the page is (utils/wordsPress): a click
 * selects them alone; a click on them selected alone - or a double-click,
 * its first click having selected them - writes them anew in place, the
 * caret where it was pressed (CaptionTyping2D), the text pointer over them
 * only then. A drag moves them at once: alone, the selection left as it
 * is, lined up with what is near and put down near an arrow to go over it
 * or under it - or, selected with more, the selection. Held still a moment,
 * they are taken hold of - lit from the pointer out, as a structure is -
 * and selected, as one thing; a drag then moves them as above.
 * Their edges, shown as they are lit, are dragged to make them wider or
 * narrower: their words broken into lines as wide as they are made, the
 * other edge staying where it was; a table's columns by theirs
 * (TableEdges2D). Those being written are not drawn once
 * what is written is drawn in their place; nor are words carried out of a
 * PDF until they have settled.
 */
export default function Captions2D() {
  const captions = useEditor((s) => s.captions);
  // (the words being written, once drawn in place of their own)
  const hidden = useEditor((s) => (s.captionEdit?.id != null && s.captionEdit.drawn ? s.captionEdit.id : null));
  // (words carried out of a PDF, settling where they were let go: these, once they have)
  const landing = useEditor((s) => s.pdfWords?.landing ?? null);
  const selCaptions = useEditor((s) => s.selCaptions);
  // (words a conversation wrote or wrote anew, shaded as what is selected is till its changes are kept or discarded)
  const lit = useConversationLit().captions;
  // (the one under the pointer, asked here once rather than by each)
  const hovered = useEditor((s) => s.hoveredCaption);
  // (the words selected alone, where a click writes them anew: utils/wordsPress)
  const alone = useEditor(wordsSelectedAlone);
  // (compounds' numbers in words, lit with their compound chosen, and a compound with one of its numbers)
  const together = useNumbersLit();
  // (there from the first number tied: a compound deleted, its light goes out with it, eased)
  const [anyTied, setAnyTied] = useState(false);
  if (!anyTied && (together.atoms.size > 0 || captions.some(hasMentions))) setAnyTied(true);
  const drawnNow = useDrawnLayout();
  const { opts } = drawnNow;
  const set = useMemo(() => labelSetOf(opts), [opts]);
  // (those put down with a structure come into view as it does; those gone with one go as it goes, as they were last drawn - by the same component, their letters set already)
  const wayWith = useWayWith();
  const leaving = useEditor((s) => s.leaving);
  const lastDrawn = useRef<readonly InLines[]>([]);
  const [asDrawn] = useState(() => new WeakMap<object, InLines>());
  // (those over an arrow in lines, where they are too long for the room there; and where each is kept, for them to go over to new lines from)
  const inLines = useWordsAsLaid(opts);
  // (and the arrows: which lines their words go through on no way there)
  const arrowsNow = useArrowsAsLaid(opts);
  const arrows = useRef({ now: arrowsNow, was: arrowsNow });
  arrows.current.now = arrowsNow;
  useLayoutEffect(() => {
    arrows.current.was = arrowsNow;
  });
  const kept = useMemo(() => new Map(captions.map((c) => [c.id, c])), [captions]);
  // (words that belong to a structure travel as it eases to a new place - an undo, a redo, a clean-up - on its curve and in its time,
  //  rather than arrive at once; with a button held - dragged, turned by the handle - at once, as it is: DrawnLayout, utils/markGlide)
  const glides = useRef<MarkGlides>(new Map());
  const [glideFrame, setGlideFrame] = useState(0);
  // (counted by the clock the drawing goes by: a step in each frame, the same one - drawnLayoutContext `DrawnClock`)
  const [onTheWay, setOnTheWay] = useState(false);
  const step = useCallback(() => setGlideFrame((n) => n + 1), []);
  const clock = useDrawnClock(onTheWay, step);
  const tied = useMemo(() => captions.filter((c) => c.of).map((c) => ({ key: String(c.id), id: c.id, x: c.x, y: c.y })), [captions]);
  const glided = useMemo(
    () => markGlideStep(glides.current, tied, clock.now(), pressHeld, GLIDE_MS, easeOut),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- glideFrame: a frame of the way there, drawn again
    [tied, glideFrame, clock],
  );
  if (onTheWay !== glided.moving) setOnTheWay(glided.moving);
  // (each caption's work at each frame done from this one callback: partFrames)
  const parts = usePartFrames();
  const drawnAt = useMemo(() => new Map(glided.marks.map((m) => [m.id, m])), [glided]);
  const shownOf = (c: InLines): InLines => {
    const m = drawnAt.get(c.id);
    return m && (m.x !== c.x || m.y !== c.y) ? { ...c, x: m.x, y: m.y } : c;
  };
  const shown = inLines.filter((c) => c.id !== hidden && c.id !== landing).map((c) => ({ c, at: shownOf(c) }));
  const going = !drawnNow.leaving?.size
    ? []
    : leaving.flatMap((l) =>
        (drawnNow.leaving!.has(l.atoms[0].id) ? (l.captions ?? []) : []).flatMap((was) => {
          if (kept.has(was.id)) return [];
          if (!asDrawn.has(was)) asDrawn.set(was, lastDrawn.current.find((c) => c.id === was.id) ?? was);
          const c = asDrawn.get(was)!;
          const way = wayOf(drawnNow, l.atoms[0].id, c);
          // (set where they were, as far off their kept place: they go from there)
          const [out, aside] = c.arrow != null || c.stands ? [c.y - was.y, c.x - was.x] : [0, 0];
          return way ? [<CaptionWords key={c.id} arrows={arrows} c={c} out={out} aside={aside} set={set} selected={false} hovered={false} writes={false} gone size={way.size} strength={way.strength} />] : [];
        }),
      );
  // (and those gone by themselves, where they were: utils/markPresence. Those that come fade in as their letters are drawn; those being written anew are not seen here)
  const unseen = useRef(new Set<number | null>());
  const marks = useMarks("caption", captions, lookOf, { from: () => 1, elsewhere: (c) => unseen.current.has(c.id) });
  useLayoutEffect(() => {
    unseen.current = new Set([hidden, landing]);
  });
  const left = marks.gone.flatMap(({ item: was, strength }) => {
    if (kept.has(was.id)) return [];
    if (!asDrawn.has(was)) asDrawn.set(was, lastDrawn.current.find((c) => c.id === was.id) ?? was);
    const c = asDrawn.get(was)!;
    const [out, aside] = c.arrow != null || c.stands ? [c.y - was.y, c.x - was.x] : [0, 0];
    return [<CaptionWords key={c.id} arrows={arrows} c={c} out={out} aside={aside} set={set} selected={false} hovered={false} writes={false} gone strength={strength} />];
  });
  useLayoutEffect(() => {
    lastDrawn.current = shown.map((s) => s.at);
  });
  return (
    <PartFramesProvider value={parts}>
      <group>
        {shown.map(({ c, at }) => {
          const way = wayWith(`caption:${c.id}`, at) ?? marks.wayIn(c.id);
          return (
            <CaptionWords key={c.id} arrows={arrows} c={at} size={way?.size} strength={way?.strength} out={c.arrow != null || c.stands ? c.y - (kept.get(c.id)?.y ?? c.y) : 0} aside={c.arrow != null || c.stands ? c.x - (kept.get(c.id)?.x ?? c.x) : 0} set={set} selected={selCaptions.has(c.id) || lit.has(c.id)} hovered={hovered === c.id} writes={alone === c.id} numbersLit={together.letters.get(c.id)} />
          );
        }).concat(going, left)}
        <TableDraft2D set={set} />
        {anyTied && <CompoundsLit2D lit={together} />}
      </group>
    </PartFramesProvider>
  );
}

const ONE_LOOK = { form: "", colour: "" };
/** The colours words have, and where, as one word. */
const coloursOf = (c: { marks?: readonly WordsMark[] }) => (c.marks ?? []).flatMap((m) => (m.color ? [`${m.from}-${m.to} ${m.color}`] : [])).join();
/** Words changed go over by themselves (CaptionWords): they come and go only. */
const lookOf = () => ONE_LOOK;

/** A table coming along from Quick Add (./tableFrom): its lines, where it would be put down. */
function TableDraft2D({ set }: { set: LabelSet }) {
  const at = useEditor((s) => s.tableDraft);
  const { opts } = useDrawnLayout();
  const rules = useMemo(() => tableSet({ text: NEW_TABLE, x: 0, y: 0, grid: {} }, opts, set).rules, [opts, set]);
  return at && rules ? (
    <group position={[at.x, at.y, 0]}>
      <TableRules2D rules={rules} fadeIn />
    </group>
  ) : null;
}

/** One caption: its words - each set drawn whole, about its middle - and where it is taken hold of. */
// (drawn again only as it changes: a pointer coming onto one caption leaves the others as they were)
const CaptionWords = memo(function CaptionWords({ arrows, c, out, aside, set, selected, hovered, writes, numbersLit = "", gone = false, size = 1, strength }: { arrows: ArrowsDrawn; /** Off the page, going from view with what they belong to: nothing of them takes the pointer. */ gone?: boolean; /** How large they are drawn, as a share of their size, and how strong, while a structure they came or go with is on its way: none given, there by themselves. */ size?: number; strength?: number; c: InLines; /** How far it is laid from where it is kept, up the page and across. */ out: number; aside: number; set: LabelSet; selected: boolean; hovered: boolean; writes: boolean; /** The letters of compounds' numbers lit among them (utils/numbersLit). */ numbersLit?: string }) {
  const store = useEditorStore();
  const there = useThingRef(`caption:${c.id}`);
  const { opts } = useDrawnLayout();
  // (at its own size, or the labels'; its letters as they were marked)
  const fs = wordsFontPx(c, opts);
  // (in its own typeface, read as it is first wanted - set again as its letters come in - or the labels')
  const fonts = useTypefaces(c.font ?? opts.fontFamily ?? "Arial");
  // its lines as far apart as they are drawn now: eased to its own spacing as that changes (docs/EDITOR-2D.md, *Text*)
  const toLines = c.lines ?? 1;
  const [lines, setLines] = useState(toLines);
  const shown = lines === toLines ? c : { ...c, lines };
  // (a box given a width, not over an arrow, keeps its top as its lines ease: where its top is to be, as they will be)
  const ending = useMemo(
    () => (lines !== toLines && c.width && c.arrow == null ? wordsSet(c, opts, set, { x: 0, y: 0 }).halfH : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fonts: as `laid`
    [lines === toLines, c, opts, set, fonts],
  );
  // (the lift in the words' own places, not in where they are drawn: the words drawn a frame or two after they are given - WholeTexts2D - go with it)
  const laid = useMemo<Laid>(() => {
    const at = wordsSet(shown, opts, set, { x: 0, y: 0 });
    const lift = ending != null ? ending - at.halfH : 0;
    return { c: shown, fs, ...at, ...(lift ? { items: at.items.map((t) => ({ ...t, y: t.y + lift })) } : {}) };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fonts: set again as its typeface's letters come in
  }, [shown, fs, opts, set, fonts, ending]);
  // set in other lines - the arrow made longer, a neighbour gone or come nearer, let go of its arrow: each word goes over from where it was (TAU.quick)
  const over = useRelaid(c, out, aside, laid, opts, set, arrows);
  // (a table whose cells have other places - a row taken back, a column wider: each goes over to its own)
  const cells = useCellsOver(c, laid, fs, set);
  // (a compound's number written anew - numbered again, an undo of it: its letters go over into the new ones, the words about them to their places)
  const anew = useNumbersOver(c, cells.there, opts, set, cells.by);
  const relaid = c.grid ? cells : over;
  // (where their letters are, for the compounds' numbers tied among them: asked only of words that have one, or had - its light goes out eased, the compound deleted and the number let go)
  const [tied, setTied] = useState(false);
  if (!tied && (hasMentions(shown) || numbersLit)) setTied(true);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- fonts: as `laid`
  const numbers = useMemo(() => (tied ? placesAbout(shown, fs, set, { w: laid.halfW, h: laid.halfH }) : undefined), [tied, shown, fs, set, laid, fonts]);
  // its typeface or its colour changed: the words as they were fading out as those in the new one fade in (TAU.quick), once those are drawn
  const colours = useMemo(() => coloursOf(c), [c]);
  const looks = useRef<{ face: { n: number; font?: string; text: string; colours: string }; going: { n: number; font?: string; items: readonly TextItem[]; begun?: true } | null }>({ face: { n: 0, font: c.font, text: c.text, colours }, going: null });
  const [, again] = useState(0);
  // (as they were drawn, the same letters: none of them set anew)
  const drawnNow = anew?.items ?? relaid.items;
  const last = useRef(drawnNow);
  const coming = useRef(1);
  const leaving = useRef(0);
  if (looks.current.face.font !== c.font || looks.current.face.text !== c.text || looks.current.face.colours !== colours) {
    const { face, going } = looks.current;
    // (other words in the same typeface: theirs at once, their colours with them)
    const over = face.font !== c.font || face.text === c.text;
    looks.current = { face: { n: over ? face.n + 1 : face.n, font: c.font, text: c.text, colours }, going: over ? { n: face.n, font: face.font, items: last.current } : going };
    if (over) {
      coming.current = 0;
      leaving.current = 1;
    }
  }
  const { face, going } = looks.current;
  /** The new are drawn: the old begin to go. */
  const begins = () => {
    if (!looks.current.going || looks.current.going.begun) return;
    looks.current.going = { ...looks.current.going, begun: true };
    again((n) => n + 1);
  };
  useLayoutEffect(() => {
    last.current = drawnNow;
  });
  // (given back by what was written in their place: seen at once, as that was - else faded in, as they come)
  const [fadeIn] = useState(() => strength == null && store.getState().captionLeft?.id !== c.id);
  // (as strong as the structure they came or go with; words that never did are asked nothing at a frame)
  // (a table's letters and its lines are one: as strong as each other, coming from the frame its letters are drawn in)
  const seen = usePageSeen();
  const [whole] = useState(() => fadeIn && !!c.grid && seen());
  const table = useTableComes(whole, gone);
  const strong = useRef(1);
  strong.current = (strength ?? 1) * table.strength;
  // (and what is lit behind them, as strong as they are: as they first come, told by their letters)
  const seenAs = useRef<SeenAs>({ current: fadeIn && !whole ? 0 : 1 }).current;
  const drawnAs = useRef<DrawnAs>({ strong, seenAs }).current;
  const [eased, setEased] = useState(false);
  if (strength != null && !eased) setEased(true);
  // (each typeface's words drawn by their own, kept as they were while they go: none of them set anew)
  const faces = [...(going && going.n !== face.n ? [{ n: going.n, font: going.font, items: going.items, opacity: leaving }] : []), { n: face.n, font: c.font, items: drawnNow, opacity: going ? coming : undefined }];
  return (
    <group ref={there} position={[c.x, c.y, 0]} scale={[size, size, 1]} userData={atLevel(c.level)}>
      <group position={[-cells.by.x, -cells.by.y, 0]}>
        {faces.map((f) => (
          <WholeTexts2D
            key={f.n}
            texts={f.items}
            family={f.font}
            // (those that take the place of others come as those go: `opacity` alone)
            fadeIn={fadeIn && !whole && f.n === 0}
            opacity={f.opacity ?? (eased || table.comes ? strong : undefined)}
            seenAs={f.n === 0 ? seenAs : undefined}
            onDrawn={f.n === face.n && !gone ? (t) => (begins(), table.begins(), store.getState().captionShown(c.id), anew?.drawn(t), cells.drawn(t), over.drawn(t)) : undefined}
          />
        ))}
        {anew?.layers.map((l) => <WholeTexts2D key={l.key} texts={l.items} family={c.font} opacity={l.opacity} onDrawn={l.drawn} />)}
      </group>
      {laid.rules && <TableRules2D rules={laid.rules} fadeIn={fadeIn && !whole} at={c} strength={strong.current} />}
      {numbers && <NumbersLit2D places={numbers} fs={fs} lit={numbersLit} />}
      <CaptionHold laid={laid} room={c.grid ? undefined : over.room} selected={selected} hovered={hovered} writes={writes} gone={gone} drawnAs={drawnAs} numberUnder={numbers && ((p) => numberAtPoint(c, numbers, fs, p.x - c.x, p.y - c.y))} />
      {relaid.way}
      {cells.fading}
      {anew?.way}
      {lines !== toLines && <Eased from={lines} to={toLines} onStep={setLines} />}
      {going?.begun && (
        <Eased
          key={face.n}
          from={0}
          to={1}
          onStep={(k) => {
            coming.current = k;
            leaving.current = 1 - k;
            if (k < 1) return;
            looks.current.going = null;
            again((n) => n + 1);
          }}
        />
      )}
    </group>
  );
});

/**
 * How strong a table put down is drawn, its letters and its lines alike: nothing till its letters are drawn (`begins`), then to its
 * strength over `DURATION.base` by the drawing's clock, as any mark comes. Off the page (`gone`) as strong as it had come, and on from
 * there if it is back; there at once, where it is not to come (`comes`), and asked nothing at a frame once it has been drawn whole.
 */
function useTableComes(comes: boolean, gone: boolean): { strength: number; comes: boolean; begins: () => void } {
  const ms = DURATION.base * 1000;
  const [since, setSince] = useState<number | null>(null);
  const [there, setThere] = useState(!comes);
  const [, setFrame] = useState(0);
  const last = useRef(there ? 1 : 0);
  // (whole in one frame, and done with in the next)
  const clock = useDrawnClock(!there && !gone && since != null, useCallback(() => (last.current === 1 ? setThere(true) : setFrame((n) => n + 1)), []));
  const [off, setOff] = useState(gone);
  let from = since;
  if (off !== gone) {
    setOff(gone);
    if (!gone && !there && since != null) setSince((from = clock.now() - markWay(last.current) * ms));
  }
  if (!gone && !there) last.current = from == null ? 0 : easeOut(Math.min(1, Math.max(0, (clock.now() - from) / ms)));
  return { strength: last.current, comes: !there, begins: () => (there ? undefined : setSince((s) => s ?? clock.now())) };
}

/** How strong a caption's words are drawn: with what they came or go with, or as a table comes (`strong`), and as their letters first come (`seenAs`). */
type DrawnAs = { strong: { readonly current: number }; seenAs: SeenAs };

type Set = { c: InLines; out: number; aside: number };

/** The page's arrows as they are drawn, and as they were as the page was last drawn. */
type ArrowsDrawn = { readonly current: { now: readonly Arrow[]; was: readonly Arrow[] } };

/** The words of a caption as they go over from the lines they were in to those they are laid in now - none through the line of their arrow, as it was drawn or is (./wordsOnWay) -, and what moves them on: its own (`laid`), and nothing, where they are there. */
function useRelaid(c: InLines, out: number, aside: number, laid: Laid, opts: LayoutOptions, set: LabelSet, arrows: ArrowsDrawn): { items: readonly TextItem[]; /** The room they are drawn in, on its way with them. */ room: Room; /** Told what is drawn of `items`. */ drawn: (items: readonly TextItem[]) => void; way: ReactNode } {
  const own = useMemo<Room>(() => ({ x: 0, y: 0, halfW: laid.halfW, halfH: laid.halfH }), [laid]);
  const stood = useRef(own);
  useLayoutEffect(() => {
    stood.current = own;
  });
  const [now, setNow] = useState<Set>({ c, out, aside });
  /** `waits`: made as wide, the letters it was drawn in stay till each word's own are drawn, and it sets out then (./textBatch). */
  const [on, setOn] = useState<{ way: WordsWay; n: number; waits: readonly TextItem[] | null } | null>(null);
  const given = useRef<readonly TextItem[]>([]);
  const [fs, letters] = [wordsFontPx(c, opts), wordsLabelSet(c, set)];
  // (about where they are kept: the page's things about them dragged with them are none of their way)
  const stand = (w: Set, room = own, past: Lines = []) =>
    standing(c.text, captionPlaces(c.text, w.aside, w.out, fs, letters, w.c.width, c.align, c.marks, wordsLineEms(c), w.c.breaks, w.c.apart), null, { ...room, x: w.aside - aside, y: w.out - out }, past);
  // (by an arm of their arrow, as before: they go with it as it goes, by the frame)
  const led = c.by != null && now.c.by === c.by;
  const wide = now.c.width !== c.width;
  const same = !wide && (now.c.breaks ?? []).join() === (c.breaks ?? []).join() && now.c.apart?.over === c.apart?.over && (led || (Math.abs(now.out - out) < 1e-9 && Math.abs(now.aside - aside) < 1e-9));
  if (now.c !== c || !same) {
    // (the same words set in other lines: from where they are drawn; written anew, or their size or marks changed, or a hand
    //  on their edge: there at once)
    const again = !same && now.c.text === c.text && now.c.size === c.size && !(wide && pressHeld());
    setNow({ c, out, aside });
    // (on their way still: on from where each is)
    if (again) {
      const by = (all: readonly Arrow[]) => all.find((a) => a.id === (c.arrow ?? now.c.arrow));
      const past = linesPast([by(arrows.current.was), by(arrows.current.now)], { x: c.x - aside, y: c.y - out });
      // (made as wide by a menu or an undo, their box's middle elsewhere: from where that was)
      const from = wide ? { x: now.c.x - now.aside - c.x + aside, y: now.c.y - now.out - c.y + out } : { x: 0, y: 0 };
      const was = { ...now, out: now.out + from.y, aside: now.aside + from.x };
      setOn({ way: wayFrom(on?.way ?? null, stand(was, stood.current), stand({ c, out, aside }, own, past)), n: (on?.n ?? 0) + 1, waits: wide && !on ? given.current : null });
    } else if (on && (wide || now.c.text !== c.text)) setOn(null);
  }
  const items = useMemo(() => {
    if (!on) return laid.items;
    const words = captionWords(c.text, 0, 0, fs, wordsLabelSet(c, set), c.width, c.align, c.marks, wordsLineEms(c), c.breaks, c.apart).items;
    return itemsOnWay(on.way, stand({ c, out, aside }), c.font ? words.map((t) => ({ ...t, family: c.font })) : words);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- where the letters are, by the same words, options and lines as here
  }, [on, laid.items, c, out, aside, opts, set]);
  useLayoutEffect(() => {
    given.current = items;
  });
  const drawn = (t: readonly TextItem[]) => {
    if (on?.waits && t !== on.waits) setOn((f) => f && { ...f, waits: null });
  };
  const way = on && !on.waits ? <Eased key={`lines-${on.n}`} from={1} to={0} onStep={(left) => setOn((f) => (f && left > 0 ? { ...f, way: { ...f.way, left } } : null))} /> : null;
  return { items, room: roomNow(on?.way ?? null, own), drawn, way };
}

/** A table's cells as they go over from the places they had to those they have now - on the page: a table is kept by its middle, which moves as it grows - and what moves them on; `useRelaid`'s, for a table. The letters of a row or a column taken out fade where they stood, and those of one brought back come where they are to be (`fading`), as a number's do that is written anew (`useNumbersOver`). Its letters are set about one place on the page for as long as the table is not moved, its middle `by` from there, and `there` are its own about it: those before new ones are seen (WholeTexts2D) stay where they are meanwhile. */
function useCellsOver(c: InLines, laid: Laid, fs: number, set: LabelSet): { items: readonly TextItem[]; there: readonly TextItem[]; by: Pt; /** Told what is drawn of `items`. */ drawn: (items: readonly TextItem[]) => void; way: ReactNode; fading: ReactNode } {
  const now = c.grid ? { laid: tableLaid({ ...c, grid: c.grid }, fs, wordsLabelSet(c, set)), at: { x: c.x, y: c.y }, text: c.text } : null;
  const [was, setWas] = useState(now && { ...now, by: NOT_MOVED });
  // (begun once the letters that go are drawn on their own: nothing missing for a frame)
  const [going, setGoing] = useState<{ way: CellsWay; k: number; n: number; begun: boolean } | null>(null);
  // (those taken out, fading where they stood whatever the table does, and those brought back, coming where they are to be: each about where the letters are set about, `at` on the page)
  const [layers, setLayers] = useState<CellLayer[]>([]);
  const count = useRef(0);
  if (now && was?.laid !== now.laid) {
    const corner = (l: TableLaid) => ({ x: -l.w / 2, y: l.h / 2 });
    const [from, to] = [was && corner(was.laid), corner(now.laid)];
    const by = was ? { x: was.by.x + now.at.x - was.at.x, y: was.by.y + now.at.y - was.at.y } : NOT_MOVED;
    setWas({ ...now, by });
    // (on their way still: on from where each is. A column's edge in the hand: what is across goes with it)
    const left = going ? (row: number, column: number) => going.way.left(row, column, going.k) : undefined;
    const way = was && from ? cellsOnWay(was.laid, now.laid, { x: from.x + was.at.x - now.at.x, y: from.y + was.at.y - now.at.y }, to, { left, held: pressHeld() }) : null;
    const n = way ? (count.current += 1) : 0;
    const about = { x: now.at.x - by.x, y: now.at.y - by.y };
    const [gone, come] = [way?.gone ?? [], way?.come ?? []].map((all) => all.map((t) => ({ ...t, x: t.x + by.x, y: t.y + by.y })));
    // (the same letters on their way in, or out, already: they turn round from as strong as they are)
    const turned = layers.find((l) => l.to === 1 && sameLetters(l.items, gone));
    const back = layers.find((l) => l.to === 0 && l.at.x === about.x && l.at.y === about.y && sameLetters(l.items, come));
    setGoing(way ? { way, k: 0, n, begun: !gone.length || !!turned } : null);
    setLayers([
      ...layers.flatMap((l) => (l === turned ? [{ ...l, to: 0 as const, at: about, n }] : l === back ? [{ ...l, to: 1 as const, n }] : l.to === 0 ? [l] : [])),
      ...(gone.length && !turned ? [{ key: `gone-${n}`, items: gone, at: about, to: 0 as const, n }] : []),
      ...(come.length && !back ? [{ key: `come-${n}`, items: come, at: about, to: 1 as const, n }] : []),
    ]);
  } else if (now && was && (was.at.x !== now.at.x || was.at.y !== now.at.y)) setWas({ ...now, by: was.by });
  const by = (now && was?.by) || NOT_MOVED;
  const there = useMemo(() => (by.x || by.y ? laid.items.map((t) => ({ ...t, x: t.x + by.x, y: t.y + by.y })) : laid.items), [laid.items, by.x, by.y]);
  // (all there: its own letters again, those brought back among them - which are let go of once these are drawn)
  const coming = layers.find((l) => l.to === 1);
  const arrived = going?.k === 1 && (!coming || !!coming.there);
  const items = useMemo(() => (going && !arrived ? [...going.way.at(going.k), ...(going.begun ? [] : going.way.gone)].map((t) => ({ ...t, x: t.x + by.x, y: t.y + by.y, ...(c.font ? { family: c.font } : {}) })) : there), [going, arrived, there, c.font, by.x, by.y]);
  return {
    items,
    there,
    by,
    drawn: (t) => {
      if (!arrived || t !== there) return;
      setGoing(null);
      setLayers((all) => all.filter((l) => l.to === 0));
    },
    way: going?.begun && going.k < 1 ? <Eased key={`cells-${going.n}`} from={0} to={1} onStep={(k) => setGoing((g) => (g && (k < 1 || g.way.come.length) ? { ...g, k } : null))} /> : null,
    fading: layers.map((l) => (
      <group key={l.key} position={l.to ? [-by.x, -by.y, 0] : [l.at.x - c.x, l.at.y - c.y, 0]}>
        <Fading
          items={l.items}
          family={c.font}
          to={l.to}
          drawn={() => setGoing((g) => (g?.n === l.n ? { ...g, begun: true } : g))}
          done={() => setLayers((all) => all.flatMap((o) => (o.key !== l.key || o.to !== l.to ? [o] : l.to ? [o.there ? o : { ...o, there: true }] : [])))}
        />
      </group>
    )),
  };
}

const NOT_MOVED: Pt = { x: 0, y: 0 };

/** Letters of a table that go (`to` 0) or come (1), and whether they are `there`; `n`, the way they are of. */
type CellLayer = { key: string; items: readonly TextItem[]; at: Pt; to: 0 | 1; n: number; there?: boolean };

/** Whether two sets are the same letters in the same places. */
const sameLetters = (a: readonly TextItem[], b: readonly TextItem[]) => a.length > 0 && a.length === b.length && a.every((t, i) => t.text === b[i].text && Math.abs(t.x - b[i].x) + Math.abs(t.y - b[i].y) < 1e-6);

/** Letters taken away, or brought back: once they are drawn by themselves (`drawn`), they fade where they are, or come (`to`) - turned round, on from as strong as they are; `done` told as none is seen, or all are there. */
function Fading({ items, family, to, drawn, done }: { items: readonly TextItem[]; family?: string; to: 0 | 1; drawn: () => void; done: () => void }) {
  const [from] = useState(1 - to);
  const opacity = useRef(from);
  const [begun, setBegun] = useState(false);
  return (
    <>
      <WholeTexts2D texts={items} family={family} opacity={opacity} onDrawn={() => (setBegun(true), drawn())} />
      {begun && (
        <Eased
          from={from}
          to={to}
          onStep={(v) => {
            opacity.current = v;
            if (v === to) done();
          }}
        />
      )}
    </>
  );
}

/**
 * The words of a caption as a compound's number that is all of it, or is
 * tied among them, is written anew (utils/mentions `numbersAlone`): the same
 * for the numbers under structures and those in words. The words that stay
 * go to their new places; a number's letters fade out as its new ones fade
 * in, where they go together. Null once they are there - `items` those drawn
 * as they stay, `layers` the numbers' - and for any other change of words.
 * `by`: how far a table's middle is from where its letters are set about.
 * `drawn` is told what is drawn of `items`: the new letters are let go of
 * once the words are drawn with them.
 */
function useNumbersOver(c: InLines, there: readonly TextItem[], opts: LayoutOptions, set: LabelSet, by: Pt) {
  const [now, setNow] = useState(c);
  const [way, setWay] = useState<{ was: readonly TextItem[]; begun: boolean; k: number; n: number } | null>(null);
  const coming = useRef(0);
  const leaving = useRef(1);
  // (each word on its own, about the middle of them all; a table's each line of a cell)
  const wordsOf = (w: InLines): readonly TextItem[] =>
    w.grid ? wordsSet(w, opts, set, by).items : captionWords(w.text, 0, 0, wordsFontPx(w, opts), wordsLabelSet(w, set), w.width, w.align, w.marks, wordsLineEms(w), w.breaks, w.apart).items.map((t) => (w.font ? { ...t, family: w.font } : t));
  if (now !== c) {
    setNow(c);
    if (now.text !== c.text) {
      const was = numbersAlone(now, c) ? wordsOf(now).map((t) => ({ ...t, x: t.x + now.x - c.x, y: t.y + now.y - c.y })) : [];
      setWay(was.length && was.length <= MOST_EASED ? { was, begun: false, k: 0, n: (way?.n ?? 0) + 1 } : null);
      coming.current = 0;
      leaving.current = 1;
    }
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- where the words are, by the same words and options as here
  const to = useMemo(() => (way ? wordsOf(c) : null), [way != null, c, opts, set, by.x, by.y]);
  if (!way || to?.length !== way.was.length) return null;
  const { was, begun, k, n } = way;
  const at = (t: TextItem, i: number): TextItem => ({ ...t, x: was[i].x + (to[i].x - was[i].x) * k, y: was[i].y + (to[i].y - was[i].y) * k });
  const other = (_: TextItem, i: number) => was[i].text !== to[i].text;
  const some = (all: readonly TextItem[], those: (t: TextItem, i: number) => boolean) => all.flatMap((t, i) => (those(t, i) ? [at(t, i)] : []));
  const arrived = k === 1;
  const moves = was.some((t, i) => Math.abs(t.x - to[i].x) > 1e-6 || Math.abs(t.y - to[i].y) > 1e-6);
  return {
    items: arrived ? there : begun ? some(to, (t, i) => !other(t, i)) : was,
    layers: [
      // (begun once the letters that go are drawn on their own: nothing missing for a frame)
      ...(arrived ? [] : [{ key: `going-${n}`, items: some(was, other), opacity: leaving, drawn: () => setWay((w) => (w && w.n === n && !w.begun ? { ...w, begun: true } : w)) }]),
      { key: `coming-${n}`, items: some(to, other), opacity: coming, drawn: undefined },
    ],
    drawn: (items: readonly TextItem[]) => {
      if (arrived && items === there) setWay((w) => (w?.n === n ? null : w));
    },
    way:
      begun && !arrived ? (
        <Eased
          key={`numbers-${n}`}
          from={0}
          to={1}
          onStep={(u) => {
            coming.current = u;
            leaving.current = 1 - u;
            // (drawn again at each frame only where a word moves: digits are as wide as one another, and most stay)
            if (u === 1 || moves) setWay((w) => (w?.n === n ? { ...w, k: u } : w));
          }}
        />
      ) : null,
  };
}

/** A number going from `from` to `to`, eased (TAU.quick): there only as long as it goes - `onStep` told each frame's, the last `to`. */
function Eased({ from, to, onStep }: { from: number; to: number; onStep: (v: number) => void }) {
  const invalidate = useThree((st) => st.invalidate);
  const now = useRef(from);
  useEffect(() => invalidate(), [to, invalidate]);
  usePartFrame((_, dt) => {
    now.current = Math.abs(now.current - to) < 0.005 * Math.max(1, Math.abs(to)) ? to : follow(now.current, to, frameStep(dt), TAU.quick);
    onStep(now.current);
    invalidate();
  });
  return null;
}

/** The room of words, one part of it, as large and where they are drawn on their way (`room`): that of the parts by an arrow is the arrow's. */
const drawnRoom = (boxes: readonly PartBox[], { halfW, halfH }: Laid, room: Room): readonly PartBox[] => {
  const [w, h] = [room.halfW - halfW, room.halfH - halfH];
  return boxes.length !== 1 || (!w && !h && !room.x && !room.y) ? boxes : boxes.map((b) => ({ ...b, x0: b.x0 + room.x - w, x1: b.x1 + room.x + w, y0: b.y0 + room.y - h, y1: b.y1 + room.y + h }));
};

/** Where a caption is taken hold of: the room round its words, lit while the pointer is on it, shaded while it is selected; `writes`, selected alone - a click on it writes it anew. */
function CaptionHold({ laid, room = { x: 0, y: 0, halfW: laid.halfW, halfH: laid.halfH }, selected, hovered, writes, gone: leaving, drawnAs, numberUnder }: { laid: Laid; /** How strong its words are drawn. */ drawnAs: DrawnAs; /** The room its words are drawn in, on their way to other lines: its light and its shade are round that, a press taking it where it lies. */ room?: Room; selected: boolean; hovered: boolean; writes: boolean; /** Going from view: not to be pressed. */ gone: boolean; /** The compound's number tied among them at a place on the page. */ numberUnder?: (p: Pt) => NumberInWords | null }) {
  const host = useHost();
  const { c, halfW, halfH, fs } = laid;
  const store = useEditorStore();
  const { opts } = useDrawnLayout();
  // (the canvas's state taken a part at a time: the whole of it would draw every caption again as any of it changed)
  const camera = useThree((st) => st.camera);
  const gl = useThree((st) => st.gl);
  const invalidate = useThree((st) => st.invalidate);
  const margin = MARGIN * fs;
  // its light and its shade - there only as long as either is
  const [glowing, setGlowing] = useState(false);
  if ((hovered || selected) && !glowing) setGlowing(true);
  // (its edges stay shown while one is dragged, the pointer off it)
  const [resizing, setResizing] = useState(false);
  // (a table's columns', there until the last seen has gone)
  const [edges, setEdges] = useState(false);
  if (c.grid && (hovered || resizing) && !edges) setEdges(true);
  // (the bars at its two edges, there until they have gone, with its light)
  const [bars, setBars] = useState(false);
  if (!c.grid && (hovered || resizing) && !bars) setBars(true);
  // taken hold of by a press held on it: where, from its middle, lit from there
  const [held, setHeld] = useState<(Held & Pt) | null>(null);
  useEffect(() => invalidate(), [held, invalidate]);
  // the pointer over its words, its edge or both, and the pointer for that (captionPointer) - the text pointer over its words only where a click writes them
  const over = useRef({ words: false, edge: false });
  const writing = useRef(writes);
  writing.current = writes;
  // (the canvas's pointer changed only where it is to be: others ask for theirs on it and write theirs too)
  const pointerOn = useCallback(
    (part: "words" | "edge" | "both", on: boolean) => {
      if (part === "both") over.current = { words: on, edge: on };
      else over.current[part] = on;
      const el = gl.domElement;
      const { asked, own } = captionPointer(over.current, { asked: el.dataset.cursor, own: el.style.cursor }, writing.current);
      if (asked !== el.dataset.cursor) setCursor(el, (asked ?? null) as CursorName | null);
      if (own !== el.style.cursor) el.style.cursor = own;
    },
    [gl],
  );
  // (selected alone, or no longer, the pointer on its words: the pointer there as a click on them now does)
  useEffect(() => {
    if (over.current.words) pointerOn("words", true);
  }, [writes, pointerOn]);
  const onEdge = useCallback((on: boolean) => pointerOn("edge", on), [pointerOn]);
  // gone from under the pointer without the pointer leaving it - its words
  // written in its place: no longer under it
  useEffect(
    () => () => {
      const s = store.getState();
      if (s.hoveredCaption === c.id) s.setHoveredCaption(null);
      pointerOn("both", false);
    },
    [store, c.id, pointerOn],
  );
  const toWorld = (cx: number, cy: number) => {
    const rect = gl.domElement.getBoundingClientRect();
    const p = pageAt(((cx - rect.left) / rect.width) * 2 - 1, -(((cy - rect.top) / rect.height) * 2 - 1), camera);
    return { x: p.x, y: p.y };
  };

  /**
   * Moved by themselves as the pointer goes, from the press at (`sx`, `sy`) -
   * put down near an arrow, over it or under it - as one step: held still
   * first, or dragged at once, whether selected or not, the selection left
   * as it is. `first`: the move that began it, gone with at once.
   */
  const moveFrom = (sx: number, sy: number, first?: PointerEvent) => {
    const at = toWorld(sx, sy);
    // (from their own place, and how far from it they lie: they go as they stand - utils/wordsStand)
    const own = store.getState().captions.find((o) => o.id === c.id) ?? c;
    const lies = { x: c.x - own.x, y: c.y - own.y };
    const off = { x: own.x - at.x, y: own.y - at.y };
    const gesture = `move-${performance.now()}`;
    let moved = false;
    let letGo = false;
    // (lined up with what is near as they go - their own box, all else on the page, what is selected too: docs/PRESENTING.md, *Guides*)
    const guide = guideMove(seenWithWordsAlone(store, c.id), toWorld, { x: sx, y: sy });
    const goes = (ev: PointerEvent) => {
      const q = toWorld(ev.clientX, ev.clientY);
      const d = guide.step(q.x - at.x, q.y - at.y, ev);
      return { x: at.x + d.x + off.x, y: at.y + d.y + off.y };
    };
    let last: PointerEvent | null = null;
    // (a copy dragged on instead, its button up: the press over, and no click on empty space)
    const copied = (u: PointerEvent) => {
      const s = store.getState();
      s.endPanHold(u.pointerId);
      setHeld((h) => (h && h.let == null ? { ...h, let: performance.now() } : h));
      s.suppressDoubleClick(DOUBLE_CLICK_MS);
    };
    const onMove = (ev: PointerEvent) => {
      if (letGo || (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < MOV_PX)) return;
      // (the copy key pressed since the button went down: a copy, as from a press with it)
      if (!moved && copiesOnDrag(ev, IS_MAC) && dragCopy(store, toWorld, { x: sx, y: sy }, { kind: "caption", id: c.id }, copied, ev)) {
        quit();
        guide.end();
        return;
      }
      moved = true;
      last = ev;
      // (taken from an arrow as it is moved: put down near one, it goes over it again)
      store.getState().updateCaption(c.id, { ...goes(ev), arrow: null }, gesture);
    };
    const quit = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp, true);
      host.removeEventListener("keydown", onKey, true);
      host.removeEventListener("keyup", onKey, true);
    };
    // (the keys during it, the pointer still or not: Shift and the guides held off from the moment they are pressed or let go;
    //  the copy key, a copy of them dragged on instead, they gliding back - a selection drag from here on: utils/dragCopy; Escape,
    //  and an undo, which lets a gesture go by it (store/gesture): let go, back where they were, over their arrow again, no step left -
    //  the button's coming up still ends the press, and is no click)
    const onKey = (k: KeyboardEvent) => {
      if (!moved || !last || letGo) return;
      if (k.key === "Escape") {
        if (k.type !== "keydown") return;
        k.preventDefault();
        k.stopPropagation();
        letGo = true;
        guide.end();
        store.getState().dropGesture(`caption:${c.id}:${gesture}`);
        return;
      }
      if (copiesOnDrag(k, IS_MAC)) {
        const q = goes(last);
        const took = copyTakesOver(store, toWorld, { x: sx, y: sy }, { kind: "caption", id: c.id }, { x: q.x - own.x, y: q.y - own.y }, withKeys(last, k), () => store.getState().dropGesture(`caption:${c.id}:${gesture}`), copied);
        if (took) {
          quit();
          guide.end();
        }
        return;
      }
      last = withKeys(last, k);
      store.getState().updateCaption(c.id, { ...goes(last), arrow: null }, gesture);
    };
    const onUp = (ev: PointerEvent) => {
      quit();
      const s = store.getState();
      s.endPanHold(ev.pointerId);
      setHeld((h) => (h && h.let == null ? { ...h, let: performance.now() } : h));
      // (the button coming up here is no click on empty space)
      s.suppressDoubleClick(DOUBLE_CLICK_MS);
      if (letGo) return;
      if (!moved) {
        guide.end();
        return;
      }
      const q = goes(ev);
      guide.end();
      const others = s.captions
        .filter((o) => o.id !== c.id)
        .map((o) => {
          const r = wordsSet(o, opts, labelSetOf(opts));
          return { ...o, halfW: r.halfW, halfH: r.halfH };
        });
      // (words that belong to a structure stay its, put down near an arrow or not; a table is no arrow's)
      // (put down by an arrow, laid by it from what was typed, whatever lines they stand in)
      const typed = wordsSet(asTyped(c), opts, labelSetOf(opts));
      // (by an arrow as it is drawn without them: put down free by it, they would be its neighbour)
      const without = { ...s, captions: s.captions.filter((o) => o.id !== c.id) };
      const placed = captionPlace({ x: q.x + lies.x, y: q.y + lies.y }, { w: typed.halfW, h: typed.halfH }, c.of || c.grid ? [] : s.arrows, opts.fontPx, others, seenArrow(without, opts));
      // (the words of a cycle's arrow stay its, put down near where it sets them; taken well away, free - and free words put down there, those of an arrow with none, its)
      const branch = c.of || c.grid || placed.arrow != null ? null : branchDropped(s.cycles, s.captions, c, placed, { w: halfW, h: halfH });
      const to = placed.arrow != null || branch ? { x: placed.x, y: placed.y } : { x: q.x, y: q.y };
      s.updateCaption(c.id, { ...to, arrow: placed.arrow ?? null, ...(c.of ? {} : { branch }) }, gesture);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, true);
    host.addEventListener("keydown", onKey, true);
    host.addEventListener("keyup", onKey, true);
    if (first) onMove(first);
  };

  /** A click on them, as the button comes up, the press found them so (utils/wordsPress): selected alone - or, selected alone already, written anew, the caret where it was pressed. */
  const clicked = (found: WordsFound, client: Pt, at: Pt, t: number) => {
    const s = store.getState();
    s.clearSel();
    if (wordsClick(found) === "rewrite") s.setCaptionEdit({ id: c.id, at: { x: c.x, y: c.y }, press: { at, client, t, drag: false } });
    else s.selectCaptions([c.id]);
  };

  /** A drag from the press at `from`, gone past a click's wobble by `first`, the press found them so: the selection they are in with more moved, else they alone. */
  const dragged = (found: WordsFound, from: Pt, first: PointerEvent) => {
    if (wordsDrag(found) === "alone") return moveFrom(from.x, from.y, first);
    dragSelection(
      store,
      toWorld,
      from,
      (u) => {
        const s = store.getState();
        s.endPanHold(u.pointerId);
        s.suppressDoubleClick(DOUBLE_CLICK_MS);
      },
      { first },
    );
  };

  /** A press on them. On an edge of theirs (`grip`) the drag is the edge's; all else of the press is the words' there too - but a click, where the edge has more to do with it. */
  const onDown = (e: { nativeEvent: PointerEvent; stopPropagation: () => void }, grip?: EdgePress) => {
    const ev = e.nativeEvent;
    // a right press is the menu's, or the view's to move - and on a Mac a Ctrl-press, the system's right-click
    if (ev.button !== 0 || asksForMenu(ev, IS_MAC)) return;
    // (one press, one thing: not the arrow under the words as well)
    e.stopPropagation();
    const st = store.getState();
    // (what they are to the selection as the button goes down - the whole of it, in it with more, or not in it: what a click and a drag do)
    const found = wordsFound(st, c.id);
    // (Ctrl, or ⌘: added to the selection, or taken out of it - as the button comes up; Shift or the copy key held, a click as with
    //  no key. Moved first: moved as with no key, kept on one axis with Shift - or a copy of them, with the copy key: utils/pressKeys,
    //  utils/dragCopy)
    if (waitsToSee(ev)) {
      const pressed = { x: ev.clientX, y: ev.clientY };
      const at = toWorld(pressed.x, pressed.y);
      const t = performance.now();
      pressWithKeys(store, toWorld, ev, { kind: "caption", id: c.id }, {
        click: (kind) => {
          const sk = store.getState();
          sk.suppressDoubleClick(DOUBLE_CLICK_MS);
          if (kind === "toggle") {
            const now = new Set(sk.selCaptions);
            if (now.has(c.id)) now.delete(c.id);
            else now.add(c.id);
            sk.selectCaptions(now);
            return;
          }
          if (grip?.click) grip.click();
          else clicked(found, pressed, at, t);
        },
        grip: grip?.drag,
        move: (m) => dragged(found, pressed, m),
      });
      return;
    }
    const from = { x: ev.clientX, y: ev.clientY };
    const at = toWorld(from.x, from.y);
    const t = performance.now();
    // (the view held still from here until the button comes up, whatever the press turns out to be)
    st.beginPanHold(ev.pointerId);
    let was: "press" | "moved" | "held" = "press";
    // (what else the hold would take lit as it spreads - the words light themselves: utils/holdPress. None with a key held)
    const holds = holdsWith(ev);
    if (holds) {
      setHeld({ x: at.x - c.x, y: at.y - c.y, start: t });
      invalidate();
    }
    const unlight = holds ? holdLight(store, toWorld, ev, { kind: "caption", id: c.id }, true) : () => {};
    const stop = () => {
      window.clearTimeout(hold);
      unlight();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp, true);
    };
    const letGo = () => setHeld((h) => (h && h.let == null ? { ...h, let: performance.now() } : h));
    // held still: taken hold of with what they belong to - their arrow and its other words, their structure, their cycle - or,
    // all of that selected already, the selection kept (utils/smartSelect); a drag from here moves them, or the selection
    const hold = holds
      ? window.setTimeout(() => {
          if (was !== "press") return;
          was = "held";
          stop();
          const s = store.getState();
          setHeld((h) => (h ? { ...h, done: true } : h));
          s.holdSelect({ kind: "caption", id: c.id });
          const now = store.getState();
          // (they alone: moved as they move, put down by an arrow within reach)
          if (now.selCaptions.size === 1 && now.selCaptions.has(c.id) && !selectedOf({ ...now, selCaptions: new Set() }).any) {
            moveFrom(from.x, from.y);
            return;
          }
          dragSelection(store, toWorld, from, (u) => {
            const s2 = store.getState();
            s2.endPanHold(u.pointerId);
            s2.suppressDoubleClick(DOUBLE_CLICK_MS);
            letGo();
          });
        }, longPressMs())
      : undefined;
    // (a drag before then moves them at once - alone, or the selection they are in with more; their letters are selected only as they are written)
    const onMove = (m: PointerEvent) => {
      if (was !== "press" || Math.hypot(m.clientX - from.x, m.clientY - from.y) < MOV_PX) return;
      was = "moved";
      stop();
      letGo();
      if (grip) grip.drag(m);
      else dragged(found, from, m);
    };
    // (let go before then: a click - selected alone, or written anew where they were selected alone)
    const onUp = (u: PointerEvent) => {
      stop();
      letGo();
      const s = store.getState();
      s.endPanHold(u.pointerId);
      s.suppressDoubleClick(DOUBLE_CLICK_MS);
      if (was !== "press") return;
      if (grip?.click) grip.click();
      else clicked(found, from, at, t);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, true);
  };

  const box = { x0: -(halfW + margin), x1: halfW + margin, y0: -(halfH + margin), y1: halfH + margin };
  return (
    <group
      // (over an arrow's hit area, where they meet: a press there is the words')
      position={[0, 0, 0.04]}
      onPointerOver={() => {
        store.getState().setHoveredCaption(c.id);
        pointerOn("words", true);
      }}
      // (a compound's number tied among them: that under the pointer lights its compound - utils/numbersLit)
      onPointerMove={numberUnder && ((e) => store.getState().setHoveredNumber(numberUnder(e.point)))}
      onPointerOut={() => {
        store.getState().setHoveredCaption(null);
        pointerOn("words", false);
      }}
      onPointerDown={(e) => onDown(e)}
    >
      {/* (what a press takes: the room round its words, never drawn - over an arrow and under it, that of each part: the arrow's line between them is the arrow's) */}
      {!leaving && pressedIn(c, laid, margin).map((b, i) => (
        <mesh key={i} args={[SQUARE, UNSEEN]} position={[(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, 0]} scale={[b.x1 - b.x0, b.y1 - b.y0, 1]} />
      ))}
      {glowing && <LitAndShaded boxes={drawnRoom(pressedIn(c, laid, margin, TO_ARROW * fs), laid, room)} lit={hovered} shaded={selected} leaving={leaving} as={drawnAs} gone={() => setGlowing(false)} />}
      {held && <HeldGlow held={held} b={box} at={held} z={0.005} gone={() => setHeld(null)} />}
      {edges && c.grid && (
        <TableEdges2D c={{ ...c, grid: c.grid }} fs={fs} halfW={halfW} halfH={halfH} margin={margin} active={hovered || resizing} toWorld={toWorld} onResizing={setResizing} onPointer={onEdge} onPress={onDown} gone={() => setEdges(false)} />
      )}
      {bars && !c.grid && (
        <>
          <CaptionEdge side={-1} shown={hovered || resizing} gone={() => setBars(false)} laid={laid} margin={margin} onResizing={setResizing} onPointer={onEdge} onPress={onDown} />
          <CaptionEdge side={1} shown={hovered || resizing} laid={laid} margin={margin} onResizing={setResizing} onPointer={onEdge} onPress={onDown} />
        </>
      )}
    </group>
  );
}

/**
 * The light behind a caption under the pointer (`lit`) and the selection's
 * shade under it while it is selected (`shaded`): each coming and going,
 * `gone` told once neither shows. `boxes`, its words' room: over an arrow and
 * under it, one for each part, the arrow between them seen as it is.
 * As strong as the words themselves (`as`): with words that come it is
 * there from the first frame of them, no sooner and no later, and with
 * words that go (`leaving`) it stays as it was behind them and goes as they
 * do.
 */
function LitAndShaded({ boxes, lit: litNow, shaded: shadedNow, leaving, as, gone }: { boxes: readonly PartBox[]; lit: boolean; shaded: boolean; leaving: boolean; as: DrawnAs; gone: () => void }) {
  const stood = useRef({ lit: litNow, shaded: shadedNow });
  if (!leaving) stood.current = { lit: litNow, shaded: shadedNow };
  const { lit, shaded } = stood.current;
  const invalidate = useThree((st) => st.invalidate);
  const light = useMemo(() => new THREE.MeshBasicMaterial({ color: COLORS.highlight, transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false }), []);
  // (shaded as a structure is, under the drawing: the page's white going over to the shade - opaque, so behind the bonds)
  const noPaper = useNoPaper();
  const shade = useMemo(() => {
    const solid = new THREE.MeshBasicMaterial({ color: "#ffffff", visible: false, toneMapped: false, ...UNDER_INK });
    return noPaper ? cutOut(solid, SHADE_COLOR) : solid;
  }, [noPaper]);
  useEffect(
    () => () => {
      light.dispose();
      shade.dispose();
    },
    [light, shade],
  );
  // (words not to be seen yet: lit with them, and not by itself)
  const [withThem] = useState(() => as.strong.current * as.seenAs.current === 0);
  const litBy = useRef(withThem && lit ? LIT : 0);
  const shadedBy = useRef(withThem && shaded ? 1 : 0);
  const put = useCallback(() => {
    const strong = as.strong.current * as.seenAs.current;
    light.opacity = litBy.current * strong;
    shade.color.set("#ffffff").lerp(SHADE_COLOR, shadedBy.current * strong);
    shade.visible = shadedBy.current * strong > 1e-3;
  }, [as, light, shade]);
  // (told by the letters in the frame they are drawn so, whichever of the two has its frame first)
  useEffect(() => {
    as.seenAs.heard = put;
    return () => void (as.seenAs.heard = undefined);
  }, [as, put]);
  usePartFrame((_, dt) => {
    const d = frameStep(dt);
    const to = lit ? LIT : 0;
    let moving = false;
    if (Math.abs(litBy.current - to) < 1e-3) litBy.current = to;
    else {
      litBy.current = follow(litBy.current, to, d, TAU.quick);
      moving = true;
    }
    const k = shaded ? 1 : 0;
    if (Math.abs(shadedBy.current - k) < 1e-3) shadedBy.current = k;
    else {
      shadedBy.current = follow(shadedBy.current, k, d, TAU.quick);
      moving = true;
    }
    put();
    if (moving) invalidate();
    else if (!lit && !shaded) gone();
  });
  return (
    <>
      {/* (the selection's shade, under the words and the drawing - and seen on whatever covers them) */}
      {boxes.map(({ x0, y0, x1, y1 }, i) => (
        <group key={i} position={[(x0 + x1) / 2, (y0 + y1) / 2, 0]} scale={[x1 - x0, y1 - y0, 1]}>
          <mesh args={[SQUARE, shade]} position={[0, 0, -0.05]} userData={OVER_ALL} raycast={NO_RAYCAST} />
          <mesh args={[SQUARE, light]} renderOrder={5} raycast={NO_RAYCAST} />
        </group>
      ))}
    </>
  );
}

/**
 * A caption's edge, lit with it: dragged sideways - Meno's own pointer for
 * it, held through the drag over whatever the pointer goes, its words' text
 * cursor too - the caption made as wide as from its other edge to the
 * pointer, its words broken into lines at it, as one step. It comes and goes
 * as the words' light does (`LitAndShaded`), as `shown`: going, it takes no
 * press, and once gone says so (`gone`).
 */
function CaptionEdge({
  side,
  shown,
  gone,
  laid,
  margin,
  onResizing,
  onPointer,
  onPress,
}: {
  side: -1 | 1;
  shown: boolean;
  gone?: () => void;
  laid: Laid;
  margin: number;
  onResizing: (on: boolean) => void;
  /** The pointer come onto the edge, or gone from it: its caption gives the canvas the pointer for both. */
  onPointer: (on: boolean) => void;
  /** A press on the edge: the words' own, but for its drag. */
  onPress: (e: { nativeEvent: PointerEvent; stopPropagation: () => void }, grip: EdgePress) => void;
}) {
  const { c, halfW, halfH } = laid;
  const store = useEditorStore();
  const { opts } = useDrawnLayout();
  const camera = useThree((st) => st.camera);
  const gl = useThree((st) => st.gl);
  // (the view's zoom as the drawing takes it up: drawn again as it changes - drawnLayoutContext `useDrawnZoom`)
  const px = 1 / Math.max(useDrawnZoom(), 1e-6);
  const toWorld = (cx: number, cy: number) => {
    const rect = gl.domElement.getBoundingClientRect();
    const p = pageAt(((cx - rect.left) / rect.width) * 2 - 1, -(((cy - rect.top) / rect.height) * 2 - 1), camera);
    return { x: p.x, y: p.y };
  };
  const tall = 2 * (halfH + margin);
  // (gone - the pointer off the caption, the edges with it: no longer under it)
  useEffect(() => (shown ? () => onPointer(false) : undefined), [onPointer, shown]);
  const invalidate = useThree((st) => st.invalidate);
  const seen = useMemo(() => new THREE.MeshBasicMaterial({ color: COLORS.highlight, transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false }), []);
  useEffect(() => () => seen.dispose(), [seen]);
  useEffect(() => invalidate(), [shown, invalidate]);
  usePartFrame((_, dt) => {
    const to = shown ? EDGE_STRENGTH : 0;
    // (let go of before a frame of it was drawn: gone too)
    if (seen.opacity === to) return shown ? undefined : gone?.();
    seen.opacity = Math.abs(seen.opacity - to) < 1e-3 ? to : follow(seen.opacity, to, frameStep(dt), TAU.quick);
    invalidate();
  });
  return (
    <group
      position={[side * (halfW + margin), 0, 0.001]}
      userData={OVER_ALL}
      onPointerOver={() => onPointer(true)}
      onPointerOut={() => onPointer(false)}
      onPointerDown={(e) => onPress(e, { drag: (first) => {
        // (the other edge stays where it is; this one follows the pointer)
        const fixed = c.x - side * halfW;
        const narrowest = NARROWEST_EMS * laid.fs;
        // (a box keeps its top as its lines are broken again; words over an arrow, their middle - or, laid in lines there, their edge by it, below)
        const top = c.arrow == null ? c.y + halfH : null;
        // (on the side of the arrow they were put, all of them from now on, as wide as they are made)
        const kept = c.breaks && c.arrow != null ? store.getState().captions.find((o) => o.id === c.id) : undefined;
        const out = c.apart || (kept && c.y > kept.y) ? 1 : -1;
        const by = kept ? kept.y - out * wordsSet(kept, opts, labelSetOf(opts)).halfH : null;
        const set = labelSetOf(opts);
        const gesture = `resize-${performance.now()}`;
        const st = store.getState();
        // (as wide as something near, where it comes near: docs/PRESENTING.md, *Guides*)
        const guide = guideWidth(store, toWorld, { x: first.clientX, y: first.clientY }, c.id);
        st.beginPanHold(first.pointerId);
        onResizing(true);
        const letCursorGo = holdCursor("sideways");
        const onMove = (ev: PointerEvent) => {
          const q = toWorld(ev.clientX, ev.clientY);
          let edge = side > 0 ? Math.max(fixed + narrowest, q.x) : Math.min(fixed - narrowest, q.x);
          const like = guide.step({ x0: Math.min(edge, fixed), x1: Math.max(edge, fixed), y0: c.y - halfH, y1: c.y + halfH }, ev);
          if (like != null && like >= narrowest) edge = fixed + side * like;
          const width = Math.abs(edge - fixed);
          const y = top == null && by == null ? c.y : (by ?? top!) + (by != null ? out : -1) * wordsSet({ ...asTyped(c), width }, opts, set).halfH;
          store.getState().updateCaption(c.id, { width, x: (edge + fixed) / 2, y }, gesture);
        };
        const onUp = (ev: PointerEvent) => {
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp, true);
          letCursorGo();
          guide.end();
          const s = store.getState();
          s.endPanHold(ev.pointerId);
          s.suppressDoubleClick(200);
          onResizing(false);
        };
        onMove(first);
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp, true);
      } })}
    >
      {/* (held as far on the screen at any zoom, and never narrower than it is seen; seen as wide on the page at every zoom) */}
      {shown && <mesh args={[SQUARE, EDGE_HELD]} renderOrder={6} scale={[reachAt(EDGE_HOLD_PX, 1 / px, pageLength(EDGE_PX)), tall, 1]} />}
      <mesh args={[SQUARE, seen]} raycast={NO_RAYCAST} renderOrder={6} scale={[pageLength(EDGE_PX), tall * 0.6, 1]} />
    </group>
  );
}
