import { strengthOf } from "../utils/appear";
import { Text } from "@react-three/drei";
import * as THREE from "three";
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactElement } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { DURATION, frameStep } from "../../../theme/motion";
import { usePresence } from "../../../theme/presence";
import { inTypeface, labelSetOf, placeLabel, sameTexts, type TextItem } from "../../../../lib/chem/layout2d";
import { needsFallback, useCutUrls, useLabelFontUrl, useRunFontUrls } from "../../../fonts/typefaces";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { useDrawnLayout, useDrawnZoom } from "./drawnLayoutContext";
import { usePageSeen } from "./pageSeen";
import OnEachLevel from "./OnEachLevel";
import { drawnInk } from "./drawnInk";
import { useEditor, useEditorStore } from "../store";
import { selectionMoving } from "../utils/dragSelection";
import { comingOpacity, fadeLetters, fadedOpacity, fadingOut, turnedRound, yielding } from "./labelFade";
import { cutsIn, cutsKnown, drawnLetters, lettersOf } from "./letterCuts";
import { useInkAway, type InkAway } from "./inkAway";
import { BOLD, ITALIC_SLANT, TextBatch, atSize, type BatchRun } from "./textBatch";
import { BLANK, keepsSymbol, lettersAdded, lettersApart, lettersGoing, signTyped, type Going } from "../utils/labelRuns";
import { atomOf, isLabel, partAtomOf, partOf, textNames } from "../utils/textNames";
import { noTextSets, setDrawn, textsGiven } from "./textSets";
import { Coming, type NotWholeYet } from "./wholeFrame";

// (a bold or an italic run is drawn in the typeface's own bold or italic: ./letterCuts. Where it has none, how
// far its upright letters lean - about a sans-serif italic's slant - and how much they are thickened, as
// Markdown's strong words are, components/MarkdownRows: ./textBatch)

/** A run at (x, y), its baseline, leaning to the right above it. */
function slanted(x: number, y: number): THREE.Matrix4 {
  return new THREE.Matrix4().set(1, ITALIC_SLANT, 0, x, 0, 1, 0, y, 0, 0, 1, 0, 0, 0, 0, 1);
}

/** No label on its way to being another. */
const NONE_GOING: Map<string, Going> = new Map();

/** Whether a label's symbol stands on its atom by its middle rather than by its first letter, where the two differ: a symbol of two letters, or of more. */
const byItsMiddle = (t: TextItem) => !!t.centreSymbol && (t.runs?.[t.anchorRun ?? 0]?.text ?? t.text).length > 1;

/** Whether one atom's label is set the same as it was: its letters in the same order, on the same side of it, in as many lines, what stands round its symbol where it stood. */
const setAlike = (a: TextItem, b: TextItem) =>
  a.text === b.text && a.anchorRun === b.anchorRun && a.stack === b.stack && byItsMiddle(a) === byItsMiddle(b) && a.twoElectrons?.sides.join() === b.twoElectrons?.sides.join();

/** Whether what is set beside an atom - a charge - has gone over to another side of it from one frame to the next, rather than round it with the turn. */
const leapt = (then: TextItem, a: { x: number; y: number } | undefined, now: TextItem, b: { x: number; y: number } | undefined) =>
  !!a && !!b && Math.hypot(now.x - b.x - (then.x - a.x), now.y - b.y - (then.y - a.y)) > LEAP;
const LEAP = 0.25 * NOMINAL_BOND_LENGTH;

/**
 * The drawing's atom labels, from the shared layout - which puts an atom
 * being dragged where it is being dragged to, so its label goes with it.
 * Each is drawn by what its atom is: a label added or taken away sets no
 * other label's letters again. A label just written is told when it is
 * drawn (LabelTyping2D), drawn over until then by what was written.
 */
function LevelLabels() {
  const { layout: whole2d, atoms, opts, growing, faded, leaving: going, held: holding, letters, way, over } = useDrawnLayout();
  // (what is written at a bracket letter by letter, at rest too: a count that becomes another is one letter gone and one come, each as any
  //  label that goes or comes - utils/labelRuns `lettersApart`. `whole`, the label each is of, as of a label on its way to being another)
  const whole = useRef(new WeakMap<TextItem, TextItem>());
  const apart = useMemo(() => lettersApart(whole2d.texts, setIn(opts, undefined), whole.current), [whole2d.texts, opts]);
  const layout = useMemo(() => ({ texts: apart?.texts ?? whole2d.texts }), [apart, whole2d.texts]);
  // (as faint as the bonds far out, read at each frame: components/drawnInk)
  const get = useThree((st) => st.get);
  const ink = useMemo(
    () => ({
      get current() {
        const st = get();
        return drawnInk(opts, (st.camera as THREE.OrthographicCamera).zoom || 1, st.viewport.dpr).ink;
      },
    }),
    [get, opts],
  );
  const store = useEditorStore();
  const waited = useEditor((s) => s.labelLeft != null);
  // (the label just written, on its atom or on several: drawn over by what was written until it is there, so that what was typed of it comes
  //  by no fade of its own. What nobody typed - the hydrogens Meno adds, a charge - comes as what comes to a label does)
  const written = useEditor((s) => s.labelLeft);
  const writtenOn = (id: number | undefined) => written != null && id != null && (written.atoms?.includes(id) ?? written.atomId === id);
  const pageKey = useEditor((s) => s.pageKey);
  // (a label written over and let go - or kept as it was - comes back as the writing goes: faded in, not there at once)
  const ended = useEditor((s) => s.labelEnd);
  // (a selection being turned, its labels set at each frame where they are then; or let go after a turn or a drag, each label
  // carried with it set again: one set otherwise - OH become HO - goes over as one fading out and the other in together, by a
  // key of its own for the one set now)
  const held = useEditor((s) => s.panHold.active);
  const generation = useRef(new Map<string, number>());
  const ghosts = useRef(new Map<string, { item: TextItem; atom: number; dx: number; dy: number }>());
  const names = useMemo(() => {
    const all = textNames(whole2d.texts, atoms);
    return apart ? apart.from.map((i, k) => all[i] + apart.more[k]) : all;
  }, [whole2d.texts, apart, atoms]);
  const settled = useRef<{ held: boolean; way?: object; texts: readonly TextItem[]; names: readonly string[]; atoms: readonly { id: number; x: number; y: number }[] }>({ held, texts: layout.texts, names, atoms, way });
  const resetNow = useMemo(() => {
    const was = settled.current;
    settled.current = { held, texts: layout.texts, names, atoms, way };
    // (many structures setting off for a drawing laid out already: the labels set there as they are at its end, from the first frame)
    const setsOff = way != null && way !== was.way;
    if (!setsOff && (!was.held || (held && !selectionMoving.active))) return [];
    const goesOver = (key: string, t: TextItem, a: { id: number; x: number; y: number } | undefined) => {
      const n = generation.current.get(key) ?? 0;
      if (a) ghosts.current.set(n ? `${key}~${n}` : key, { item: t, atom: a.id, dx: t.x - a.x, dy: t.y - a.y });
      generation.current.set(key, n + 1);
    };
    if (setsOff) {
      const then = new Map(was.texts.map((t, i) => [was.names[i], t]));
      return layout.texts.flatMap((t, i) => {
        const key = names[i];
        const old = then.get(key);
        if (!old || old === t || (setAlike(old, t) && !leapt(old, atomOf(old, was.atoms), t, atomOf(t, atoms)))) return [];
        goesOver(key, old, atomOf(old, was.atoms));
        return [key];
      });
    }
    if (held) {
      // (the same labels in the same order, but for how each is set; one not laid out again the same object)
      if (was.texts.length !== layout.texts.length) return [];
      return layout.texts.flatMap((t, i) => {
        const then = was.texts[i];
        if (then === t || (setAlike(then, t) && !leapt(then, atomOf(then, was.atoms), t, atomOf(t, atoms)))) return [];
        const key = names[i];
        if (key !== was.names[i]) return [];
        goesOver(key, then, atomOf(then, was.atoms));
        return [key];
      });
    }
    // (each label's letters and where they stand from its atom, then and now)
    const placed = (t: TextItem, on: readonly { x: number; y: number }[]) => {
      const a = atomOf(t, on);
      const { x, y, ...rest } = t;
      return a ? JSON.stringify(rest) + `@${Math.round((x - a.x) * 1e4)},${Math.round((y - a.y) * 1e4)}` : null;
    };
    const before = new Map(was.texts.map((t, i) => [was.names[i], placed(t, was.atoms)]));
    const changed = layout.texts.flatMap((t, i) => {
      const key = names[i];
      return before.has(key) && before.get(key) !== placed(t, atoms) ? [key] : [];
    });
    // (the one going stays by its atom as it fades, wherever its atom is drawn - still gliding to where the turn left it)
    const thenAt = new Map(was.texts.map((t, i) => [was.names[i], t]));
    for (const key of changed) {
      const t = thenAt.get(key)!;
      goesOver(key, t, atomOf(t, was.atoms));
    }
    return changed;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as the texts are, and the press
  }, [layout.texts, held]);
  const keyOf = (i: number) => {
    const base = names[i];
    const n = generation.current.get(base);
    return n ? `${base}~${n}` : base;
  };
  // (a label that becomes another as its structure goes over where it stands: its letters each by themselves for as long as that takes, what
  //  stays in place whole, what goes or comes faded - utils/labelRuns; then the label whole again, in one frame)
  const batched = useThree((st) => st.gl.capabilities.isWebGL2);
  //  (one just written so too, till all that Meno adds to it is there: `fades`, how far each letter coming or going has come)
  const becoming = useRef({ over: undefined as object | undefined, texts: layout.texts, names, atoms, labels: new Map<string, Going>(), added: new Map<string, { of: TextItem; going: Going }>() });
  const fades = useRef(new Map<string, number>());
  const labelsGoing = useMemo(() => {
    const was = becoming.current;
    let { labels } = was;
    if (!over || !batched) labels = NONE_GOING;
    else if (over !== was.over) {
      const then = new Map(was.texts.map((t, i) => [was.names[i], t]));
      const set = setIn(opts, undefined);
      labels = new Map();
      layout.texts.forEach((t, i) => {
        const old = then.get(names[i]);
        const at = old && atomOf(old, was.atoms);
        const before = was.labels.get(keyOf(i)) ?? was.added.get(keyOf(i))?.going;
        if (!old || !at || (old === t && !before) || !keepsSymbol(old, t) || (!before && setAlike(old, t))) return;
        labels.set(keyOf(i), lettersGoing(old, at, t, set, before));
      });
    }
    const before = new Set(was.names);
    const added = new Map([...was.added].filter(([base, { going }]) => !labels.has(base) && [...going.came].some((run) => fades.current.has(`${base}/${run}`))));
    if (batched && (written || added.size))
      names.forEach((name, i) => {
        const [key, of] = [keyOf(i), layout.texts[i]];
        // (another label by now: whole)
        if (added.has(key) && !setAlike(added.get(key)!.of, of)) added.delete(key);
        if (!written || !name.startsWith("atom-") || before.has(name) || !writtenOn(partOf(name))) return;
        const going = lettersAdded(of, written.text, setIn(opts, undefined));
        if (going) added.set(key, { of, going });
      });
    becoming.current = { over, texts: layout.texts, names, atoms, labels, added };
    // (one that goes over to another meanwhile, by that)
    return added.size ? new Map([...[...added].map(([key, { going }]) => [key, going] as const), ...labels]) : labels;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as a way begins, and as the texts are on it
  }, [layout.texts, over, batched]);
  // (what is no atom's label - a number, and1, a bracket's n - not there in the last set drawn, shown for the first time or put back by an
  //  undo, and the label of an atom that stood there bare - its mass number set, its element changed: faded in as its letters are there.
  //  As a page is first shown, and with a structure or an atom coming into view, as strong as that)
  const were = useRef<{ names: ReadonlySet<string>; atoms: readonly { id: number }[]; page: string } | null>(null);
  const firstShown = useMemo(
    () => {
      const was = were.current;
      if (!was || was.page !== pageKey) return [];
      // (a count written by hand, blank till then under what was written of it: there as it was written)
      const come = names.filter((n) => !was.names.has(n) && !was.names.has(n.split("/")[0] + BLANK) && !(growing?.has(partOf(n)!) || holding?.has(partOf(n)!)));
      if (!come.some(isLabel)) return come;
      const stood = new Set(was.atoms.map((a) => a.id));
      return come.filter((n) => !isLabel(n) || (stood.has(partOf(n)!) && (!writtenOn(partOf(n)) || (n.startsWith("mark-") && !signTyped(written!.text)))));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- growing, holding, the page and what was written: as they are when it comes
    [names],
  );
  useLayoutEffect(() => {
    were.current = { names: new Set(names), atoms, page: pageKey };
  });
  // (one made bold, or regular again: gone over to where it stands, but on a page or a tab first shown - components/textBatch `weigh`)
  const weighs = were.current?.page === pageKey;
  const came = useMemo(() => [...labelsGoing].flatMap(([base, g]) => [...g.came].map((run) => `${base}/${run}`)), [labelsGoing]);
  const arriving = useMemo(() => {
    const typed = ended && ended.how !== "kept" ? [`atom-${ended.atomId}`, `mark-${ended.atomId}`] : [];
    const reset = resetNow.map((k) => `${k}~${generation.current.get(k)}`);
    const first = firstShown.map((k) => (generation.current.has(k) ? `${k}~${generation.current.get(k)}` : k));
    return typed.length || reset.length || came.length || first.length ? new Set([...typed, ...reset, ...came, ...first]) : undefined;
  }, [ended, resetNow, came, firstShown]);
  // (a label gone - its atom undone or deleted, its label taken back - kept a moment, by what it was drawn by, as it fades out)
  const at = new Map(layout.texts.map((t, i) => [t, i]));
  // (kept a little past the fade, so that it ends at naught, not cut short by a slow frame)
  const shown = usePresence(layout.texts, (t) => keyOf(at.get(t)!), DURATION.quick * 1000 + 50);
  const leavingKeys = shown.filter((e) => e.leaving).map((e) => e.key);
  const signature = leavingKeys.join("\u0000");
  // (a label set otherwise on letting go, fading out by its atom: where its atom is drawn now, as it stood from it)
  for (const k of [...ghosts.current.keys()]) if (!leavingKeys.includes(k)) ghosts.current.delete(k);
  const following = ghosts.current.size > 0;
  const items = useMemo(() => {
    if (!following) return shown.map((e) => e.item);
    const index = new Map(atoms.map((a, i) => [a.id, i]));
    return shown.map((e) => {
      const g = e.leaving ? ghosts.current.get(e.key) : undefined;
      const i = g ? index.get(g.atom) : undefined;
      if (!g || i == null) return e.item;
      return { ...g.item, x: atoms[i].x + g.dx, y: atoms[i].y + g.dy, ...(g.item.beside ? { markOf: i } : { atom: i }) };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as the texts are, which are going, and - while one goes by its atom - where the atoms are
  }, [layout.texts, signature, following ? atoms : null]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the same
  const itemKeys = useMemo(() => shown.map((e) => e.key), [layout.texts, signature]);
  // (and each label on its way to being another by its letters)
  const { texts, keys, letting } = useMemo(() => {
    if (!labelsGoing.size) return { texts: items, keys: itemKeys, letting: [] as string[] };
    const [texts, keys, letting]: [TextItem[], string[], string[]] = [[], [], []];
    const put = (t: TextItem, key: string, of: TextItem) => {
      whole.current.set(t, of);
      texts.push(t);
      keys.push(key);
    };
    items.forEach((t, i) => {
      const key = itemKeys[i];
      const g = labelsGoing.get(key);
      if (!g) {
        texts.push(t);
        keys.push(key);
        return;
      }
      for (const [run, k] of g.now) {
        put({ ...t, only: [k] }, run ? `${key}/${run}` : key, t);
        // (the whole of it going, undone as it came: each letter from as far as it is)
        if (run && leavingKeys.includes(key)) letting.push(`${key}/${run}`);
      }
      const a = atomOf(t, atoms)!;
      for (const [run, { item, dx, dy }] of g.gone) {
        put({ ...item, x: a.x + dx, y: a.y + dy, atom: t.atom }, `${key}/${run}`, t);
        letting.push(`${key}/${run}`);
      }
    });
    return { texts, keys, letting };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the same, and the labels on their way
  }, [items, itemKeys, labelsGoing]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the same
  const leaving = useMemo(() => new Set([...leavingKeys, ...letting]), [signature, letting]);
  // (and those that stand where a bond is to run now: gone the sooner, the bond after them - utils/layoutOnWay)
  const yields = useRef<ReadonlySet<number> | undefined>(undefined);
  if (over) yields.current = over.yields;
  const sooner = (key: string) => !!yields.current?.has(partOf(key)!);
  // (the atoms that were leaving the page, while any is: a label of theirs let go once they are gone is gone with them, not shown again as it fades)
  const lost = useRef(new Set<number>());
  if (going?.size) for (const id of going) lost.current.add(id);
  else if (!leavingKeys.length && lost.current.size) lost.current.clear();
  const strength =
    growing?.size || holding?.size || lost.current.size
      ? (_: TextItem, key: string) => {
          const id = partOf(key);
          // (a label let go - its atom gone from the drawing - of a structure that left: shown at no strength)
          if (id != null && leaving.has(key) && lost.current.has(id)) return 0;
          // (as strong as the rest of its structure, coming into view or leaving: the one rule, utils/appear)
          return id != null ? strengthOf(id, growing, holding) : 1;
        }
      : undefined;
  // (as large as the rest of it - by its letters' own transform, so that they are not set again at every size, a frame behind; at their
  //  size where the rest is, a structure coming in or leaving by its strength alone)
  const scale = growing?.size
    ? (_: TextItem, key: string) => {
        const id = partOf(key);
        return (id != null && !faded?.has(id) ? growing.get(id) : undefined) ?? 1;
      }
    : undefined;
  // (the atoms whose letters are asked for and not drawn yet: a structure put down is held for them - components/drawnLayoutContext `LettersWaiting`)
  const waiting = letters
    ? (items: readonly TextItem[]) => letters.set(new Set(items.map((t) => partAtomOf(t, atoms)?.id).filter((id): id is number => id != null)))
    : undefined;
  return (
    <Texts2D
      texts={texts}
      keyOf={(_, i) => keys[i]}
      leaving={leaving}
      sooner={sooner}
      arriving={arriving}
      fades={fades.current}
      opacity={ink}
      strength={strength}
      scale={scale}
      waiting={waiting}
      away={(t, _, ink) => ink.gone(ink.owners.texts.get(whole.current.get(t) ?? t))}
      weighs={weighs}
      onDrawn={waited ? () => store.getState().labelShown() : undefined}
    />
  );
}

/** troika's text, as far as Meno looks into it: whether its letters are still to be set, or being set. */
type Setting = THREE.Object3D & { sync?: unknown; _needsSync?: boolean; _isSyncing?: boolean };
const isText = (o: THREE.Object3D): o is Setting => typeof (o as Setting).sync === "function" && "text" in o;
const setting = (o: Setting) => !!(o._needsSync || o._isSyncing);


/**
 * Texts set as the drawing sets its labels (lib/chem/layout2d `placeLabel`):
 * the labels, and the words on the page (Captions2D) - and words carried
 * out of a PDF (WordsFlight), `moved`: each text's group placed, and its
 * letters seen, by what draws them, frame by frame; given `shadow` (how far
 * it is blurred), as their shadow alone. Not `fade`d in: seen at once, as
 * soon as they are drawn. `onDrawn` is told the texts once every letter of
 * them is set (troika sets them a frame or two after it is given them).
 */
type TextsProps = {
  texts: readonly TextItem[];
  moved?: boolean;
  shadow?: string;
  renderOrder?: number;
  fade?: boolean;
  onDrawn?: (texts: readonly TextItem[]) => void;
  /** What each text is drawn by, from one set to the next: by default its place in the set. */
  keyOf?: (t: TextItem, i: number) => string;
  /** The texts, by `keyOf`, gone from the drawing and fading out (Labels2D). */
  leaving?: ReadonlySet<string>;
  /** Whether a text going, by `keyOf`, goes the sooner, a bond being to run where it stands (`yielding`). Where they are drawn as a batch. */
  sooner?: (key: string) => boolean;
  /** The texts, by `keyOf`, faded in as they are drawn rather than seen at once: a label back as what was written over it goes (Labels2D). */
  arriving?: ReadonlySet<string>;
  /** How far each text coming or going has come, by `keyOf` (0 gone, 1 whole): kept in this, for who gives it to know which are on their way. Where they are drawn as a batch. */
  fades?: Map<string, number>;
  /** How strong an item's letters are, 0 to 1, on top of the rest: as the rest of a structure coming into view or leaving (utils/appear `strengthOf`). */
  strength?: (t: TextItem, key: string) => number;
  /**
   * How large an item is drawn, as a share of how it is laid out at its size: a structure coming into view or leaving (utils/appear).
   * Its letters are set at its size and drawn that much smaller by their own transform, where they are laid out - so that they are
   * not set again at every size, a frame or more behind the rest of it. Where they are drawn as a batch.
   */
  scale?: (t: TextItem, key: string) => number;
  /**
   * Told the texts asked for whose letters are not drawn yet - none of those going - while any is given a strength, as that changes:
   * in the commit that asks for them, and as they are drawn (Labels2D: a structure put down is held for its letters). Where they
   * are not drawn as a batch, never told.
   */
  waiting?: (texts: readonly TextItem[]) => void;
  /** Which of them are not there in a talk, given what of the drawing's ink is not (./inkAway): drawn at no strength. Where they are drawn as a batch. */
  away?: (t: TextItem, key: string, ink: InkAway) => boolean;
  /** Whether a text that is the same but for its weight - a label made bold - goes over to it, its strokes growing. Where they are drawn as a batch. */
  weighs?: boolean;
  /** How opaque all of them are, read at each frame: a label being written as it comes and goes (LabelTyping2D). */
  opacity?: { readonly current: number };
  /** The typeface they are set in, where it is not the labels': words on the page given one of their own (Captions2D). */
  family?: string;
  /** Told how strong they are drawn as they first come, for what is lit behind them: they begin to come only once letters of theirs are there, from as strong as it says. */
  seenAs?: SeenAs;
  /** Not shown yet, the set of them before it still is: held as strong as that by `seenAs`, to go on from there (WholeTexts2D). */
  behind?: boolean;
};

/** How strong words are drawn as they first come (0 to 1), and who hears of it, in the frame it is so. */
export type SeenAs = { current: number; heard?: () => void };
const tellSeen = (s: SeenAs | undefined, level: number) => {
  if (!s || s.current === level) return;
  s.current = level;
  s.heard?.();
};
/** Those first drawn as strong as they are told no more of: let go of, they are as strong as what is drawn in their place. */
const useSeenLetGo = (s: SeenAs | undefined) => useEffect(() => () => tellSeen(s, 1), [s]);

/** How texts given `family` are set: as the labels are, in it. */
const setIn = (opts: Parameters<typeof labelSetOf>[0], family: string | undefined) => {
  const set = labelSetOf(opts);
  return family ? inTypeface(set, family) : set;
};

/** The typefaces of their own that runs of `items` are set in - some letters of words, marked so - each once, in order. */
function runFamilies(items: readonly TextItem[]): string[] {
  const out = new Set<string>();
  for (const t of items) for (const r of t.runs ?? []) if (r.family) out.add(r.family);
  return [...out].sort();
}

/** Whether every run of `t` set in a typeface of its own has its file known among `urls`: one not yet, left as it was until it is. */
const runsKnown = (t: TextItem, urls: Readonly<Record<string, string>>) => !t.runs?.some((r) => r.family && !urls[r.family]);

export function Texts2D(props: TextsProps) {
  // (drawn a few draw calls in all where they stand still and the renderer
  // takes float textures, troika's batch needs them - not one each: a page
  // at its whole had tens of thousands; carried or shadowed - a few words -
  // one by one, as ever)
  const batchable = useThree((st) => st.gl.capabilities.isWebGL2);
  return !props.shadow && !props.moved && batchable ? <BatchedTexts2D {...props} /> : <EachText2D {...props} />;
}

function EachText2D({
  texts: items,
  moved,
  shadow,
  renderOrder = 30,
  fade = true,
  onDrawn,
  keyOf,
  leaving,
  family: own,
  seenAs,
  behind,
}: TextsProps) {
  const { opts } = useDrawnLayout();

  // Set in the style's typeface, where the layout has placed each run: the
  // font the layout measures in is the one drawn with, so nothing needs
  // measuring here. Until the font is known nothing is drawn, rather than a
  // label in some other font that then jumps.
  const family = own ?? opts.fontFamily ?? "Arial";
  // (a letter no typeface of Meno's has drawn as a white square - as the layout measured it: lib/chem/labelFonts `STAND_IN`)
  const fallback = useMemo(() => needsFallback(items.map(lettersOf)), [items]);
  const font = useLabelFontUrl(family, fallback);
  // (and the files of the typefaces some of their letters are set in, those of their own)
  const families = useMemo(() => runFamilies(items), [items]);
  const runFonts = useRunFontUrls(families);
  // (and those of the bold and italic of either that some are set in)
  const { labelWeight } = setIn(opts, own);
  const cuts = useCutUrls(useMemo(() => cutsIn(items, family, labelWeight), [items, family, labelWeight]));
  const lettersKnown = (t: TextItem) => runsKnown(t, runFonts) && cutsKnown(t, family, cuts, labelWeight);
  // Once the font is in, the labels fade in, evenly over DURATION.base, rather than appear - on a page that is seen (./pageSeen):
  // each label's own opacity brought up a frame at a time, not the labels
  // drawn again - a drawing can have thousands.
  const pageSeen = usePageSeen();
  const seen = useRef<{ font: string | null; level: number }>({ font: null, level: 0 });
  if (seen.current.font !== font) seen.current = { font, level: fade && pageSeen() ? (seenAs?.current ?? 0) : 1 };
  const group = useRef<THREE.Group>(null);
  // (each time they are drawn anew: told once every letter is set - after the
  // texts' own effects, which give troika their letters)
  useLayoutEffect(() => {
    const g = group.current;
    if (!onDrawn || !g) return;
    const texts: Setting[] = [];
    g.traverse((o) => {
      if (isText(o)) texts.push(o);
    });
    let told = false;
    const known = items.every((t) => lettersKnown(t));
    const check = () => {
      if (told || !known || texts.some(setting)) return;
      told = true;
      onDrawn(items);
    };
    for (const t of texts) t.addEventListener("synccomplete" as never, check);
    check();
    return () => {
      told = true;
      for (const t of texts) t.removeEventListener("synccomplete" as never, check);
    };
  });
  const invalidate = useThree((st) => st.invalidate);
  useFrame((_, dt) => {
    const s = seen.current;
    if (s.font === null) return;
    if (behind && seenAs) {
      if (s.level !== seenAs.current) group.current?.traverse((o) => fadeLetters(o, seenAs.current));
      s.level = seenAs.current;
      return;
    }
    if (s.level === 1) return tellSeen(seenAs, 1);
    // (evenly, as each of them comes: `comingOpacity`)
    s.level = pageSeen() ? Math.min(1, s.level + frameStep(dt) / DURATION.base) : 1;
    tellSeen(seenAs, s.level);
    if (moved) return;
    group.current?.traverse((o) => fadeLetters(o, s.level));
    invalidate();
  });
  // the texts gone, faded out - each to naught in DURATION.quick, then let go
  // by what holds them; one back before then (a redo) seen whole again
  const out = useRef(new Map<string, number>());
  useFrame((_, dt) => {
    const g = group.current;
    if (!g) return;
    let going = false;
    for (const child of g.children) {
      const k = child.name;
      if (leaving?.has(k)) {
        const level = fadingOut(out.current.get(k) ?? 1, frameStep(dt), DURATION.quick);
        out.current.set(k, level);
        child.traverse((o) => fadeLetters(o, Math.min(seen.current.level, fadedOpacity(level))));
        if (level > 0) going = true;
      } else if (out.current.has(k)) {
        out.current.delete(k);
        child.traverse((o) => fadeLetters(o, seen.current.level));
      }
    }
    if (going) invalidate();
  });
  // (labels sized in the drawing's own units are the same at any zoom: the
  // view zooming leaves them as they are, and draws none of them again)
  const labelZoom = useDrawnZoom((z) => (opts.units === "px" ? z : null));
  const labelColor = opts.labelColor ?? "black";
  // (each text drawn as it was while it is the same object, drawn the same
  // way: a structure the layout did not lay out again keeps its labels, and
  // React passes them by - not a thousand labels drawn again at every frame
  // of a drag)
  const made = useRef<{ under: unknown[]; texts: WeakMap<TextItem, { key: string; label: ReactElement }> }>({ under: [], texts: new WeakMap() });
  const labels = useMemo(() => {
    if (font === null) return null;
    const set = setIn(opts, own);
    const fill = shadow || moved ? 0 : seen.current.level;
    const under = [opts, labelZoom, labelColor, font, moved, shadow, renderOrder, fill];
    if (under.some((v, k) => v !== made.current.under[k])) made.current = { under, texts: new WeakMap() };
    const kept = made.current.texts;
    return items.map((t, i) => {
      const key = keyOf ? keyOf(t, i) : `txt-${i}`;
      const was = kept.get(t);
      if (was && was.key === key) return was.label;
      // (letters in a typeface of their own, or a cut, not yet read: drawn once it is, not first in another)
      if (!lettersKnown(t)) return null;
      const fontWorld = labelZoom != null ? t.fontPx / Math.max(labelZoom, 1e-6) : t.fontPx;
      const label = (
        <group key={key} name={key}>
          {/* (a mark - a charge's circle, a radical's dot - is drawn with the lines) */}
          {placeLabel(t, fontWorld, set).map((run, k) => run.mark ? null : drawnLetters(run, set, cuts, run.family && runFonts[run.family]).map((l, j) => (
            // (leaned about its baseline, where it stands in for an italic)
            <group key={`run-${k}-${j}`} position={[l.x, run.y, 0]} matrixAutoUpdate={!l.italic} matrix={l.italic ? slanted(l.x, run.y) : undefined}>
              <Text
                font={l.font ?? font}
                fontSize={run.size}
                color={run.color ?? t.color ?? labelColor}
                fillOpacity={fill}
                anchorX="left"
                anchorY="top-baseline"
                renderOrder={renderOrder}
                {...(shadow
                  ? { outlineBlur: shadow, outlineColor: "black", outlineOpacity: 0 }
                  : l.bold
                    ? // (standing in for a bold: the letters thickened by an outline of their own colour, as Markdown's are)
                      { outlineWidth: BOLD, outlineColor: run.color ?? t.color ?? labelColor, outlineOpacity: fill }
                    : {})}
              >
                {l.text}
                {/* (its own material, not `material-*` props: an outlined text's material is two - its outline's
                    and its letters' - and those props went to neither, so a bold run was drawn tone mapped, darker) */}
                <meshBasicMaterial side={THREE.DoubleSide} transparent toneMapped={false} depthTest={false} depthWrite={false} />
              </Text>
            </group>
          )))}
        </group>
      );
      kept.set(t, { key, label });
      return label;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyOf: what each is drawn by, as the texts are
  }, [items, opts, own, labelZoom, labelColor, font, runFonts, cuts, moved, shadow, renderOrder]);
  if (font === null) return null;
  return <group ref={group}>{labels}</group>;
}

/**
 * The texts of `Texts2D` that stand still, drawn by a batch (./textBatch):
 * no element for each run, and a few draw calls in all. Each label kept
 * while it is the same item, faded in as the font comes, told when drawn -
 * as `EachText2D` draws them one by one.
 */
function BatchedTexts2D({ texts: items, renderOrder = 30, fade = true, onDrawn, keyOf, leaving, sooner, arriving, fades, opacity, strength, scale, waiting, away, weighs, family: own, seenAs, behind }: TextsProps) {
  const { opts, growing, held: holding } = useDrawnLayout();
  const family = own ?? opts.fontFamily ?? "Arial";
  const fallback = useMemo(() => needsFallback(items.map(lettersOf)), [items]);
  // (another file being read - of a typeface chosen, or of the letters this one lacks as the first of them comes: drawn from the one
  // they are drawn from meanwhile, and those that need the new one as they were)
  const read = useLabelFontUrl(family, fallback);
  const readLast = useRef(read);
  if (read !== null) readLast.current = read;
  const font = readLast.current;
  const families = useMemo(() => runFamilies(items), [items]);
  const runFonts = useRunFontUrls(families);
  // (and those of the bold and italic of either that some are set in)
  const { labelWeight } = setIn(opts, own);
  const cuts = useCutUrls(useMemo(() => cutsIn(items, family, labelWeight), [items, family, labelWeight]));
  const lettersKnown = (t: TextItem) => runsKnown(t, runFonts) && cutsKnown(t, family, cuts, labelWeight) && (read !== null || !needsFallback([lettersOf(t)]));
  const pageSeen = usePageSeen();
  const seen = useRef<{ font: string | null; level: number }>({ font: null, level: 0 });
  // (faded in as the first file is read; as another is, each is drawn as it was till its letters of that one are set)
  if (seen.current.font === null && font !== null) seen.current = { font, level: fade && pageSeen() ? (seenAs?.current ?? 0) : 1 };
  // (one batch for the order it is drawn in, whatever the typeface: `font` its first, each run's own said with it)
  const invalidate = useThree((st) => st.invalidate);
  const none = font === null;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- font: the one it is made with
  const batch = useMemo(() => (none ? null : new TextBatch(font!, renderOrder, () => invalidate())), [none, renderOrder, invalidate]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the same
  const madeWith = useMemo(() => font, [batch]);
  useEffect(() => () => batch?.dispose(), [batch]);
  // (as `EachText2D`: labels in the drawing's own units are not set again as the view zooms)
  const labelZoom = useDrawnZoom((z) => (opts.units === "px" ? z : null));
  const labelColor = opts.labelColor ?? "black";
  const under = useRef<unknown[]>([]);
  // (how far each label going, or coming back, has come: 1 whole, 0 gone)
  const out = useRef(fades ?? new Map<string, number>());
  // (those of them coming in: they and the ones going out go by curves of their own, and one turned round goes on from as it is drawn)
  const inward = useRef(new Set<string>());
  // (what each label drawn was set by: one set by the same, now elsewhere, is taken along)
  const setBy = useRef(new Map<string, object>());
  // (whether any is on its way to another weight; and that it has begun)
  const weighing = useRef(false);
  const weighed = useRef(false);
  const by = useMemo(() => ({ opts, own, labelZoom, labelColor, batch, font, runFonts, cuts }), [opts, own, labelZoom, labelColor, batch, font, runFonts, cuts]);
  // (the labels not drawn at all yet, for want of a file still being read; and those `arriving` told of, till they are begun: told once,
  // maybe before there is a file to set any by, which is how a mark shown the first time was there at once)
  const late = useRef(new Set<string>());
  const toCome = useRef(new Set<string>());
  useLayoutEffect(() => {
    const b = batch;
    if (arriving)
      items.forEach((t, i) => {
        const key = keyOf ? keyOf(t, i) : `txt-${i}`;
        if (arriving.has(key) && !b?.holds(key) && !out.current.has(key)) toCome.current.add(key);
      });
    if (!b) return;
    // (what every label is drawn by: all of them set again where it changes - each in its place, drawn as it was till its letters are
    // set: let go of first, every letter of the page was gone for a frame as the first one came that its typeface has not, a degree
    // sign or a Japanese one, and IBM Plex Sans JP was read for it, the drawing's options made anew with it)
    const now = [opts, labelZoom, labelColor, b, font];
    const anew = now.some((v, k) => v !== under.current[k]);
    if (anew) under.current = now;
    const set = setIn(opts, own);
    const keep = new Set<string>();
    for (const [key, level] of out.current) {
      const comes = !leaving?.has(key);
      if (comes === inward.current.has(key)) continue;
      out.current.set(key, turnedRound(level, comes));
      if (comes) inward.current.add(key);
      else inward.current.delete(key);
    }
    for (const key of inward.current) if (!out.current.has(key)) inward.current.delete(key);
    const begin = (key: string) => {
      out.current.set(key, 0);
      inward.current.add(key);
    };
    const opacityAt = (key: string, level: number) => (leaving?.has(key) ? fadedOpacity(level) : comingOpacity(level));
    items.forEach((t, i) => {
      const key = keyOf ? keyOf(t, i) : `txt-${i}`;
      // (as strong as its structure - at none, made still, so that its letters are set: a structure is held till they are drawn)
      const strong = (strength ? strength(t, key) : 1) * (t.opacity ?? 1);
      // (one let go with a structure that left: gone with it, not shown again as it fades)
      if (strong <= 0 && leaving?.has(key)) return;
      keep.add(key);
      const fading = out.current.get(key);
      const level = Math.min(seen.current.level, opacity?.current ?? 1) * strong;
      if (!anew && b.has(key, t)) {
        // (the same item, its structure's strength changed: let go of its hold, or a frame of it the same size)
        if (strength) b.fadeKey(key, fading != null ? Math.min(level, opacityAt(key, fading)) : level);
        return;
      }
      // (letters in a typeface of their own, or a cut, not yet read: what was drawn there kept until it is, not drawn first in another)
      if (!lettersKnown(t)) {
        if (!b.holds(key)) late.current.add(key);
        return;
      }
      // (come after the rest: faded in as they were, not there at once)
      if (late.current.delete(key) && fade && !strength && !out.current.has(key)) begin(key);
      // (one coming back: from naught, or from as far as it had faded)
      if (toCome.current.delete(key) && !b.holds(key) && !out.current.has(key)) begin(key);
      const back = out.current.get(key);
      // (set at its size, drawn as large as its structure is by its own transform: the same letters at every size, set once)
      const k = scale ? scale(t, key) : 1;
      const strongNow = back != null ? Math.min(level, opacityAt(key, back)) : level;
      if (k === 1 && setBy.current.get(key) === by && b.carry(key, t)) return b.fadeKey(key, strongNow);
      setBy.current.set(key, by);
      const fontWorld = labelZoom != null ? t.fontPx / Math.max(labelZoom, 1e-6) : t.fontPx;
      const runs: BatchRun[] = placeLabel(t, fontWorld, set)
        .filter((run, i) => !run.mark && (!t.only || t.only.includes(i)))
        .flatMap((run) =>
          drawnLetters(run, set, cuts, run.family && runFonts[run.family]).map((l) => ({
            ...l,
            // (its own file, or the one read since the batch was made: else the batch's)
            font: l.font ?? (font === madeWith ? undefined : font!),
            y: run.y,
            size: k === 1 ? run.size : atSize(run.size, k),
            ...(k === 1 ? {} : { scale: k }),
            color: run.color ?? t.color ?? labelColor,
          })),
        );
      if (b.set(key, t, runs, strongNow, weighs && fade && k === 1 && pageSeen())) weighing.current = true;
    });
    b.keepOnly(keep);
    for (const key of [...toCome.current]) if (!keep.has(key)) toCome.current.delete(key);
    // (nor is one let go before its fade was over - frames slow in coming - to come back from as far as it had got)
    for (const key of [...out.current.keys()]) if (!keep.has(key)) out.current.delete(key);
    for (const key of [...setBy.current.keys()]) if (!keep.has(key)) setBy.current.delete(key);
    invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyOf, strength, scale: what each is drawn by, as the texts are and as the structures come and go
  }, [items, opts, own, labelZoom, labelColor, batch, font, read, runFonts, cuts, invalidate, growing, holding]);
  // (those asked for and not drawn yet, told in the commit that asks for them and as the batch draws them: the marks of a label wait for its letters)
  const tellWaiting = useRef(() => {});
  tellWaiting.current = () => {
    if (!waiting) return;
    const out: TextItem[] = [];
    if (strength)
      items.forEach((t, i) => {
        const key = keyOf ? keyOf(t, i) : `txt-${i}`;
        if (!leaving?.has(key) && !batch?.shown(key)) out.push(t);
      });
    waiting(out);
  };
  useLayoutEffect(() => tellWaiting.current());
  useLayoutEffect(() => batch?.onSynced(() => tellWaiting.current()), [batch]);
  // (told once every letter is set - after the batch has set them)
  useLayoutEffect(() => {
    const b = batch;
    if (!onDrawn || !b) return;
    let told = false;
    // (letters whose file is still being read are not drawn: told once they are)
    const known = items.every((t) => lettersKnown(t));
    const check = () => {
      if (told || !known || b.setting()) return;
      told = true;
      onDrawn(items);
    };
    const stop = b.onSynced(check);
    check();
    return () => {
      told = true;
      stop();
    };
  });
  useFrame((_, dt) => {
    const s = seen.current;
    const b = batch;
    if (s.font === null || !b) return;
    if (behind && seenAs) {
      if (s.level !== seenAs.current) for (const t of b.members()) fadeLetters(t, seenAs.current);
      s.level = seenAs.current;
      return;
    }
    if (s.level === 1) return tellSeen(seenAs, 1);
    // (words with a light behind them: they begin to come in the frame their letters are there, whatever these took to be set - and
    //  their typeface to be read, before which the batch holds nothing of them)
    if (seenAs && pageSeen() && items.length && b.unseen()) return;
    // (evenly, as each of them comes: `comingOpacity`)
    s.level = pageSeen() ? Math.min(1, s.level + frameStep(dt) / DURATION.base) : 1;
    for (const t of b.members()) fadeLetters(t, s.level);
    if (weighing.current) b.weighAs(s.level);
    tellSeen(seenAs, s.level);
    invalidate();
  });
  // (as opaque as they are told, frame by frame: a batch's members are not in the scene's tree, for a traverse to reach)
  const told = useRef(1);
  useFrame(() => {
    const b = batch;
    if (!b || !opacity) return;
    const l = Math.min(seen.current.level, opacity.current);
    if (l === told.current) return;
    told.current = l;
    for (const t of b.members()) fadeLetters(t, l);
    if (weighing.current) b.weighAs(l);
    invalidate();
  });
  // (those on their way to another weight, evenly and all together, in the time their bonds take to their ends)
  useFrame((_, dt) => {
    if (!weighing.current || !batch) return;
    weighing.current = batch.weigh(frameStep(dt, !weighed.current) / DURATION.move);
    weighed.current = weighing.current;
    invalidate();
  });
  // the labels gone, faded out - each to naught in DURATION.quick, then let go by what holds them; one back
  // before then (a redo), or `arriving`, comes in evenly over DURATION.base: its members' opacity, by key
  useFrame((_, dt) => {
    const b = batch;
    if (!b) return;
    const d = frameStep(dt);
    // (no stronger than the rest is drawn, far out)
    const most = Math.min(seen.current.level, opacity?.current ?? 1);
    let going = false;
    for (const k of leaving ?? []) {
      // (one gone with its structure, not drawn as it is let go: no fade of its own for it to come back on, brought back soon after)
      if (!b.holds(k)) {
        out.current.delete(k);
        continue;
      }
      const was = out.current.get(k) ?? 1;
      const level = sooner?.(k) ? yielding(was, d) : fadingOut(was, d, DURATION.quick);
      out.current.set(k, level);
      b.fadeKey(k, Math.min(most, fadedOpacity(level)));
      if (level > 0) going = true;
    }
    for (const [k, was] of [...out.current]) {
      if (leaving?.has(k)) continue;
      // (its letters still being set: it comes from the frame they are there - counted from before, the fade was over by then, and it was
      // there at once. The batch asks for that frame)
      if (!b.due(k)) continue;
      const level = Math.min(1, was + d / DURATION.base);
      if (level >= 1) {
        out.current.delete(k);
        b.fadeKey(k, most);
        continue;
      }
      out.current.set(k, level);
      b.fadeKey(k, Math.min(most, comingOpacity(level)));
      going = true;
    }
    if (going) invalidate();
  });
  // (those not there in a talk, by key: at no strength over all of the above, and as strong again as the rest once back)
  const gone = useRef(new Set<string>());
  useInkAway((ink) => {
    const b = batch;
    if (!b || !away) return;
    const was = gone.current;
    gone.current = new Set(ink ? items.flatMap((t, i) => (away(t, keyOf ? keyOf(t, i) : `txt-${i}`, ink) ? [keyOf ? keyOf(t, i) : `txt-${i}`] : [])) : []);
    for (const k of was) if (!gone.current.has(k)) b.fadeKey(k, Math.min(seen.current.level, opacity?.current ?? 1, fadedOpacity(out.current.get(k) ?? 1)));
    for (const k of gone.current) b.fadeKey(k, 0);
  });
  useFrame(() => {
    for (const k of gone.current) batch?.fadeKey(k, 0);
  });
  // (whether any letter is still on its way - its file read, set, brought in: asked by who waits for a whole frame, components/wholeFrame)
  const coming = useRef((): boolean => false);
  coming.current = () => !!batch && (seen.current.level < 1 || batch.setting() || !items.every((t) => lettersKnown(t)));
  const [yet] = useState<NotWholeYet>(() => ({ notWholeYet: () => coming.current() }));
  if (!batch) return items.length ? <Coming /> : null;
  return <primitive object={batch.root} userData={yet} />;
}

/**
 * Texts that change as they are typed - words on the page, a label - drawn
 * whole: each set shown only once every letter of it is set, the set before
 * it shown until then. troika sets a text's letters a frame or two after it
 * is given them and draws the old ones meanwhile, where their run now is: a
 * letter deleted stayed on the page for a moment, the caret already before
 * it. The first set is shown as it comes - nothing was there before it -
 * faded in if `fadeIn`. `onDrawn` is told each set once every letter of it
 * is in view. Moved, they are moved by what holds them: a set placed
 * elsewhere is another set. Sets given faster than they are set: the one
 * being set shown, then the latest (textSets).
 */
export function WholeTexts2D({
  texts,
  fadeIn = false,
  onDrawn,
  renderOrder,
  opacity,
  family,
  seenAs,
}: {
  texts: readonly TextItem[];
  fadeIn?: boolean;
  onDrawn?: (texts: readonly TextItem[]) => void;
  renderOrder?: number;
  /** How opaque they are, read at each frame (Texts2D `opacity`). */
  opacity?: { readonly current: number };
  /** Their own typeface, where it is not the labels' (Texts2D `family`). */
  family?: string;
  /** Told how strong they are as they first come (Texts2D `seenAs`): by the set of them that is shown. */
  seenAs?: SeenAs;
}) {
  // (two sets, one shown and one being set - each set made anew, so that it waits in its own Suspense - and the latest, to be set next: textSets)
  const sets = useRef(noTextSets<readonly TextItem[]>());
  const [, setShown] = useState(0);
  const told = useRef(onDrawn);
  told.current = onDrawn;
  const s = sets.current;
  textsGiven(s, texts, sameTexts);
  useSeenLetGo(seenAs);
  const first = useRef(true);
  const drawn = (i: 0 | 1, items: readonly TextItem[]) => {
    const was = setDrawn(sets.current, i, items);
    if (!was) return;
    if (was === "shown") setShown((n) => n + 1);
    told.current?.(items);
  };
  const out = (
    <group>
      {([0, 1] as const).map((i) => {
        const items = s.at[i];
        if (!items) return null;
        return (
          <Suspense key={i} fallback={<Coming />}>
            <group visible={i === s.front}>
              {/* (a set that takes the place of the first while that comes, or before a letter of it was there - measured anew by a typeface
                  read for one - goes on from as strong as that is) */}
              <Texts2D texts={items} fade={fadeIn && (first.current || (seenAs != null && seenAs.current < 1))} onDrawn={(t) => drawn(i, t)} renderOrder={renderOrder} opacity={opacity} family={family} seenAs={seenAs} behind={i !== s.front} />
            </group>
          </Suspense>
        );
      })}
    </group>
  );
  first.current = false;
  return out;
}

export default function Labels2D() {
  return <OnEachLevel part={LevelLabels} />;
}
