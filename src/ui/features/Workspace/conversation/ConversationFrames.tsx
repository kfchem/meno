import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import type * as THREE from "three";
import { useEditor, useEditorStore } from "../store";
import { pageAt } from "../utils/page";
import { ArrowDownIcon, ArrowUpIcon, ChatBubbleLeftRightIcon, CloudArrowUpIcon, ComputerDesktopIcon } from "@heroicons/react/24/outline";
import { DURATION, frameClock, frameStep } from "../../../theme/motion";
import FrameTabs, { FRAMES_ORDER } from "../pageGl/FrameTabs";
import PageLayer from "../pageGl/PageLayer";
import PageAsk from "../pageGl/PageAsk";
import { askArea } from "../pageGl/askField";
import { connectionFor } from "./connections";
import { CARD, cardBlocks, cardLayout, clampScroll, FRAME_LEAST, scrollMax, type CardLayout } from "../pageGl/conversationCard";
import { CardWords } from "../pageGl/cardWords";
import type { TextLayer } from "../pageGl/textLayer";
import { usePageSeen } from "../components/pageSeen";
import { pagePx } from "../pageGl/units";
import { useShownFrames } from "../components/useShownFrames";
import { cardParts, cardView, cardWidth, SCROLL_ICONS } from "../pageGl/conversationCardParts";
import { cardForKey, earlierOf, glideAt, gliding, newBelow, offsetByKey, offsetByThumb, pagedByPress, TRACK, type Glide } from "../pageGl/conversationScroll";
import { PAGE_PX } from "../utils/pageScale";
import type { PageIcon } from "../pageGl/icons";
import { lookShaped, useEasedValues } from "../pageGl/faded";
import { discardedSaid, runsAgainSaid } from "./changesSaid";
import { runsAgainOf, waitingSaid } from "./waiting";
import { addPageIcon } from "../pageGl/icons";
import { askFieldShown, outsidePlugin, tabOf, useOutside, type Outside } from "./outside";
import { FRAME_CURSOR, LEVEL, tabSaidAt, tabSaidOf, type FrameTab, type TabSaid } from "../pageGl/frameParts";
import { FADE_MS, fading, presenceAt, presentAt, type Present } from "../pageGl/presence";
import type { PagePointer } from "../pageGl/PageHits";
import type { Rect, Region, Side } from "../pageGl/hits";
import type { Shape } from "../pageGl/shapes";
import type { PageText } from "../pageGl/texts";
import type { Conversation, Said } from "./types";
import { setUnsent, useCardsUnsent } from "./unsent";
import { conversationTabs } from "./tabs";
import { clickConversation, pressCard, pressTab } from "./cardPress";
import { followPress, type Followed } from "./followPress";
import { guidedAlone } from "../utils/guiding";
import { useHost } from "../../../../lib/page/host";
import { typesInto } from "../../../../lib/page/typesInto";

addPageIcon(SCROLL_ICONS.earlier, (size) => <ArrowUpIcon width={size} height={size} strokeWidth={1.5} />);
addPageIcon(SCROLL_ICONS.latest, (size) => <ArrowDownIcon width={size} height={size} strokeWidth={1.5} />);
addPageIcon("chat", (size) => <ChatBubbleLeftRightIcon width={size} height={size} strokeWidth={1.5} />);
// (where what is in a conversation's frame may go: away from this computer, or staying on it)
addPageIcon("sent-away", (size) => <CloudArrowUpIcon width={size} height={size} strokeWidth={1.5} />);
addPageIcon("this-computer", (size) => <ComputerDesktopIcon width={size} height={size} strokeWidth={1.5} />);

/** Where a card is drawn among the page's WebGL: over its frame's line and under the steps' cards - the frame's order, a little over it. */
const CARD_ORDER = FRAMES_ORDER + 0.25;

/** How often a card lays anew the words of a reply coming in, at most, in ms: the column shows them more often (store `HEARD_MS`). */
const HEARD_LAID_MS = 1000;

/** How small a frame may be sized, each way: what holds its card (pageGl/conversationCard `FRAME_LEAST`), in world units. */
const LEAST = { w: pagePx(FRAME_LEAST.w), h: pagePx(FRAME_LEAST.h) };

/**
 * The page's conversations (docs/CONVERSATIONS.md, *The Conversation
 * object*), drawn by WebGL (pageGl/FrameTabs): a frame of its own, dashed in
 * Meno's colour, never a set's hairline - what lies inside it is what it
 * sees, and may be sent away (the maintainer, 2026-11-07) - its tab along
 * its top, saying where to,
 * which drags the frame alone and, clicked, selects it as its card does; its
 * edges and corners size it. One of the whole page: its tab alone, saying
 * so in Meno's warning colour. Its card is what selects it (./selected): a
 * click selects it alone, a double-click on it or its tab reads it in the
 * column - which shows a conversation only when it is opened there (./cardPress) -
 * Ctrl or Cmd and a click adds it or takes it out, and
 * a drag from it moves the selection - its frame with its card, what lies
 * inside left where it is, as its tab drags it; selected, its card's line is
 * in the colour of what is picked, eased in and out.
 */
const NO_OUTSIDE: Readonly<Record<number, Outside>> = {};

export default function ConversationFrames() {
  const host = useHost();
  const store = useEditorStore();
  const conversations = useEditor((s) => s.conversations);
  const hovered = useEditor((s) => s.hoveredConversation);
  const shown = useEditor((s) => s.conversationShown);
  const talking = useEditor((s) => s.talking);
  const selected = useEditor((s) => s.selConversations);
  const steps = useEditor((s) => s.steps);
  const { gl, camera } = useThree();
  // (a page not seen - its tab not the one in front, its shell not told yet that it is whole -, another page, a talk: what is said is there at once)
  const inFront = useThree((s) => s.frameloop !== "never");
  const seen = usePageSeen();
  const pageKey = useEditor((s) => s.pageKey);
  const talk = useEditor((s) => s.presenting != null);
  const page = useRef(pageKey);
  // (why Discard left a conversation's changes as they were, said on its card)
  // (what is typed in each card's ask field and not yet asked: kept as the card is looked away from - ./unsent)
  const drafts = useCardsUnsent(store, conversations);
  const laid = useRef(new Map<number, { said: readonly Said[]; key: string; layout: CardLayout }>());
  // (each card's words of a reply coming in, as last laid, and when: laid anew at most each HEARD_LAID_MS - a long history never laid again for each word)
  const heardLaid = useRef(new Map<number, { text: string; at: number }>());
  // (each card's scroll as it is shown, gliding to where it goes; the card the pointer is on, and a thumb being dragged - the offset it is at)
  const glides = useRef(new Map<number, Glide>());
  /** How wide each card was laid last. */
  const laidWide = useRef(new Map<number, number>());
  // (each card's words as they come and go: pageGl/cardWords; what sets them, asked whether they are set)
  const words = useRef(new Map<number, CardWords>());
  const texts = useRef<TextLayer>(null);
  // (the time cards are scrolled and their words go by: that of the frames drawn, so that one slow to come takes nothing of the way)
  const [clock] = useState(frameClock);
  const ticked = useRef(0);
  const [pointed, setPointed] = useState<number | null>(null);
  const pointedNow = useRef<number | null>(null);
  const dragging = useRef<{ id: number; offset: number } | null>(null);
  // (the height of what a card held when it was last scrolled by hand: what is new below it is told from that)
  const saw = useRef(new Map<number, number>());
  // (what each card's handlers need to know of it as it was drawn last)
  const nowOf = useRef(new Map<number, { height: number; view: number; trackPx: number; shown: number; top: number }>());
  // (each frame as it is drawn: on its way to where the document has it, as a set's is - one that grew to hold its card eased out to it)
  const framesShown = useShownFrames(conversations);
  // (each conversation's state as far as a session outside Meno goes: its tab alone says it - its icon and words - its card's field away while one is joined)
  const outside = useOutside((s) => s.tabs[tabOf(store) ?? ""] ?? NO_OUTSIDE);
  const live = useMemo(() => conversationTabs(conversations, { hovered, shown, talking, frames: framesShown, outside }), [conversations, hovered, shown, talking, framesShown, outside]);
  const frameOf = (c: Conversation) => framesShown.get(c.id) ?? { x0: c.x0, y0: c.y0, x1: c.x1, y1: c.y1 };
  // (each coming in and going out over Meno's base time - one gone drawn as it last was till it has: pageGl/presence)
  const present = useRef<Map<string, Present<FrameTab>> | null>(null);
  const [, redraw] = useState(0);
  const now = performance.now();
  present.current = presentAt(present.current ?? new Map(), live, now, present.current == null);
  // (each tab's icon and words: what it says now - a session waited for, joined, ended; a model talking - fades in over what it said, never swapped at once)
  const said = useRef<Map<string, Present<TabSaid>> | null>(null);
  said.current = tabSaidAt(said.current, live, now);
  // (each frame's tone eased to where it goes - a level a quick time - as a colour is: its line never jumps)
  const levels = useRef(new Map<string, number>());
  const last = useRef(now);
  const dt = frameStep((now - last.current) / 1000) * 1000;
  last.current = now;
  let easing = false;
  // (none kept of a conversation gone)
  for (const k of levels.current.keys()) if (!live.some((t) => t.key === k)) levels.current.delete(k);
  for (const t of live) {
    const to = LEVEL[t.tone];
    const at = levels.current.get(t.key) ?? to;
    const step = dt / (DURATION.quick * 1000);
    const next = at < to ? Math.min(to, at + step) : Math.max(to, at - step);
    if (next !== to) easing = true;
    levels.current.set(t.key, next);
  }
  useFrame((_, dt) => {
    const t = performance.now();
    const was = clock.now();
    clock.tick(dt);
    ticked.current = clock.now() - was;
    if (easing || (present.current && fading(present.current, t)) || (said.current && fading(said.current, t)) || [...glides.current.values()].some((g) => gliding(g, was)) || [...words.current.values()].some((w) => w.moving(was))) redraw((n) => n + 1);
  });
  const items = [...present.current.values()].map((p) => ({
    ...p.item,
    opacity: presenceAt(p, now),
    level: levels.current.get(p.item.key) ?? LEVEL[p.item.tone],
    ...(p.gone == null ? tabSaidOf(said.current!, p.item.key, now) : {}),
    ...(p.gone != null ? { noHits: true as const } : {}),
  }));
  const lastOf = useRef(new Map<string, Conversation>());
  const byKey = (key: string) => conversations.find((c) => `conversation:${c.id}` === key);
  // (each conversation's card: laid out again only where what was said, the state of its changes or its width changed - never as its frame is moved)
  // (one deleted, as it last was, while its frame goes)
  for (const c of conversations) lastOf.current.set(`conversation:${c.id}`, c);
  for (const k of lastOf.current.keys()) if (!present.current.has(k)) lastOf.current.delete(k);
  const shownCards = items.flatMap((it) => {
    const c = byKey(it.key) ?? lastOf.current.get(it.key);
    return c && !c.wholePage ? [{ it, c }] : [];
  });
  for (const id of [...laid.current.keys()]) if (!shownCards.some(({ c }) => c.id === id)) [laid, words].forEach((of) => of.current.delete(id));
  const atOnce = page.current !== pageKey || talk || !inFront || !seen();
  page.current = pageKey;
  const drawnAt = clock.now();
  for (const id of [...heardLaid.current.keys()]) if (!laid.current.has(id) && !shownCards.some(({ c }) => c.id === id)) heardLaid.current.delete(id);
  for (const { c } of shownCards) {
    const running = !!talking[c.id]?.running;
    const changed = !!talking[c.id]?.changed;
    const notes = changed ? [runsAgainSaid(runsAgainOf(talking[c.id]), steps), discardedSaid(talking[c.id]?.refused)].flatMap((n) => n ?? []) : [];
    // (at the width the frame leaves it: its words wrap there, and are laid out again where that changes - a frame sized)
    const width = cardWidth(frameOf(c)) ?? CARD.w;
    const coming = running ? (talking[c.id]?.heard ?? "") : "";
    const was = heardLaid.current.get(c.id);
    const heard = !coming || !was || now - was.at >= HEARD_LAID_MS ? coming : was.text;
    if (heard !== was?.text) heardLaid.current.set(c.id, { text: heard, at: now });
    const changes = changed ? waitingSaid(talking[c.id]) : undefined;
    const working = running ? talking[c.id]?.working : undefined;
    const key = `${running}|${working ?? ""}|${changed}|${changes ?? ""}|${notes.join("\n")}|${width.toFixed(2)}|${heard.length}`;
    const had = laid.current.get(c.id);
    if (!had || had.said !== c.said || had.key !== key) laid.current.set(c.id, { said: c.said, key, layout: cardLayout(cardBlocks(c.said, { running, heard, working, changed, changes, notes }), width) });
  }
  // (each card's ask field as present as it is: eased away, with its room, while a session outside Meno is joined - nothing typed there
  //  is asked then, and its tab says it is joined - and back as the pair ends)
  const fieldsWanted = new Map(shownCards.map(({ it, c }) => [it.key, askFieldShown(outside[c.id])]));
  const fieldLevels = useEasedValues(fieldsWanted, FADE_MS);
  // (a card's scroll: where it goes - the end, unless it was left scrolled up - and where it is, gliding there; its track, Earlier and Latest as present as they are wanted, eased)
  const scrolled = shownCards.map(({ it, c }) => {
    const frame = frameOf(c);
    const field = lookShaped(fieldLevels.get(it.key) ?? 1, fieldsWanted.get(it.key) ?? 1);
    // (its ask area as tall as its field has grown, and as present as its field is: what the history's view gives up to it)
    const widthPx = cardWidth(frame) ?? CARD.w;
    const ask = askArea(drafts[c.id] ?? "", widthPx, !!talking[c.id]?.running).heightPx * field;
    const view = cardView(frame, ask) ?? 0;
    const height = laid.current.get(c.id)?.layout.height ?? 0;
    const target = clampScroll(c.scroll ?? Infinity, height, view);
    // (what is said now, told from what was: with nothing of it left, as one cleared, there is nothing to scroll by)
    const { layout } = laid.current.get(c.id)!;
    const said = words.current.get(c.id) ?? new CardWords(it.key);
    words.current.set(c.id, said);
    said.step(drawnAt, ticked.current, (key) => texts.current?.shown(key) ?? true);
    // (by what was said or taken back, the same share in every frame; a frame being sized is a hand's)
    const bySaid = !said.has(layout) && laidWide.current.get(c.id) === widthPx;
    laidWide.current.set(c.id, widthPx);
    if (!said.has(layout) && said.to(layout, drawnAt, { atOnce, target, view, said: bySaid })) glides.current.delete(c.id);
    const drag = dragging.current?.id === c.id ? dragging.current.offset : null;
    let g = glides.current.get(c.id);
    if (drag != null) g = { from: drag, to: drag, start: drawnAt };
    else if (!g || atOnce) g = { from: target, to: target, start: drawnAt };
    else if (g.to !== target) g = { from: glideAt(g, drawnAt), to: target, start: drawnAt, said: bySaid };
    glides.current.set(c.id, g);
    // (a card at its latest keeps up with what grows it: what it saw when it was last scrolled by hand is its own height now)
    if (c.scroll == null) saw.current.set(c.id, height);
    return { it, c, view, ask, field, widthPx, height, said, shown: glideAt(g, drawnAt) };
  });
  for (const id of [...glides.current.keys()]) if (!scrolled.some((x) => x.c.id === id)) [glides, laidWide].forEach((of) => of.current.delete(id));
  const wanted = new Map<string, number>();
  for (const { it, c, view, height, said, shown } of scrolled) {
    wanted.set(`${it.key}:track`, pointed === c.id || dragging.current?.id === c.id ? 1 : 0);
    wanted.set(`${it.key}:earlier`, shown > 0.5 ? 1 : 0);
    wanted.set(`${it.key}:latest`, shown < scrollMax(said.height(drawnAt), view) - 0.5 ? 1 : 0);
    wanted.set(`${it.key}:there`, scrollMax(height, view) > 0 ? 1 : 0);
    // (selected: its line in the colour of what is picked, eased as it comes and goes)
    wanted.set(`${it.key}:selected`, selected.has(c.id) ? 1 : 0);
  }
  const scrollLevels = useEasedValues(wanted, DURATION.quick * 1000);
  const fields: { it: (typeof items)[number]; c: Conversation; rect: Rect; widthPx: number; running: boolean; field: number }[] = [];
  const parts = { shapes: [] as Shape[], texts: [] as PageText[], icons: [] as PageIcon[], regions: [] as Region[] };
  for (const { it, c, view, ask, field, widthPx, height, said, shown } of scrolled) {
    const had = laid.current.get(c.id)!;
    const running = !!talking[c.id]?.running;
    const drawn = cardParts({
      key: it.key,
      frame: frameOf(c),
      layout: had.layout,
      offset: shown,
      ask,
      field,
      scroll: { track: scrollLevels.get(`${it.key}:track`) ?? 0, earlier: scrollLevels.get(`${it.key}:earlier`) ?? 0, latest: scrollLevels.get(`${it.key}:latest`) ?? 0, dot: newBelow(c.scroll, saw.current.get(c.id), height, view), there: scrollLevels.get(`${it.key}:there`) ?? 1 },
      words: said,
      now: drawnAt,
      opacity: it.opacity,
      selected: scrollLevels.get(`${it.key}:selected`) ?? 0,
    });
    nowOf.current.set(c.id, { height, view, trackPx: drawn.trackPx, shown, top: drawn.rect?.y1 ?? 0 });
    parts.shapes.push(...drawn.shapes);
    parts.texts.push(...drawn.texts);
    parts.icons.push(...drawn.icons);
    if (!it.noHits) parts.regions.push(...drawn.regions);
    if (drawn.rect && field > 0) fields.push({ it, c, rect: drawn.rect, widthPx, running, field });
  }

  /** A card left scrolled to `offset` (or at its latest, where that is the end): kept as the view's, and what it held then told. */
  const scrollTo = (id: number, offset: number) => {
    const at = nowOf.current.get(id);
    if (!at) return;
    saw.current.set(id, at.height);
    const to = clampScroll(offset, at.height, at.view);
    store.getState().scrollConversation(id, to >= scrollMax(at.height, at.view) - 0.5 ? null : to);
  };
  // (keys, for the card the pointer is on or, else, the one read in the column: a screen with Page Up and Page Down, its ends with Home and End, a line with Alt and the arrows; never while a field is typed in)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (typesInto(e.target) || (e.target as HTMLElement | null)?.tagName === "SELECT") return;
      const st = store.getState();
      const id = cardForKey(pointedNow.current, st.conversationShown, st.hoveredPdf != null);
      const at = id != null ? nowOf.current.get(id) : undefined;
      const to = id != null && at ? offsetByKey(e, at.height, at.view, at.shown) : null;
      if (id == null || to == null) return;
      e.preventDefault();
      scrollTo(id, to);
    };
    host.addEventListener("keydown", onKey);
    return () => host.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [host]);

  /** Where a pointer is on the page. */
  const pageOf = (e: { clientX: number; clientY: number }) => {
    const r = gl.domElement.getBoundingClientRect();
    const p = pageAt(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1, camera as THREE.Camera);
    return { x: p.x, y: p.y };
  };
  /** Where a point of the screen is on the page. */
  const toWorld = (cx: number, cy: number) => pageOf({ clientX: cx, clientY: cy });
  /** A press followed till its button comes up, or till it is lost (./followPress). */
  const follow = (start: PagePointer, on: Followed) => followPress(start.screen, pageOf, on, host);

  return (
    <>
      <PageLayer
        shapes={parts.shapes}
        texts={parts.texts}
        icons={parts.icons}
        regions={parts.regions}
        order={CARD_ORDER}
        textsRef={texts}
        on={{
          // (the card the pointer is on: its keys, and its track shown)
          hover: (key, _part, on) => {
            const c = byKey(key);
            if (!c) return;
            if (on) pointedNow.current = c.id;
            else if (pointedNow.current === c.id) pointedNow.current = null;
            setPointed(pointedNow.current);
          },
          down: (key, part, e) => {
            const c = byKey(key);
            const at = c && nowOf.current.get(c.id);
            if (!c || !at) return;
            const st = store.getState();
            // (a chip of the changes waiting: kept, or let go of - and said, where it cannot be)
            if (part === "keep") st.keepConversationChanges(c.id);
            else if (part === "discard") st.discardConversationChanges(c.id);
            // (the card itself: selected by it, and the selection moved by a drag from it - ./cardPress)
            else if (part === "card") pressCard(store, toWorld, c.id, e.event as PointerEvent);
            else if (part === "earlier") scrollTo(c.id, earlierOf(at.height, at.view, at.shown));
            else if (part === "latest") scrollTo(c.id, scrollMax(at.height, at.view));
            // (the track: a press off its thumb pages a screen, eased)
            else if (part === "track") {
              const to = pagedByPress(at.trackPx, at.height, at.view, at.shown, (at.top - e.page.y) / PAGE_PX - TRACK.ends);
              if (to != null) scrollTo(c.id, to);
            }
            // (its thumb: dragged, the card following it at once; kept where it is let go)
            else if (part === "thumb") {
              const from = at.shown;
              const y0 = e.page.y;
              dragging.current = { id: c.id, offset: from };
              // (let go, or lost: kept where it has come to)
              const kept = () => {
                const done = dragging.current;
                dragging.current = null;
                if (done) scrollTo(c.id, done.offset);
                redraw((n) => n + 1);
              };
              follow(e, {
                move: (p) => {
                  const now = nowOf.current.get(c.id);
                  if (now) dragging.current = { id: c.id, offset: offsetByThumb(now.trackPx, now.height, now.view, from, (y0 - p.y) / PAGE_PX) };
                  redraw((n) => n + 1);
                },
                end: kept,
                lost: kept,
              });
            }
          },
        }}
      />
      {fields.map(({ it, c, rect, widthPx, running, field }) => (
        <PageAsk
          key={it.key}
          fieldKey={it.key}
          rect={rect}
          widthPx={widthPx}
          value={drafts[c.id] ?? ""}
          onValue={(v) => setUnsent(store, c.id, "card", v)}
          running={running}
          noModel={!connectionFor(c)}
          mayJoin={!!outsidePlugin()}
          opacity={it.opacity * field}
          noHits={it.noHits || field < 1}
          leaving={it.noHits}
          onAsk={(text) => void store.getState().sendToConversation(c.id, text)}
          onStop={() => store.getState().stopConversation(c.id)}
        />
      ))}
      <FrameTabs
        items={items}
        on={{
          // (its tab: the frame dragged alone - what lies inside it is what then lies there - lined up with what is near as it goes, as a
          //  set's tab is (utils/guiding `guidedAlone`); or, clicked, selected alone, and double-clicked, read in the column (./cardPress
          //  `clickConversation`); with Ctrl or Cmd, it added to the selection or taken out, and selected, the selection dragged with it -
          //  as a set's tab)
          tabDown: (key, e) => {
            const c = byKey(key);
            if (!c) return;
            if (pressTab(store, toWorld, c.id, e.event as PointerEvent, () => store.getState().readConversation(c.id))) return;
            const gesture = `${performance.now()}`;
            const guide = guidedAlone(store, toWorld, e.screen, { conversation: c.id }, (by, was) => store.getState().moveConversation(c.id, by.x - was.x, by.y - was.y, gesture));
            follow(e, {
              move: (_at, ev) => guide.move(ev),
              end: (moved) => {
                guide.end();
                if (!moved) clickConversation(store, c.id, () => store.getState().readConversation(c.id));
              },
              lost: guide.end,
            });
          },
          // (an edge or a corner: its frame sized - what it sees is what then lies inside it)
          edgeDown: (key, side: Side, e) => {
            const c = byKey(key);
            if (!c) return;
            const was = { x0: c.x0, y0: c.y0, x1: c.x1, y1: c.y1 };
            const gesture = `${performance.now()}`;
            follow(e, {
              move: (p) => {
                const dx = p.x - e.page.x;
                const dy = p.y - e.page.y;
                const f = { ...was };
                if (side.includes("e")) f.x1 = Math.max(was.x1 + dx, was.x0 + LEAST.w);
                if (side.includes("w")) f.x0 = Math.min(was.x0 + dx, was.x1 - LEAST.w);
                if (side.includes("n")) f.y1 = Math.max(was.y1 + dy, was.y0 + LEAST.h);
                if (side.includes("s")) f.y0 = Math.min(was.y0 + dy, was.y1 - LEAST.h);
                store.getState().resizeConversation(c.id, f, gesture);
              },
              end: () => {},
              held: FRAME_CURSOR[side],
            });
          },
          hover: (key, on) => {
            const c = byKey(key);
            const st = store.getState();
            if (c && on) st.setHoveredConversation(c.id);
            else if (c && st.hoveredConversation === c.id) st.setHoveredConversation(null);
          },
          // (right-clicked on its tab or its line: its own menu - Read, Delete - which the canvas opens where it was asked)
          menu: (key, e) => {
            const c = byKey(key);
            if (c) store.getState().askPdfMenu({ id: c.id, clientX: e.event.clientX, clientY: e.event.clientY, kind: "conversation" });
          },
        }}
      />
    </>
  );
}
