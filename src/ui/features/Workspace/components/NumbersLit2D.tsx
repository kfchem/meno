import * as THREE from "three";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { useThree } from "@react-three/fiber";
import type { CaptionPlaces } from "../../../../lib/chem/captions";
import { COLORS } from "../../../theme/colors";
import { levelStep, restingAt } from "./ringTiming";
import { useEditor } from "../store";
import { letterBoxes, type NumbersLit } from "../utils/numbersLit";
import { useLitShade } from "./litShade";
import { NO_RAYCAST, usePartFrame } from "./partFrames";
import SelectionShade2D from "./SelectionShade2D";
import { ROUND, roundLight } from "./roundLight";
import { POINTED_SHADE } from "./selectionShade";

/** How strongly the light behind lit letters shows: text's (docs/LOOK.md, *Highlights*). */
const LETTERS = 0.3;
/** Where a lit compound's shade lies: under what a conversation changed, and the selection's own. */
const DEPTH = { disc: -0.0475, band: -0.0485 } as const;

/** The compounds whose numbers in words are chosen, lit as a structure pointed at is, coming and going as that does. */
export const CompoundsLit2D = memo(function CompoundsLit2D({ lit }: { lit: NumbersLit }) {
  const model = useEditor((s) => s.model);
  const { shown, atoms, bonds, ...going } = useLitShade(model, lit);
  return <SelectionShade2D shown={shown} atoms={atoms} bonds={bonds} color={POINTED_SHADE} depth={DEPTH} {...going} />;
});

/**
 * The light behind the letters `lit` ("3-5 8-10") of words set as `places`,
 * about their middle: each number's comes into view and goes. Nothing is
 * there, nor asked for a frame, once none shows.
 */
export function NumbersLit2D({ places, fs, lit }: { places: CaptionPlaces; fs: number; lit: string }) {
  // (those shown: the lit, and any on its way out)
  const [shown, setShown] = useState<readonly string[]>([]);
  const now = lit ? lit.split(" ") : [];
  if (now.some((k) => !shown.includes(k))) setShown([...new Set([...shown, ...now])]);
  return (
    <>
      {shown.map((k) => (
        <NumberLit key={k} boxes={letterBoxes(places, k, fs)} on={now.includes(k)} gone={() => setShown((s) => s.filter((x) => x !== k))} />
      ))}
    </>
  );
}

function NumberLit({ boxes, on, gone }: { boxes: ReturnType<typeof letterBoxes>; on: boolean; gone: () => void }) {
  const invalidate = useThree((st) => st.invalidate);
  const light = useMemo(() => roundLight(new THREE.MeshBasicMaterial({ color: COLORS.highlight, transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false })), []);
  useEffect(() => () => light.dispose(), [light]);
  useEffect(() => invalidate(), [on, invalidate]);
  const lit = useRef(restingAt(0));
  usePartFrame((_, dt) => {
    if (!levelStep(lit.current, on ? LETTERS : 0, dt)) return on ? undefined : gone();
    light.opacity = lit.current.at;
    invalidate();
  });
  return (
    <>
      {boxes.map((b, i) => (
        <mesh key={i} args={[ROUND, light]} position={[(b.x0 + b.x1) / 2, b.y, 0]} scale={[b.x1 - b.x0, b.h, 1]} renderOrder={5} raycast={NO_RAYCAST} />
      ))}
    </>
  );
}
