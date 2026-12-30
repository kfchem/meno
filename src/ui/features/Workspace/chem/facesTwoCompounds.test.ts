// The two hands of a ring bound to a metal on one of two unlike faces are two compounds, to everything that asks whether two are the same;
// and a file whose drawing another program changed never opens as the other hand.
import { describe, expect, it, vi } from "vitest";
import { writeMolfile } from "../../../../lib/chem/molWriter";
import { identity } from "../../../../lib/chem/identity";
import { currentForm, WORKSPACE } from "../../../../lib/fileForms";
import { styleOf } from "../../../../lib/chem/style";
import { moleculesToEditorModel, readMoleculesFromText } from "../../../../utils/importers";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { drawnHash, drawnKey, setMembers, structureInputOf } from "../workflow/entries";
import { inputKey, stateOf } from "../workflow/flow";
import { runMenoDrawn } from "../workflow/meno";
import { cleanUp } from "./cleanUp";
import { forFlatReaders } from "./drawing";
import { nextFree } from "./pieces";
import { facesDrawn, facesShown } from "./facesDrawn";
import { structureFromSmiles } from "./fromSmiles";
import { withoutStereoOpen } from "./openSaid";
import { identityOfDrawn } from "./identityOf";
import { CASES, hands, inEachRing, josiphos, mirrored, pair, turned } from "./testdata/planarChiral";
import "../../../../testing/runsThere";
import { measured } from "../../../../testing/timeouts";

vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

const style = styleOf(createWorkspaceDocument().getState().style);
const placed = async (smiles: string) => withoutStereoOpen(await structureFromSmiles(smiles, style)) as Model;
const flat = (m: Model): Model => ({ atoms: m.atoms.map(({ z: _z, ...a }) => a), bonds: m.bonds.map(({ display: _d, narrow: _n, ...b }) => b) }) as Model;
const pageOf = (m: Model) => {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model: m, nextId: nextFree(m) + 10 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store };
};
const cleaned = async (m: Model) => {
  const { store } = pageOf(m);
  await cleanUp(store);
  return store.getState().model;
};
const idsOf = (m: Model) => m.atoms.map((a) => a.id);
const textOf = (m: Model) => identityOfDrawn(m).text;
/** Of a biferrocene, whether its halves have the metal on opposite faces: each ring told from its methyl's carbon toward the other half. */
const halvesOpposite = (m: Model): boolean => {
  const all = new Set(facesShown(m).flatMap((f) => f.ring));
  const of = facesShown(m).map(({ ring, sense }) => {
    const out = (a: number) => m.bonds.flatMap((b) => (b.a === a ? [b.b] : b.b === a ? [b.a] : [])).filter((o) => !ring.includes(o));
    const link = ring.findIndex((a) => out(a).some((o) => all.has(o)));
    return out(ring[(link + 1) % ring.length]).length ? sense : -sense;
  });
  return of[0] !== of[1];
};
/** What Remove duplicates keeps of these. */
const kept = (ms: Model[]) => {
  const out = runMenoDrawn("duplicates", ms.map((drawn, place) => ({ place, drawn })), {});
  if (!out.ok) throw new Error(out.said);
  return out.said;
};
/** `m` with a line from the metal to each atom of a ring, no star. */
const byLines = (m: Model): Model => {
  let next = nextFree(m);
  const star = new Set(m.atoms.flatMap((a) => (a.el === "*" ? [a.id] : [])));
  return { atoms: m.atoms.filter((a) => !star.has(a.id)), bonds: m.bonds.flatMap((b) => (b.endpoints?.length ? b.endpoints.map((e) => ({ id: next++, a: star.has(b.a) ? b.b : b.a, b: e, order: 1 as const })) : [b])) };
};
/** `m` beside itself, its ids after `by`, `dx` along. */
const beside = (m: Model, by: number, dx: number): Model => ({
  atoms: m.atoms.map((a) => ({ ...a, id: a.id + by, x: a.x + dx })),
  bonds: m.bonds.map((b) => ({ ...b, id: b.id + by, a: b.a + by, b: b.b + by, ...(b.narrow != null ? { narrow: b.narrow + by } : {}), ...(b.endpoints ? { endpoints: b.endpoints.map((e) => e + by) } : {}) })),
});

describe("the two hands of a ring on a metal are two compounds", () => {
  it("each one's identity its own, the same however it is drawn: mirrored, turned, cleaned up", async () => {
    for (const [name, smiles] of CASES) {
      const m = await placed(smiles);
      const own = textOf(m);
      const meso = name.includes("meso") || (name.includes("biferrocene") && halvesOpposite(m));
      expect([name, textOf(turned(m, 90)) === own, textOf(await cleaned(m)) === own]).toEqual([name, true, true]);
      // (Josiphos and the amine mirrored on the page: the centre's wedge turned over with it, and so the whole)
      expect([name, textOf(mirrored(m)) === own]).toEqual([name, meso]);
    }
  }, measured(4_100));

  it("Remove duplicates: a racemic pair 2 of 2, one drawn twice 1 of 2, a meso form and its mirror image 1 of 2, Josiphos's four 4 of 4", async () => {
    const one = await placed(pair("Fe", "@", "@@"));
    expect(kept([one, mirrored(one)])).toMatch(/^2 of 2 /);
    expect(kept([one, turned(await cleaned(one), 180)])).toMatch(/^1 of 2 /);
    const meso = await placed(inEachRing("@", "@@"));
    expect(kept([meso, mirrored(meso)])).toMatch(/^1 of 2 /);
    const both = await placed(inEachRing("@", "@"));
    expect(kept([both, mirrored(both), meso, mirrored(meso)])).toMatch(/^3 of 4 /);
    expect(kept(await Promise.all([["@", "@"], ["@", "@@"], ["@@", "@"], ["@@", "@@"]].map(([c, p]) => placed(josiphos(c, p)))))).toMatch(/^4 of 4 /);
  }, measured(3_150));

  it("a hand not given is another than a given one, as an open centre is", async () => {
    const one = await placed(pair("Fe", "@", "@@"));
    expect(kept([flat(one), one, mirrored(one)])).toMatch(/^3 of 3 /);
    expect(kept([flat(one), flat(mirrored(one))])).toMatch(/^1 of 2 /);
    expect(kept([await placed("CC(O)CC"), await placed("C[C@H](O)CC")])).toMatch(/^2 of 2 /);
  });

  it("a SMILES searched for never finds the other hand", async () => {
    const one = await placed(pair("Fe", "@", "@@"));
    const other = await placed(pair("Fe", "@@", "@"));
    // (and finds its own, drawn on its ring's middle or atom by atom)
    const query = (smiles: string) => identity(structureInputOf(drawnFromSmiles(smiles)).input).text;
    const [q, r] = [query(pair("Fe", "@", "@@")), query(pair("Fe", "@@", "@"))];
    expect(q).not.toBe(r);
    for (const [of, not] of [[q, other], [r, one]] as const) expect([textOf(not), textOf(byLines(not))]).not.toContain(of);
    for (const [of, own] of [[q, one], [r, other]] as const) expect([textOf(own), textOf(byLines(own))]).toEqual([of, of]);
  });

  it("a structure's key says the hand: mirrored in place another, turned or cleaned up the same; of like groups as before", async () => {
    const one = await placed(pair("Fe", "@", "@@"));
    const ids = idsOf(one);
    expect(drawnKey(mirrored(one), ids)).not.toBe(drawnKey(one, ids));
    expect(drawnKey(turned(one, 90), ids)).toBe(drawnKey(one, ids));
    expect(drawnHash(mirrored(one), ids)).not.toBe(drawnHash(one, ids));
    expect(drawnHash(await cleaned(one), ids)).toBe(drawnHash(one, ids));
    const like = await placed(pair("Fe").replace("(C)", "(C=O)"));
    for (const m of [like, mirrored(like), flat(one)]) expect(drawnKey(m, idsOf(m))).toBe(drawnKey(m, idsOf(m), false));
  });
});

describe("a file saved before a ring's hand was told", () => {
  /** What version 0.1.37 said both hands of 2-methylferrocenecarbaldehyde are, worked out by that version itself. */
  const OF_0_1_37 = "1ouc58x";
  /** Two hands of one compound in a set, each with a value, Remove duplicates run on them - saved with the keys of version 0.1.37, that say no hand. */
  const saved = async (edit: (m: Model) => Model = (m) => m) => {
    const one = await placed(pair("Fe", "@", "@@"));
    const page: Model = { atoms: [...one.atoms, ...beside(mirrored(one), 100, 40).atoms], bonds: [...one.bonds, ...beside(mirrored(one), 100, 40).bonds] };
    const { doc, store } = pageOf(page);
    const st = () => store.getState();
    const set = st().addSet({ x0: -30, y0: -30, x1: 80, y1: 30 });
    doc.edit("records", (d) => ({ ...d, sets: d.sets!.map((b) => (b.id === set ? { ...b, members: b.members!.map((m, i) => ("structure" in m ? { ...m, record: { of: drawnHash(d.model, m.structure), properties: { measured: { value: i + 1, unit: "none", status: "computed" } } } } : m)) } : b)) as never }));
    const step = st().addStep("duplicates", "meno", 100, 0);
    st().connect({ set }, step);
    await st().runStep(step);
    const now = doc.getState();
    const ran = now.steps!.find((s) => s.id === step)!;
    const was = inputKey(now, ran, "meno", false);
    expect(was).not.toBe(ran.ran!.input);
    const keys = [one.atoms, beside(one, 100, 0).atoms].map((atoms) => atoms.map((a) => a.id));
    const json = JSON.parse(keys.reduce((t, ids) => t.split(`"of":"${drawnHash(now.model, ids)}"`).join(`"of":"${OF_0_1_37}"`), workspaceText(st())));
    json.version = 6;
    json.steps = json.steps.map((s: { ran?: object }) => (s.ran ? { ...s, ran: { ...s.ran, input: was } } : s));
    const [a, b] = [json.atoms, json.bonds];
    const changed = edit({ atoms: a, bonds: b });
    return { text: JSON.stringify({ ...json, atoms: changed.atoms, bonds: changed.bonds }), set, step };
  };
  const opened = (text: string) => {
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    store.getState().openWorkspace(readWorkspace(text)!, true);
    return { doc: doc.getState(), text: () => workspaceText(store.getState()) };
  };
  const valuesIn = (doc: ReturnType<typeof opened>["doc"], id: number) => setMembers(doc, doc.sets!.find((s) => s.id === id)!).records.map((r) => (r?.properties?.measured as { value?: number } | undefined)?.value);

  it("keeps each structure's values, and its step done; saved again, as it was", async () => {
    const { text, set, step } = await saved();
    const first = opened(text);
    expect(valuesIn(first.doc, set)).toEqual([1, 2]);
    expect(stateOf(first.doc, first.doc.steps!.find((s) => s.id === step)!, "meno")).toBe("done");
    expect(JSON.parse(first.text()).version).toBe(currentForm(WORKSPACE));
    const again = opened(first.text());
    expect(valuesIn(again.doc, set)).toEqual([1, 2]);
    expect(stateOf(again.doc, again.doc.steps!.find((s) => s.id === step)!, "meno")).toBe("done");
  });

  it("takes them away where the structure was edited since", async () => {
    const { text, set } = await saved((m) => ({ ...m, atoms: m.atoms.map((a) => (a.el === "O" && a.id < 100 ? { ...a, el: "S" } : a)) }));
    expect(valuesIn(opened(text).doc, set)).toEqual([undefined, 2]);
  });
});

describe("a file whose drawing another program changed", () => {
  const open = (text: string) => moleculesToEditorModel(readMoleculesFromText(text, "mol")).model as Model;
  /** The file's atoms put elsewhere, all else left: by their number in it. */
  const moved = (text: string, to: (x: number, y: number, i: number) => [number, number]) =>
    text.replace(/^(M {2}V30 )(\d+) (\S+) (-?[\d.]+) (-?[\d.]+) (-?[\d.]+ .*)$/gm, (_, head, i, el, x, y, rest) => {
      const [p, q] = to(Number(x), Number(y), Number(i));
      return `${head}${i} ${el} ${p.toFixed(4)} ${q.toFixed(4)} ${rest}`;
    });

  it("opens as the hand it was written as, or with none: flipped, upside down, turned, and laid out in twenty ways", async () => {
    const one = await placed(pair("Fe", "@", "@@"));
    const text = writeMolfile(forFlatReaders(one), { title: "x" });
    const own = hands(open(text));
    expect(own).toBe(hands(one));
    expect(facesDrawn(open(moved(text, (x, y) => [-x, y]))).map((f) => f.sense)).toEqual([null]);
    expect(facesDrawn(open(moved(text, (x, y) => [x, -y]))).map((f) => f.sense)).toEqual([null]);
    expect(hands(open(moved(text, (x, y) => [-y, x])))).toBe(own);
    expect(hands(open(moved(text, (x, y) => [-x, -y])))).toBe(own);
    const face = facesDrawn(one)[0];
    const id = new Map(one.atoms.map((a, i) => [i + 1, a.id]));
    const said: string[] = [];
    for (const way of [1, -1])
      for (const turn of [0, 36, 72, 108, 144])
        for (const up of [3, -3]) {
          const at = new Map(face.ring.map((a, k) => [a, [1.2 * Math.cos(((turn + 72 * k) * Math.PI * way) / 180), 1.2 * Math.sin(((turn + 72 * k) * Math.PI * way) / 180)] as [number, number]]));
          said.push(hands(open(moved(text, (x, y, i) => (id.get(i) === face.metal ? [0, up] : (at.get(id.get(i)!) ?? [x + 20, y]))))));
        }
    expect(said).toHaveLength(20);
    expect(said.filter((s) => s !== own && !s.includes("?"))).toEqual([]);
    expect(said.filter((s) => s === own).length).toBeGreaterThan(5);
    expect(facesShown(one)).toHaveLength(1);
  });
});
