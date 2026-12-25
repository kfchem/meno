import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { useAppSettings } from "../../../lib/settings/appSettings";
import { OKABE_ITO_SET } from "../../../lib/chem/palette";
import ColourCard from "./ColourCard";
import PenCard from "./PenCard";
import { EditorProvider } from "./store";
import { addMolecule3d, addShape, createWorkspaceDocument } from "./document";
import { withTool } from "./utils/penTool";

// Vitest runs in Node, with no page to mount on: the cards as the server's
// renderer writes them, as they first show.

const YELLOW = "#f0e442";

/** The buttons of the group named `name` in `html`: each one's label, and whether it is disabled. */
function swatches(html: string, name: string): { label: string; disabled: boolean }[] {
  // (the group itself: the card is called "Colour" too)
  const start = html.indexOf(`role="group" aria-label="${name}"`);
  expect(start, name).toBeGreaterThanOrEqual(0);
  const end = html.indexOf('role="group"', start + 1);
  const group = html.slice(start, end < 0 ? undefined : end);
  return [...group.matchAll(/<button([^>]*)>/g)].map(([, attrs]) => ({ label: /aria-label="([^"]*)"/.exec(attrs)?.[1] ?? "", disabled: / disabled=""/.test(attrs) }));
}

describe("Okabe and Ito's yellow, for fills and highlights only", () => {
  // (the server's renderer reads a store as it began - zustand's server snapshot - so Okabe and Ito's set is made the one
  // in use there, and put back after)
  const initial = useAppSettings.getInitialState() as { colours: ReturnType<typeof useAppSettings.getState>["colours"] };
  let was: typeof initial.colours;
  beforeEach(() => {
    was = initial.colours;
    initial.colours = { use: OKABE_ITO_SET.id, sets: [] };
  });
  afterEach(() => {
    initial.colours = was;
  });

  it("is struck through for a part's colour - its lines and letters - and offered for its highlight and a ring's fill", () => {
    const html = renderToString(
      <EditorProvider tabId="colour-card">
        <ColourCard target={{ atoms: [1], bonds: [], rings: ["r"] }} x={0} y={0} within={{ width: 800, height: 600 }} onClose={() => {}} />
      </EditorProvider>,
    );
    const colour = swatches(html, "Colour");
    expect(colour.find((s) => s.label.startsWith(YELLOW))).toEqual({ label: `${YELLOW}, for fills and highlights only`, disabled: true });
    // (every other colour of the set offered there)
    expect(colour.filter((s) => s.disabled)).toHaveLength(1);
    for (const row of ["Highlight", "Fill ring"]) expect(swatches(html, row).find((s) => s.label === YELLOW), row).toEqual({ label: YELLOW, disabled: false });
  });

  it("is struck through for the pen, and offered for the marker", () => {
    const pen = renderToString(<PenCard mode={{ tool: "pen", color: null, width: 1 }} onMode={() => {}} onDone={() => {}} />);
    expect(swatches(pen, "Colour").find((s) => s.label.startsWith(YELLOW))).toEqual({ label: `${YELLOW}, for the marker only`, disabled: true });
    const marker = renderToString(<PenCard mode={{ tool: "marker", color: null, width: 1 }} onMode={() => {}} onDone={() => {}} />);
    expect(swatches(marker, "Colour").find((s) => s.label === YELLOW)).toEqual({ label: YELLOW, disabled: false });
  });

  it("is struck through for a shape's line, and offered for a box's fill", () => {
    const doc = createWorkspaceDocument();
    doc.reset(addShape(doc.getState(), { kind: "rect", x0: 0, y0: 0, x1: 10, y1: 5 }));
    const html = renderToString(
      <EditorProvider tabId="colour-card-shape" document={doc}>
        <ColourCard target={{ atoms: [], bonds: [], rings: [], shapes: [1] }} x={0} y={0} within={{ width: 800, height: 600 }} onClose={() => {}} />
      </EditorProvider>,
    );
    expect(swatches(html, "Line").find((s) => s.label.startsWith(YELLOW))).toEqual({ label: `${YELLOW}, for fills and highlights only`, disabled: true });
    expect(swatches(html, "Fill").find((s) => s.label === YELLOW)).toEqual({ label: YELLOW, disabled: false });
  });

  it("is offered for a chain's ribbon, a band of colour: a row of its own, the one it has now ringed", () => {
    const doc = createWorkspaceDocument();
    const residues = [1, 2].map((seq) => ({ name: "ALA", chain: "A", seq, iCode: "", standard: true }));
    doc.reset(
      addMolecule3d(doc.getState(), {
        atoms: [0, 3.8].map((x) => ({ el: "C", x, y: 0, z: 0 })),
        bonds: [],
        at: { x: 0, y: 0 },
        biopolymer: { names: ["CA", "CA"], residueOf: [0, 1], residues, structure: [null, null] },
        chainsDrawn: { primary: { chains: [{ chain: "A", colour: "#0072b2" }] } },
      }),
    );
    const html = renderToString(
      <EditorProvider tabId="colour-card-ribbon" document={doc}>
        <ColourCard target={{ atoms: [], bonds: [], rings: [], ribbons: { molecule: doc.getState().molecules3d![0].id, chains: ["A"] } }} x={0} y={0} within={{ width: 800, height: 600 }} onClose={() => {}} />
      </EditorProvider>,
    );
    expect(html.match(/role="group"/g)).toHaveLength(1);
    expect(swatches(html, "Ribbon").find((s) => s.label === YELLOW)).toEqual({ label: YELLOW, disabled: false });
    expect(/<button aria-label="#0072b2"[^>]*class="([^"]*)"/.exec(html)?.[1]).toContain("ring-2");
    expect(/<button aria-label="None"[^>]*class="([^"]*)"/.exec(html)?.[1]).not.toContain("ring-2");
  });

  it("gives the pen its own colour when it is taken up with the marker's yellow, and keeps any other", () => {
    expect(withTool({ tool: "marker", color: YELLOW, width: 1 }, "pen", OKABE_ITO_SET)).toEqual({ tool: "pen", color: null, width: 1 });
    expect(withTool({ tool: "marker", color: "#0072b2", width: 1 }, "pen", OKABE_ITO_SET)).toEqual({ tool: "pen", color: "#0072b2", width: 1 });
    expect(withTool({ tool: "pen", color: null, width: 1 }, "marker", OKABE_ITO_SET)).toEqual({ tool: "marker", color: null, width: 1 });
    expect(withTool({ tool: "marker", color: YELLOW, width: 2 }, "eraser", OKABE_ITO_SET)).toEqual({ tool: "eraser", color: YELLOW, width: 2 });
  });
});

describe("the colour card of an orbital", () => {
  /** The rows of the card for the orbitals of `forms`, each on its own atom, and what of the first is given now. */
  const card = (forms: readonly ("s" | "p")[]) => {
    const doc = createWorkspaceDocument();
    const atoms = forms.map((_, i) => ({ id: i + 1, el: "C", x: 2 * i, y: 0, r: 0.9 }));
    doc.reset({ ...doc.getState(), nextId: 9, model: { atoms, bonds: [] }, relations: forms.map((form, i) => ({ id: i + 1, kind: "orbital" as const, ends: [{ atom: i + 1 }], shape: { form, ...(form === "p" ? { way: 90 } : {}) } })) });
    return renderToString(
      <EditorProvider tabId={`colour-card-${forms.join("-")}`} document={doc}>
        <ColourCard target={{ atoms: [], bonds: [], rings: [], pushes: forms.map((_, i) => i + 1) }} x={0} y={0} within={{ width: 800, height: 600 }} onClose={() => {}} />
      </EditorProvider>,
    );
  };
  const rows = (html: string) => [...html.matchAll(/role="group" aria-label="([^"]*)"/g)].map((m) => m[1]);

  it("has a row for each phase, the one filled and the open one; one row where it has one phase", () => {
    expect(rows(card(["p"]))).toEqual(["Filled", "Open"]);
    expect(rows(card(["s", "p"]))).toEqual(["Filled", "Open"]);
    expect(rows(card(["s"]))).toEqual(["Filled"]);
  });
});
