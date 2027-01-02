/**
 * Words on the page written in place (lib/chem/captions; docs/EDITOR-2D.md,
 * *Text*; docs/PDF.md, step 5): drawn by Meno as they will be kept - set
 * as the drawing sets its labels, in its typeface at its size, broken into
 * lines as wide as they are made where they are given a width - with the
 * caret, what is selected and what the IME composes drawn over them, lit
 * round as words under the pointer are. Typed through the field the
 * column's texts are typed through (TextEditor/typingField), kept out of
 * sight and laid at the caret, so that the IME's candidates show there.
 *
 * Where they stand - or, new, where Quick Add or the menu was opened, or
 * over the arrow chosen as a letter was typed (LabelTyping2D). A
 * click among them puts the caret, two select a word, three a line, a drag
 * selects on - the click or the drag that opened them counted among those.
 * Enter keeps them, Shift+Enter starts another line - in a list, its next
 * item - Escape lets them go (a table: what was typed in its cell), and a
 * press elsewhere keeps them too.
 * Ctrl/Cmd+B and +I set what is selected bold or in italics, Ctrl/Cmd and +
 * raised and Ctrl/Cmd and = lowered (wherever a keyboard has + and =) - as
 * do Bold, Italic, Superscript and Subscript on their right-click menu;
 * Ctrl/Cmd+Shift+> and < make the words a
 * size larger or smaller; Tab and Shift+Tab take a list's items in and out
 * a level (docs/EDITOR-2D.md, *Text*). A box given a width keeps its
 * top as it grows. What is typed is written as it is
 * meant, unless Settings say not (lib/text/smartWords): 60dc as 60 °C. New
 * words put down near an arrow go over it or under it, and stand there from
 * the first - the caret, before any is typed -, where they will be kept;
 * over an arrow, new or written anew, they stay clear of it as they grow,
 * and go over, eased, into the lines they are laid in there, none of them
 * through the arrow (./wordsOnWay).
 * Words written away are gone.
 *
 * What is drawn is drawn whole (Labels2D `WholeTexts2D`): the caret and
 * what is selected go with the words as they are drawn, not ahead of them;
 * and the words written are drawn in place of the caption's own only once
 * they are, and the caption's own again in place of them, once kept or let
 * go, only once those are (`captionLeft`) - never a letter gone, or one
 * too many, for a frame.
 */
import * as THREE from "three";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { breaksOf, CAPTION_LINE, captionPlace, captionPlaces, captionSet, captionWords, keptWords, marksOf, oneFace, WORDS_STEPS, wordsFontPx, wordsLabelSet, wordsLineEms, wordsSet, type CaptionSet } from "../../../../lib/chem/captions";
import { LABEL_TYPEFACES } from "../../../../lib/chem/styleFields";
import { typefaceRead } from "../../../fonts/typefaces";
import { faceFor } from "../utils/wordsFont";
import { wholeInFrame, wordsInFrame } from "../utils/wordsInFrame";
import type { TextTypeface } from "../../TextEditor/textMenu";
import { IS_MAC, plusOrEquals } from "../../../../lib/doc/shortcuts";
import { fontStack, labelSetOf, sameTexts, type TextItem } from "../../../../lib/chem/layout2d";
import { useAppSettings } from "../../../../lib/settings/appSettings";
import { COLORS } from "../../../theme/colors";
import { useEditor, useEditorStore } from "../store";
import { tiedOpened, writtenPlace } from "../utils/tiedCaptions";
import { wordsBeyond } from "../../../../lib/chem/cycle";
import { branchOpened, branchTyped } from "../utils/cycles";
import { styleOf } from "../../../../lib/chem/style";
import type { Caption, EditorState } from "../store/types";
import { pageAt } from "../utils/page";
import { numberRow } from "../utils/mentions";
import { numberMarks, saysNumber } from "../utils/numberLook";
import { stylesThrough, WordsEditor } from "../utils/wordsEditor";
import { useDrawnLayout, useDrawnZoom } from "./drawnLayoutContext";
import { useArrowWordsPage, useWordsWriting } from "./drawnArrows";
import { asItStands, pressedIn, seenArrow, wordsAsLaid, wordsLaidAmong } from "../utils/arrowWords";
import { standsWritten } from "../utils/wordsStand";
import { WholeTexts2D } from "./Labels2D";
import { usePressAmong, useRoomToWrite, useWriting, writingMarks, measured, type WritingDrawn } from "./writing";
import type { TypingField } from "../../TextEditor/typingField";
import { useHost, windowHost } from "../../../../lib/page/host";
import { enterKey, pageField } from "./pageField";
import { arrowLines } from "../../../../lib/chem/arrowBranches";
import { itemsOnWay, offNow, roomNow, standing, useWordsWay, type Room } from "./wordsOnWay";
import { PartFramesProvider, usePartFrames } from "./partFrames";
import { ROUND } from "./roundLight";
import { RoundMaterial } from "./RoundMaterial";
import { CORNER } from "./selectionShade";
import { TableEdges2D } from "./TableEdges2D";
import { TableRules2D } from "./TableRules2D";
import { setCursor } from "../../../theme/cursors";
import { gripStep, lit as whole, unlit, type Light } from "./ringTiming";
import { TableEditor } from "../utils/tableEditor";
import { cellsOf, keptTable, tableLaid, tablePlaces } from "../../../../lib/chem/tableWords";

/** How far round the words they are lit, and taken as theirs by a press, in ems; how strongly the light shows. */
const MARGIN = 0.3;
const LIT = 0.16;
/** How long words kept or let go are drawn at most, waiting for their caption's own to be drawn, in ms. */
const LEFT_MS = 500;

type Edit = NonNullable<EditorState["captionEdit"]>;
type Pt = { x: number; y: number };
/** The words as they are drawn: about which middle, and the room lit round them. */
type Drawn = WritingDrawn & { mid: Pt; room: Room };
/** The light round words being written, as far as it has come, and the room it has: `margin` round the words'. */
type Glow = { light: Light; room: Room; margin: number; /** How round its corners are: words' are, a table's are not (./Captions2D). */ corner: number };

export default function CaptionTyping2D() {
  const edit = useEditor((s) => s.captionEdit);
  const left = useEditor((s) => s.captionLeft);
  const captions = useEditor((s) => s.captions);
  const page = useEditor((s) => s.pageKey);
  // (the light round each, by its writing, as last drawn. The words gone from here, drawn by their caption or written away, it goes on
  //  out by itself, from as strong as it was - another page shown, not at all. Written on or anew meanwhile, they have it from there)
  const glows = useRef(new Map<number, Glow>());
  const now = [...(left ? [{ n: left.n, id: left.id as number | null }] : []), ...(edit?.n != null ? [{ n: edit.n, id: edit.id }] : [])];
  const [were, setWere] = useState({ now, page });
  const [going, setGoing] = useState<readonly (Glow & { n: number; id: number | null })[]>([]);
  if (were.page !== page || were.now.length !== now.length || were.now.some((w, i) => w.n !== now[i].n || w.id !== now[i].id)) {
    setWere({ now, page });
    const gone = were.now.filter((w) => !now.some((o) => o.n === w.n || (o.id != null && o.id === w.id)));
    setGoing(were.page !== page ? [] : [...going, ...gone.flatMap((w) => (glows.current.has(w.n) ? [{ ...glows.current.get(w.n)!, ...w }] : []))]);
  }
  const again = edit?.id ?? null;
  const from = again == null ? undefined : left?.id === again ? glows.current.get(left.n) : going.find((g) => g.id === again);
  useLayoutEffect(() => {
    for (const n of glows.current.keys()) if (!now.some((w) => w.n === n)) glows.current.delete(n);
  });
  useLayoutEffect(() => {
    if (again != null) setGoing((all) => (all.some((g) => g.id === again) ? all.filter((g) => g.id !== again) : all));
  }, [again]);
  // (each writing its own, given its words as it opens - and the one kept or let go drawn on, as it was, until its caption's own are)
  const out: ReactNode[] = going.filter((g) => again == null || g.id !== again).map((g) => <WordsLight key={`light-${g.n}`} of={g} on={false} gone={() => setGoing((all) => all.filter((o) => o.n !== g.n))} />);
  if (left) out.push(<Writing key={left.n} edit={{ id: left.id, at: left.at, n: left.n }} caption={captions.find((c) => c.id === left.id)} glows={glows.current} left lent={again === left.id} />);
  if (edit?.n != null) out.push(<Writing key={edit.n} edit={edit} caption={edit.id != null ? captions.find((c) => c.id === edit.id) : undefined} glows={glows.current} from={from?.light} />);
  return <>{out}</>;
}

/**
 * The light round words being written, as words under the pointer are lit: there as they open (`on`), and out as every light goes,
 * evenly (./ringTiming), `gone` told once none of it is left.
 */
function WordsLight({ of: { light, room, margin, corner }, on, gone }: { of: Glow; on: boolean; gone?: () => void }) {
  const seen = useRef<THREE.MeshBasicMaterial>(null);
  const [first] = useState(LIT * light.s);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => invalidate(), [on, invalidate]);
  useFrame((_, dt) => {
    if (light.s === (on ? 1 : 0)) return on ? undefined : gone?.();
    gripStep(light, on, dt);
    if (seen.current) seen.current.opacity = LIT * light.s;
    invalidate();
  });
  return (
    <mesh position={[room.x, room.y, 0.04]} geometry={ROUND} scale={[2 * (room.halfW + margin), 2 * (room.halfH + margin), 1]} renderOrder={5}>
      <RoundMaterial corner={corner} ref={seen} color={COLORS.highlight} transparent opacity={first} depthTest={false} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

const NOTHING = () => undefined;
const halfOf = ({ halfW, halfH }: { halfW: number; halfH: number }) => ({ halfW, halfH });

/**
 * Words being written - or, `left`, kept or let go: then drawn alone, as
 * their caption now is, until its own are drawn in their place.
 */
function Writing({ edit, caption, glows, from, left = false, lent = false }: { edit: Edit; caption?: Caption; /** The light round each writing, by its `n`: told of its own. */ glows: Map<number, Glow>; /** The light it has from the start: that round the same words, left a moment ago. */ from?: Light; left?: boolean; /** Its light another's now. */ lent?: boolean }) {
  const store = useEditorStore();
  const { opts } = useDrawnLayout();
  const { camera, gl, size, invalidate } = useThree();
  const [, setTick] = useState(0);
  // (its words as they were, or none: written in their own editor until they are kept)
  const [ed] = useState(() => {
    // (saved as they were being written: written on as they were)
    const e = edit.words ?? new (caption?.grid ? TableEditor : WordsEditor)(caption?.text ?? "", caption?.marks);
    e.smart = () => useAppSettings.getState().words.smart;
    // (begun by a key pressed with an arrow chosen: what it gave typed in them already - utils/wordsTyped `begunOver`)
    if (edit.begun) e.replaceSelection(edit.begun);
    return e;
  });
  const field = useRef<TypingField | null>(null);
  const done = useRef(false);
  const n = edit.n ?? 0;

  // (as it opened: where the caption stood - or, new, where it was asked for)
  const [opened] = useState(() => (caption ? { x: caption.x, y: caption.y } : edit.at));
  // (their size: their own, as it is changed while they are written, or the labels')
  const [own, setOwn] = useState<number | undefined>(caption?.size);
  const fs = wordsFontPx({ size: own }, opts);
  const set = useMemo(() => labelSetOf(opts), [opts]);
  // (in their own typeface, their lines as far apart as their own spacing - or the labels' and single)
  const ownSet = useMemo(() => wordsLabelSet(caption ?? {}, set), [caption, set]);
  const lineEms = wordsLineEms(caption ?? {});
  // (the typeface they are set in as a whole, and the drawing's: what letters of none of their own show in, and what is none of the words' own)
  const drawing = set.fontFamily ?? "Arial";
  ed.face = ownSet.fontFamily ?? drawing;
  // (a box given a width, not over an arrow, keeps its top as it grows: where its top was as it opened)
  const [top] = useState(() => (caption?.width && caption.arrow == null ? caption.y + wordsSet(caption, opts, labelSetOf(opts)).halfH : null));
  // (a table keeps its top left corner as it is typed in: where it was as it opened)
  const grid = caption?.grid;
  const [corner] = useState(() => {
    if (!caption?.grid) return null;
    const { halfW, halfH } = wordsSet(caption, opts, labelSetOf(opts));
    return { x: caption.x - halfW, y: caption.y + halfH };
  });
  const tableOf = (t: string, m: Caption["marks"]) => ({ text: t, marks: m, align: caption?.align, lines: caption?.lines, grid: grid! });
  const cam = camera as THREE.OrthographicCamera;
  // (the view's zoom as the drawing takes it up: drawn again as it changes - drawnLayoutContext `useDrawnZoom`)
  const zoom = useDrawnZoom();
  const margin = MARGIN * fs;

  // the words as they are drawn: what the IME has so far in place of what it replaces - kept or let go, as their caption now has them
  const c = left ? null : ed.composing;
  const text = left ? (caption?.text ?? "") : ed.text;
  const shownText = c ? text.slice(0, c.from) + c.text + text.slice(c.to) : text;
  const width = caption?.width;
  const align = caption?.align;
  // (their letters as they are set - what the IME composes as what it is typed into)
  const marks = left ? caption?.marks : marksOf(ed.styles);
  const shownMarks = c ? marksOf(stylesThrough(ed.styles, { from: c.from, to: c.to, insert: c.text }, ed.setAs({ from: c.from, to: c.to, insert: c.text }))) : marks;
  // (set about their middle, drawn there: moved, nothing of them set again)
  // (a table's cells and lines, from its corner: lib/chem/tableWords)
  const table = grid ? tableLaid(tableOf(shownText, shownMarks), fs, ownSet) : null;
  const typed: CaptionSet = table ? { items: table.items, halfW: table.w / 2, halfH: table.h / 2 } : captionSet(shownText, 0, 0, fs, ownSet, width, align, shownMarks, lineEms);
  // (over an arrow, or going over one as they are kept: there from the first, in lines in the room there, as they will lie - docs/EDITOR-2D.md, *Text*)
  const page = useArrowWordsPage();
  const others = useMemo(() => (page.captions ?? []).filter((o) => o.id !== edit.id).map((o) => ({ ...o, ...halfOf(wordsSet(o, opts, set)) })), [page.captions, edit.id, opts, set]);
  const goes = (() => {
    if (left || edit.beyond || (caption ? caption.arrow == null : edit.of)) return null;
    // (written on, where they will be kept: clear of the arrow as they grow, `finish`)
    const own = caption && page.arrows.filter((a) => a.id === caption.arrow);
    if (caption && (!own?.length || (shownText === caption.text && fs === wordsFontPx(caption, opts)))) return { arrow: caption.arrow, x: opened.x, y: opened.y };
    return captionPlace(opened, { w: typed.halfW, h: typed.halfH }, own ?? page.arrows, opts.fontPx, others, seenArrow(page, opts));
  })();
  const over = (t: string, m: Caption["marks"]): Caption | null => (goes?.arrow != null ? { ...(caption ?? {}), id: edit.id ?? -1, text: t, x: goes.x, y: goes.y, arrow: goes.arrow, size: own, marks: m, ...(t !== caption?.text ? { stands: undefined } : {}) } : null);
  // (since their arrow was taken from them: in the lines they stand in, as they will - utils/wordsStand)
  const alone = (t: string, m: Caption["marks"]) => (caption?.stands && caption.arrow == null ? asItStands({ ...caption, text: t, size: own, marks: m, stands: standsWritten(caption.stands, caption.text, t) }, opts) : undefined);
  const there = shownText.trim() ? over(shownText, shownMarks) : null;
  useWordsWriting(there, n);
  const lies = (t: string, m: Caption["marks"]) => (goes?.arrow != null ? wordsLaidAmong(page, over(t, m)!, opts) : left ? wordsAsLaid(page, opts).find((o) => o.id === edit.id) : alone(t, m));
  const lying = lies(shownText, shownMarks);
  // (a name not typed over yet: in its own lines)
  const named = (t: string) => (caption && t === caption.text ? breaksOf(caption) : undefined);
  const [breaks, apart] = [lying?.breaks ?? named(shownText), lying?.apart];
  const laid = breaks ? captionSet(shownText, 0, 0, fs, ownSet, width, align, shownMarks, lineEms, breaks, apart) : typed;
  const halfW = Math.max(laid.halfW, fs / 2);
  const halfH = Math.max(laid.halfH, fs / 2);
  // (words that belong to a structure keep their side of its box and the gap to it as they are written - the edge nearest it where it was: utils/tiedCaptions)
  const [tied] = useState(() => (caption ? tiedOpened({ model: store.getState().model, style: store.getState().docStyle }, caption, opts) : null));
  // (new words at an arrow's far end: set on from it, the gap clear of it and of its line, as they grow)
  const beyond = !caption ? edit.beyond : undefined;
  // (the words of a cycle's arrow, written again: their side facing its end kept the gap clear of it as they grow or shrink, any move by hand kept)
  const [byArrow] = useState(() => (caption?.branch ? branchOpened(store.getState().cycles, caption, styleOf(store.getState().docStyle)) : null));
  // (words of the page's own, in a conversation's frame: kept inside it as they grow, half a letter from its sides - unless they lay over one as they were opened)
  const [framed] = useState(() => {
    if (!caption) return !edit.of && !edit.branch;
    const { halfW, halfH } = wordsSet(caption, opts, labelSetOf(opts));
    return caption.arrow == null && wholeInFrame(store.getState(), { x0: caption.x - halfW, y0: caption.y - halfH, x1: caption.x + halfW, y1: caption.y + halfH });
  });
  const inFrame = (half: { w: number; h: number }) => (framed ? wordsInFrame(store.getState(), opened, half, opts.fontPx / 2) : opened);
  const at = corner ? { x: corner.x + laid.halfW, y: corner.y - laid.halfH } : lying && ((caption ?? goes)?.arrow != null || breaks) ? { x: lying.x, y: lying.y } : left && caption ? { x: caption.x, y: caption.y } : tied ? writtenPlace(tied, { w: laid.halfW, h: laid.halfH }) : byArrow ? byArrow({ w: laid.halfW, h: laid.halfH }) : beyond ? wordsBeyond(beyond, { w: laid.halfW, h: laid.halfH }, beyond.clear) : top != null ? { x: opened.x, y: top - laid.halfH } : inFrame({ w: laid.halfW, h: laid.halfH });
  // (without what the IME has so far: in lines of their own, where those stand)
  const before = c ? lies(text, marks) : lying;
  const stood = before && (before.breaks || goes?.arrow != null) ? before : at;
  const places = corner ? tablePlaces(tableOf(text, marks), fs, ownSet, corner) : captionPlaces(text, stood.x, stood.y, fs, ownSet, width, align, marks, lineEms, before?.breaks ?? named(text), before?.apart);
  const shown = c && corner ? tablePlaces(tableOf(shownText, shownMarks), fs, ownSet, corner) : c ? captionPlaces(shownText, at.x, at.y, fs, ownSet, width, align, shownMarks, lineEms, breaks, apart) : places;
  // (gone into other lines over their arrow, or over it, or by another arm of it: each word on its way there from where it was drawn, never through the arrow's lines)
  const by = left ? caption?.arrow : goes?.arrow;
  const arrow = by == null || corner ? undefined : seenArrow(page, opts)({ id: by });
  const past = arrow ? arrowLines(arrow) : null;
  const stand = standing(shownText, shown, by == null || corner ? null : [by, lying?.apart?.over, lying?.by].join(), { ...at, halfW, halfH }, past ? [past.line, ...past.branches] : []);
  const way = useWordsWay(stand, left);
  const items = way ? itemsOnWay(way, stand, captionWords(shownText, 0, 0, fs, ownSet, width, align, shownMarks, lineEms, breaks, apart).items) : laid.items;
  // what is drawn: the caret, what is selected and the light round them as the words drawn have them - those last given, until they are drawn
  const latest = useRef<Drawn | null>(null);
  const drawnNow = useRef<Drawn | null>(null);
  const now: Drawn = { items, places, shown, sel: ed.sel, c, halfW, halfH, mid: at, off: way ? (i) => offNow(way, i) : undefined, room: roomNow(way, stand.room) };
  latest.current = now;
  // (each set given, with what goes with it: drawn once later ones are given too, on their way)
  const given = useRef(new WeakMap<readonly TextItem[], Drawn>());
  given.current.set(items, now);
  if (drawnNow.current && sameTexts(drawnNow.current.items, now.items)) drawnNow.current = now;
  const onDrawn = (items: readonly TextItem[]) => {
    const l = latest.current;
    if (l && sameTexts(items, l.items)) drawnNow.current = l;
    else drawnNow.current = given.current.get(items) ?? drawnNow.current;
    setTick((t) => t + 1);
    // (drawn: the caption's own no longer - until they are kept or let go, when its own are drawn again: Captions2D)
    if (!left) store.getState().markCaptionDrawn(n);
  };
  const font = `${fs * zoom}px ${fontStack(ownSet.fontFamily ?? "Arial")}`;
  ed.layout = {
    places,
    shown,
    toScreen: (p: Pt) => ({ x: size.width / 2 + (p.x - cam.position.x) * zoom, y: size.height / 2 - (p.y - cam.position.y) * zoom }),
    linePx: fs * lineEms * zoom,
    font,
    measure: (t: string) => measured(font, t),
  };

  // (written past the canvas's edge, or begun there by a key: the view eased along - and back, let go)
  const toWrite = useRoomToWrite(ed, !left, edit.begun != null);

  /** Kept, or let go - once: drawn on as their caption now is, until its own are drawn. */
  const finish = (keep: boolean) => {
    if (done.current) return;
    done.current = true;
    const s = store.getState();
    // (the word last typed ended as they are kept)
    if (keep) ed.kept();
    // (a table let go: what was typed in the cell the caret is in is, and the cells before it are kept)
    const { text: typed, styles } = !keep && ed instanceof TableEditor ? ed.letGo() : ed;
    // (without the spaces hung at its lines' ends - nothing drawn moves - nor blank lines around it; the letters' marks with what is kept)
    // (a table's rows: those it had as it was opened stay, letters in them or none)
    const words = grid ? keptTable(typed, styles, cellsOf(caption!.text).length) : keptWords(typed, styles, align);
    const text = words.text;
    // (every letter set in one typeface of their own: the words' own instead, as one chosen for them all is - none, the drawing's)
    const one = oneFace(text, words.styles);
    const face = one ? faceFor(one.font, drawing) : undefined;
    const asTyped = marksOf(one ? one.styles : words.styles);
    // (new words under a structure that say its number, set by hand in no way: bold, as *Number compounds* sets one - utils/numberLook)
    const kept = edit.of && !asTyped.length && saysNumber(text) ? numberMarks(text) : asTyped;
    const keptSet = one ? wordsLabelSet({ font: face ?? undefined }, set) : ownSet;
    // (the caption they are now - none, new ones let go or any written away)
    let still: number | null = edit.id;
    if (keep || grid) {
      const half = (t: string) => {
        if (grid) {
          const l = tableLaid(tableOf(t, kept), fs, keptSet);
          return { w: l.w / 2, h: l.h / 2 };
        }
        const r = captionSet(t, 0, 0, fs, keptSet, caption?.width, caption?.align, kept, lineEms);
        return { w: r.halfW, h: r.halfH };
      };
      const others = s.captions
        .filter((o) => o.id !== edit.id)
        .map((o) => {
          const r = wordsSet(o, opts, set);
          return { ...o, halfW: r.halfW, halfH: r.halfH };
        });
      const sameMarks = JSON.stringify(kept) === JSON.stringify(caption?.marks ?? []);
      if (edit.id == null) {
        if (text.trim()) {
          // (text that belongs to a structure is over no arrow: where it was opened)
          const placed = edit.beyond
            ? { ...wordsBeyond(edit.beyond, half(text), edit.beyond.clear), arrow: undefined }
            : captionPlace(edit.at, half(text), edit.of ? [] : s.arrows, opts.fontPx, others, seenArrow(s, opts));
          const { x, y } = placed.arrow == null && !edit.beyond ? inFrame(half(text)) : placed;
          // (typed at a new arrow, its words; typed where an arrow with none sets its words, that arrow's: `branchTyped`)
          const branch = edit.of || placed.arrow != null ? null : branchTyped(s.cycles, s.captions, edit.branch, placed, half(text));
          still = s.addCaption(text, x, y, placed.arrow, undefined, undefined, undefined, { size: own, marks: kept, ...(face ? { font: face } : {}), ...(edit.of ? { of: edit.of } : branch ? { branch } : {}) });
        }
      } else if (!keep && edit.put && !text.trim() && s.letGoTable(edit.id)) {
        // (a table just put down, let go with no letter in it: as if it had never been)
        still = null;
      } else if (!text.trim() && !(grid && !caption?.text.trim())) {
        // (all their letters taken away - not a table that had none as it was opened, which stays as it was put down)
        s.removeCaption(edit.id);
        still = null;
      } else if (caption && (text !== caption.text || !sameMarks || own !== caption.size || (face !== undefined && face !== (caption.font ?? null)))) {
        // (over an arrow: kept clear of it as it grows or shrinks; a box, its top where it was)
        const arrow = caption.arrow != null ? s.arrows.find((a) => a.id === caption.arrow) : undefined;
        const placed = arrow ? captionPlace({ x: caption.x, y: caption.y }, half(text), [arrow], opts.fontPx, others, seenArrow(s, opts)) : null;
        const into = inFrame(half(text));
        const y = corner ? { x: corner.x + half(text).w, y: corner.y - half(text).h } : tied ? writtenPlace(tied, half(text)) : byArrow ? byArrow(half(text)) : top != null ? { y: top - half(text).h } : into === opened ? {} : into;
        s.updateCaption(edit.id, { text, marks: kept, size: own ?? null, ...(face !== undefined ? { font: face } : {}), ...(placed ? { x: placed.x, y: placed.y, arrow: placed.arrow ?? null } : y) });
      }
    }
    if (!keep && (!grid || text === caption?.text)) toWrite.back();
    s.leaveCaptionEdit(n, still);
  };
  const finishing = useRef(finish);
  finishing.current = finish;
  /** The workspace saved with the keys in them (./pageField `saved`): kept as leaving them keeps them, and written on as they were - nothing of them, not even a space at their end, taken from under the caret. */
  const saved = () => {
    // (new ones, none typed yet: nothing to keep)
    if (edit.id == null && !ed.text.trim()) return;
    const on = ed.again();
    finish(true);
    const s = store.getState();
    const c = s.captionEdit ? undefined : s.captions.find((o) => o.id === s.captionLeft?.id && s.captionLeft.n === n);
    // (new ones under a structure still new ones: their number set as one as they are left - utils/numberLook)
    if (c && on instanceof TableEditor) on.keptAs(c.text, c.marks);
    if (c) s.setCaptionEdit({ id: c.id, at: { x: c.x, y: c.y }, words: on, ...(edit.of ? { of: edit.of } : {}) });
  };
  const saving = useRef(saved);
  saving.current = saved;
  // a size larger or smaller, through the steps a size goes up and down by - from the labels' where it has none of its own
  const resize = (dir: 1 | -1) => {
    const label = opts.pointPx ? opts.fontPx / opts.pointPx : 10;
    const now = own ?? label;
    const to = dir > 0 ? WORDS_STEPS.find((p) => p > now + 1e-6) : [...WORDS_STEPS].reverse().find((p) => p < now - 1e-6);
    if (to == null) return;
    setOwn(Math.abs(to - label) < 1e-6 ? undefined : to);
    invalidate();
  };
  /** A key the words take besides an editor's: how their letters are set, their size, and their list. */
  const keyed = useRef<(e: KeyboardEvent) => boolean>(() => false);
  const appsKeys = useHost() === windowHost;
  keyed.current = (e: KeyboardEvent): boolean => {
    const mod = IS_MAC ? e.metaKey : e.ctrlKey;
    const k = e.key;
    // (+ and =, wherever a keyboard has them: lib/doc/shortcuts plusOrEquals)
    const plus = plusOrEquals(e) === "+";
    const equals = plusOrEquals(e) === "=";
    if (mod && !e.altKey && k.toLowerCase() === "b") ed.toggle("bold");
    else if (mod && !e.altKey && k.toLowerCase() === "i") ed.toggle("italic");
    else if (mod && !e.altKey && plus) ed.toggle("sup");
    else if (mod && !e.altKey && equals) ed.toggle("sub");
    else if (mod && e.shiftKey && (k === ">" || k === ".")) resize(1);
    else if (mod && e.shiftKey && (k === "<" || k === ",")) resize(-1);
    // (in a table, Enter goes to the cell below - in its last row it keeps the table, as it keeps words)
    else if (ed instanceof TableEditor && enterKey(e) && !e.shiftKey && !mod && !e.altKey) return ed.down();
    // (Tab: a table's cells one after another, a list's items in or out a level - and elsewhere nothing, the keys kept by the words rather than gone to the window, which would keep them.
    //  In a page that is not Meno's Tab leaves for what is after, as from any field of it: the words are kept)
    else if (k === "Tab" && appsKeys && !mod && !e.altKey) ed.indent(e.shiftKey ? -1 : 1);
    else if (k === "Enter" && e.shiftKey && !mod && !e.altKey) ed.newLine();
    else return false;
    return true;
  };
  /** Where on the page a point of the screen is; and whether a point of the page is among the words, theirs to take. */
  // (over an arrow and under it: among either part, the arrow's line between them the arrow's)
  const pressed = lying ? pressedIn(lying, { halfW, halfH }, margin) : [{ x0: -halfW - margin, y0: -halfH - margin, x1: halfW + margin, y1: halfH + margin }];
  const isAmong = (q: Pt) => pressed.some((b) => q.x >= at.x + b.x0 && q.x <= at.x + b.x1 && q.y >= at.y + b.y0 && q.y <= at.y + b.y1);
  const among = useRef(isAmong);
  among.current = isAmong;
  const world = useRef((cx: number, cy: number): Pt => {
    const r = gl.domElement.getBoundingClientRect();
    const p = pageAt(((cx - r.left) / r.width) * 2 - 1, -(((cy - r.top) / r.height) * 2 - 1), camera);
    return { x: p.x, y: p.y };
  });
  /** The drag that opened them, selecting on: stopped as they go. */
  const dragging = useRef<(() => void) | null>(null);

  // the field: made as the words are written, given the keys, laid at the caret - gone with them
  useLayoutEffect(() => {
    if (left) return;
    const { field: f, dispose } = pageField(gl.domElement, ed, { label: "Text", lines: true, keep: () => finishing.current(true), letGo: () => finishing.current(false), saved: () => saving.current(), key: (e) => keyed.current(e) });
    field.current = f;
    // (opened by a press among the words: the caret there - or, the press dragged on, what it selects)
    const press = edit.press;
    if (press) {
      const from = ed.pressAt(press.at, 1, false);
      if (press.drag) {
        const onMove = (m: PointerEvent) => ed.dragTo(world.current(m.clientX, m.clientY), from, 1);
        const onUp = () => {
          window.removeEventListener("pointermove", onMove, true);
          window.removeEventListener("pointerup", onUp, true);
          field.current?.sync();
        };
        window.addEventListener("pointermove", onMove, true);
        window.addEventListener("pointerup", onUp, true);
        dragging.current = () => {
          window.removeEventListener("pointermove", onMove, true);
          window.removeEventListener("pointerup", onUp, true);
        };
      }
    }
    f.sync();
    return () => {
      dragging.current?.();
      dragging.current = null;
      dispose();
      field.current = null;
    };
    // (the press that opened them, once - as they open)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ed, gl, left]);

  // kept or let go: drawn no longer than a moment, whether or not their caption's own come
  useEffect(() => {
    if (!left) return;
    const t = window.setTimeout(() => {
      const s = store.getState();
      if (s.captionLeft?.n === n) s.captionShown(s.captionLeft.id);
    }, LEFT_MS);
    return () => window.clearTimeout(t);
  }, [left, n, store]);

  // (the typeface of what is selected - or of all of them - in their menu: set in another once its letters are read, not drawn first in some other)
  const typeface = useRef<TextTypeface | null>(null);
  typeface.current = {
    now: () => ed.menuFace(),
    suggested: [drawing, ed.face, ...LABEL_TYPEFACES],
    set: (family) => void typefaceRead(family).then(() => ed.setFace(family)),
  };

  // drawn again as the words change and the view moves; a press among them theirs
  const caretRef = useWriting(ed, field, () => setTick((t) => t + 1));
  // (on a column's edge, a press takes hold of that: the caret stays where it is)
  const onEdge = useRef(false);
  const parts = usePartFrames();
  const edgeUnder = useCallback(
    (on: boolean) => {
      onEdge.current = on;
      const el = gl.domElement;
      if (on) setCursor(el, "sideways");
      else if (el.dataset.cursor === "sideways") setCursor(el, null);
    },
    [gl],
  );
  usePressAmong({ ed, field, among, world, seed: edit.press, off: left, onOther: onEdge, letters: true, typeface, number: () => numberRow(store.getState(), ed) });

  // (a compound's number with the caret in it lights its compound: components/CompoundsLit2D)
  const numbers = ed.numbersAtCaret().join();
  useEffect(() => {
    store.getState().setWrittenNumbers(numbers ? numbers.split(",").map(Number) : []);
  }, [store, numbers]);
  useEffect(() => () => store.getState().setWrittenNumbers([]), [store]);

  // the caret, what is selected and what the IME has so far, as the words drawn have them
  const d = drawnNow.current;
  const out = d && !left ? writingMarks(d, { fs, lineH: fs * CAPTION_LINE, ink: opts.labelColor ?? "#000000", caretRef }) : [];
  const lit = d ?? now;
  // (lit round as they open, and no longer as they are kept or let go: told of, to go on out once they are gone from here)
  const [light] = useState(() => from ?? (edit.words ? whole() : unlit()));
  const glow: Glow = { light, room: lit.room, margin, corner: grid ? 0 : CORNER };
  useLayoutEffect(() => void glows.set(n, glow));
  return (
    <group>
      {!lent && <WordsLight of={glow} on={!left} />}
      {/* (the type, made as it is first needed, waited for by what draws it: not by the field, which would be taken away meanwhile, and the keys with it) */}
      {/* (about the middle of the set that is drawn: one given is drawn a frame or two later - WholeTexts2D -, and that one's middle may be another) */}
      <group position={corner ? [corner.x, corner.y, 0] : [lit.mid.x, lit.mid.y, 0]}>
        {table && <TableRules2D rules={table.rules} />}
        <WholeTexts2D texts={items} onDrawn={onDrawn} family={caption?.font} />
      </group>
      {grid && caption && !left && (
        <PartFramesProvider value={parts}>
          <group position={[at.x, at.y, 0]}>
            <TableEdges2D c={{ ...caption, ...tableOf(shownText, shownMarks) }} fs={fs} halfW={laid.halfW} halfH={laid.halfH} margin={margin} active toWorld={world.current} onResizing={NOTHING} onPointer={edgeUnder} typed />
          </group>
        </PartFramesProvider>
      )}
      {out}
    </group>
  );
}
