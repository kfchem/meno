/**
 * A conversation's `clean_up` of a drawing with groups written by their labels on it (docs/CONVERSATIONS.md, *To clean up*): whatever
 * *Labels* is asked for, the page after is the page the screen's Clean-up gives, atom for atom, and the compound is the one it was -
 * read with every label drawn out, not by the labels' letters. The compound of each is known beforehand: the group's SMILES written
 * before the rest's. Each through the page's own path, the scripted model calling the command as a model's reply would, nothing sent
 * anywhere.
 */
import "../parts/all";
import { afterEach, describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { CLEAN_UP_DEFAULTS, CLEAN_UP_ROWS } from "../../../../lib/chem/cleanUpOptions";
import { askedOf, type Picks } from "../cleanUpChoices";
import { cleanUp } from "../chem/cleanUp";
import { partFormula } from "../chem/formulasWritten";
import { identityOfDrawn, labelsDrawnOut } from "../chem/identityOf";
import { createWorkspaceDocument, type LaidAnew, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import type { PageCalls } from "./change";
import type { CleanUpPlan } from "./cleanUp";
import { setConnectionMaker } from "./connections";
import { scriptedModel } from "./scripted";
import { callTool } from "./tools";
import { scopeOf } from "./turn";

const FRAME = { x0: -10, y0: -10, x1: 90, y1: 60 };

/** What each label stands for, as a SMILES that ends at the atom it is attached by. */
const GROUPS = {
  CO2Me: "COC(=O)",
  CO2Et: "CCOC(=O)",
  CO2H: "OC(=O)",
  OMe: "CO",
  OEt: "CCO",
  Ph: "c9ccccc9-",
  OTBS: "CC(C)(C)[Si](C)(C)O",
  OAc: "CC(=O)O",
  NHBoc: "CC(C)(C)OC(=O)N",
  NHAc: "CC(=O)N",
  Bn: "c9ccccc9C",
  tBu: "CC(C)(C)",
  CN: "N#C",
  NO2: "[O-][N+](=O)",
  CF3: "FC(F)(F)",
  SO2Me: "CS(=O)(=O)",
  CONMe2: "CN(C)C(=O)",
  OTs: "Cc9ccc(cc9)S(=O)(=O)O",
  CHO: "O=C",
} as const;
type Label = keyof typeof GROUPS;

/** What the labels stand on, each a SMILES that begins at the atom they are attached to. */
const RESTS = {
  phenyl: "c1ccccc1",
  "4-tolyl": "c1ccc(C)cc1",
  benzyl: "Cc1ccccc1",
  ethyl: "CC",
  isopropyl: "C(C)C",
  "tert-butyl": "C(C)(C)C",
  cyclohexyl: "C1CCCCC1",
  acetyl: "C(=O)C",
  "4-hydroxybutyl": "CCCCO",
  "4-iodophenyl": "c1ccc(I)cc1",
} as const;
type Rest = keyof typeof RESTS;

/** Every choice of *Labels*, and none given. */
const CHOICES = [undefined, ...CLEAN_UP_ROWS.find((r) => r.field === "labels")!.choices.map((c) => c.value)] as const;

/** The rest with `label` on it - its atom 1 - about (20, 20), each atom off its place by up to a third of a bond, the same each time. */
function labelled(rest: Rest, label: string): Model {
  const m = drawnFromSmiles(`C${RESTS[rest]}`);
  const [cx, cy] = [m.atoms.reduce((s, a) => s + a.x, 0) / m.atoms.length, m.atoms.reduce((s, a) => s + a.y, 0) / m.atoms.length];
  return { ...m, atoms: m.atoms.map((a, i) => ({ ...a, ...(i === 0 ? { el: label } : {}), x: 20 + a.x - cx + (L / 3) * Math.sin(a.id * 1.7), y: 20 + a.y - cy + (L / 3) * Math.cos(a.id * 2.3) })) };
}

/** The compound drawn, whichever of its groups are written by their labels: its formula, and its structure. */
const compound = (m: Model) => {
  const out = labelsDrawnOut(m);
  return { formula: partFormula(out), structure: identityOfDrawn(out).text };
};
/** The compound the label and the rest make, from their SMILES alone. */
const known = (rest: Rest, label: Label) => compound(drawnFromSmiles(`${GROUPS[label]}${RESTS[rest]}`));

const nextOf = (m: Model) => Math.max(...m.atoms.map((a) => a.id), ...m.bonds.map((b) => b.id)) + 10;

type Said = { cleaned?: string[]; unchanged?: string[]; added?: string[]; deleted?: string[]; labels?: Record<string, string>; labelsLeft?: Record<string, string>; left?: string };

/** A page holding `model`, with a conversation over FRAME that may read and propose. */
function page(model: Model) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model, nextId: nextOf(model) });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const id = store.getState().addConversation(FRAME)!;
  store.getState().updateConversation(id, { frame: FRAME, rights: { read: true, propose: true } });
  const conversation = () => doc.getState().conversations!.find((x) => x.id === id)!;
  const cleaned = async (labels?: string, ids = [`structure:${Math.min(...model.atoms.map((a) => a.id))}`]) => {
    const args = { command: "clean_up", ids, ...(labels ? { options: { labels } } : {}) };
    setConnectionMaker(() => scriptedModel([{ text: "", calls: [{ tool: "change", args }] }, { text: "Done." }]));
    await store.getState().sendToConversation(id, "Go.");
    const [said] = conversation().said.flatMap((s) => (s.by === "tool" ? [{ ok: s.ok, answer: s.answer as unknown as Said }] : []));
    return { ...said, model: doc.getState().model };
  };
  const read = (name: string) => (callTool(doc.getState(), scopeOf(conversation()), { tool: "read", args: { id: name } }) as { ok: true; value: { atoms: { ref: string; label?: string }[] } }).value;
  return { doc, store, id, cleaned, read };
}

/** The same drawing on a page of its own, cleaned up as the screen's *Clean up with options* does it with that pick. */
async function screen(model: Model, labels?: string): Promise<Model> {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model, nextId: nextOf(model) });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  await cleanUp(store, Math.min(...model.atoms.map((a) => a.id)), labels ? askedOf({ labels } as Picks) : CLEAN_UP_DEFAULTS);
  return doc.getState().model;
}

/** The page as the person sees it: all but what was said, and the counters of names. */
const seen = (d: WorkspaceDocument) => Object.fromEntries(Object.entries({ ...d, conversations: undefined }).filter(([k]) => !/^next[A-Z]/.test(k)));

/** What is wrong with a page cleaned up by a conversation, told by the screen's page and the compound known; none, where nothing is. */
async function wrongIn(rest: Rest, label: Label, labels: string | undefined): Promise<string[]> {
  const m = labelled(rest, label);
  const want = known(rest, label);
  const [mine, theirs] = [await page(m).cleaned(labels), await screen(m, labels)];
  const now = compound(mine.model);
  const there = new Set(mine.model.atoms.map((a) => `atom:${a.id}`));
  const was = new Set(m.atoms.map((a) => `atom:${a.id}`));
  const { added = [], deleted = [], labels: reads = {} } = mine.answer ?? {};
  const wrong = [
    ...(compound(m).structure === want.structure ? [] : ["it was not drawn right to begin with"]),
    ...(mine.ok ? [] : [`refused: ${JSON.stringify(mine.answer)}`]),
    ...(now.formula === want.formula && now.structure === want.structure ? [] : [`${want.formula} became ${now.formula}, drawn ${mine.model.atoms.map((a) => a.el).join(" ")}`]),
    ...(JSON.stringify(mine.model) === JSON.stringify(theirs) ? [] : ["not the screen's page"]),
    ...(JSON.stringify([...added].sort()) === JSON.stringify([...there].filter((x) => !was.has(x)).sort()) ? [] : [`added said ${added.join(" ")}`]),
    ...(JSON.stringify([...deleted].sort()) === JSON.stringify([...was].filter((x) => !there.has(x)).sort()) ? [] : [`deleted said ${deleted.join(" ")}`]),
    ...Object.keys(reads).filter((x) => !there.has(x)).map((x) => `${x} read, and gone`),
    ...(mine.answer?.cleaned?.length === 1 && there.has(mine.answer.cleaned[0].replace("structure", "atom")) ? [] : [`cleaned said ${JSON.stringify(mine.answer?.cleaned)}`]),
    ...(labels === "drawnOut" && mine.model.atoms.some((a) => a.el === label) ? ["the label stayed"] : []),
  ];
  return wrong.map((w) => `${rest}-${label}, ${labels ?? "none given"}: ${w}`);
}

afterEach(() => setConnectionMaker(() => null));

describe("clean_up of a structure with a group's label on it", () => {
  // (three of the ten rests, each with every label by every choice; all ten where MENO_ALL_LABELS is set)
  for (const rest of process.env.MENO_ALL_LABELS ? (Object.keys(RESTS) as Rest[]) : (["phenyl", "cyclohexyl", "ethyl"] as const)) {
    it(`${rest}, each of ${Object.keys(GROUPS).length} labels by every choice of Labels: the compound it was, the screen's page atom for atom, every name said there`, async () => {
      const wrong: string[] = [];
      for (const label of Object.keys(GROUPS) as Label[]) for (const labels of CHOICES) wrong.push(...(await wrongIn(rest, label, labels)));
      expect(wrong).toEqual([]);
    }, 120000);
  }

  it("methyl benzoate drawn with its CO2Me: Drawn out draws its four atoms, Written by name keeps the OMe beside Bz - named, one undo step, Discard gives the page back", async () => {
    for (const [labels, els, added, deleted] of [
      ["drawnOut", ["C", "C", "C", "C", "C", "C", "C", "C", "O", "O"], 3, 0],
      ["byName", ["Bz", "C", "O"], 2, 6],
    ] as const) {
      const m = labelled("phenyl", "CO2Me");
      const p = page(m);
      const was = p.doc.getState();
      const steps = p.doc.history().undoDepth;
      const { ok, answer, model } = await p.cleaned(labels);
      expect(ok, labels).toBe(true);
      expect(model.atoms.map((a) => a.el).sort(), labels).toEqual(els);
      expect(compound(model), labels).toEqual(known("phenyl", "CO2Me"));
      expect([answer.added?.length ?? 0, answer.deleted?.length ?? 0], labels).toEqual([added, deleted]);
      // (each atom new to the page is read by its own name, the label's atom as what it is now)
      const read = new Map(p.read(answer.cleaned![0]).atoms.map((a) => [a.ref, a.label ?? ""]));
      for (const [ref, label] of Object.entries(answer.labels ?? {})) expect(read.get(ref), `${labels} ${ref}`).toBe(label);
      expect(p.doc.history().undoDepth - steps, labels).toBe(1);
      expect(p.store.getState().discardConversationChanges(p.id), labels).toBe("dropped");
      expect(seen(p.doc.getState()), labels).toEqual(seen(was));
    }
  });

  it("cannot be passed on by halves: a Clean-up's page call without the labels it drew out does not compile", () => {
    const halves = { change: { atoms: [], bonds: [] }, labels: [] };
    // @ts-expect-error - the labels drawn out are missing
    const laid: LaidAnew = halves;
    // @ts-expect-error - the same, given to the page's call
    const call = (calls: PageCalls) => calls.relayout(halves);
    // @ts-expect-error - and in what a conversation plans
    const plan: CleanUpPlan = { laid: halves, atoms: [], byPart: [], drawnOut: false };
    expect([laid, call, plan].every(Boolean)).toBe(true);
  });

  it("names the structure where none of the atoms it had is left: ethyl benzoate, drawn as a phenyl with its CO2Et, written OBz on an ethyl drawn", async () => {
    const m = labelled("phenyl", "CO2Et");
    const { answer, model } = await page(m).cleaned("byName");
    expect(model.atoms.map((a) => a.el).sort()).toEqual(["C", "C", "OBz"]);
    expect(answer.deleted).toHaveLength(m.atoms.length);
    expect(answer.labels).toEqual({ [`atom:${model.atoms.find((a) => a.el === "OBz")!.id}`]: "OBz" });
    expect(answer.cleaned).toEqual([`structure:${Math.min(...model.atoms.map((a) => a.id))}`]);
  });

  it("Drawn out says which label stays written, where it cannot be drawn out: an R on a phenyl, beside a CO2Me drawn out", async () => {
    const m = labelled("4-tolyl", "CO2Me");
    const [, far] = m.atoms.filter((a) => m.bonds.filter((b) => b.a === a.id || b.b === a.id).length === 1);
    const { ok, answer, model } = await page({ ...m, atoms: m.atoms.map((a) => (a === far ? { ...a, el: "R" } : a)) }).cleaned("drawnOut");
    expect(ok).toBe(true);
    expect(model.atoms.filter((a) => a.el !== "C").map((a) => a.el).sort()).toEqual(["O", "O", "R"]);
    expect(answer.labelsLeft).toEqual({ [`atom:${far.id}`]: "R" });
    // (each as a read gives it: a numbered R with its number, a label with its charge)
    for (const [as, label] of [[{ el: "R#", rgroups: [1] }, "R1"], [{ el: "LG", charge: 1 }, "LG+"]] as [Partial<Model["atoms"][number]>, string][]) {
      const p = page({ ...m, atoms: m.atoms.map((a) => (a === far ? { ...a, ...as } : a)) });
      const { answer } = await p.cleaned("drawnOut");
      expect(answer.labelsLeft).toEqual({ [`atom:${far.id}`]: label });
      expect(p.read(answer.cleaned![0]).atoms.find((a) => a.ref === `atom:${far.id}`)!.label).toBe(label);
    }
    // (and of a structure drawn so already, named unchanged: an ethyl with an R, beside the CO2Me drawn out)
    const lone: Model = (await page(labelled("ethyl", "R")).cleaned("drawnOut")).model;
    const beside: Model = { atoms: [...m.atoms, ...lone.atoms.map((a) => ({ ...a, id: a.id + 100, x: a.x + 30 }))], bonds: [...m.bonds, ...lone.bonds.map((b) => ({ ...b, id: b.id + 100, a: b.a + 100, b: b.b + 100 }))] };
    const two = await page(beside).cleaned("drawnOut", ["structure:1", "structure:101"]);
    expect(two.answer).toMatchObject({ cleaned: ["structure:1"], unchanged: ["structure:101"], labelsLeft: { "atom:101": "R" } });
    // (nothing said of labels where every one was drawn out, nor where they were not asked to be)
    expect((await page(m).cleaned("drawnOut")).answer).not.toHaveProperty("labelsLeft");
    expect((await page(m).cleaned("kept")).answer).not.toHaveProperty("labelsLeft");
  });
});
