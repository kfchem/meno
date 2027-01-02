/**
 * Which lights have round corners (docs/LOOK.md, *Highlights*): those over what has no form of its own - words, a compound's number
 * in them, a charge. One over a thing that is square is square: a table, a picture, a sheet, a slide, a PDF, a box. Each
 * is mounted and brought to light as it is on the page, and what it drew looked at.
 */
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { captionPlaces } from "../../../../lib/chem/captions";
import { tableText } from "../../../../lib/chem/tableWords";
import { useEditor } from "../store";
import type { EditorState, Model } from "../store/types";
import Captions2D from "./Captions2D";
import CaptionTyping2D from "./CaptionTyping2D";
import { DrawnLayoutProvider } from "./DrawnLayout";
import HeldGroup2D from "./HeldGroup2D";
import { MarkHold } from "./MarkHold2D";
import { NumbersLit2D } from "./NumbersLit2D";
import { mountedOn } from "./pageMounted.fixture";
import Pictures2D from "./Pictures2D";
import { ROUND } from "./roundLight";
import { CORNER } from "./selectionShade";
import Slides2D from "./Slides2D";
import TextSheets2D from "./TextSheets2D";

vi.mock("../../../fonts/typefaces", async (real) => ({ ...(await real<object>()), useLabelFontUrl: () => "a.woff", useCutUrls: () => ({ "": "a.woff" }), useTypefaces: () => 0, useRunFontUrls: () => ({}), needsFallback: () => false }));
vi.mock("@react-three/drei", async (real) => ({ ...(await real<object>()), Text: () => null }));
vi.mock("./Labels2D", async (real) => ({ ...(await real<object>()), WholeTexts2D: () => null }));

const quit: (() => Promise<unknown>)[] = [];
afterEach(async () => {
  for (const f of quit.splice(0)) await f();
  vi.restoreAllMocks();
});

/** How round the corners of each light drawn by `ROUND` in `scene` are. */
function corners(scene: THREE.Object3D): number[] {
  const out: number[] = [];
  scene.traverse((o) => {
    const { geometry, material } = o as THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
    if (geometry !== ROUND) return;
    const shader = { uniforms: {} as Record<string, { value: number }>, vertexShader: "", fragmentShader: "" };
    if (material instanceof THREE.ShaderMaterial) shader.uniforms = material.uniforms;
    else material.onBeforeCompile(shader as never, null as never);
    out.push(shader.uniforms.roundMost.value);
  });
  return out;
}

const long = () => performance.now() - 200;
const TABLE = tableText([["entry", "yield"], ["1", "90"]]);
const EMPTY = { atoms: [], bonds: [], arrows: [], pluses: [], captions: [], pictures: [], pdfs: [], slides: [], shapes: [], inks: [], cycles: [], molecules: [], texts: [], relations: [], conversations: [], marks: [], sets: [], steps: [], wires: [], stacks: [], orbitals: [], pushes: [] };
const held = (st: EditorState, of: object) => st.setPressHold({ start: long(), group: { from: { x: 0, y: 0 }, of: { ...EMPTY, ...of } as never } });
const table = (st: EditorState) => st.addCaption(TABLE, 6, 6, undefined, undefined, undefined, undefined, { grid: {} });
type Case = { draws: (m: Model) => ReactNode; does?: (st: EditorState) => unknown };
const WORDS: Record<string, Case> = {
  "words, pointed at and chosen": { draws: () => <Captions2D />, does: (st) => st.addCaption("reflux", 6, 6) },
  "words being typed": { draws: () => <CaptionTyping2D />, does: (st) => st.setCaptionEdit({ id: null, at: { x: 0, y: 0 } }) },
  "words held with others": { draws: () => <HeldGroup2D />, does: (st) => held(st, { captions: [st.addCaption("reflux", 6, 6)] }) },
  "a compound's number in words": { draws: () => <NumbersLit2D places={captionPlaces("from 12 to 14", 0, 0, 1)} fs={1} lit="5-7" /> },
  "a charge": { draws: (m) => <MarkHold of={{ charge: m.atoms[0].id } as never} at={{ x: 1, y: 1 }} halfW={0.3} halfH={0.2} from={{ x: 0, y: 0 }} em={0.5} own={() => null} />, does: (st) => st.setHoveredMark({ charge: st.model.atoms[0].id } as never) },
};
const SQUARE: Record<string, Case> = {
  "a table": { draws: () => <Captions2D />, does: table },
  "a table held with others": { draws: () => <HeldGroup2D />, does: (st) => held(st, { captions: [table(st)] }) },
  "a picture": { draws: () => <Pictures2D />, does: (st) => st.addPictures([{ name: "a.png", sha256: "1".repeat(64), media: "image/png", width: 40, height: 30 }], { x: 0, y: 0 }).forEach((id) => st.setHoveredPicture(id)) },
  "a sheet of text": { draws: () => <TextSheets2D />, does: (st) => st.addTexts([{ name: "a.txt", text: "words" }], { x: 0, y: 0 }) },
  "a slide": { draws: () => <Slides2D />, does: (st) => st.addSlide({ x: 0, y: 0, w: 16, h: 9 } as never) },
};

/** What is mounted, from when there is a structure on the page. */
function Once({ draws }: { draws: (m: Model) => ReactNode }) {
  const m = useEditor((s) => s.model);
  return m.atoms.length ? <>{draws(m)}</> : null;
}

async function drawn({ draws, does }: Case): Promise<number[]> {
  const errors: unknown[] = [];
  const p = await mountedOn(() => <DrawnLayoutProvider><Once draws={draws} /></DrawnLayoutProvider>, (e) => errors.push(e));
  quit.push(p.unmount);
  // (what a field for typing asks of a browser: nothing drawn, nothing measured)
  const no = () => undefined;
  const part = (): object => ({ style: {}, dataset: {}, addEventListener: no, removeEventListener: no, appendChild: no, setAttribute: no, remove: no, focus: no, setSelectionRange: no });
  vi.stubGlobal("HTMLTextAreaElement", class {});
  vi.stubGlobal("document", { ...part(), createElement: part, body: part(), hasFocus: () => true });
  Object.assign(window, { EditContext: function EditContext() { return new Proxy({}, { get: () => no }); }, setInterval: () => 0, clearInterval: no });
  await p.does(() => void p.store.getState().putRead({ atoms: [{ id: 0, x: 0, y: 0, r: 0.9, el: "C" }, { id: 1, x: 1.5, y: 0, r: 0.9, el: "C" }], bonds: [{ id: 0, a: 0, b: 1, order: 1 }] } as never));
  await p.does(() => void does?.(p.store.getState()));
  await p.does(() => p.store.getState().selectAll());
  for (let k = 0; k < 4; k++) await p.frame();
  expect(errors).toEqual([]);
  return corners(p.three.scene);
}

describe("a light's corners", () => {
  it.each(Object.keys(WORDS))("are round over %s", async (name) => {
    const got = await drawn(WORDS[name]);
    expect(got.length).toBeGreaterThan(0);
    for (const r of got) expect(r).toBe(CORNER);
  });
  it.each(Object.keys(SQUARE))("are square over %s", async (name) => {
    for (const r of await drawn(SQUARE[name])) expect(r).toBe(0);
  });
});
