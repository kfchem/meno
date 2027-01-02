import { useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type * as THREE from "three";
import { useEditor, useEditorStore } from "../store";
import { useDrawingStyle } from "../useDrawingStyle";
import { heldShows, HOLD_SPREAD_MS, type Held } from "./held";
import { HeldLight } from "./HeldLight";
import { heldParts, heldReach, type HeldParts } from "./heldGroup";

/**
 * A long press on a thing other than an atom or a bond (`longPress.group`,
 * utils/holdPress): each thing it took lit as a picture is (HeldLight), from
 * the moment it is a long press, the light spreading out from where it was
 * pressed over all of them together, then going - and with them where a drag
 * takes them. Its structures' light is the selection's shade
 * (SelectionShade2D). Before then nothing shows.
 */
export default function HeldGroup2D() {
  const press = useEditor((s) => s.longPress);
  const store = useEditorStore();
  const style = useDrawingStyle();
  const { camera, invalidate } = useThree();
  const partsNow = (of: NonNullable<NonNullable<typeof press>["group"]>["of"]) => heldParts(store.getState(), of, style, (camera as THREE.OrthographicCamera).zoom ?? 1);
  // (what is lit, as it lay then; its time from the first frame drawn of it - none of a press long done as the page is mounted)
  const shown = useRef<{ group: NonNullable<NonNullable<typeof press>["group"]>; parts: HeldParts; reach: number; held?: Held } | null>(null);
  const seen = useRef(press);
  const [now, setNow] = useState(0);
  if (seen.current !== press) {
    seen.current = press;
    const group = press?.group;
    const parts = group && partsNow(group.of);
    shown.current = group && parts?.boxes.length ? { group, parts, reach: heldReach(parts, group.from) } : null;
  }
  useFrame(() => {
    const s = shown.current;
    if (!s) return;
    const t = performance.now();
    s.held ??= { start: t, done: t, let: t + HOLD_SPREAD_MS };
    if (!heldShows(s.held, t)) shown.current = null;
    setNow(t);
    invalidate();
  });
  const s = shown.current;
  if (!s?.held) return null;
  const { held, reach, parts } = s;
  const { from, of } = s.group;
  const boxes = partsNow(of).boxes;
  return (
    <group>
      {boxes.map((b, i) => {
        // (dragged since: the light goes with it)
        const was = parts.boxes[i] ?? b;
        return <HeldLight key={`gx-${i}`} b={b} at={{ x: from.x + b.x0 - was.x0, y: from.y + b.y0 - was.y0 }} held={held} now={now} reach={reach} />;
      })}
    </group>
  );
}
