import { Children, isValidElement, Suspense, type ReactElement, type ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { STYLE_3D } from "../../../../lib/chem/style3d";
import { mountedOn } from "./pageMounted.fixture";
import PagePlaced from "../pageGl/PagePlaced";
import type { EditorState, Molecule3D } from "../store/types";
import CalcList3D from "./CalcList3D";
import Molecules3D from "./Molecules3D";

// One of a calculation's lists open under a molecule in 3D (CalcList3D), closed or another opened in its place (docs/LOOK.md, *Motion*:
// what goes, goes as it came): mounted on the page, the HTML under its chip kept as it is asked for, none of it drawn.

vi.mock("../../../../lib/calc/workers", () => ({ readerClient: () => Promise.reject(new Error("no workers in tests")) }));
vi.mock("./WarmShaders3D", () => ({ default: () => null }));
vi.mock("../utils/occlusions", async (actual) => ({ ...(await actual<object>()), askOcclusion: () => new Promise(() => undefined) }));
/** All the HTML asked for since it was last looked at. */
const given = vi.hoisted(() => ({ html: [] as unknown[] }));
vi.mock("./PageHtml", () => ({ default: ({ children }: { children: unknown }) => (given.html.push(children), null) }));
vi.mock("../pageGl/PageShapes", async (whole) => ({ ...(await whole<object>()), default: () => null }));
vi.mock("../pageGl/PageTexts", () => ({ default: () => null }));
vi.mock("../pageGl/PagePolys", () => ({ default: () => null }));
vi.mock("../pageGl/PageIcons", () => ({ default: () => null }));
vi.mock("./PageTip", () => ({ default: () => null }));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

type Has = { children?: ReactNode; className?: string; inert?: boolean; title?: string; list?: { label: string } };
/** Each list in the HTML last asked for that has any, and what holds it. */
function lists(): { label: string; goes: boolean; held: Has }[] {
  const found: { label: string; goes: boolean; held: Has }[] = [];
  const go = (node: ReactNode, held: Has) =>
    Children.forEach(node, (c) => {
      if (!isValidElement(c)) return;
      const el = c as ReactElement<Has>;
      if (el.type === CalcList3D) found.push({ label: el.props.list!.label, goes: !!held.className?.includes("meno-fade-out"), held });
      else go(el.props.children, el.props);
    });
  for (const html of given.html.splice(0).reverse()) if (!found.length) go(html as ReactNode, {});
  return found;
}

const list = (id: string, label: string) => ({ on: "list", id, group: label, label, columns: [{ label: "Mode" }], rows: [{ cells: ["1"], move: [0, 0, 0, 0, 0, 0] }] });
const molecule = {
  id: 1,
  title: "Two",
  atoms: [{ el: "O", x: 0, y: 0, z: 0 }, { el: "H", x: 0.9, y: 0, z: 0 }],
  bonds: [{ a1: 0, a2: 1, order: 1 }],
  at: { x: 0, y: 0 },
  calc: { source: "made-up", results: [list("modes", "Vibrations"), list("orbitals", "Orbitals")] },
} as unknown as Molecule3D;

it("a molecule's list closed, or another opened in its place, fades where it was, and takes no press meanwhile", async () => {
  const page = await mountedOn(() => (
    <PagePlaced>
      <Suspense fallback={null}>
        <Molecules3D style={STYLE_3D} />
      </Suspense>
    </PagePlaced>
  ), (e) => {
    throw e;
  });
  vi.stubGlobal("document", undefined);
  const open = (id: string | null) => {
    const lists3d: EditorState["lists3d"] = id ? { 1: { list: id, row: null, pointed: null } } : {};
    return page.does(() => page.store.setState((s) => ({ ...s, lists3d })));
  };
  const gone = () => page.does(() => new Promise<void>((r) => setTimeout(r, 200)));
  await page.does(() => page.store.setState((s) => ({ ...s, molecules3d: [molecule] })));
  await open("modes");
  expect(lists().map((l) => [l.label, l.goes])).toEqual([["Vibrations", false]]);
  await open("orbitals");
  expect(lists().map((l) => [l.label, l.goes])).toEqual([["Vibrations", true], ["Orbitals", false]]);
  await gone();
  expect(lists().map((l) => l.label)).toEqual(["Orbitals"]);
  await open(null);
  expect(lists().map((l) => [l.label, l.goes, l.held.inert, l.held.className!.includes("pointer-events-none")])).toEqual([["Orbitals", true, true, true]]);
  await gone();
  expect(lists()).toEqual([]);
  await page.unmount();
});
