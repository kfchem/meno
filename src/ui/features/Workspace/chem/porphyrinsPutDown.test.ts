/**
 * A metal's porphyrin on the page (docs/LAYOUT-2D.md, *Rings of rings*): one drawing by every way it comes - its SMILES pasted, the
 * Clean-up key pressed on it once and again, alone and beside others, however badly it was drawn, a file that gives it no places, a molecule in 3D drawn as
 * a formula - with its bond orders, charges and H as they were, and the wedges its axial ligands were drawn with.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { readComponent } from "../../../../lib/chem/ccd";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import { writeMolfile } from "../../../../lib/chem/molWriter";
import { styleOf } from "../../../../lib/chem/style";
import { measured } from "../../../../testing/timeouts";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { processFileContent } from "../utils/io";
import { cleanUp } from "./cleanUp";
import { smilesToCopy } from "./drawnSmiles";
import { structureFromSmiles } from "./fromSmiles";
import { withoutStereoOpen } from "./openSaid";
import { formulaOf } from "./make3d";
import { liesOnItself } from "./namedWhereCrossed";

const STYLE = styleOf(createWorkspaceDocument().getState().style);
/** Iron's tetraphenylporphyrin, `holds` its other ligands, the iron at `*`. */
const tpp = (holds: string) => `C1=CC2=C(c9ccccc9)C3=CC=C(N3%10)C(c9ccccc9)=C4C=CC(=N4->%12)C(c9ccccc9)=C5C=CC(N5%11)=C(c9ccccc9)C1=N2->%13.${holds.replace("*", "[Fe]%10%11%12%13")}`;
const HAEM = "Cc1c2n3c(c1CCC(=O)O)C=C4C(=C(C5=[N]4[Fe]36[N]7=C(C=C8N6C(=C5)C(=C8C)C=C)C(=C(C7=C2)C)C=C)C)CCC(=O)O";
const TEXTS: Record<string, string> = {
  "haem b": HAEM,
  "copper phthalocyanine": "[Cu]369n1c%12c2c(c1nc4n3c(c5c4cccc5)nc7n6c(c8c7cccc8)nc%10n9c(c%11c%10cccc%11)n%12)cccc2",
  "Fe(TPP)Cl": tpp("Cl*"),
  "Fe(TPP)(CO)(pyridine)": tpp("[O+]#[C-]->*<-n8ccccc8"),
  "zinc porphine, its N+ and Zn2- written": "C1=CC2=CC3=CC=C(N3%10)C=C4C=CC(=[N+]4%12)C=C5C=CC(N5%11)=CC1=[N+]2%13.[Zn-2]%10%11%12%13",
};

async function keyPressed(m: Model): Promise<Model> {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  doc.edit("draw", (d) => ({ ...d, model: { atoms: m.atoms, bonds: m.bonds }, nextId: 90000 }));
  const ids = m.atoms.map((a) => a.id);
  store.getState().setSel({ atoms: new Set(ids), bonds: new Set() });
  await cleanUp(store, ids, CLEAN_UP_DEFAULTS, { part: store.getState().sel });
  return store.getState().model;
}

/** Every distance in `a` as in `b`, its atoms by `to`: one drawing, wherever it stands. */
function expectOneDrawing(a: Model, b: Model, of: string, to = (id: number) => id) {
  const there = new Map(b.atoms.map((p) => [p.id, p]));
  let off = 0;
  for (const p of a.atoms)
    for (const q of a.atoms) {
      const [u, v] = [there.get(to(p.id))!, there.get(to(q.id))!];
      off = Math.max(off, Math.abs(Math.hypot(p.x - q.x, p.y - q.y) - Math.hypot(u.x - v.x, u.y - v.y)));
    }
  expect(off, of).toBeLessThan(0.01);
}

const put: Record<string, Model> = {};
beforeAll(async () => {
  for (const [name, smiles] of Object.entries(TEXTS)) put[name] = withoutStereoOpen(await structureFromSmiles(smiles, STYLE)) as Model;
}, measured(1_000));

const metalOf = (m: Model) => m.atoms.find((a) => ["Fe", "Cu", "Zn"].includes(a.el ?? ""))!;
/** The metal's bonds but those to its ring: to a donor from which no other donor is reached but through the metal. */
function axial(m: Model) {
  const metal = metalOf(m).id;
  const near = new Map<number, number[]>();
  for (const b of m.bonds) for (const [p, q] of [[b.a, b.b], [b.b, b.a]]) near.set(p, [...(near.get(p) ?? []), q]);
  return m.bonds.filter((b) => {
    if (b.a !== metal && b.b !== metal) return false;
    const seen = new Set([b.a === metal ? b.b : b.a]);
    for (const v of seen) for (const w of near.get(v)!) if (w !== metal) seen.add(w);
    return near.get(metal)!.filter((d) => seen.has(d)).length === 1;
  });
}

describe("a metal's porphyrin on the page", () => {
  it("lies on itself nowhere but where a ligand's one long bond crosses the ring", () => {
    for (const [name, m] of Object.entries(put)) {
      const crossed = liesOnItself(m);
      const long = axial(m).filter((b) => name.includes("pyridine") && b);
      expect(crossed.length, name).toBe(long.length);
      for (const ids of crossed) expect(long.some((b) => ids.includes(b.a) && ids.includes(b.b)), name).toBe(true);
    }
  });

  it("stays as it was put down when it is cleaned up, once and again, each atom drawn out, and says the same", async () => {
    for (const [name, m] of Object.entries(put)) {
      const once = await keyPressed(m);
      const again = await keyPressed(once);
      for (const after of [once, again]) {
        expect(after.atoms.length, name).toBe(m.atoms.length);
        expectOneDrawing(m, after, name);
        expect(smilesToCopy(after), name).toEqual(smilesToCopy(m));
        expect(after.atoms.map((a) => a.charge ?? 0), name).toEqual(m.atoms.map((a) => a.charge ?? 0));
        expect(after.bonds.map((b) => b.order), name).toEqual(m.bonds.map((b) => b.order));
      }
    }
  }, measured(300));

  it("is the same cleaned up beside others, drawn badly before, and read from a file that gives no places", async () => {
    const [haem, other] = [put["haem b"], put["Fe(TPP)(CO)(pyridine)"]];
    const aside: Model = {
      atoms: other.atoms.map((a) => ({ ...a, id: a.id + 5000, x: a.x + 40 })),
      bonds: other.bonds.map((b) => ({ ...b, id: b.id + 5000, a: b.a + 5000, b: b.b + 5000 })),
    };
    const both = await keyPressed({ atoms: [...haem.atoms, ...aside.atoms], bonds: [...haem.bonds, ...aside.bonds] });
    expectOneDrawing(haem, both, "haem b beside");
    expectOneDrawing(other, both, "the other beside", (id) => id + 5000);
    for (const name of ["haem b", "Fe(TPP)(CO)(pyridine)"]) {
      const m = put[name];
      // (each atom moved by up to a third of a bond, one way and another)
      const bad = { atoms: m.atoms.map((a, i) => ({ ...a, x: a.x + 0.6 * Math.sin(7 * i), y: a.y + 0.6 * Math.cos(11 * i) })), bonds: m.bonds };
      expectOneDrawing(m, await keyPressed(bad), `${name}, drawn badly`);
      const text = writeMolfile({ atoms: m.atoms.map((a) => ({ ...a, x: 0, y: 0 })), bonds: m.bonds } as Model, { version: "V3000" });
      const read = (await processFileContent("a.mol", text)).model as Model;
      expectOneDrawing(m, { ...read, atoms: read.atoms.map((a, i) => ({ ...a, id: m.atoms[i].id })) }, `${name}, from a file`);
    }
  });

  it("is one drawing of haem b, however its text writes it: its two acids apart, and Clean up keeps it", async () => {
    // (the same compound from another atom on, the ring's double bonds in their other places)
    const other = "C=CC1=C(C)C2=[N]3[Fe]45N6C(=C2)C(C=C)=C(C)C6=CC2=[N]4C(=CC4=C(CCC(=O)O)C(C)=C(C=C13)N54)C(CCC(=O)O)=C2C";
    const m = withoutStereoOpen(await structureFromSmiles(other, STYLE)) as Model;
    // (each atom by its element, how many bonds it has and where it is from the iron)
    const places = (d: Model) => d.atoms.map((a) => `${a.el ?? "C"}${d.bonds.filter((b) => b.a === a.id || b.b === a.id).length} ${(a.x - metalOf(d).x + 0).toFixed(1)} ${(a.y - metalOf(d).y + 0).toFixed(1)}`).sort();
    expect(places(m)).toEqual(places(put["haem b"]));
    const cleaned = await keyPressed(m);
    expect(places(cleaned)).toEqual(places(m));
    const [p, q] = m.bonds.filter((b) => b.order === 2).flatMap((b) => [b.a, b.b]).map((id) => m.atoms.find((a) => a.id === id)!).filter((a) => a.el === "O");
    expect(Math.hypot(p.x - q.x, p.y - q.y) / 1.8).toBeCloseTo(7.97, 1);
  });

  it("is the square where a haem in 3D is drawn as a formula: its iron's four bonds on the diagonals, alike long", async () => {
    const c = readComponent(readFileSync(resolve(process.cwd(), "src/lib/chem/testdata/ccd/HEM.cif"), "utf8"))!;
    const at = new Map(c.atoms.map((a, i) => [a.name, i]));
    const atoms = c.atoms.map((a) => ({ el: a.element[0] + a.element.slice(1).toLowerCase(), ...a.at }));
    const bonds = c.bonds.map((b) => ({ a1: at.get(b.a)!, a2: at.get(b.b)!, order: b.order }));
    const { model } = await formulaOf(async () => null, { id: 1, atoms, bonds, wholeWithoutH: true } as never, 0, STYLE);
    const fe = metalOf(model);
    const ns = model.bonds.flatMap((b) => (b.a === fe.id ? [b.b] : b.b === fe.id ? [b.a] : [])).map((id) => model.atoms.find((a) => a.id === id)!);
    const ways = ns.map((n) => ((Math.atan2(n.y - fe.y, n.x - fe.x) * 180) / Math.PI + 360) % 360).sort((p, q) => p - q);
    ways.forEach((t, i) => expect(t).toBeCloseTo([45, 135, 225, 315][i], 1));
    const far = ns.map((n) => Math.hypot(n.x - fe.x, n.y - fe.y));
    for (const d of far) expect(d).toBeCloseTo(far[0], 3);
  });

  it("keeps the wedges its axial ligands are drawn with: one Cl on a solid one; a CO on a solid and a pyridine on a hashed one, and the other way", async () => {
    for (const [name, kinds] of [["Fe(TPP)Cl", ["up"]], ["Fe(TPP)(CO)(pyridine)", ["up", "down"]], ["Fe(TPP)(CO)(pyridine)", ["down", "up"]]] as const) {
      const m = put[name];
      const fe = metalOf(m).id;
      const at = new Map(axial(m).map((b, i) => [b.id, kinds[i]]));
      expect(at.size).toBe(kinds.length);
      const after = await keyPressed({ atoms: m.atoms, bonds: m.bonds.map((b) => (at.has(b.id) ? { ...b, stereo: at.get(b.id)!, narrow: fe } : b)) });
      expect(new Map(after.bonds.flatMap((b) => (b.stereo === "up" || b.stereo === "down" ? [[b.id, b.stereo]] : []))), name).toEqual(at);
      expect(after.bonds.filter((b) => at.has(b.id)).every((b) => b.narrow === fe), name).toBe(true);
      expectOneDrawing(m, after, name);
    }
  });

  it("is turned over whole where one Cl's solid wedge lies over the ring's other face: a haem seen from behind and cleaned up says the hand it said", async () => {
    // (an OH on one side chain's own stereocentre)
    const m = withoutStereoOpen(await structureFromSmiles(HAEM.replace("[Fe]36", "[Fe]36(Cl)").replace("C(=C8C)C=C)", "C(=C8C)[C@H](C)O)"), STYLE)) as Model;
    const fe = metalOf(m).id;
    const [cl] = axial(m);
    const solid = m.bonds.map((b) => (b.id === cl.id ? { ...b, stereo: "up" as const, narrow: fe } : b));
    const front = await keyPressed({ atoms: m.atoms, bonds: solid });
    expectOneDrawing(m, front, "the face it is drawn by");
    // (the ring's groups the other way round it, the Cl still toward the viewer: the other face)
    const behind = await keyPressed({ atoms: m.atoms.map((a) => ({ ...a, x: -a.x })), bonds: solid });
    expect(behind.bonds.find((b) => b.id === cl.id)!.stereo).toBe("up");
    const round = (d: Model) => {
      const [a, b, c] = [metalOf(m).id, ...m.atoms.filter((x) => x.el === "O").map((x) => x.id)].map((id) => d.atoms.find((x) => x.id === id)!);
      return Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
    };
    expect(round(behind)).toBe(-round(front));
    // (the ring turned over as seen, and its groups' wedges with it: the centre's hand is the one each drawing had)
    const mirrored = { atoms: m.atoms.map((a) => ({ ...a, x: -a.x })), bonds: solid };
    expect(smilesToCopy(behind)).toEqual(smilesToCopy(mirrored));
    expect(smilesToCopy(front)).toEqual(smilesToCopy({ atoms: m.atoms, bonds: solid }));
    expect(smilesToCopy(front)).not.toEqual(smilesToCopy(behind));
  });
});
