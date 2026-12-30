import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { styleOf } from "../../../../lib/chem/style";
import { readTable } from "../../../../lib/table";
import { createWorkspaceDocument } from "../document";
import { slideAround } from "../presenting/slides";
import { connectStoreToDocument, createEditorStore } from "../store";
import { cardHighOf } from "../workflow/kinds";
import { CARD_W } from "../workflow/look";
import { addStep, addTableSet } from "../workflow/model";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { flattenedCurve } from "../../../../lib/chem/shapes";
import { editorLayoutOptions } from "../layoutOptions";
import { selectedBox } from "./extent";
import { orbitalShapes } from "./orbitals";
import { roomSelected } from "./roomSelected";

function page() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  doc.edit("table", (d) => addTableSet(d, { x: 10, y: 5 }, readTable("name,shift\na,7.26\nb,2.05\n")));
  doc.edit("step", (d) => addStep(d, "conformers", 60, 5));
  const st = () => store.getState();
  st().addBondedPair({ x: -4, y: 0 }, { x: -2, y: 0 });
  st().clearSel();
  return { st, store, room: () => roomSelected(st(), styleOf(st().docStyle)) };
}

it("what is put round what is selected takes a table's room, and a step's: alone, and with what is drawn", () => {
  const { st, room } = page();
  expect(room()).toBeNull();
  const [{ id, x0, y0, x1, y1 }] = st().sets;
  st().selectFlow({ sets: [id], steps: [] });
  expect(room()).toEqual({ x0, y0, x1, y1 });
  // (a slide round it holds it whole)
  const s = slideAround(room()!);
  expect([s.x - s.w / 2 < x0, s.x + s.w / 2 > x1, s.y - s.h / 2 < y0, s.y + s.h / 2 > y1]).toEqual([true, true, true, true]);
  const step = st().steps[0];
  st().selectFlow({ sets: [], steps: [step.id] });
  expect(room()).toEqual({ x0: step.x, x1: step.x + CARD_W, y0: step.y - cardHighOf(step.kind), y1: step.y });
  // (the structure and the table: from the one to the other)
  st().selectFlow({ sets: [id], steps: [] });
  const both = { ...st(), sel: { atoms: new Set(st().model.atoms.map((a) => a.id)), bonds: new Set<number>() } };
  const style = styleOf(st().docStyle);
  const drawn = selectedBox(both, style)!;
  expect(drawn.x1).toBeLessThan(x0);
  expect(roomSelected(both, style)).toEqual({ x0: drawn.x0, x1, y0: Math.min(drawn.y0, y0), y1: Math.max(drawn.y1, y1) });
});

it("a slide, a print frame and a box round what is selected are all put round that room", () => {
  const read = (file: string) => readFileSync(new URL(file, import.meta.url), "utf8");
  const roomBy = (text: string, from: string) => /\b(roomSelected|selectedBox|putAroundSelection)\(/.exec(text.slice(text.indexOf(from) + from.length))?.[1];
  // (a slide and a print frame by one function, which may wait for the part that draws them)
  for (const [row, by] of [["onSlideAround", "putAroundSelection"], ["onPrintFrameAround", "putAroundSelection"], ["onBoxAround", "roomSelected"]]) expect([row, roomBy(read("../Workspace.tsx"), `          ${row}={`)]).toEqual([row, by]);
  expect(roomBy(read("../parts/askedAbout.ts"), "export function putAroundSelection(")).toBe("roomSelected");
});

it("holds the orbitals on what is selected: a p orbital's lobes over and under a bond are in the slide round it, as in an export's picture", () => {
  const { st, store, room } = page();
  const { atoms, bonds } = st().model;
  const pick = (ids: number[]) => store.setState({ sel: { atoms: new Set(ids), bonds: new Set() } });
  pick(atoms.map((a) => a.id));
  const bare = room()!;
  st().addOrbitals("pi", [{ bond: bonds[0].id }]);
  st().addOrbitals("p", [{ atom: atoms[0].id }]);
  pick(atoms.map((a) => a.id));
  const opts = editorLayoutOptions(styleOf(st().docStyle));
  const edges = orbitalShapes(st().relations, st().model.atoms, st().model.bonds, { texts: [] }, opts, opts.fontPx, NOMINAL_BOND_LENGTH).map((o) => o.lobes.flatMap((l) => flattenedCurve(l.curve)));
  expect(edges).toHaveLength(2);
  const ys = edges.flat().map((p) => p.y);
  const b = room()!;
  // (each lobe's edge and half its line in the room; without them it was the bond's alone)
  expect(b.y1).toBeCloseTo(Math.max(...ys) + opts.lineWidthPx / 2, 6);
  expect(b.y0).toBeCloseTo(Math.min(...ys) - opts.lineWidthPx / 2, 6);
  expect(b.y1 - bare.y1).toBeGreaterThan(0.3);
  // (one on atoms that are not selected is not counted)
  pick([atoms[1].id]);
  expect(room()!.y1).toBeLessThan(b.y1 - 0.3);
});
