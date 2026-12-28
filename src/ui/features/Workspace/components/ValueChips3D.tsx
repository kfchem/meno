import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type MutableRefObject } from "react";
import * as THREE from "three";
import { eased } from "../../../theme/motion";
import { valueChipsDrawnOn, ValueChipsGl } from "../pageGl/valueChips";
import { partedValues, VALUE_CHIP, VALUES_APART_PX, type ValueChip } from "../pageGl/valueChip";
import { FRAME_ORDER, pageAt } from "../utils/page";
import { pageScale } from "../utils/pageScale";
import { moleculesAway, talkAwayOf, useAway } from "../presenting/talkAway";
import { useEditorStore } from "../store";
import { OVER_PAGE } from "./Molecule3DView";
import type { ValueDrawn, ValuesBoard } from "./valuesBoard";

const xy = ({ x, y }: THREE.Vector3) => ({ x, y });

/**
 * The measurements' values of every molecule in 3D on the canvas, drawn by
 * the page's WebGL (pageGl/valueChips) - the drawing a picture of them
 * draws too - over the molecules and their marks, under the page's own
 * (pageGl `PAGE_GL_ORDER`): once every molecule has placed its own this
 * frame (FRAME_ORDER `values`), those that run into one another - of one
 * molecule or of several - parted (pageGl/valueChip `partedValues`); each
 * chip's line lit as it is pointed at, eased as its HTML's was. What it drew
 * is kept (`drawn`) for the pointer to find a value by, and for a fit to
 * take in (pageGl/valueChips `valueChipsOn`).
 */
export default function ValueChips3D({ board, drawn }: { board: ValuesBoard; drawn: MutableRefObject<ValueDrawn[]> }) {
  const { gl, camera, size, invalidate } = useThree();
  const chips = useMemo(() => new ValueChipsGl(OVER_PAGE + 5, invalidate), [invalidate]);
  useEffect(() => () => chips.dispose(), [chips]);
  // (each value's line: how lit, and its way there - from, to and since when)
  const lits = useMemo(() => new Map<string, { from: number; to: number; since: number; v: number }>(), []);
  useEffect(() => () => valueChipsDrawnOn(gl.domElement, []), [gl]);
  // (each with its molecule's: seen at none of its strength while the molecule is not there in a talk, its place kept)
  const away = talkAwayOf(useEditorStore());
  const last = useRef<{ molecule: number; chip: ValueChip }[]>([]);
  const at = useMemo(() => new THREE.Vector3(), []);
  const show = () => {
    const { has, placed } = away.now;
    chips.set(
      last.current.map(({ molecule, chip }) => {
        const thing = `molecule:${molecule}`;
        if (has(thing)) return { ...chip, opacity: 0 };
        // (and where the molecule is, while it is on its way to being another)
        const by = placed.get(thing);
        return by ? { ...chip, ...xy(at.set(chip.x, chip.y, 0).applyMatrix4(by)) } : chip;
      }),
    );
  };
  const gone = useRef("");
  useAway((now) => {
    const molecules = moleculesAway(now);
    if (now.resting || molecules === gone.current) return;
    gone.current = molecules;
    show();
  });
  useFrame(() => {
    const values = board.all().filter((v) => v.opacity > 0.05);
    const zoom = (camera as THREE.OrthographicCamera).zoom || 1;
    const page = pageScale(zoom);
    const dy = partedValues(
      values.map((v) => ({ x: v.at.x, y: v.at.y, hx: v.half.x, hy: v.half.y })),
      VALUES_APART_PX * page,
    );
    const now = performance.now() / 1000;
    let easing = false;
    const out: typeof last.current = [];
    const found: ValueDrawn[] = [];
    const boxes: { x0: number; y0: number; x1: number; y1: number }[] = [];
    const keep = new Set<string>();
    values.forEach((v, i) => {
      const x = v.at.x;
      const y = v.at.y + dy[i];
      found.push({ molecule: v.molecule, measure: v.measure, x0: x - v.half.x, y0: y - v.half.y, x1: x + v.half.x, y1: y + v.half.y, opacity: v.opacity });
      const middle = pageAt((x / size.width) * 2 - 1, 1 - (y / size.height) * 2, camera);
      const hx = v.half.x / zoom;
      const hy = v.half.y / zoom;
      boxes.push({ x0: middle.x - hx, y0: middle.y - hy, x1: middle.x + hx, y1: middle.y + hy });
      if (v.field) {
        // (a value being typed: its field, over the canvas, moved as the rest are)
        const parted = Math.round(dy[i] * 2) / 2;
        const tr = parted ? `0 ${parted}px` : "";
        if (v.field.style.translate !== tr) v.field.style.translate = tr;
        return;
      }
      keep.add(v.key);
      const to = v.lit ? 1 : 0;
      let l = lits.get(v.key);
      if (!l) lits.set(v.key, (l = { from: to, to, since: now, v: to }));
      if (l.to !== to) Object.assign(l, { from: l.v, to, since: now });
      l.v = l.from + (l.to - l.from) * eased(VALUE_CHIP.litEase, (now - l.since) / VALUE_CHIP.litSeconds);
      if (l.v !== l.to) easing = true;
      out.push({ molecule: v.molecule, chip: { key: v.key, x: middle.x, y: middle.y, text: v.text, opacity: v.opacity, lit: l.v } });
    });
    for (const k of [...lits.keys()]) if (!keep.has(k)) lits.delete(k);
    last.current = out;
    show();
    gone.current = moleculesAway(away.now);
    chips.view(zoom, gl.getPixelRatio());
    drawn.current = found;
    valueChipsDrawnOn(gl.domElement, boxes);
    if (easing) invalidate();
  }, FRAME_ORDER.values);
  return <primitive object={chips.root} />;
}
