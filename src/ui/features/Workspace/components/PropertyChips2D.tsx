import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { follow, frameStep } from "../../../theme/motion";
import { useEasedTo } from "../../../theme/opening";
import { CHIP_SHUT, rowsChip, rowsMeasured } from "../pageGl/chips";
import { usePlaced } from "../pageGl/PagePlaced";
import type { HitHandlers } from "../pageGl/PageHits";
import { useEditor, useEditorStore } from "../store";
import { styleOf } from "../../../../lib/chem/style";
import { propertiesFoot } from "../utils/propertiesPlace";
import { propertiesReader, type PropertiesChip } from "../utils/propertiesSaid";
import { lookedAt } from "../store/lookedAt";

/** How gently a chip follows the foot of its structure as an edit moves it, in seconds (as a stack's does: StackChips2D). */
const CHIP_TAU = 0.12;

/** The chip of each structure that shows its properties (utils/propertiesShown), under it and what hangs under it. */
export default function PropertyChips2D() {
  const model = useEditor((s) => s.model);
  const [read] = useState(() => propertiesReader());
  const chips = useMemo(() => read(model), [read, model]);
  return (
    <>
      {chips.map((c) => (
        <PropertyChip2D key={c.atom} chip={c} />
      ))}
    </>
  );
}

function PropertyChip2D({ chip }: { chip: PropertiesChip }) {
  const store = useEditorStore();
  const { invalidate } = useThree();
  const model = useEditor((s) => s.model);
  const captions = useEditor((s) => s.captions);
  const style = useEditor((s) => s.docStyle);
  const key = `properties:${chip.atom}`;
  // (where its atom is, and from there to its foot: carried with the atom, so that it moves as one with its structure)
  const { at, foot } = useMemo(() => propertiesFoot({ model, captions }, chip, styleOf(style)), [chip, model, captions, style]);
  const anchor = useRef<THREE.Group>(null);
  const [there, setThere] = useState(false);
  useEffect(() => setThere(true), []);
  const from = useRef<{ x: number; y: number } | null>(null);
  useFrame((_, dt) => {
    const k = frameStep(dt);
    const was = from.current;
    from.current = was ? { x: follow(was.x, foot.x, k, CHIP_TAU), y: follow(was.y, foot.y, k, CHIP_TAU) } : { ...foot };
    if (Math.abs(from.current.x - foot.x) > 1e-3 || Math.abs(from.current.y - foot.y) > 1e-3) invalidate();
    anchor.current?.position.set(at.x + from.current.x, at.y + from.current.y, 0);
  });
  const [part, setPart] = useState<string | null>(null);
  const measured = useMemo(() => rowsMeasured(chip.rows), [chip.rows]);
  const size = { width: useEasedTo(measured.width), height: useEasedTo(measured.height) };
  const look = { opacity: useEasedTo(part ? 1 : CHIP_SHUT.opacity), fill: useEasedTo(part ? 1 : CHIP_SHUT.fill) };
  const on: HitHandlers = {
    hover: (_k, p, isOn) => setPart((was) => (isOn ? p : was === p ? null : was)),
    menu: (_k, p, e) => {
      const lines = chip.rows.flatMap((r) => (r.copy ? [r.copy] : []));
      const row = chip.rows.find((r) => r.key === p)?.copy;
      store.getState().setWorkflowView({
        workflowMenu: {
          kind: "chip",
          id: null,
          clientX: e.screen.x,
          clientY: e.screen.y,
          lines,
          properties: { at: row ? lines.indexOf(row) : -1, all: chip.rows.map((r) => r.line).join("\n"), ...(lookedAt(store) ? {} : { atom: chip.atom }) },
        },
      });
    },
  };
  usePlaced(there && anchor.current ? { key, anchor: anchor.current, control: true, eased: "whole", draw: (p) => rowsChip(key, chip.rows, p, size, look), on } : null);
  return <group ref={anchor} />;
}
