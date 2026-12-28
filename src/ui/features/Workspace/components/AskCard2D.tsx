import { useEffect, useMemo, useRef } from "react";
import { useThree } from "@react-three/fiber";
import { useInFront } from "../../../layouts/inFront";
import { sentByMeno } from "../columnEscape";
import { ATOM_PICK_RADIUS_RATIO, DOUBLE_CLICK_MS, MOV_PX } from "../constants";
import { escapeOnAsk, structureBox } from "../conversation/ask";
import { askCardDrawn } from "../pageGl/askCard";
import { useFaded } from "../pageGl/faded";
import type { Region } from "../pageGl/hits";
import type { HitHandlers, PagePointer } from "../pageGl/PageHits";
import PageLayer from "../pageGl/PageLayer";
import { RAISED_ORDER } from "../pageGl/PagePlaced";
import { useEditor, useEditorStore } from "../store";
import type { Model } from "../store/types";
import { useDrawingStyle } from "../useDrawingStyle";
import { useDrawnLayout } from "./drawnLayoutContext";
import { useLitShade } from "./litShade";
import { POINTED_SHADE } from "./selectionShade";
import SelectionShade2D from "./SelectionShade2D";
import { useHost } from "../../../../lib/page/host";

/** Each atom's round that takes the pick, in page px across: as wide as the round an atom is picked by (`ATOM_PICK_RADIUS_RATIO`), never under 14 screen px. */
const PICK = { leastScreenPx: 14, onPagePx: 2 * ATOM_PICK_RADIUS_RATIO * 48 };

const NO_MODEL: Model = { atoms: [], bonds: [] };

/**
 * The question a conversation has put to the person (conversation/ask;
 * docs/CONVERSATIONS.md, *A question answered by a pick*): a card by the
 * structure it is about, saying "Pick an atom", the structure lit as one
 * pointed at is (docs/LOOK.md, *Highlights*). A click on one of its atoms
 * answers with that atom; Escape, with none - the page's own press, drag
 * and double-click never hear it, so nothing of the pick is a step of the
 * history, nor selects anything. Card and light come and go eased; a
 * structure taken away while it is asked about answers none.
 */
export default function AskCard2D() {
  const host = useHost();
  const asked = useEditor((s) => s.asked);
  const model = useEditor((s) => s.model);
  const store = useEditorStore();
  const drawn = useDrawnLayout();
  const style = useDrawingStyle();
  const inFront = useInFront();
  const invalidate = useThree((s) => s.invalidate);

  // (its atoms there still, where they are drawn, and its bonds)
  const shown = useMemo<Model>(() => {
    if (!asked) return NO_MODEL;
    const of = new Set(asked.atoms);
    const at = new Map(drawn.atoms.filter((a) => of.has(a.id)).map((a) => [a.id, a]));
    const atoms = model.atoms.filter((a) => of.has(a.id)).map((a) => ({ ...a, x: at.get(a.id)?.x ?? a.x, y: at.get(a.id)?.y ?? a.y }));
    return { atoms, bonds: model.bonds.filter((b) => of.has(b.a) && of.has(b.b)) };
  }, [asked, model, drawn.atoms]);
  const lit = useMemo(() => ({ atoms: new Set(shown.atoms.map((a) => a.id)), bonds: new Set(shown.bonds.map((b) => b.id)) }), [shown]);
  // (and as small and as strong as it is drawn, leaving the page with it: components/litShade)
  const { shown: shaded, atoms, bonds, ...going } = useLitShade(shown, lit);
  const box = useMemo(() => (asked ? structureBox(shown, asked.atoms, style) : null), [asked, shown, style]);

  // (none of it left - undone, taken away: answered none)
  useEffect(() => {
    if (asked && !shown.atoms.length) store.getState().answerAsk(null);
  }, [asked, shown, store]);
  // (the page gone with a question on it: answered none, the turn not left waiting)
  useEffect(() => () => store.getState().answerAsk(null), [store]);

  // (Escape answers none (`escapeOnAsk`): heard before the page lets the selection go with it, which then stays, and the column
  //  with it. In a tab not in front the key is that tab's)
  useEffect(() => {
    if (!asked || !inFront) return;
    const onKey = (e: KeyboardEvent) => {
      const heard = escapeOnAsk(e);
      if (!heard.none || sentByMeno(e)) return;
      store.getState().answerAsk(null);
      if (!heard.taken) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    host.addEventListener("keydown", onKey, true);
    return () => host.removeEventListener("keydown", onKey, true);
  }, [asked, inFront, store, host]);

  // (a press on one of its atoms, let go where it was: a click picks it)
  const pressed = useRef<{ atom: number; x: number; y: number } | null>(null);
  const regions = useMemo<readonly Region[]>(
    () => (asked ? shown.atoms.map((a) => ({ key: `ask:${a.id}`, part: "atom", circle: { x: a.x, y: a.y, diameterPx: 0, size: PICK }, cursor: "pointer" })) : []),
    [asked, shown],
  );
  const on = useMemo<HitHandlers>(() => {
    const atomOf = (key: string) => Number(key.slice(4));
    return {
      hover: (key, _part, over) => (over ? store.getState().setHoveredFromId(atomOf(key)) : store.getState().clearAtomHover()),
      down: (key, _part, e: PagePointer) => {
        pressed.current = { atom: atomOf(key), x: e.screen.x, y: e.screen.y };
        const up = (u: PointerEvent) => {
          window.removeEventListener("pointerup", up, true);
          const p = pressed.current;
          pressed.current = null;
          if (!p || Math.hypot(u.clientX - p.x, u.clientY - p.y) > MOV_PX) return;
          // (the click it ends, and a second one after it, are the pick's: neither lets the selection go nor opens anything on the page)
          store.getState().suppressDoubleClick(DOUBLE_CLICK_MS);
          store.getState().answerAsk(p.atom);
        };
        window.addEventListener("pointerup", up, true);
      },
    };
  }, [store]);

  // (the card, coming as it is asked and going as it is answered: as it last was while it goes)
  const cards = useFaded(asked && box ? [{ key: `ask:${asked.conversation}:${asked.question}`, box, question: asked.question }] : [], (c) => c.key, true);
  const drawnCards = useMemo(() => cards.map((c) => askCardDrawn(c.key, c.item.box, c.item.question, c.opacity)), [cards]);
  useEffect(() => invalidate(), [drawnCards, invalidate]);
  return (
    <>
      <SelectionShade2D shown={shaded} atoms={atoms} bonds={bonds} color={POINTED_SHADE} {...going} />
      <PageLayer shapes={drawnCards.flatMap((c) => c.shapes)} texts={drawnCards.flatMap((c) => c.texts)} regions={regions} on={on} order={RAISED_ORDER} />
    </>
  );
}
