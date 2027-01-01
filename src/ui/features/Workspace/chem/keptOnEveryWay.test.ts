/**
 * What the page has on a group - an electron-pushing arrow, an arrow between atoms, an orbital, a ring filled with a colour or given a
 * circle, a colour, an atom map - is there after a Clean-up, whichever way it is asked for (docs/LAYOUT-2D.md, *What a group is left
 * drawn for*, *One door*): of one structure, of everything on the page, by its groups' names, of a part of it, of a part with a bond named
 * to lie level, of the structures of a set, in a conversation - the structure whole, or a part of it - and alike across an arrow. The
 * page: Boc-tyramine O-tosylate, its atoms knocked off their places, an arrow, and the same with a bromine beside its methyl. With nothing
 * on it each way that lays out the whole structure writes both of its groups by name, which is what would take them away.
 */
import "../parts/all";
import { afterEach, describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as k } from "../../../../lib/chem/acs";
import { CLEAN_UP_DEFAULTS, type CleanUpOptions } from "../../../../lib/chem/cleanUpOptions";
import { elementOf } from "../../../../lib/chem/elements";
import type { Relation } from "../../../../lib/chem/relation";
import { measured } from "../../../../testing/timeouts";
import { setConnectionMaker } from "../conversation/connections";
import { scriptedModel } from "../conversation/scripted";
import { createWorkspaceDocument, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { ringThere } from "../utils/rings";
import { framesFitted } from "../workflow/fitFrames";
import { addSet } from "../workflow/model";
import { mapStanding } from "./atomMap";
import { cleanUp } from "./cleanUp";
import { askedByKey } from "./cleanUpAsked";
import { schemeOf } from "./testdata/reactionStep";

// (the Boc's carbons 1 to 4, O 5, C=O 6 and 7, N 8, CH2 9 and 10, the ring 11 to 16, the tosylate's O 17, S 18, O's 19 and 20, its ring 21 to 24, 26 and 27)
const TOSYLATE = "CC(C)(C)OC(=O)NCCc1ccc(cc1)OS(=O)(=O)c1ccc(C)cc1";
const RING = "21-22-23-24-26-27";
const BOC = [1, 2, 3, 4, 5, 6, 7];

type Page = ReturnType<typeof page>;
/** The page, with `more` on it; its arrow keeps the atom map of its step where `mapped` asks. */
function page(more: (m: Model) => Partial<WorkspaceDocument>, mapped: boolean) {
  const { model: straight, arrows, ids } = schemeOf([TOSYLATE, `${TOSYLATE}Br`], [27]);
  const model: Model = { ...straight, atoms: straight.atoms.map((a) => ({ ...a, x: a.x + (a.id % 2 ? 0.3 * k : 0), y: a.y + (a.id % 3 ? 0 : 0.25 * k) })) };
  const first = model.atoms.filter((a) => a.id < 100);
  const [xs, ys] = [first.map((a) => a.x), first.map((a) => a.y)];
  const frame = { x0: Math.min(...xs) - k, y0: Math.min(...ys) - k, x1: Math.max(...xs) + k, y1: Math.max(...ys) + k };
  const doc = createWorkspaceDocument();
  const bare = { ...doc.getState(), model, arrows: mapped ? arrows : arrows.map(({ atomMap: _map, ...a }) => a), nextId: 9100, nextRelationId: 10 };
  doc.reset({ ...bare, ...more(model) });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store, ids, frame, was: doc.getState().model, bond: (a: number, b: number) => model.bonds.find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a))!.id };
}

const said = /left drawn out|share too little/;
const clean = (p: Page, around: Parameters<typeof cleanUp>[1], options: Partial<CleanUpOptions> = {}, asked: Parameters<typeof cleanUp>[3] = {}) =>
  cleanUp(p.store, around, { ...CLEAN_UP_DEFAULTS, ...options }, asked).catch((e: Error) => {
    // (a group left drawn out for what is on it is said, all being laid out)
    if (!said.test(e.message)) throw e;
  });
/** The Clean-up key, with what is selected. */
const key = (p: Page) => {
  const { around, asked } = askedByKey(p.store.getState(), null);
  return clean(p, around, {}, asked);
};
/** A conversation's `clean_up` of `ids`. */
async function inConversation(p: Page, ids: readonly string[]) {
  // (wide of the structure: a conversation's card lies along its frame's right edge)
  const frame = { x0: p.frame.x0 - 10 * k, y0: p.frame.y0 - 20 * k, x1: p.frame.x1 + 60 * k, y1: p.frame.y1 + 20 * k };
  const id = p.store.getState().addConversation(frame)!;
  p.store.getState().updateConversation(id, { frame, rights: { read: true, propose: true } });
  setConnectionMaker(() => scriptedModel([{ text: "", calls: [{ tool: "change", args: { command: "clean_up", ids } }] }, { text: "Done." }]));
  await p.store.getState().sendToConversation(id, "Go.");
  const answers = p.doc.getState().conversations!.find((x) => x.id === id)!.said.flatMap((s) => (s.by === "tool" ? [s] : []));
  expect(answers.map((s) => (s.ok ? true : s.answer))).toEqual([true]);
}
const part = { atoms: BOC, bonds: [] };

/** Each way: how it is asked, and whether it lays out the whole structure - a part of one has no group written. */
const WAYS: readonly [string, (p: Page) => Promise<void>, "whole" | "part"][] = [
  ["the key, on one structure", (p) => clean(p, 1), "whole"],
  ["the key, on the whole page", (p) => key(p), "whole"],
  ["with options, every group by its name", (p) => clean(p, 1, { labels: "byName" }), "whole"],
  ["the key, on a part selected", (p) => (p.store.setState({ sel: { atoms: new Set(BOC), bonds: new Set() } }), key(p)), "part"],
  ["a part, a bond named to lie level", (p) => clean(p, BOC, { wayRound: { bond: p.bond(8, 9), lies: "level" } }, { part }), "part"],
  [
    "the key, on a set",
    (p) => {
      p.doc.reset(framesFitted(addSet(p.doc.getState(), p.frame), undefined, undefined));
      p.store.getState().setWorkflowView({ chosenSet: p.doc.getState().sets![0].id });
      return key(p);
    },
    "whole",
  ],
  ["a conversation's clean_up, of the structure", (p) => inConversation(p, ["structure:1"]), "whole"],
  ["a conversation's clean_up, of a part", (p) => inConversation(p, BOC.map((id) => `atom:${id}`)), "part"],
  ["alike across the arrow", (p) => clean(p, null, { reaction: "alike" }), "whole"],
];

/** Each thing put on a group; the arrow's atom map, where its step has one. */
const bondIn = (m: Model, a: number, b: number) => m.bonds.find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a))!.id;
const ON: readonly [string, (m: Model) => Partial<WorkspaceDocument>, "mapped"?][] = [
  ["arrows", (m) => ({ relations: [{ id: 1, kind: "electrons", ends: [{ bond: bondIn(m, 6, 7) }, { atom: 7 }] }, { id: 2, kind: "link", ends: [{ atom: 1 }, { atom: 19 }] }] as Relation[] })],
  ["orbitals", (m) => ({ relations: [{ id: 1, kind: "orbital", ends: [{ bond: bondIn(m, 6, 7) }], shape: { form: "pi" } }, { id: 2, kind: "orbital", ends: [{ atom: 20 }], shape: { form: "p" } }] as Relation[] })],
  ["a ring filled and a colour on part of the other group", (m) => ({ ringFills: { [RING]: "#fff2a8" }, model: { ...m, atoms: m.atoms.map((a) => (a.id === 7 ? { ...a, color: "#cc0000" } : a)) } })],
  ["a ring given a circle", () => ({ aromaticRings: { [RING]: true } })],
  ["an atom map", () => ({}), "mapped"],
];

const labels = (m: Model) => m.atoms.filter((a) => a.id < 100 && (!elementOf(a.el) || a.abbrev)).map((a) => a.el).sort();

afterEach(() => setConnectionMaker(() => null));

describe("what is on a group is there after a Clean-up", () => {
  describe.each(WAYS)("%s", (way, run, of) => {
    it("lays the structure out: with nothing on it, both its groups by name where it is laid out whole", async () => {
      // (alike across the arrow is asked of a step with its map, which holds them)
      const alike = way.startsWith("alike");
      const p = page(() => ({}), alike);
      await run(p);
      const after = p.doc.getState().model;
      expect(after).not.toEqual(p.was);
      expect(labels(after)).toEqual(of === "part" || alike ? [] : ["NHBoc", "OTs"]);
    }, measured(3_000));

    it.each(ON)("%s", async (_what, more, mapped) => {
      const p = page(more, !!mapped || way.startsWith("alike"));
      const { relations, ringFills, aromaticRings, arrows } = p.doc.getState();
      await run(p);
      const now = p.doc.getState();
      expect(now.model).not.toEqual(p.was);
      // (each arrow and orbital on the atoms and bonds it was on, each of them drawn)
      const there = new Set([...now.model.atoms, ...now.model.bonds].map((x) => x.id));
      // (an orbital's way, given none, is the drawing's: found as it is settled)
      const on = (rs: typeof relations) => (rs ?? []).map((r) => [r.id, r.kind, r.ends]);
      expect(on(now.relations)).toEqual(on(relations));
      for (const r of now.relations ?? []) for (const e of r.ends) expect(there).toContain("bond" in e ? e.bond : "atom" in e ? e.atom : -1);
      expect([now.ringFills, now.aromaticRings]).toEqual([ringFills, aromaticRings]);
      for (const ring of Object.keys({ ...ringFills, ...aromaticRings })) expect(ringThere(now.model, ring)).toBe(true);
      expect(now.model.atoms.filter((a) => a.color).map((a) => [a.id, a.color])).toEqual(p.was.atoms.filter((a) => a.color).map((a) => [a.id, a.color]));
      expect(now.arrows.map((a) => mapStanding(a, now.model))).toEqual(arrows.map((a) => mapStanding(a, p.was)));
      expect(now.arrows.map((a) => a.atomMap)).toEqual(arrows.map((a) => a.atomMap));
      p.doc.undo();
      expect(p.doc.getState().model).toEqual(p.was);
    }, measured(3_000));
  });
});
