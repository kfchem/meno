/**
 * Every light with corners is round (docs/LOOK.md, *Highlights*): each component that draws one, mounted and brought to light as it is
 * on the page, drawn into a scene without WebGL, and what it drew looked at - every flat light there has one of ./roundLight's shapes
 * and a material that rounds it, and none is a plain square. (Markdown in the column is not laid out without a browser: ./roundLight.test
 * has it by its source.)
 */
import { createRef, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { COLORS } from "../../../theme/colors";
import { captionPlaces } from "../../../../lib/chem/captions";
import { tableText } from "../../../../lib/chem/tableWords";
import { useEditor } from "../store";
import type { EditorState, Model } from "../store/types";
import Captions2D from "./Captions2D";
import CaptionTyping2D from "./CaptionTyping2D";
import ColumnText from "./ColumnText";
import { DrawnLayoutProvider } from "./DrawnLayout";
import HeldGroup2D from "./HeldGroup2D";
import { HeldLight } from "./HeldLight";
import HoldProgress2D from "./HoldProgress2D";
import { MarkHold } from "./MarkHold2D";
import { NumbersLit2D } from "./NumbersLit2D";
import { pageLength } from "../utils/pageScale";
import { mountedOn } from "./pageMounted.fixture";
import Pdfs2D from "./Pdfs2D";
import { Page, PdfPictures } from "./pdfPictures";
import Pictures2D from "./Pictures2D";
import { isRoundLight } from "./roundLight";
import Selection2D from "./Selection2D";
import { PICKED_POINTED_SHADE, POINTED_SHADE, SELECTION_SHADE } from "./selectionShade";
import Slides2D from "./Slides2D";
import { TableEdges2D } from "./TableEdges2D";
import TextSheets2D from "./TextSheets2D";
import { writingMarks } from "./writing";

vi.mock("../../../fonts/typefaces", async (real) => ({ ...(await real<object>()), useLabelFontUrl: () => "a.woff", useCutUrls: () => ({ "": "a.woff" }), useTypefaces: () => 0, useRunFontUrls: () => ({}), needsFallback: () => false }));
vi.mock("@react-three/drei", async (real) => ({ ...(await real<object>()), Text: () => null }));
vi.mock("./Labels2D", async (real) => ({ ...(await real<object>()), WholeTexts2D: () => null }));

const quit: (() => Promise<unknown>)[] = [];
afterEach(async () => {
  for (const f of quit.splice(0)) await f();
  vi.restoreAllMocks();
});

const LIGHTS = [COLORS.highlight, COLORS.base, COLORS.found, SELECTION_SHADE, POINTED_SHADE, PICKED_POINTED_SHADE].map((c) => new THREE.Color(c).getHex());
type Drawn = THREE.Object3D & { geometry?: THREE.BufferGeometry; material?: THREE.Material | THREE.Material[] };
/** The lights in `scene` that have corners: those drawn round, and those left a plain square, or of a round one's shape and not its material. */
function corners(scene: THREE.Object3D, unseen: boolean): { round: number; square: string[] } {
  const got = { round: 0, square: [] as string[] };
  scene.traverseVisible((o) => {
    const { geometry: g, material: m } = o as Drawn;
    if (!g || !m || Array.isArray(m) || (!m.visible && !unseen)) return;
    const shader = m as THREE.ShaderMaterial;
    const rounds = shader.isShaderMaterial ? !!shader.uniforms.roundMost && shader.vertexShader.includes("roundedAt(position.xy, modelMatrix)") : isRoundLight(m);
    const shaped = !!g.getAttribute("roundTo");
    if (shaped && rounds) return void got.round++;
    const colour = (m as THREE.MeshBasicMaterial).color ?? (shader.uniforms?.uColor?.value as THREE.Color | undefined);
    // (a line of a thing's own edge, as square as the thing is, is no light: a picture's; nor is a caret, two pixels wide at most)
    if (!shaped && Math.min(o.scale.x, o.scale.y) < pageLength(2.5)) return;
    if (shaped || ((o as THREE.Mesh).isMesh && g.getAttribute("position")?.count === 4 && LIGHTS.includes(colour?.getHex?.() ?? -1))) got.square.push(`${o.type} of ${g.getAttribute("position").count}, ${o.scale.x.toFixed(2)} by ${o.scale.y.toFixed(2)}`);
  });
  return got;
}

const SHA = "1".repeat(64);
const BOX = { x0: -2, y0: -1, x1: 2, y1: 1 };
const long = () => performance.now() - 200;
const words = (text: string) => captionPlaces(text, 0, 0, 1);
const none = () => undefined;
type Case = { draws: (m: Model) => ReactNode; does?: (st: EditorState) => unknown; /** Its light is there before it is seen. */ unseen?: true; least?: number };
/** By the file each light is drawn in: what is mounted, what brings it to light, and how many there are at the least. */
const CASES: Record<string, Case> = {
  HeldLight: { draws: () => <HeldLight b={BOX} at={{ x: 0, y: 0 }} held={{ start: long() } as never} now={performance.now()} /> },
  HoldProgress2D: { draws: () => <HoldProgress2D />, does: (st) => st.setPressHold({ atomId: st.model.atoms[0].id, start: long() }) },
  HeldGroup2D: {
    draws: () => <HeldGroup2D />,
    does: (st) => st.setPressHold({ start: long(), group: { from: { x: 0, y: 0 }, of: { ...EMPTY, atoms: st.model.atoms.map((a) => a.id), bonds: st.model.bonds.map((b) => b.id) } as never } }),
  },
  MarkHold2D: { draws: (m) => <MarkHold of={{ charge: m.atoms[0].id } as never} at={{ x: 1, y: 1 }} halfW={0.3} halfH={0.2} from={{ x: 0, y: 0 }} em={0.5} own={() => null} />, does: (st) => st.setHoveredMark({ charge: st.model.atoms[0].id } as never) },
  NumbersLit2D: { draws: () => <NumbersLit2D places={words("from 12 to 14")} fs={1} lit="5-7" /> },
  TableEdges2D: {
    draws: () => <TableEdges2D c={{ id: 1, text: tableText([["entry", "yield"], ["1", "90"]]), grid: {} } as never} fs={0.5} halfW={2} halfH={1} margin={0.1} active toWorld={() => ({ x: 0, y: 0 })} onResizing={none} onPointer={none} onPress={none} />,
    unseen: true,
  },
  Captions2D: { draws: () => <Captions2D />, does: (st) => st.addCaption("reflux", 6, 6) },
  writing: { draws: () => <>{writingMarks({ items: [], places: words("reflux"), shown: words("reflux"), sel: { anchor: 1, head: 4 }, c: null, halfW: 2, halfH: 1 } as never, { fs: 1, lineH: 1.2, ink: "#000000", caretRef: createRef() })}</> },
  Pictures2D: { draws: () => <Pictures2D />, does: (st) => st.addPictures([{ name: "a.png", sha256: SHA, media: "image/png", width: 40, height: 30 }], { x: 0, y: 0 }).forEach((id) => st.setHoveredPicture(id)) },
  Pdfs2D: { draws: () => <PdfPictures><Pdfs2D /></PdfPictures>, does: (st) => st.addPdfs([{ name: "a.pdf", sha256: SHA, pages: [[595, 842]] }], { x: 0, y: 0 }) },
  TextSheets2D: { draws: () => <TextSheets2D />, does: (st) => st.addTexts([{ name: "a.txt", text: "words" }], { x: 0, y: 0 }) },
  Slides2D: { draws: () => <Slides2D />, does: (st) => st.addSlide({ x: 0, y: 0, w: 16, h: 9 } as never) },
  Selection2D: { draws: () => <Selection2D make3d={none} />, does: (st) => st.setBoxSelect({ active: true, kind: "box", points: [{ x: -2, y: -1 }, { x: 2, y: 1 }] }), least: 2 },
  pdfPictures: {
    draws: () => <Page s={{ x: 0, y: 0, w: 4, h: 6 } as never} pt={[400, 600]} lift={0} z={0} now={0} px={0.1} preview={null} tiles={[]} marks={[{ rects: [[10, 10, 90, 20], [10, 30, 60, 40]], color: COLORS.highlight, opacity: 0.3 } as never, { rects: [[10, 50, 90, 90]], color: COLORS.highlight, opacity: 0.3, area: true } as never]} />,
    least: 3,
  },
  ColumnText: { draws: () => <ColumnText text={{ id: 900, name: "a.txt", text: "words found here" }} />, does: (st) => st.setTextFind({ id: 900, q: "found", now: 0 }) },
  CaptionTyping2D: { draws: () => <CaptionTyping2D />, does: (st) => st.setCaptionEdit({ id: null, at: { x: 0, y: 0 } }) },
};
const EMPTY = { atoms: [], bonds: [], arrows: [], pluses: [], captions: [], pictures: [], pdfs: [], slides: [], shapes: [], inks: [], cycles: [], molecules: [], texts: [], relations: [], conversations: [], marks: [], sets: [], steps: [], wires: [], stacks: [], orbitals: [], pushes: [] };

/** What is mounted, from when there is a structure on the page. */
function Once({ draws }: { draws: (m: Model) => ReactNode }) {
  const m = useEditor((s) => s.model);
  return m.atoms.length ? <>{draws(m)}</> : null;
}

describe("a light with corners", () => {
  it.each(Object.keys(CASES))("is round, drawn by %s", async (name) => {
    const { draws, does, unseen = false, least = 1 } = CASES[name];
    const errors: unknown[] = [];
    const p = await mountedOn(() => <DrawnLayoutProvider><Once draws={draws} /></DrawnLayoutProvider>, (e) => errors.push(e));
    quit.push(p.unmount);
    // (what the column's texts and the pictures ask of a browser: nothing drawn, nothing measured)
    const part = (): object => ({ style: {}, dataset: {}, getContext: () => new Proxy({}, { get: (_, k) => (k === "measureText" ? (t: string) => ({ width: 8 * t.length }) : none) }), addEventListener: none, removeEventListener: none, appendChild: none, setAttribute: none, remove: none, focus: none, setSelectionRange: none });
    vi.stubGlobal("HTMLTextAreaElement", class {});
    Object.assign(window, { EditContext: function EditContext() { return new Proxy({}, { get: () => none }); } });
    vi.stubGlobal("document", { ...part(), createElement: part, body: part(), hasFocus: () => true });
    Object.assign(window, { setInterval: () => 0, clearInterval: none });
    await p.does(() => void p.store.getState().putRead({ atoms: [{ id: 0, x: 0, y: 0, r: 0.9, el: "C" }, { id: 1, x: 1.5, y: 0, r: 0.9, el: "C" }], bonds: [{ id: 0, a: 0, b: 1, order: 1 }] } as never));
    await p.does(() => void does?.(p.store.getState()));
    await p.does(() => p.store.getState().selectAll());
    for (let k = 0; k < 4; k++) await p.frame();
    const got = corners(p.three.scene, unseen);
    expect(errors).toEqual([]);
    expect(got.square).toEqual([]);
    expect(got.round).toBeGreaterThanOrEqual(least);
  });
});
