import * as THREE from "three";
import { Suspense, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { arrowsAsLaid, wordsAsLaid } from "../utils/arrowWords";
import { wordsSet } from "../../../../lib/chem/captions";
import { labelSetOf } from "../../../../lib/chem/layout2d";
import { layoutByStructure, structureLayouts } from "../../../../lib/chem/layoutStructures";
import { linkOutlines, pushMeasures, pushOutlines } from "../../../../lib/chem/pushArrow";
import { schemePieces } from "../../../../lib/chem/reactionScheme";
import { linkHeads, relationAtoms } from "../../../../lib/chem/relation";
import { linkMeasures } from "../../../../lib/chem/relationArrow";
import { COLORS } from "../../../theme/colors";
import { DURATION, EASE, EASE_LEAVE, eased } from "../../../theme/motion";
import type { Gone } from "../conversation/changesSaid";
import { layoutAtomOf, layoutBonds } from "../layoutOptions";
import { useEditor } from "../store";
import type { Bond } from "../store/types";
import { useDrawingStyle } from "../useDrawingStyle";
import { linkShapes } from "../utils/links";
import { orbitalShapes } from "../utils/orbitals";
import { pushShapes } from "../utils/pushes";
import { refPageOf } from "../utils/relations";
import { endAtomsOf } from "../utils/appear";
import { Bonds2D } from "./Bonds2D";
import { DrawnLayoutContext, useDrawnLayout } from "./drawnLayoutContext";
import { FAINT, goneShown, type GoneShown } from "./conversationLit";
import JoinCaps2D from "./JoinCaps2D";
import { fadeLetters } from "./labelFade";
import { Texts2D, WholeTexts2D } from "./Labels2D";
import { LobesStill } from "./Lobes2D";
import Wedges2D from "./Wedges2D";

/** Under the drawing, over the light of what a conversation changed (ConversationLit2D). */
const FAINT_DEPTH = -0.02;

/**
 * What a conversation deleted, drawn faint where it stood - its atoms, bonds and labels, its arrows, "+" signs, words, arrows between
 * atoms and orbitals - till its changes are kept or discarded (docs/CONVERSATIONS.md, *Keep and Discard*): eased from as it stood to faint as it goes,
 * and out of view once kept. Discarded, it is back on the page, which draws it from as faint as this to whole (components/DrawnLayout), and
 * this goes with it - but not before the page draws it: held there for its letters, it is this drawing's still. What the person put back
 * since - an undo - is not drawn twice. Nothing of it is taken hold of: a picture only.
 */
export default function ConversationGone2D() {
  const talking = useEditor((s) => s.talking);
  const model = useEditor((s) => s.model);
  const relations = useEditor((s) => s.relations);
  const arrows = useEditor((s) => s.arrows);
  const pluses = useEditor((s) => s.pluses);
  const captions = useEditor((s) => s.captions);
  const brought = useEditor((s) => s.brought);
  const { held } = useDrawnLayout();
  const shown = useRef(new Map<string, GoneShown>());
  const now = performance.now();
  // (each conversation's: come as it deletes, kept a while as it goes once kept or discarded)
  const list = shown.current;
  goneShown(list, talking, now, held);
  // (what of it is still gone from the page: what came back - an undo, Discard - is the page's to draw, but what is held there, and what came with that)
  const still = useMemo(() => {
    const waits = (atom: number | undefined) => atom != null && !!held?.has(atom);
    const has = <T extends { id: number }>(xs: readonly T[] | undefined, waiting?: (x: T) => boolean) => new Set((xs ?? []).filter((x) => !held?.size || !waiting?.(x)).map((x) => x.id));
    const ends = held?.size ? new Map(model.bonds.map((b) => [b.id, b])) : new Map<number, Bond>();
    const cameWith = (kind: string) => (x: { id: number }) => waits(brought.get(`${kind}:${x.id}`));
    return {
      atoms: has(model.atoms, (a) => waits(a.id)),
      bonds: has(model.bonds, (b) => waits(b.a) || waits(b.b)),
      relations: has(relations, (r) => endAtomsOf(r, ends).some(waits)),
      arrows: has(arrows, cameWith("arrow")),
      pluses: has(pluses, cameWith("plus")),
      captions: has(captions, cameWith("caption")),
    };
  }, [model, relations, arrows, pluses, captions, brought, held]);
  return (
    <>
      {[...list.values()].map((s) => (
        <GonePart key={s.key} shown={s} still={still} />
      ))}
    </>
  );
}

type Still = { atoms: Set<number>; bonds: Set<number>; relations: Set<number>; arrows: Set<number>; pluses: Set<number>; captions: Set<number> };

/** One conversation's gone part, laid as it stood - each label as the whole structure drew it - and drawn faint. */
function GonePart({ shown, still }: { shown: GoneShown; still: Still }) {
  const { opts, laidAt } = useDrawnLayout();
  const style = useDrawingStyle();
  const invalidate = useThree((s) => s.invalidate);
  const { gone } = shown;
  // (what of it is still gone, by id: laid again only as that changes - not as the page does)
  const leftNow = {
    atoms: gone.atoms.filter((a) => !still.atoms.has(a)),
    bonds: gone.bonds.filter((b) => !still.bonds.has(b)),
    relations: gone.relations.filter((r) => !still.relations.has(r)),
    arrows: gone.arrows.filter((a) => !still.arrows.has(a)),
    pluses: gone.pluses.filter((p) => !still.pluses.has(p)),
    captions: gone.captions.filter((c) => !still.captions.has(c)),
  };
  const leftKey = JSON.stringify(leftNow);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- leftKey: what is left, the same while it is
  const left = useMemo(() => leftNow, [leftKey]);
  const value = useMemo(() => {
    const was = gone.was;
    const atoms = new Set(left.atoms);
    const bonds = new Set(left.bonds);
    const goneRelations = (was.relations ?? []).filter((r) => left.relations.includes(r.id));
    // (the structures it took from, whole as they stood: what its labels and its arrows between atoms are laid on)
    const at = refPageOf(was.model);
    const ends = new Set([...was.model.bonds.filter((b) => bonds.has(b.id)).flatMap((b) => [b.a, b.b]), ...goneRelations.flatMap((r) => relationAtoms(r, at) ?? [])]);
    const touched = structureOf(was.model, new Set([...atoms, ...ends]));
    const wholeAtoms = was.model.atoms.filter((a) => touched.has(a.id)).map((a) => layoutAtomOf(a));
    const wholeIndex = new Map(wholeAtoms.map((a, i) => [a.id, i]));
    const wholeBonds = layoutBonds(was.model.bonds.filter((b) => touched.has(b.a) && touched.has(b.b)), wholeIndex);
    const whole = layoutByStructure(wholeAtoms, wholeBonds, opts, laidAt, structureLayouts());
    // (what is drawn: the bonds that went, between the atoms they joined)
    const drawnAtoms = was.model.atoms.filter((a) => atoms.has(a.id) || ends.has(a.id)).map((a) => layoutAtomOf(a));
    const index = new Map(drawnAtoms.map((a, i) => [a.id, i]));
    const drawnBonds = layoutBonds(was.model.bonds.filter((b) => bonds.has(b.id)), index);
    const layout = layoutByStructure(drawnAtoms, drawnBonds, opts, laidAt, structureLayouts());
    // (the labels of the atoms that went, as the whole drew them; its charges and dots with them)
    const texts = whole.texts.filter((t) => {
      const i = t.atom ?? t.markOf;
      return i != null && atoms.has(wholeAtoms[i]?.id);
    });
    // (its arrows and "+" signs, and its arrows between atoms - laid on the whole as they stood)
    const scheme = schemePieces({ arrows: arrowsAsLaid(was, opts).filter((a) => left.arrows.includes(a.id)), pluses: was.pluses.filter((p) => left.pluses.includes(p.id)) }, style, NOMINAL_BOND_LENGTH);
    const lm = linkMeasures(style, NOMINAL_BOND_LENGTH);
    const pm = pushMeasures(style, NOMINAL_BOND_LENGTH);
    const links = linkShapes(goneRelations, wholeAtoms, was.model.bonds, whole, opts, opts.fontPx, lm).map((x) => ({
      outlines: linkOutlines(x.shape, linkHeads(x.push), x.push.shape?.head === "filled" ? "full" : "open", !!x.push.shape?.dash, lm),
      color: x.push.color ?? style.linkArrowColor,
    }));
    const pushes = pushShapes(goneRelations, wholeAtoms, was.model.bonds, whole, opts, opts.fontPx, pm).map((x) => ({ outlines: pushOutlines(x.shape, !!x.push.shape?.half, pm), color: x.push.color }));
    const polys = [
      ...layout.polys,
      ...scheme.map((p) => ({ points: p.points, ...(p.color ? { color: p.color } : {}) })),
      ...[...links, ...pushes].flatMap((x) => x.outlines.map((points) => ({ points, ...(x.color ? { color: x.color } : {}) }))),
    ];
    // (its words, each set as the page sets it)
    const set = labelSetOf(opts);
    const words = wordsAsLaid(was, opts).filter((c) => left.captions.includes(c.id)).map((c) => ({ c, items: wordsSet(c, opts, set, { x: 0, y: 0 }).items }));
    const lobes = orbitalShapes(goneRelations, wholeAtoms, was.model.bonds, whole, opts, opts.fontPx, NOMINAL_BOND_LENGTH);
    return { drawn: { atoms: drawnAtoms, bonds: drawnBonds, opts, layout: { ...layout, texts, polys }, laidAt }, words, lobes };
  }, [gone, left, opts, laidAt, style]);
  const group = useRef<THREE.Group>(null!);
  const level = useRef(1);
  // (as it went: from as it stood to faint; once kept, out of view from as faint as it was - eased, as all that comes and goes)
  const leaving = useRef<{ at: number; from: number } | null>(null);
  useFrame(() => {
    // (gone within this very frame: the drawing's own step, before it, draws the page again)
    if (!group.current) return;
    const now = performance.now();
    if (shown.out != null && leaving.current?.at !== shown.out) leaving.current = { at: shown.out, from: level.current };
    const going = leaving.current;
    const t = Math.min(1, (now - (going ? going.at : shown.came)) / (DURATION.base * 1000));
    level.current = going ? going.from * (1 - eased(EASE_LEAVE, t)) : 1 + (FAINT - 1) * eased(EASE, t);
    // (each of its inks as strong as that: the drawing's own thinning of a line kept - components/drawnInk)
    group.current.traverse((o) => {
      // (a label drawn one by one, where the renderer batches none: its letters as strong - those batched are told by `opacity`)
      if ("fillOpacity" in o) return fadeLetters(o, level.current);
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (!m || Array.isArray(m)) return;
      const was = m.userData.inkWas as { opacity: number; transparent: boolean } | undefined;
      if (was) {
        was.opacity = level.current;
        was.transparent = true;
      }
      if (!m.transparent) {
        m.transparent = true;
        m.needsUpdate = true;
      }
      m.opacity = level.current;
    });
    group.current.visible = level.current > 1e-3;
    if (t < 1) invalidate();
  });
  return (
    <group ref={group} position={[0, 0, FAINT_DEPTH]}>
      <DrawnLayoutContext.Provider value={value.drawn}>
        <Bonds2D />
        <JoinCaps2D />
        <Wedges2D />
        <LobesStill drawn={value.lobes} ink={opts.bondColor ?? COLORS.bond} width={opts.lineWidthPx} />
        <Suspense fallback={null}>
          <Texts2D texts={value.drawn.layout.texts} fade={false} opacity={level} />
          {value.words.map(({ c, items }) => (
            <group key={c.id} position={[c.x, c.y, 0]}>
              <WholeTexts2D texts={items} family={c.font} opacity={level} />
            </group>
          ))}
        </Suspense>
      </DrawnLayoutContext.Provider>
    </group>
  );
}

/** The atoms of the structures holding any of `atoms`, whole: bonded one way or another. */
function structureOf(model: Gone["was"]["model"], atoms: ReadonlySet<number>): Set<number> {
  const next = new Map<number, number[]>();
  for (const b of model.bonds) {
    next.set(b.a, [...(next.get(b.a) ?? []), b.b]);
    next.set(b.b, [...(next.get(b.b) ?? []), b.a]);
  }
  const out = new Set(atoms);
  const todo = [...atoms];
  while (todo.length)
    for (const n of next.get(todo.pop()!) ?? [])
      if (!out.has(n)) {
        out.add(n);
        todo.push(n);
      }
  return out;
}
