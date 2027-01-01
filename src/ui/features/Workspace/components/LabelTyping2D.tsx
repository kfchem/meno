/**
 * An atom's label written in place (docs/EDITOR-2D.md, *Labels typed in
 * place*), drawn by Meno as words on the page are (CaptionTyping2D): set as
 * a label is set, in the drawing's typeface at its size, its first letter on
 * the atom - a two-letter symbol's middle - with the caret, what is
 * selected and what the IME composes drawn over it, and nothing under it:
 * the drawing draws no label for the atom meanwhile, its bonds making room
 * for what is written as they would for the label (DrawnLayout). Typed
 * through the field words on the page are typed through (pageField), laid
 * at the caret, so that the IME's candidates show there.
 *
 * Begun by typing a letter over an atom - the letter growing out of the
 * atom as its bonds draw back - or from the atom's menu, *Edit label*, with
 * what it says. Enter keeps it, and so does the pointer leaving the atom
 * and its letters or a press elsewhere; Escape lets it go, the letters
 * drawing back into the atom as the label it had comes back - and so does
 * the undo that takes back the letter it was begun by. Typed past the
 * canvas's edge, the view eases along with its caret (`useRoomToWrite`). A click in it
 * puts the caret, two select a word, a drag selects on. Kept, it is drawn
 * as written until the drawing's own label is drawn in its place
 * (`labelLeft`), then goes in a moment, the label under it coming through.
 */
import * as THREE from "three";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { CAPTION_LINE, type CaptionPlaces } from "../../../../lib/chem/captions";
import { fontStack, labelSetOf, sameTexts, type TextItem } from "../../../../lib/chem/layout2d";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { easeInOut, easeOut, frameClock } from "../../../theme/motion";
import type { TypingField } from "../../TextEditor/typingField";
import { useEditor, useEditorStore } from "../store";
import { keptLabel, liveLabel } from "../../../../lib/chem/smartLabel";
import { useAppSettings } from "../../../../lib/settings/appSettings";
import { labelBegunOnSelection, labelKey, labelReading, mayWrite } from "../utils/labelTyping";
import { isBoldChord } from "../../../../lib/doc/shortcuts";
import { boldTyped } from "../utils/boldKey";
import { LabelWords } from "../utils/labelWords";
import { pageAt } from "../utils/page";
import { begunOver } from "../utils/wordsTyped";
import { pageFree } from "../hooks/useSpaceTwice";
import { useDrawnLayout, useDrawnZoom } from "./drawnLayoutContext";
import { WholeTexts2D } from "./Labels2D";
import { keyAfterKept, pageField, typedIntoField } from "./pageField";
import { leaveWatch, pastLabel } from "../utils/labelLeave";
import { lettersOver, WRITE_MS, writtenLetters } from "../utils/writtenLetters";
import PageHtml from "./PageHtml";
import { measured, usePressAmong, useRoomToWrite, useWriting, writingMarks, type WritingDrawn } from "./writing";
import { useHost } from "../../../../lib/page/host";

type Pt = { x: number; y: number };

/** How far round the letters a click among them is theirs, in ems. */
const PAD = 0.18;
/** Over the drawing's labels (Labels2D, 30). */
const TEXT_ORDER = 35;
/** How long it is drawn at most, kept, waiting for the drawing's own label; and how long it takes to go, kept. */
const LEFT_MS = 500;
const GO_MS = 160;
/** How large its first letter is as it begins to grow out of the atom - and as it draws back into it, let go. */
const GROWN_FROM = 0.4;

/**
 * A label being written (`typing`), kept and waiting for the drawing's own
 * (`left`), or going (`gone`, since when, and how it ended); `grow`, begun
 * by a letter typed over the atom.
 */
type Session = { n: number; atomId: number; phase: "typing" | "left" | "gone"; grow: boolean; since?: number; how?: "kept" | "same" | "cancelled" };

/** Where the pointer was last in the window: where a label begun by a key finds it. */
const pointer: { x: number | null; y: number | null } = { x: null, y: null };
if (typeof window !== "undefined") {
  window.addEventListener(
    "pointermove",
    (e) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
    },
    true,
  );
}

export default function LabelTyping2D() {
  const host = useHost();
  const store = useEditorStore();
  const edit = useEditor((s) => s.labelEdit);
  const left = useEditor((s) => s.labelLeft);
  const hoveredAtom = useEditor((s) => s.hovered.atomId);
  const [, setTick] = useState(0);
  const { camera, gl } = useThree();

  // a letter typed begins a label with it: on the atom under the pointer when it is not among those selected, and on a whole
  // structure's atom alone; on several atoms picked together, the pointer on one of them or on the page - the caret on the one
  // nearest the pointer; on nobody with whole structures selected and the pointer on no atom (docs/EDITOR-2D.md, *Labels typed in
  // place*: utils/labelTyping `labelBegunOnSelection`) - and, with a reaction arrow chosen alone, a letter, a digit or a sign words over it; "(" is as a letter
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (edit.active) return;
      if (!mayWrite(e)) return;
      // (typing into a box elsewhere - a setting beside the canvas - is not typing a label)
      if (typedIntoField(e.target)) return;
      const s = store.getState();
      if (!s.sel.atoms.size && !s.sel.bonds.size && hoveredAtom == null && !s.selArrows.size) return;
      // (the pointer where it is on the page: which of the selected atoms takes the caret - utils/labelTyping `labelBegunOn`)
      const r = gl.domElement.getBoundingClientRect();
      const q = pointer.x != null && pointer.y != null ? pageAt(((pointer.x - r.left) / r.width) * 2 - 1, -(((pointer.y - r.top) / r.height) * 2 - 1), camera) : null;
      const at = q ? { x: q.x, y: q.y } : null;
      const ch = labelKey(e);
      const on = ch ? labelBegunOnSelection(s, hoveredAtom, at) : null;
      if (ch && on) {
        s.beginLabelEdit(on.id, ch, on.atoms ? { atoms: on.atoms } : undefined);
        e.preventDefault();
        return;
      }
      // (no atom's: with a reaction arrow chosen alone, words over it, written on in their own field - utils/wordsTyped `begunOver`)
      const words = pageFree(s) ? begunOver(s, e, at) : null;
      if (!words) return;
      s.setCaptionEdit(words);
      e.preventDefault();
    };
    host.addEventListener("keydown", onKeyDown);
    return () => host.removeEventListener("keydown", onKeyDown);
  }, [hoveredAtom, edit.active, store, camera, gl, host]);

  // a label kept by Enter: an Enter straight after draws it out (docs/EDITOR-2D.md, *Labels typed in place*) - any other key, or a press,
  // first, and it is left as it is
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = store.getState();
      // (an Enter as an input method on Windows gives it - "Process" - an Enter all the same: pageField `keyAfterKept`)
      const enter = keyAfterKept(e);
      if (!s.labelKept || enter == null) return;
      if (s.keyAfterLabel(enter) && enter) e.preventDefault();
    };
    const onPress = () => store.getState().forgetLabelKept();
    host.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onPress, true);
    return () => {
      host.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onPress, true);
    };
  }, [store, host]);

  // those written, each kept on - the same, written, kept and going - until gone
  const sessions = useRef(new Map<number, Session>());
  const ended = useEditor((s) => s.labelEnd);
  const live = new Map<number, Session>();
  const now = performance.now();
  const known = (n: number) => sessions.current.get(n);
  if (left) live.set(left.n, { n: left.n, atomId: left.atomId, phase: "left", grow: known(left.n)?.grow ?? false });
  if (edit.active && edit.n != null && edit.atomId != null) live.set(edit.n, { n: edit.n, atomId: edit.atomId, phase: "typing", grow: !!edit.grow });
  for (const [n, s] of sessions.current) {
    if (live.has(n) || s.phase === "gone") continue;
    // (kept and drawn: gone as the drawing's own label is there; else as the edit ended)
    const how = s.phase === "left" ? "kept" : ended?.n === n ? ended.how : "cancelled";
    sessions.current.set(n, { ...s, phase: "gone", since: now, how });
  }
  for (const [n, s] of live) sessions.current.set(n, s);
  for (const [n, s] of sessions.current) if (s.phase === "gone" && now - (s.since ?? now) > GO_MS + 40) sessions.current.delete(n);
  const going = [...sessions.current.values()].some((s) => s.phase === "gone");
  useEffect(() => {
    if (!going) return;
    const t = window.setTimeout(() => setTick((k) => k + 1), GO_MS + 60);
    return () => window.clearTimeout(t);
  });
  // (kept: drawn no longer than a moment, whether or not the drawing's own label comes)
  useEffect(() => {
    if (!left) return;
    const t = window.setTimeout(() => {
      if (store.getState().labelLeft?.n === left.n) store.getState().labelShown();
    }, LEFT_MS);
    return () => window.clearTimeout(t);
  }, [left, store]);

  return (
    <>
      {[...sessions.current.values()].map((s) => (
        <Typing key={s.n} session={s} />
      ))}
    </>
  );
}

/** One label written in place. */
function Typing({ session }: { session: Session }) {
  const { n, atomId, phase } = session;
  const sessionNow = useRef(session);
  sessionNow.current = session;
  const store = useEditorStore();
  const { opts, atoms } = useDrawnLayout();
  const { camera, gl, size, invalidate } = useThree();
  const [, setTick] = useState(0);
  const [ed] = useState(() => {
    const e = new LabelWords(store.getState().labelEdit.value, session.grow);
    // (as it is typed: its letters' case as they are meant - nh2 NH2 - or, so set, as typed)
    e.reading = (t) => (useAppSettings.getState().labels.smart ? liveLabel(t, labelReading) : t);
    e.read();
    // (from the atom's menu on a carbon drawn as a corner, or by a click again on the atom selected alone: what it says, selected,
    //  to be typed over - nothing, a caret, on a corner opened by the click: uiSlice `beginLabelEdit`'s `quiet`)
    if (store.getState().labelEdit.selectAll) e.sel = { anchor: 0, head: e.text.length };
    return e;
  });
  const field = useRef<TypingField | null>(null);
  const done = useRef(false);
  const typing = phase === "typing";
  // (begun on the selection's atoms: the others it is written on, its letters shown on each as on this one)
  const [others] = useState(() => (store.getState().labelEdit.atoms ?? []).filter((x) => x !== atomId));

  // where its atom is - or was, gone from under it
  const index = atoms.findIndex((a) => a.id === atomId);
  const was = useRef<Pt>({ x: 0, y: 0 });
  if (index >= 0) was.current = { x: atoms[index].x, y: atoms[index].y };
  const at = was.current;
  const fs = opts.fontPx;
  const set = useMemo(() => labelSetOf(opts), [opts]);
  const cam = camera as THREE.OrthographicCamera;
  // (the view's zoom as the drawing takes it up: drawn again as it changes - drawnLayoutContext `useDrawnZoom`)
  const zoom = useDrawnZoom();

  // the label as it is drawn: what the IME has so far in place of what it replaces
  const c = typing ? ed.composing : null;
  const text = ed.text;
  const shownText = c ? text.slice(0, c.from) + c.text + text.slice(c.to) : text;
  // (its first letter on the atom - a two-letter symbol's middle - as the drawing sets a label: utils/writtenLetters, as its bonds make room for it)
  const { laid, dx, places: shownPlaces } = writtenLetters(shownText, fs, set, atoms[index]);
  const items = lettersOver(atoms[index], laid.items, opts);
  const mid = { x: at.x + dx, y: at.y };
  const onAtom = (p: CaptionPlaces): CaptionPlaces => ({ at: p.at.map((q) => ({ ...q, x: at.x + q.x })), lines: p.lines.map((l) => ({ y: at.y + l.y, x0: at.x + l.x0, x1: at.x + l.x1 })) });
  const shown = onAtom(shownPlaces);
  const places = c ? onAtom(writtenLetters(text, fs, set, atoms[index]).places) : shown;
  // where a click is among its letters
  const room = (() => {
    const pad = PAD * fs;
    const x0 = mid.x - Math.max(laid.halfW, fs * 0.3);
    const x1 = mid.x + Math.max(laid.halfW, fs * 0.3);
    const y0 = mid.y - Math.max(laid.halfH, fs * 0.5);
    const y1 = mid.y + Math.max(laid.halfH, fs * 0.5);
    return { x0: x0 - pad, x1: x1 + pad, y0: y0 - pad, y1: y1 + pad };
  })();

  // what is drawn: the caret and what is selected as the letters drawn have them - those last given, until they are drawn
  const latest = useRef<WritingDrawn | null>(null);
  const drawnNow = useRef<WritingDrawn | null>(null);
  const nowDrawn: WritingDrawn = { items, places, shown, sel: ed.sel, c, halfW: laid.halfW, halfH: laid.halfH, mid };
  latest.current = nowDrawn;
  if (drawnNow.current && sameTexts(drawnNow.current.items, nowDrawn.items)) drawnNow.current = nowDrawn;
  // (whether its letters have been drawn: what grows out of the atom grows from then, not while they are being set)
  const shown0 = useRef(false);
  const onDrawn = (items: readonly TextItem[]) => {
    shown0.current = true;
    const l = latest.current;
    if (l && sameTexts(items, l.items)) drawnNow.current = l;
    setTick((t) => t + 1);
  };
  const font = `${fs * zoom}px ${fontStack(opts.fontFamily ?? "Arial")}`;
  ed.layout = {
    places,
    shown,
    toScreen: (p: Pt) => ({ x: size.width / 2 + (p.x - cam.position.x) * zoom, y: size.height / 2 - (p.y - cam.position.y) * zoom }),
    linePx: fs * CAPTION_LINE * zoom,
    font,
    measure: (t: string) => measured(font, t),
  };

  // (typed past the canvas's edge: the view eased along - and back, let go)
  const toWrite = useRoomToWrite(ed, typing, session.grow);

  /** Kept, or let go - once, while it is still this edit's to keep. */
  const finish = (keep: boolean, byEnter = false) => {
    if (done.current) return;
    done.current = true;
    const s = store.getState();
    if (!s.labelEdit.active || s.labelEdit.n !== n) return;
    if (keep) {
      // (as it is kept: without the spaces hung at its ends - nothing drawn moves - and as it reads from its bond - aco OAc - its italic prefixes hyphenated - tbu t-Bu)
      const typed = ed.typed.trim();
      s.setLabelEditValue(useAppSettings.getState().labels.smart ? keptLabel(typed, labelReading) : typed);
      s.commitLabelEdit(typed, byEnter);
    } else {
      toWrite.back();
      s.cancelLabelEdit();
    }
  };
  const finishing = useRef(finish);
  finishing.current = finish;
  ed.onAllUndone = () => finishing.current(false);
  // (as it is typed: the edit's own, for what reads it meanwhile)
  useEffect(() => {
    const s = store.getState();
    if (typing && !ed.composing && s.labelEdit.active && s.labelEdit.n === n && s.labelEdit.value !== ed.text) s.setLabelEditValue(ed.text);
  });
  // its atom gone: let go
  useEffect(() => {
    if (typing && index < 0) finishing.current(false);
  }, [typing, index]);

  const among = useRef((q: Pt) => q.x >= room.x0 && q.x <= room.x1 && q.y >= room.y0 && q.y <= room.y1);
  among.current = (q: Pt) => q.x >= room.x0 && q.x <= room.x1 && q.y >= room.y0 && q.y <= room.y1;
  const world = useRef((cx: number, cy: number): Pt => {
    const r = gl.domElement.getBoundingClientRect();
    const p = pageAt(((cx - r.left) / r.width) * 2 - 1, -(((cy - r.top) / r.height) * 2 - 1), camera);
    return { x: p.x, y: p.y };
  });

  // the field: made as it is written, given the keys, laid at the caret - gone once it is kept or let go
  useLayoutEffect(() => {
    if (!typing) return;
    const { field: f, dispose } = pageField(gl.domElement, ed, { label: "Label", lines: false, keep: (byEnter) => finishing.current(true, byEnter), letGo: () => finishing.current(false), key: (e) => isBoldChord(e) && boldTyped(store) });
    field.current = f;
    f.sync();
    return () => {
      dispose();
      field.current = null;
    };
  }, [ed, gl, store, typing]);
  const caretRef = useWriting(ed, field, () => setTick((t) => t + 1));
  usePressAmong({ ed, field, among, world, off: !typing });

  // the pointer leaving it keeps it: the pointer where it is on the screen, against the label where it is drawn now - each frame, so that the view
  // moving under it is taken in (utils/labelLeave)
  const area = useRef({ at, room });
  area.current = { at, room };
  const watching = useRef<{ frame: () => void } | null>(null);
  useEffect(() => {
    // (begun on several atoms: the pointer moving does nothing to it - Enter keeps it, Escape lets it go, a press elsewhere keeps it)
    if (!typing || others.length) return;
    const L = NOMINAL_BOND_LENGTH;
    // (the view eased along for what is typed: the pointer is still at the label where it was at it before - the hand has not moved)
    const past = (c: { x: number; y: number }) => {
      const q = world.current(c.x, c.y);
      const slid = toWrite.slid();
      const from = (p: Pt) => pastLabel(p, area.current.at, area.current.room, L);
      return slid ? Math.min(from(q), from({ x: q.x - slid.x, y: q.y - slid.y })) : from(q);
    };
    let cur = pointer.x != null && pointer.y != null ? { x: pointer.x, y: pointer.y } : null;
    // (from a key over the atom, there already; from its menu, once it comes to it)
    const watch = leaveWatch({ keep: () => finishing.current(true), L, armed: !!cur && past(cur) === 0 });
    const onMove = (e: PointerEvent) => {
      // (how far past it the pointer was, where the label is drawn now - and is: further, it moved away)
      const before = cur ? past(cur) : null;
      cur = { x: e.clientX, y: e.clientY };
      const now = past(cur);
      watch.point(now, e.buttons !== 0, before == null || now > before);
    };
    const onOut = (e: PointerEvent) => watch.out(e.buttons !== 0);
    // (the view moved under a still pointer: the label brought to it is at it - carried off from it, not left)
    watching.current = { frame: () => cur && watch.point(past(cur), false, false) };
    const canvas = gl.domElement;
    window.addEventListener("pointermove", onMove, true);
    canvas.addEventListener("pointerleave", onOut);
    return () => {
      watching.current = null;
      watch.stop();
      window.removeEventListener("pointermove", onMove, true);
      canvas.removeEventListener("pointerleave", onOut);
    };
  }, [typing, gl, others.length, toWrite]);
  useFrame(() => watching.current?.frame());

  // seen as it begins - begun by a letter, growing out of the atom - until it goes: kept, in a moment; let go, drawing back into the atom
  const group = useRef<THREE.Group>(null);
  const scaled = useRef<THREE.Group>(null);
  const opacity = useRef(0);
  // (gone from the page: the frame drawn again without it - the canvas draws only as asked)
  useEffect(() => () => invalidate(), [invalidate]);
  // (each way counted by the frames drawn, each at most a 60th of a second: a busy canvas skips none of it - theme/motion `frameClock`)
  const [coming] = useState(() => frameClock());
  const [going] = useState(() => frameClock());
  const waited = useRef(0);
  useFrame((_, dt) => {
    const s = sessionNow.current;
    // (nothing drawn a while on - nothing to draw: on from then)
    if (!shown0.current && (waited.current += dt * 1000) > 300) shown0.current = true;
    if (shown0.current) coming.tick(dt);
    const grown = easeInOut(coming.now() / WRITE_MS);
    let seen = grown;
    let size = s.grow ? GROWN_FROM + (1 - GROWN_FROM) * grown : 1;
    let moving = grown < 1;
    if (s.phase === "gone") {
      going.tick(dt);
      const ms = s.how === "kept" ? GO_MS : WRITE_MS;
      const gone = s.how === "kept" ? easeOut(going.now() / ms) : easeInOut(going.now() / ms);
      seen = Math.min(seen, 1 - gone);
      if (s.how === "cancelled" && s.grow) size = Math.min(size, GROWN_FROM + (1 - GROWN_FROM) * (1 - gone));
      moving = gone < 1;
    }
    scaled.current?.scale.setScalar(size);
    opacity.current = seen;
    group.current?.traverse((o) => {
      if ("fillOpacity" in o) (o as unknown as { fillOpacity: number }).fillOpacity = seen;
    });
    if (moving) invalidate();
  });

  const d = drawnNow.current;
  const marks: ReactNode[] = d && typing ? writingMarks(d, { fs, lineH: fs * CAPTION_LINE, ink: opts.labelColor ?? "#000000", caretRef, z: 0.07, text: TEXT_ORDER }) : [];
  // (about the atom: what grows out of it, and draws back into it)
  // (the other atoms it is written on: the same letters on each, as they are typed - where they are now)
  const echoes = others.map((id) => atoms.find((a) => a.id === id)).filter((a): a is NonNullable<typeof a> => !!a);
  return (
    <>
      <group ref={group} position={[at.x, at.y, 0]}>
        <group ref={scaled}>
          <group position={[-at.x, -at.y, 0]}>
            {/* (where the letters drawn lie, not where the ones being set will: the first letter on the atom moves with what is typed, and the letters a frame behind must not move with it) */}
            <group position={[(d?.mid ?? mid).x, (d?.mid ?? mid).y, 0.07]}>
              <WholeTexts2D texts={items} onDrawn={onDrawn} renderOrder={TEXT_ORDER} opacity={opacity} />
            </group>
            {marks}
          </group>
        </group>
      </group>
      {echoes.map((a) => (
        <group key={a.id} position={[a.x + dx, a.y, 0.07]}>
          <WholeTexts2D texts={lettersOver(a, laid.items, opts)} renderOrder={TEXT_ORDER} opacity={opacity} />
        </group>
      ))}
      {/* (how many it is written on, by the caret: those out of view counted too - nothing changed unseen) */}
      {typing && echoes.length > 0 && (
        <PageHtml position={[mid.x, mid.y - Math.max(laid.halfH, fs * 0.5) - fs * 0.35, 0]} center zIndexRange={[20, 10]} style={{ pointerEvents: "none" }}>
          <div className="meno-fade-in whitespace-nowrap rounded-md border border-gh-line bg-white px-1.5 py-0.5 text-[11px] text-gh-gray shadow-sm" style={{ transform: "translateY(50%)" }}>
            {others.length + 1} atoms
          </div>
        </PageHtml>
      )}
    </>
  );
}
