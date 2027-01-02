import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { labelFont } from "../../../../lib/chem/labelFonts";
import { useLabelFontUrl } from "../../../fonts/typefaces";
import { useDrawnLayout } from "./drawnLayoutContext";
import { setAhead } from "./lettersAhead";
import OffPage from "./OffPage";
import { ROUND } from "./roundLight";
import { RoundMaterial } from "./RoundMaterial";
import { TextBatch } from "./textBatch";
import { UNDER_INK } from "../pageGl/levels";
import { useIdleStart } from "./warmShaders";

/**
 * What a drawing is drawn with made ready before the first is drawn
 * (docs/WORKSPACE.md, *Drawn by WebGL*, *Shaders made ready*), as
 * WarmShaders3D does for molecules in 3D. A drawing's bonds and their caps
 * have their shaders from the start (components/instances
 * `whiteInstances`); what comes only with a drawing is made here, off the
 * page (OffPage). The letters labels are written in - every element
 * symbol's, the digits, the charges' signs (`WARM_LETTERS`) - are set as
 * soon as the page has drawn its first frame and its typeface is read, in
 * that typeface and as Labels2D sets its labels (`TextBatch`): the text
 * library reads the typeface and makes each letter's shape once, off the
 * page's thread, so that the first structure put down finds them made and
 * is drawn with its letters from its first frame, as every later one is.
 * Once the page is idle, the label and a plain disc, as the parts drawn
 * over a drawing are, are compiled - after a frame of the page's, never in
 * it; again as the typeface changes. Kept, unseen, so that its shaders are
 * kept: the first drawing draws with them, never waiting a frame on a
 * shader made for it. And from then on, a few at a time while the page is
 * idle, the runs labels are made of are set in it (./lettersAhead).
 */
export default function WarmShaders2D() {
  const idle = useIdleStart();
  const drawn = usePageDrawn();
  return drawn ? <Warmed idle={idle} /> : null;
}

/**
 * The letters a label is written in, made ready as the page starts: every letter of the element symbols, upper and lower
 * case; the digits of counts, isotopes and charges; the charges' signs, as a label writes them (lib/chem/layout2d), and
 * the brackets of a group's. A letter's shape is made once at one size and drawn at every size - a count's, a charge's -
 * from it.
 */
export const WARM_LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+-\u2212()[]";
const ITEM = {};
/** A picture of nothing, for the shader of what has one. */
const BLANK = new THREE.DataTexture(new Uint8Array(4), 1, 1);
BLANK.colorSpace = THREE.SRGBColorSpace;
BLANK.needsUpdate = true;

/** Whether the page has drawn its first frame since it started: what is made after it never in the way of it. */
function usePageDrawn(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setOn(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return on;
}

function Warmed({ idle }: { idle: boolean }) {
  const { opts } = useDrawnLayout();
  const font = useLabelFontUrl(opts.fontFamily ?? "Arial", false);
  const invalidate = useThree((st) => st.invalidate);
  // (the batch Labels2D draws its labels by, with one label of every letter: its shader the labels', its letters theirs)
  const batch = useMemo(() => (font === null ? null : new TextBatch(font, 30, () => invalidate())), [font, invalidate]);
  useEffect(() => () => batch?.dispose(), [batch]);
  const [set, setSet] = useState<TextBatch | null>(null);
  useLayoutEffect(() => {
    if (!batch) return;
    // (the letters, as a label's run is: in the page's typeface, any no typeface of Meno's has as a label shows it)
    const text = labelFont(opts.fontFamily).shown(WARM_LETTERS);
    batch.set("warm", ITEM, [{ text, x: 0, y: 0, size: 1, color: "black", italic: false, bold: false }], 1);
    // (compiled once its letters are set: what it is drawn with is then as a label's is)
    const check = () => {
      if (!batch.setting()) setSet(batch);
    };
    const stop = batch.onSynced(check);
    check();
    return stop;
  }, [batch, opts.fontFamily]);
  const ready = idle && !!batch && set === batch;
  useEffect(() => (ready ? setAhead(font!, opts.fontFamily) : undefined), [ready, font, opts.fontFamily]);
  return (
    <OffPage ready={ready} again={batch}>
      {batch && <primitive object={batch.root} />}
      <mesh>
        <circleGeometry args={[1, 8]} />
        <meshBasicMaterial transparent />
      </mesh>
      {/* (what a picture or a PDF is drawn with while it comes or goes, plain and with its picture: one at a time does, so that nothing else keeps their shaders) */}
      <mesh>
        <circleGeometry args={[1, 8]} />
        <meshBasicMaterial transparent toneMapped={false} />
      </mesh>
      <mesh>
        <circleGeometry args={[1, 8]} />
        <meshBasicMaterial map={BLANK} transparent toneMapped={false} />
      </mesh>
      {/* (the lights of pointing and choosing, their corners round - ./roundLight: one let through, and the selection's shade, opaque) */}
      <mesh geometry={ROUND}>
        <RoundMaterial transparent toneMapped={false} />
      </mesh>
      <mesh geometry={ROUND}>
        <RoundMaterial {...UNDER_INK} toneMapped={false} />
      </mesh>
    </OffPage>
  );
}
