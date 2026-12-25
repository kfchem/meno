import { describe, expect, it } from "vitest";
import { mixedEntry } from "../../../../test/mixedEntry";
import { STYLE_3D } from "../../../../lib/chem/style3d";
import { chainRuns } from "../../../../lib/chem/biopolymer";
import { atomSaid } from "../../../../lib/chem/entryParts";
import { addMolecules3d, createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Molecule3D } from "../store/types";
import { chainRows, ribbonToColour } from "./chainRows";
import { readRecord, recordText } from "./copyPaste";
import { entryAimed, partTyped } from "./entryTyped";
import { memberStyle } from "./memberLook";
import { atomsSelected } from "./menuOn3d";
import { placesOf } from "./edit3d";
import { poseOf, seenOnPage, solidOf, WORLD_PER_ANGSTROM } from "./molecule3d";
import { entryPartTaken } from "./partTaken";
import { ribbonPoints, ribbonsBy } from "./ribbon";
import { selectRow } from "./selectRow";

// A residue, a ligand or a chain picked in one of two PDB entries superposed (docs/WORKSPACE.md, *Selecting in an entry*, *Superposition*):
// picking moves neither of them, and what is then done to it is done in that one alone.

/** Two entries, the second of nearly the same shape and laid on the first, all of it turned. (Their chains bent: along a line, no turn of one is the best.) */
async function page() {
  const { id: _id, ...m } = mixedEntry();
  const bent = m.atoms.map((a) => ({ ...a, z: Math.abs(Math.round(a.x / 3.8)) % 2 }));
  const doc = createWorkspaceDocument();
  doc.edit("add", (d) => addMolecules3d(d, [{ ...m, atoms: bent }, { ...m, at: { x: 300, y: 40 }, atoms: bent.map((a, i) => ({ ...a, x: a.y + 3 + 0.4 * Math.sin(7.1 * i), y: -a.x + 0.4 * Math.cos(3.3 * i), z: a.z + 1 })) }]));
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  expect(await st().superpose3d(1, [2])).toBeNull();
  st().setTurn3d(1, [0, 0.6, 0, 0.8]);
  return { doc, store, st, of: (id: number) => st().molecules3d.find((x) => x.id === id)! };
}
type Page = Awaited<ReturnType<typeof page>>;

const said = (m: Molecule3D, atoms: readonly number[]) => atoms.map((i) => atomSaid(m.biopolymer!, i));
/** Where every atom of both is seen. */
const seen = ({ st }: Page) => st().molecules3d.map((m) => seenOnPage(poseOf(m, solidOf(m, STYLE_3D), "primary", st().turns3d[m.id])).map(({ x, y, z }) => ({ x, y, z })));
/** The colours each chain's ribbon is drawn in, by the chain, in a structure's own style, as the page and a picture draw it. */
const ribbons = (m: Molecule3D) =>
  Object.fromEntries(
    chainRuns(m.biopolymer!, m.atoms).map((run) => [
      m.biopolymer!.residues[run.residues[0]].chain,
      [...new Set(ribbonPoints(placesOf(m, 0), run, m.biopolymer!, ribbonsBy(memberStyle(STYLE_3D, m).ribbonColours, m.chainsDrawn?.primary), 1, WORLD_PER_ANGSTROM).map((p) => `#${p.colour.getHexString()}`))],
    ]),
  );
/** Its menu's *Select* row, opened on an atom, and the choice of this name picked. */
function pick({ st, of }: Page, id: number, atom: number, name: string) {
  st().chooseAtoms3d(id, [atom]);
  const m = of(id);
  selectRow(m, [atom], atomsSelected(m, st().chosen3d), placesOf(m, 0), (atoms) => st().chooseAtoms3d(id, atoms))!.options.find((o) => o.name === name)!.pick();
}

describe("a part of one of two entries superposed", () => {
  it("picked from the menu is selected in that one, and nothing moves, turns or is changed", async () => {
    const p = await page();
    const { st, doc, of } = p;
    const [molecules, turns, document, places] = [st().molecules3d, st().turns3d, doc.getState(), seen(p)];
    for (const id of [2, 1]) {
      for (const [name, count] of [["HIS 57", 3], ["Chain A", 20]] as const) {
        pick(p, id, 1, name);
        expect(st().chosen3d!.id).toBe(id);
        expect(st().chosen3d!.atoms).toHaveLength(count);
        expect(said(of(id), st().chosen3d!.atoms).every((x) => x.includes("(A)"))).toBe(true);
      }
    }
    expect(st().molecules3d).toBe(molecules);
    expect(st().turns3d).toBe(turns);
    expect(doc.getState()).toBe(document);
    expect(seen(p)).toEqual(places);
  });

  it("typed with the pointer on it likewise, the view alone brought to where it is seen", async () => {
    const p = await page();
    const { st, store, of } = p;
    const [molecules, turns] = [st().molecules3d, st().turns3d];
    st().setHovered3d({ id: 2 });
    const typed = partTyped(store, { at: { x: 0, y: 0 }, x: 0, y: 0, within: { width: 600, height: 400 }, typed: true, aim: { at: { x: 0, y: 0 } }, entry: entryAimed(st()) } as never)!;
    const { readings, first } = typed.read("ASP 102");
    expect([readings.map((r) => r.name), first]).toEqual([["ASP 102 (A)"], true]);
    typed.draw(readings[0]);
    expect([st().chosen3d!.id, said(of(2), st().chosen3d!.atoms)]).toEqual([2, ["ASP 102 (A) N", "ASP 102 (A) CA", "ASP 102 (A) CB"]]);
    expect([st().molecules3d, st().turns3d]).toEqual([molecules, turns]);
    // (the room asked for: round its atoms as they are seen now)
    const { box } = st().showRequest!;
    for (const i of st().chosen3d!.atoms) {
      const { x, y } = seen(p)[1][i];
      expect(x > box.x0 && x < box.x1 && y > box.y0 && y < box.y1).toBe(true);
    }
  });

  it("has its own chain's ribbon coloured and its own atoms shown, the other structure as it was, and gives the colour back", async () => {
    const p = await page();
    const { st, doc, of } = p;
    const [own, others] = [of(2).superposed!.colour, of(1).superposed!.colour];
    expect(own).not.toBe(others);
    const [places, fit, first] = [seen(p), of(2).superposed!.fit, of(1)];
    pick(p, 2, 1, "HIS 57");
    const { name, chains } = ribbonToColour(of(2), () => true, st().chosen3d!.atoms)!;
    expect([name, chains]).toEqual(["Ribbon colour of chain A…", ["A"]]);
    st().setChainsDrawn([2], { chains, colour: "#0072b2" });
    expect(ribbons(of(2))).toEqual({ A: ["#0072b2"], H: [own], B: [own] });
    expect(ribbons(of(1))).toEqual({ A: [others], H: [others], B: [others] });
    // (its atoms, by the row under it)
    const rows = chainRows(of(2), () => true, (change) => st().setChainsDrawn([2], change), st().chosen3d!.atoms);
    const atoms = rows.find((r) => r.name === "Atoms of HIS 57")!;
    atoms.options.find((o) => !o.on)!.pick();
    expect(of(2).chainsDrawn!.primary!.residues).toBeDefined();
    expect(of(1)).toBe(first);
    expect(seen(p)).toEqual(places);
    expect(of(2).superposed!.fit).toBe(fit);
    // (told apart by paleness, the chain keeps the colour given to it; the others have the page's)
    st().tellApart3d(2, true);
    expect(ribbons(of(2))).toEqual({ ...ribbons(of(1)), A: ["#0072b2"] });
    st().tellApart3d(2, false);
    st().setChainsDrawn([2], { chains, colour: null });
    expect(doc.history().undoLabel).toBe("colour ribbon");
    expect(ribbons(of(2)).A).toEqual([own]);
  });

  it("copied stands where it is seen, laid on nothing, as high above the page as a molecule by itself", async () => {
    const p = await page();
    const { st, of } = p;
    pick(p, 2, 1, "HIS 57");
    expect(of(2).at.z).toBeGreaterThan(0);
    const [copy] = readRecord(recordText(entryPartTaken(st())!.part))!.molecules3d!;
    expect([copy.title, copy.superposed, copy.at.z]).toEqual(["HIS 57 (A)", undefined, undefined]);
    const [was, now] = [seen(p)[1], seenOnPage(poseOf({ ...copy, id: 9 } as Molecule3D, solidOf(copy as Molecule3D, STYLE_3D), "primary", copy.turn))];
    st().chosen3d!.atoms.forEach((i, k) => {
      expect(now[k].x).toBeCloseTo(was[i].x, 5);
      expect(now[k].y).toBeCloseTo(was[i].y, 5);
    });
    expect(st().molecules3d.every((m) => m.superposed)).toBe(true);
  });

  it("deleted, of either: everything left stands where it was seen, and the one laid by those atoms has no fit to tell of", async () => {
    for (const id of [1, 2]) {
      const p = await page();
      const { st, of } = p;
      const named = () => st().molecules3d.map((m, k) => new Map(seen(p)[k].map((at, i) => [atomSaid(m.biopolymer!, i), at])));
      const was = named();
      // (the water none of them was laid by: the fit is as it was)
      pick(p, id, 33, "All water");
      st().removeParts3d(id, st().chosen3d!);
      expect(of(2).superposed!.fit!.pairs).toHaveLength(5);
      pick(p, id, 1, "HIS 57");
      st().removeParts3d(id, st().chosen3d!);
      expect(st().molecules3d.map((m) => m.atoms.length)).toEqual(id === 1 ? [30, 36] : [36, 30]);
      expect(of(2).superposed!.fit).toBeUndefined();
      named().forEach((now, k) => {
        for (const [name, at] of now) {
          expect(at.x).toBeCloseTo(was[k].get(name)!.x, 4);
          expect(at.y).toBeCloseTo(was[k].get(name)!.y, 4);
        }
      });
    }
  });
});
