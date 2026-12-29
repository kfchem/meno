/**
 * A corrole and a corrin on the page (docs/LAYOUT-2D.md, *Rings of rings*), free and with their metal: one drawing by every way they come - the SMILES
 * pasted, the Clean-up key pressed on it once and again, however badly it was drawn, a file that gives it no places, a molecule in 3D drawn as a formula -
 * lying on itself nowhere but where a long bond crosses the ring, and each centre of a corrin of vitamin B12's read back as it was given.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import { identity } from "../../../../lib/chem/identity";
import { writeMolfile } from "../../../../lib/chem/molWriter";
import { styleOf } from "../../../../lib/chem/style";
import { smilesInput } from "../../../../lib/layout/smilesInput";
import { measured } from "../../../../testing/timeouts";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { processFileContent } from "../utils/io";
import { cleanUp } from "./cleanUp";
import { smilesToCopy } from "./drawnSmiles";
import { structureFromSmiles } from "./fromSmiles";
import { withoutStereoOpen } from "./openSaid";
import { identityOfDrawn, labelsDrawnOut } from "./identityOf";
import { formulaOf } from "./make3d";
import { liesOnItself } from "./namedWhereCrossed";

const STYLE = styleOf(createWorkspaceDocument().getState().style);
const F5 = "(c9c(F)c(F)c(F)c(F)c9F)";
const corrole = (links: string, metal: string) =>
  `C1=CC2=C${links}C3=CC=C(N3%10)C4=CC=C(N4%11)C${links}=C5C=CC(=N5->%12)C${links}=C1N2%13.${metal.replace("*", "%10%11%12%13")}`;
/** Vitamin B12's corrin with its seven side chains, `f` before the C=O of the one that carries the tail, the cobalt at `*` or none. */
const corrin = (f: string, metal: string) => {
  const [a, b, c, d] = metal.includes("*") ? ["N->%21", "N->%23", "N5->%22", "N6%24"] : ["N", "N", "N5", "[N-]6"];
  return `${f}C(=O)CC[C@@]4([C@H]([C@@H]5[C@]6([C@@]([C@@H](/C(=C(/C7=${a}/C(=C\\C8=${b}/C(=C(\\C4=${c})/C)/[C@H](C8(C)C)CCC(=O)N)/[C@H]([C@]7(C)CC(=O)N)CCC(=O)N)\\C)/${d})CCC(=O)N)(C)CC(=O)N)C)CC(=O)N)C${metal.replace("*", "%21%22%23%24")}`;
};
/** The tail its side chain carries, its benzimidazole's N on the cobalt. */
const TAIL = "CC1=CC2=C(C=C1C)N(C=N2->%20)[C@@H]3[C@@H]([C@@H]([C@H](O3)CO)OP(=O)([O-])O[C@H](C)CN";
const TEXTS: Record<string, string> = {
  "a free corrole": "C1=CC2=CC3=CC=C(N3)C4=CC=C(N4)C=C5C=CC(=N5)C=C1N2",
  "a gallium corrole": corrole("", "[Ga]*"),
  "Cu, three C6F5": corrole(F5, "[Cu]*"),
  "Co, two pyridines": corrole("", "c8ccccn8->[Co]*<-n8ccccc8"),
  "a cobalt corrin with two cyanides": "C1CC2=N->%11C1C3CCC(=N3->%12)C=C4CCC(=N4->%13)C=C5CCC(=C2)N5%14.N#C[Co]%11%12%13%14C#N",
  "cobinamide, its cobalt an ion apart": corrin("O[C@H](C)CN", ".[Co+3]"),
  "dicyanocobinamide": corrin("O[C@H](C)CN", ".N#C[Co]*C#N"),
  "cobyric acid with two cyanides": corrin("O", ".N#C[Co]*C#N"),
  "vitamin B12": corrin(TAIL, ")O.N#C[Co+]%20*"),
  methylcobalamin: corrin(TAIL, ")O.C[Co+]%20*"),
  adenosylcobalamin: corrin(TAIL, ")O.Nc7ncnc8n(cnc78)[C@@H]9O[C@H](C[Co+]%20*)[C@@H](O)[C@H]9O"),
};
/** How many of its metal's bonds are long ones, each crossing the ring once. */
const LONG: Record<string, number> = { "Co, two pyridines": 2, "a cobalt corrin with two cyanides": 2, dicyanocobinamide: 2, "cobyric acid with two cyanides": 2, "vitamin B12": 2, methylcobalamin: 1, adenosylcobalamin: 2 };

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

/** Every distance in `a` as in `b`, its size too: one drawing, wherever it stands. */
function expectOneDrawing(a: Model, b: Model, of: string) {
  const there = new Map(b.atoms.map((p) => [p.id, p]));
  let off = 0;
  for (const p of a.atoms)
    for (const q of a.atoms) {
      const [u, v] = [there.get(p.id)!, there.get(q.id)!];
      off = Math.max(off, Math.abs(Math.hypot(p.x - q.x, p.y - q.y) - Math.hypot(u.x - v.x, u.y - v.y)));
    }
  expect(off, of).toBeLessThan(0.01);
}

/** One drawing to look at: the same distances between the same elements - of two groups alike, two pyridines on one cobalt, either may be the upper one. */
function expectLooksAlike(a: Model, b: Model, of: string) {
  const distances = (m: Model) => {
    const all = m.atoms.flatMap((p, i) => m.atoms.slice(0, i).map((q) => ({ of: [p.el, q.el].sort().join(), d: Math.hypot(p.x - q.x, p.y - q.y) })));
    return all.sort((p, q) => (p.of < q.of ? -1 : p.of > q.of ? 1 : p.d - q.d));
  };
  const [was, now] = [distances(a), distances(b)];
  expect(now.map((p) => p.of), of).toEqual(was.map((p) => p.of));
  expect(Math.max(...was.map((p, i) => Math.abs(p.d - now[i].d))), of).toBeLessThan(0.01);
}

const put: Record<string, Model> = {};
beforeAll(async () => {
  for (const [name, smiles] of Object.entries(TEXTS)) put[name] = withoutStereoOpen(await structureFromSmiles(smiles, STYLE)) as Model;
}, measured(1_000));

describe("a corrole and a corrin on the page", () => {
  it("lie on themselves nowhere but where a long bond crosses the ring, once each", () => {
    for (const [name, m] of Object.entries(put)) {
      const metal = m.atoms.find((a) => ["Ga", "Cu", "Co"].includes(a.el ?? ""))?.id;
      const crossed = liesOnItself(m);
      expect(crossed.length, name).toBe(LONG[name] ?? 0);
      for (const ids of crossed) expect(ids, name).toContain(metal);
    }
  });

  it("stay as they were put down when cleaned up, once and again, and say the same", async () => {
    for (const [name, m] of Object.entries(put)) {
      const once = await keyPressed(m);
      for (const after of [once, await keyPressed(once)]) {
        expect(after.atoms.length, name).toBe(m.atoms.length);
        expectOneDrawing(m, after, name);
        expect(smilesToCopy(after), name).toEqual(smilesToCopy(m));
        expect(after.bonds.map((b) => b.order), name).toEqual(m.bonds.map((b) => b.order));
      }
    }
  }, measured(1_500));

  it("vitamin B12 is the same drawn badly before: the tail brought to the cobalt again", async () => {
    const m = put["vitamin B12"];
    const bad = { atoms: m.atoms.map((a, i) => ({ ...a, x: a.x + 0.3 * Math.sin(7 * i), y: a.y + 0.3 * Math.cos(11 * i) })), bonds: m.bonds };
    expectOneDrawing(m, await keyPressed(bad), "vitamin B12, drawn badly");
  });

  it("are the same drawn badly before, read from a file that gives no places, and drawn as a formula from a molecule in 3D", async () => {
    for (const name of ["a free corrole", "a gallium corrole", "Cu, three C6F5", "Co, two pyridines", "a cobalt corrin with two cyanides"]) {
      const m = put[name];
      // (each atom moved by up to a quarter of a bond, one way and another: more would draw a double bond of the ring the other way round)
      const bad = { atoms: m.atoms.map((a, i) => ({ ...a, x: a.x + 0.4 * Math.sin(7 * i), y: a.y + 0.4 * Math.cos(11 * i) })), bonds: m.bonds };
      expectOneDrawing(m, await keyPressed(bad), `${name}, drawn badly`);
      const as = (atoms: Model["atoms"]) => atoms.map((a, i) => ({ ...a, id: m.atoms[i].id }));
      const text = writeMolfile({ atoms: m.atoms.map((a) => ({ ...a, x: 0, y: 0 })), bonds: m.bonds } as Model, { version: "V3000" });
      const read = (await processFileContent("a.mol", text)).model as Model;
      expectOneDrawing(m, { ...read, atoms: as(read.atoms) }, `${name}, from a file`);
      const at = new Map(m.atoms.map((a, i) => [a.id, i]));
      const solid = {
        id: 1,
        atoms: m.atoms.map((a) => ({ el: a.el, x: a.x, y: a.y, z: 0.01, ...(a.charge ? { charge: a.charge } : {}) })),
        bonds: m.bonds.map((b) => ({ a1: at.get(b.a)!, a2: at.get(b.b)!, order: b.order, ...(b.dative ? { dative: true } : {}) })),
        wholeWithoutH: true,
      };
      const { model } = await formulaOf(async () => null, solid as never, 0, STYLE);
      expectLooksAlike(m, model as Model, `${name}, from 3D`);
    }
  }, measured(600));

  it("vitamin B12's corrin: each of its centres, and the tail's, read back from the drawing as given", () => {
    for (const name of Object.keys(TEXTS).filter((n) => /^(cob|dicyano|vitamin|methyl|adenosyl)/.test(n))) {
      const given = identity(smilesInput(TEXTS[name]) as unknown as Parameters<typeof identity>[0]).text;
      expect(given.match(/@/g)!.length, name).toBeGreaterThan(8);
      expect(identityOfDrawn(labelsDrawnOut(put[name])).text, name).toBe(given);
    }
  });
});
