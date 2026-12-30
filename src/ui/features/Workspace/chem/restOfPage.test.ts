/**
 * What is drawn anew leaves the rest of the page as it is (docs/LAYOUT-2D.md, *One door*): a page of six structures, each numbered on
 * from the one before, so that the first id free in one is an atom of the next. The atoms drawn out of a label take the page's own free
 * ids, never those. Asked by *Draw flat*, Clean up, Clean up of a part, a label drawn out and a conversation's `clean_up`: every atom,
 * bond and arrow of the other structures is what it was and where it was, and the structure drawn anew is the compound it was. Each
 * structure here is drawn as the one door draws it, so Clean up of a part of one finds the part back at its place and leaves the whole
 * page exactly as it is, with no undo step: that way is marked so. For the part to be drawn anew, it is asked of a page on which it is
 * drawn crooked.
 */
import "../parts/all";
import { afterEach, describe, expect, it } from "vitest";
import { CLEAN_UP_DEFAULTS, CLEAN_UP_ROWS } from "../../../../lib/chem/cleanUpOptions";
import { elementOf } from "../../../../lib/chem/elements";
import type { Relation } from "../../../../lib/chem/relation";
import { measured } from "../../../../testing/timeouts";
import { setConnectionMaker } from "../conversation/connections";
import { scriptedModel } from "../conversation/scripted";
import { createWorkspaceDocument } from "../document";
import { drawnFlatOn } from "../projections/flatBeside";
import { chairsOn } from "../projections/onRings";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { ringsOf } from "../utils/rings";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { cleanUp, freeIdsOf, type From } from "./cleanUp";
import { partOf } from "./structuresIn";
import { DRAWN_FLAT } from "./cleanUpSaid";
import { nextFree } from "./pieces";
import { identityOfDrawn, labelsDrawnOut } from "./identityOf";

/** `smiles` drawn, its first atom the label `label`, about (`x`, `y`), its atoms and then its bonds numbered on from `first`. */
function numbered(smiles: string, label: string | null, x: number, y: number, first: number): Model {
  const m = drawnFromSmiles(smiles);
  const [cx, cy] = [m.atoms.reduce((s, a) => s + a.x, 0) / m.atoms.length, m.atoms.reduce((s, a) => s + a.y, 0) / m.atoms.length];
  const to = new Map(m.atoms.map((a, i) => [a.id, first + i]));
  return {
    atoms: m.atoms.map((a, i) => ({ ...a, id: to.get(a.id)!, x: a.x - cx + x, y: a.y - cy + y, ...(i === 0 && label ? { el: label } : {}) })),
    bonds: m.bonds.map((b, i) => ({ ...b, id: first + m.atoms.length + i, a: to.get(b.a)!, b: to.get(b.b)!, ...(b.narrow != null ? { narrow: to.get(b.narrow)! } : {}) })),
  };
}

const FRAME = { x0: -20, y0: -20, x1: 160, y1: 60 };

/**
 * Six structures side by side, each numbered on from the one before: 1-methyl-4-phenylpiperidine, its phenyl a label and its ring a chair;
 * phenol, with an electron-pushing arrow from its O where `arrow` asks; 4-OTBS-anisole, its OTBS a label; ethyl acetate;
 * 4-phenyl-1-tosylpiperidine, drawn as the first; and toluene. The key draws each of the three labels out. Where `crooked` asks, the
 * OTBS stands bent aside, and the ring's corner beside the carbon it is on is pushed toward the methoxy's, by more than half a bond.
 */
function page(arrow: boolean, crooked = false) {
  const parts: Model[] = [];
  const add = (smiles: string, label: string | null, x: number) => parts.push(numbered(smiles, label, x, 20, parts.length ? nextFree(parts[parts.length - 1]) : 1));
  add("CC1CCN(C)CC1", "Ph", 10);
  add("Oc1ccccc1", null, 35);
  add("Cc1ccc(OC)cc1", "OTBS", 60);
  add("CCOC(C)=O", null, 85);
  add("CC1CCN(S(=O)(=O)c2ccc(C)cc2)CC1", "Ph", 110);
  add("Cc1ccccc1", null, 140);
  const [, phenol, anisole] = parts;
  if (crooked) {
    const [label, at, corner, , across] = anisole.atoms;
    const [out, up] = [label.x - at.x, label.y - at.y];
    Object.assign(corner, { x: corner.x + 0.35 * (across.x - corner.x), y: corner.y + 0.35 * (across.y - corner.y) });
    Object.assign(label, { x: at.x + 0.5 * out - 0.9 * up, y: at.y + 0.9 * out + 0.5 * up });
  }
  const [o, c] = [phenol.atoms[0].id, phenol.atoms[1].id];
  const relations: Relation[] = arrow ? [{ id: 1, kind: "electrons", ends: [{ atom: o }, { bond: phenol.bonds.find((b) => b.a === o || b.b === o)!.id }] }, { id: 2, kind: "link", ends: [{ atom: c }, { atom: phenol.atoms[4].id }] }] : [];
  const model: Model = { atoms: parts.flatMap((p) => p.atoms), bonds: parts.flatMap((p) => p.bonds) };
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model, relations, nextId: nextFree(model), nextRelationId: 3 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const chairs = [parts[0], parts[4]].map((p) => ringsOf(model).find((r) => r.ids.includes(p.atoms[1].id))!.ids);
  const made = chairsOn(model, chairs);
  if (!made || "refused" in made) throw new Error(made ? made.refused : "not offered");
  expect(store.getState().drawAsChair(made)).toBeNull();
  const ids = parts.map((p) => new Set(p.atoms.map((a) => a.id)));
  return { doc, store, chairs, ids, model: () => doc.getState().model };
}
type Page = ReturnType<typeof page>;

const clean = (p: Page, ...a: Parameters<typeof cleanUp> extends [unknown, ...infer Rest] ? Rest : never) =>
  cleanUp(p.store, ...a).catch((e: unknown) => {
    // (a group held for an arrow is said, all being laid out)
    if (!/left drawn out/.test((e as Error).message)) throw e;
  });
const LABELS = CLEAN_UP_ROWS.find((r) => r.field === "labels")!.choices.map((c) => c.value as (typeof CLEAN_UP_DEFAULTS)["labels"]);

/** Clean up of a part of 4-OTBS-anisole: its label and two carbons of its ring. */
const cleanPart = (p: Page) => clean(p, [...p.ids[2]].slice(0, 3), CLEAN_UP_DEFAULTS, { part: { atoms: [...p.ids[2]].slice(0, 3), bonds: [] } });

/**
 * Each way of drawing a structure of the page anew: the structures it is asked of, by their place, how, and - where the way leaves the
 * page exactly as it is - that it does (`asDrawn`), or that it is asked of the page with a part drawn crooked (`crooked`).
 */
const WAYS: readonly [string, readonly number[], (p: Page) => Promise<void> | void, ("asDrawn" | "crooked")?][] = [
  ["Draw flat, on one chair", [0], async (p) => expect(await drawnFlatOn(p.store, [p.chairs[0]])).toBeNull()],
  ["Draw flat, on two chairs at once", [0, 4], async (p) => expect(await drawnFlatOn(p.store, p.chairs)).toBeNull()],
  ["Clean up with Draw flat, of one chair", [0], (p) => clean(p, [p.chairs[0][0]], DRAWN_FLAT)],
  ...LABELS.map((labels): [string, readonly number[], (p: Page) => Promise<void>] => [`Clean up of one structure, Labels "${labels}"`, [2], (p) => clean(p, [...p.ids[2]].slice(0, 1), { ...CLEAN_UP_DEFAULTS, labels })]),
  ...LABELS.map((labels): [string, readonly number[], (p: Page) => Promise<void>] => [`Clean up of two structures at once, Labels "${labels}"`, [0, 2], (p) => clean(p, [[...p.ids[0]][0], [...p.ids[2]][0]], { ...CLEAN_UP_DEFAULTS, labels })]),
  // (nothing moves: the page's structures are drawn as the one door draws them, so the part comes back to its place and is left
  //  exactly as drawn - a clean part is never made worse, `partCleaned`)
  ["Clean up of a part drawn so already, the label in it", [2], (p) => cleanPart(p), "asDrawn"],
  ["Clean up of a part, the label in it", [2], (p) => cleanPart(p), "crooked"],
  ["the label drawn out", [2], (p) => p.store.getState().expandAbbreviation([...p.ids[2]][0])],
  ...[undefined, ...LABELS].map((labels): [string, readonly number[], (p: Page) => Promise<void>] => [
    `a conversation's clean_up, ${labels ? `"labels" "${labels}"` : "no option"}`,
    [2],
    async (p) => {
      const id = p.store.getState().addConversation(FRAME)!;
      p.store.getState().updateConversation(id, { frame: FRAME, rights: { read: true, propose: true } });
      const structure = `structure:${Math.min(...p.ids[2])}`;
      setConnectionMaker(() => scriptedModel([{ text: "", calls: [{ tool: "change", args: { command: "clean_up", ids: [structure], ...(labels ? { options: { labels } } : {}) } }] }, { text: "Done." }]));
      await p.store.getState().sendToConversation(id, "Go.");
      const said = p.doc.getState().conversations!.find((x) => x.id === id)!.said.flatMap((s) => (s.by === "tool" ? [s] : []));
      expect(said.map((s) => (s.ok ? true : s.answer))).toEqual([true]);
    },
  ]),
];

afterEach(() => setConnectionMaker(() => null));

const compound = (m: Model, ids: Set<number>) => identityOfDrawn(labelsDrawnOut(partOf(m, ids))).text;
describe.each([
  ["no arrow on the page", false],
  ["electron-pushing arrows on the structure that has the next ids", true],
])("a structure drawn anew among others, %s", (_what, arrow) => {
  it.each(WAYS)(
    "%s: nothing else on the page changes",
    async (_way, asked, run, drawn) => {
      const p = page(arrow, drawn === "crooked");
      const was = p.model();
      const relations = p.doc.getState().relations;
      const steps = p.doc.history().undoDepth;
      const others = new Set(p.ids.flatMap((ids, k) => (asked.includes(k) ? [] : [...ids])));
      // (what was asked for, whichever of its atoms are there: of 4-OTBS-anisole by its groups' names, two labels are left)
      const anew = (m: Model) => compound(m, new Set(m.atoms.flatMap((a) => (others.has(a.id) ? [] : [a.id]))));
      await run(p);
      const now = p.model();
      // (a way that leaves the page exactly as it is: not one atom of it moved, and no undo step made)
      if (drawn === "asDrawn") {
        expect(now).toBe(was);
        expect(p.doc.history().undoDepth).toBe(steps);
        return;
      }
      expect(now).not.toEqual(was);
      const rest = (m: Model) => p.ids.flatMap((ids, k) => (asked.includes(k) ? [] : [{ atoms: m.atoms.filter((a) => ids.has(a.id)), bonds: m.bonds.filter((b) => ids.has(b.a) || ids.has(b.b)) }]));
      expect(rest(now)).toEqual(rest(was));
      expect(p.doc.getState().relations).toEqual(relations);
      // (every id one atom's or one bond's, and what was asked for the compound it was)
      const all = [...now.atoms, ...now.bonds].map((x) => x.id);
      expect(new Set(all).size).toBe(all.length);
      expect(p.doc.getState().nextId).toBeGreaterThan(Math.max(...all));
      expect(anew(now)).toBe(anew(was));
      // (the part drawn crooked laid out: its ring's sides of one length again, its label still that label, and the methoxy beside it where it was)
      if (drawn === "crooked") {
        const [label, , , , , o, me] = p.ids[2];
        const at = new Map(now.atoms.map((a) => [a.id, a]));
        const ring = new Set(ringsOf(now).find((r) => r.ids.includes([...p.ids[2]][1]))!.ids);
        const sides = (m: Model) => m.bonds.filter((b) => ring.has(b.a) && ring.has(b.b)).map((b) => Math.hypot(...(["x", "y"] as const).map((k) => m.atoms.find((a) => a.id === b.a)![k] - m.atoms.find((a) => a.id === b.b)![k])));
        const spread = (m: Model) => Math.max(...sides(m)) - Math.min(...sides(m));
        expect(sides(now).length).toBe(6);
        expect(spread(was)).toBeGreaterThan(0.5);
        expect(spread(now)).toBeLessThan(1e-6);
        expect(at.get(label)!.el).toBe("OTBS");
        for (const id of [o, me]) expect(at.get(id)).toEqual(was.atoms.find((a) => a.id === id));
      }
      p.doc.undo();
      expect(p.model()).toEqual(was);
    },
    measured(1_500),
  );
});

describe("Clean-up is the same on every path", () => {
  const way = (name: string) => WAYS.find(([n]) => n === name)![2];
  const made = async (name: string) => {
    const p = page(true);
    await way(name)(p);
    return p.model();
  };
  it.each([
    ["Draw flat, on one chair", "Clean up with Draw flat, of one chair", 0, []],
    ["a conversation's clean_up, no option", 'Clean up of one structure, Labels "auto"', 2, []],
    ['a conversation\'s clean_up, "labels" "drawnOut"', 'Clean up of one structure, Labels "drawnOut"', 2, []],
    ['a conversation\'s clean_up, "labels" "byName"', 'Clean up of one structure, Labels "byName"', 2, ["Me", "OPMP", "t-Bu"]],
  ] as const)(
    "%s draws what %s draws, a label drawn out as there",
    async (one, other, asked, left) => {
      const [p, q] = [await made(one), await made(other)];
      expect(p).toEqual(q);
      const of = page(true).ids;
      const others = new Set(of.flatMap((ids, k) => (k === asked ? [] : [...ids])));
      expect(p.atoms.filter((a) => !others.has(a.id) && !elementOf(a.el)).map((a) => a.el).sort()).toEqual(left);
    },
    measured(3_000),
  );
});

describe("the ids of what is drawn anew", () => {
  it("a structure on the page is never drawn anew without the page's free ids", () => {
    // @ts-expect-error - a structure on the page, and no ids to draw its labels out with
    const without: From = { kind: "drawn" };
    const given: From = { kind: "drawn", ids: freeIdsOf({ nextId: 40 }) };
    expect([without.ids, given.ids]).toEqual([undefined, { next: 40 }]);
  });
});
