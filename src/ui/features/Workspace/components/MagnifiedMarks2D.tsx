import { useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { magnifiedOfAtom, structuresOf } from "../../../../lib/chem/magnified2d";
import { drawnBox } from "../../../../utils/importers";
import { DURATION, follow } from "../../../theme/motion";
import { useEditor, useEditorStore } from "../store";
import type { Model } from "../store/types";
import { magnifiedMarkShift } from "../utils/cornerMarks";
import { figureNotesKey, figureNotesOf } from "../utils/figureNotes";
import { layoutNotesKey, layoutNotesOf } from "../utils/layoutNotes";
import MagnifiedMark from "./MagnifiedMark";
import PageHtml from "./PageHtml";

/** How a mark at a structure's top right follows it as it moves: the time constant, in seconds. */
export const MARK_TAU = 0.12;

/**
 * The marks of the structures in 2D shown magnified (docs/WORKSPACE.md,
 * *Magnified display*): how large each is shown - "150 %" - at its top
 * right, while it is hovered or selected, or its mark is in use; after the
 * sign of a structure with a notice (FigureNotes2D), the two in one row.
 */
export default function MagnifiedMarks2D() {
  const model = useEditor((s) => s.model);
  const shown = useMemo(
    () =>
      structuresOf(model.atoms, model.bonds).flatMap((group) => {
        const k = magnifiedOfAtom(model.atoms[group[0]]);
        return k === 1 ? [] : [{ k, atoms: new Set(group.map((i) => model.atoms[i].id)) }];
      }),
    [model],
  );
  // (the atoms of the structures with a notice's mark - read from a figure, or left marked by the layout: worked out again only as those change)
  const notesKey = useMemo(() => `${figureNotesKey(model)}#${layoutNotesKey(model)}`, [model]);
  const held = useRef<{ key: string; atoms: ReadonlySet<number> } | null>(null);
  if (held.current?.key !== notesKey) held.current = { key: notesKey, atoms: new Set([...figureNotesOf(model), ...layoutNotesOf(model)].flatMap((n) => [...n.atoms])) };
  const signed = held.current.atoms;
  return (
    <>
      {shown.map((s) => (
        <MagnifiedMark2D key={[...s.atoms][0]} model={model} k={s.k} atoms={s.atoms} signed={[...s.atoms].some((id) => signed.has(id))} />
      ))}
    </>
  );
}

function MagnifiedMark2D({ model, k, atoms, signed }: { model: Model; k: number; atoms: ReadonlySet<number>; signed: boolean }) {
  const store = useEditorStore();
  const { invalidate } = useThree();
  const [active, setActive] = useState(false);
  const near = useEditor((s) => {
    const { atomId, bondId } = s.hovered;
    if (atomId != null && atoms.has(atomId)) return true;
    if (bondId != null && s.model.bonds.some((b) => b.id === bondId && atoms.has(b.a))) return true;
    for (const id of atoms) if (s.sel.atoms.has(id)) return true;
    return false;
  });
  // (its top right as it is drawn, its labels and all)
  const corner = useMemo(() => {
    const box = drawnBox({ atoms: model.atoms.filter((a) => atoms.has(a.id)), bonds: model.bonds.filter((b) => atoms.has(b.a) && atoms.has(b.b)) });
    return { x: box.maxX, y: box.maxY };
  }, [model, atoms]);
  const group = useRef<THREE.Group>(null!);
  const at = useRef<{ x: number; y: number } | null>(null);
  useFrame((_, dt) => {
    const step = Math.min(dt, 1 / 20);
    const was = at.current;
    at.current = was ? { x: follow(was.x, corner.x, step, MARK_TAU), y: follow(was.y, corner.y, step, MARK_TAU) } : { ...corner };
    if (Math.abs(at.current.x - corner.x) > 1e-3 || Math.abs(at.current.y - corner.y) > 1e-3) invalidate();
    group.current.position.set(at.current.x, at.current.y, 0);
  });
  const on = near || active;
  return (
    <group ref={group}>
      <PageHtml zIndexRange={[35, 25]}>
        <div
          style={{
            transform: magnifiedMarkShift(signed),
            transition: `opacity 150ms var(--ease-meno), transform ${DURATION.base * 1000}ms var(--ease-meno)`,
            opacity: on ? 1 : 0,
            pointerEvents: on ? "auto" : "none",
          }}
        >
          <MagnifiedMark k={k} onActive={setActive} onSet={(to, gesture) => store.getState().setMagnified([[...atoms][0]], [], to, gesture)} />
        </div>
      </PageHtml>
    </group>
  );
}
