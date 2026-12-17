/**
 * One Clean-up drawn by the options asked of it (docs/EDITOR-2D.md, *Clean up with options*; lib/chem/cleanUpOptions): each choice through
 * the one door (chem/cleanUp `drawnAfresh`), the same by the screen's picks as by the record a conversation gives, nothing of it kept.
 * Known answers, the plugin stood in for as chem/oneDoor.test.ts stands in for it (testdata/flatSeed).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { CLEAN_UP_DEFAULTS, optionsRead, type CleanUpOptions } from "../../../../lib/chem/cleanUpOptions";
import { elementOf } from "../../../../lib/chem/elements";
import { styleOf } from "../../../../lib/chem/style";
import { askedOf } from "../cleanUpChoices";
import { createWorkspaceDocument, emptyWorkspaceDocument, expandAbbreviation } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { workspaceText } from "../utils/workspace";
import { cleanUp, DRAWN_FLAT, PLACED } from "./cleanUp";
import { cleanUpRowsAt } from "./cleanUpRows";
import { nextFree } from "./engineLayout";
import { structureFromSmiles, withoutStereoOpen } from "./fromSmiles";
import { identityOfDrawn } from "./identityOf";
import { apart, same } from "./testdata/oneDrawing";

vi.mock("../../../../lib/roles/worker", () => ({
  chemWorker: async () => ({
    request: async (op: string, args: { smiles?: string }) => {
      if (op !== "from_smiles") throw new Error(`not asked here: ${op}`);
      const { flatMolfile } = await import("./testdata/flatSeed");
      return { molblock: flatMolfile(args.smiles!) };
    },
  }),
}));

const root = fileURLToPath(new URL("../../../../../", import.meta.url));
const bench = ["molecules.json", "heldout.json"].flatMap((f) => JSON.parse(readFileSync(resolve(root, "scripts/layout", f), "utf8")).molecules as { name: string; smiles?: string }[]);
const smilesOf = (name: string) => bench.find((m) => m.name === name)!.smiles!;
const style = styleOf(createWorkspaceDocument().getState().style);

function canvas(m: Model) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model: m, nextId: nextFree(m) + 10 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store };
}

/** `m` after one Clean-up asked `options`. */
async function cleaned(m: Model, options?: CleanUpOptions): Promise<Model> {
  const { store } = canvas(m);
  await cleanUp(store, null, options);
  return store.getState().model;
}

const placed = async (smiles: string) => withoutStereoOpen(await structureFromSmiles(smiles, style)) as Model;
const labels = (m: Model) => m.atoms.filter((a) => a.el !== "*" && !elementOf(a.el)).map((a) => a.el).sort();
const deep = (m: Model) => m.atoms.filter((a) => a.z != null).length;
/** What a drawing says - the compound, R/S, E/Z - each group written by name drawn out again first, as Expand abbreviation draws it. */
const identity = (m: Model) =>
  identityOfDrawn(m.atoms.filter((a) => !elementOf(a.el) && a.el !== "*").reduce((d, a) => expandAbbreviation(d, a.id), { ...emptyWorkspaceDocument(), model: m, nextId: nextFree(m) }).model).text;
/** The drawing's atoms by element and place about its middle, in order: two drawings of one structure the same, ids aside. */
function places(m: Model): string[] {
  const [cx, cy] = [m.atoms.reduce((s, a) => s + a.x, 0) / m.atoms.length, m.atoms.reduce((s, a) => s + a.y, 0) / m.atoms.length];
  return m.atoms.map((a) => `${a.el} ${(a.x - cx).toFixed(3)} ${(a.y - cy).toFixed(3)}`).sort();
}

describe("Labels", () => {
  it("paclitaxel: Auto writes OAc twice, OBz and NHBz (42 atoms); Drawn out leaves every group drawn out, as placed from its SMILES (64 atoms)", async () => {
    const P = await placed(smilesOf("Paclitaxel"));
    expect([P.atoms.length, labels(P)]).toEqual([64, []]);
    const auto = await cleaned(P, { ...CLEAN_UP_DEFAULTS, labels: "auto" });
    expect([auto.atoms.length, labels(auto)]).toEqual([42, ["NHBz", "OAc", "OAc", "OBz"]]);
    const out = await cleaned(P, { ...CLEAN_UP_DEFAULTS, labels: "drawnOut" });
    expect([out.atoms.length, labels(out)]).toEqual([64, []]);
    expect(places(out)).toEqual(places(P));
    // (each choice: what the drawing says - R/S, E/Z, the compound - as before)
    expect(identity(auto)).toBe(identity(P));
    expect(identity(out)).toBe(identity(P));
  }, 120000);
});

describe("Chairs", () => {
  it("lactose and digoxin: Auto draws a chair of every unit, as placed; Flat draws every ring flat, nothing in depth, the compound the same", async () => {
    for (const name of ["Lactose", "Digoxin"]) {
      const P = await placed(smilesOf(name));
      expect(deep(P), name).toBe(name === "Lactose" ? 21 : 27);
      const auto = await cleaned(P, { ...CLEAN_UP_DEFAULTS, chairs: "auto" });
      expect(same(apart(P, auto)), `${name}: ${JSON.stringify(apart(P, auto))}`).toBe(true);
      const flat = await cleaned(P, { ...CLEAN_UP_DEFAULTS, chairs: "flat" });
      expect(deep(flat), name).toBe(0);
      expect(identity(flat), name).toBe(identity(P));
      // (Draw flat asks the same: one record)
      expect(DRAWN_FLAT).toEqual({ ...CLEAN_UP_DEFAULTS, chairs: "flat" });
    }
  }, 240000);
});

describe("what one Clean-up is asked", () => {
  it("none given, or every option left out of what a conversation gives, draws what the key draws", async () => {
    const P = await placed(smilesOf("Paclitaxel"));
    const key = await cleaned(P);
    const read = optionsRead({});
    expect(read.ok).toBe(true);
    expect(places(await cleaned(P, read.ok ? read.options : undefined))).toEqual(places(key));
    expect(places(await cleaned(P, askedOf({})))).toEqual(places(key));
  }, 120000);

  it("by the screen's picks and by the record a conversation gives, each choice, one drawing", async () => {
    const P = await placed(smilesOf("Lactose"));
    for (const given of ['{"labels": "drawnOut"}', '{"chairs": "flat"}', '{"labels": "drawnOut", "chairs": "flat"}']) {
      const read = optionsRead(JSON.parse(given));
      expect(read.ok, given).toBe(true);
      const byForm = await cleaned(P, read.ok ? read.options : undefined);
      const byScreen = await cleaned(P, askedOf(JSON.parse(given)));
      expect(places(byScreen), given).toEqual(places(byForm));
    }
  }, 240000);

  it("is one undo step, undone to the drawing before, redone to the one after, and nothing of it is saved but the drawing", async () => {
    const P = await placed(smilesOf("Paclitaxel"));
    const { doc, store } = canvas(P);
    const before = JSON.parse(workspaceText(store.getState()));
    await cleanUp(store, null, { labels: "drawnOut", wayRound: "standard", chairs: "flat" });
    const after = store.getState().model;
    const saved = JSON.parse(workspaceText(store.getState()));
    // (the file differs by the drawing alone: no option, no style item, nothing else written)
    const rest = (w: Record<string, unknown>) => Object.fromEntries(Object.entries(w).filter(([k]) => !["atoms", "bonds", "nextId"].includes(k)));
    expect(rest(saved)).toEqual(rest(before));
    expect(JSON.stringify(saved)).not.toMatch(/drawnOut|chairs/);
    doc.undo();
    expect(places(store.getState().model)).toEqual(places(P));
    doc.redo();
    expect(places(store.getState().model)).toEqual(places(after));
    // (the next plain Clean-up: the key's drawing again)
    await cleanUp(store, null);
    expect(labels(store.getState().model)).toEqual(["NHBz", "OAc", "OAc", "OBz"]);
  }, 120000);

  it("placement is the door asked Labels Drawn out and nothing else", () => {
    expect(PLACED).toEqual({ ...CLEAN_UP_DEFAULTS, labels: "drawnOut" });
  });
});

describe("the options listed for what was right-clicked", () => {
  it("are Labels alone for a structure with no sugar unit, Labels and Chairs where one holds one, none on an empty page", async () => {
    const names = (m: Model) => cleanUpRowsAt(m, null).map((r) => r.name);
    expect(names(await placed(smilesOf("Paclitaxel")))).toEqual(["Labels"]);
    expect(names(await placed(smilesOf("Lactose")))).toEqual(["Labels", "Chairs"]);
    expect(names({ atoms: [], bonds: [] })).toEqual([]);
  }, 120000);
});
