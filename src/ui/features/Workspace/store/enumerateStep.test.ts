/**
 * Enumerate as a step, run from the store with a plugin standing in for
 * the stereoisomers (docs/WORKFLOWS-FOUNDATION.md, *Valence, and
 * stereocentres left open*): its valence checked by Meno's own rule, and
 * Stop stops it while its products are asked about.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

/** Each request held until let go, where `hold` says so: the checks' and the stereoisomers'. */
const held = { analyse: false, open: false, asked: [] as string[] };
let letGo: Array<() => void> = [];
const waitTurn = (hold: boolean) => (hold ? new Promise<void>((go) => letGo.push(go)) : Promise.resolve());

vi.mock("../../../../lib/roles/worker", async (actual) => ({
  ...(await actual<typeof import("../../../../lib/roles/worker")>()),
  rolePlugin: () => ({ id: "stand-in", name: "Stand-in" }),
  chemAtHand: async () => true,
  chemWorker: async () => ({
    request: async (op: string) => {
      held.asked.push(op);
      if (op === "analyse") {
        await waitTurn(held.analyse);
        return { atoms: [], bonds: [] };
      }
      if (op === "stereo_elements") {
        await waitTurn(held.open);
        return { read: true, elements: [] };
      }
      throw new Error(`no ${op} here`);
    },
  }),
}));

import { connectStoreToDocument, documentOf, storeOf } from ".";
import { createWorkspaceDocument } from "../document";
import { template } from "../workflow/testdata/enumerationCases";

/** A phenyl R1 of the chemist's (or the template `smiles`), wired into Enumerate with `lists`. */
function page(lists: string, smiles = "*c1ccccc1") {
  const doc = createWorkspaceDocument();
  doc.edit("draw", (d) => ({ ...d, model: template(smiles), nextId: 5000 }));
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const set = st().addSet({ x0: -50, y0: -50, x1: 50, y1: 50 });
  const step = st().addStep("enumerate", "meno", 80, 0);
  st().updateStep(step, { options: { lists } });
  st().connect({ set }, step);
  return { st, step, store };
}

describe("Enumerate as a step, its checks at hand", () => {
  beforeEach(() => {
    Object.assign(held, { analyse: false, open: false, asked: [] });
    letGo = [];
  });

  it("checks the valence by Meno's own rule, asking no plugin, and says so", async () => {
    const { st, step } = page("R1: Me\nCl");
    await st().runStep(step);
    const ran = st().steps.find((s) => s.id === step)!.ran!;
    expect(ran.ok).toBe(true);
    expect(ran.said).toMatch(/^2 made · Duplicates judged by Meno's identity/);
    expect(ran.said).toContain("Valence checked");
    expect(held.asked).not.toContain("analyse");
    expect(st().sets.find((b) => b.made?.step === step && b.made.exit === "out")!.members).toHaveLength(2);
  });

  it("stops before it makes anything where an option has too many bonds, naming it", async () => {
    const { st, step } = page("R1: Me\n*F(C)");
    await st().runStep(step);
    const ran = st().steps.find((s) => s.id === step)!.ran!;
    expect(ran.ok).toBe(false);
    // (refused as it is read, by Meno's SMILES reader: the atom named, and where it is)
    expect(ran.said).toContain('R1, option 2 ("*F(C)"): The SMILES cannot be read: its 2nd atom, F, has 2 bonds, more than it can take');
  });

  it("is stopped while Meno reads its products for configurations left open: nothing put in, and said to have stopped", async () => {
    const { st, step, store } = page("R1: Me\nCl\nBr");
    // (stopped the moment it starts reading them: its card says it is working)
    const off = store.subscribe((s) => {
      if (s.menoWorking[step]) {
        off();
        st().stopStep(step);
      }
    });
    await st().runStep(step);
    const ran = st().steps.find((s) => s.id === step)!.ran!;
    expect(ran).toMatchObject({ ok: false, stopped: true });
    expect(ran.said).toMatch(/^Stopped after /);
    // (the plugin asked nothing of what is left open: Meno reads that itself)
    expect(held.asked.filter((op) => op === "stereo_elements")).toHaveLength(0);
    expect(st().sets.some((b) => b.made?.step === step && (b.members?.length ?? 0) > 0)).toBe(false);
    expect(st().menoWorking[step]).toBeUndefined();
  });

  it("counts as left open only a product with a place that sets something: of R1-CH(CH3)OH, R1 methyl or ethyl, butan-2-ol alone", async () => {
    // (propan-2-ol's C2 has two methyls: one stereoisomer; butan-2-ol's C2 is a centre - answers by hand)
    const { st, step } = page("R1: Me\nEt", "*C(C)O");
    await st().runStep(step);
    expect(st().steps.find((s) => s.id === step)!.ran!.said).toMatch(/ · 1 with a configuration left open: 2$/);
  });

  it("says how many it looked at and found none left open", async () => {
    const { st, step } = page("R1: Me\nCl");
    await st().runStep(step);
    expect(st().steps.find((s) => s.id === step)!.ran!.said).toMatch(/ · No configuration left open$/);
  });

  it("brings its products into view eased, as a structure put down: each marked before it is on the page - and what stood there is not", async () => {
    const { st, step, store } = page("R1: Me\nCl");
    const before = new Set(st().model.atoms.map((a) => a.id));
    const unmarked: number[] = [];
    store.subscribe((s) => {
      for (const a of s.model.atoms) if (!before.has(a.id) && s.appeared[a.id] == null) unmarked.push(a.id);
    });
    await st().runStep(step);
    const made = st().model.atoms.filter((a) => !before.has(a.id));
    expect(made.length).toBeGreaterThan(10);
    expect(unmarked).toEqual([]);
    expect(st().model.atoms.filter((a) => before.has(a.id) && st().appeared[a.id] != null)).toEqual([]);
  });

  it("run again, its first products leave eased as the new ones come in, and an undo brings the first back in the same way", async () => {
    const { st, step, store } = page("R1: Me\nCl");
    const here = new Set(st().model.atoms.map((a) => a.id));
    await st().runStep(step);
    const first = st().model.atoms.filter((a) => !here.has(a.id)).map((a) => a.id);
    st().updateStep(step, { options: { lists: "R1: Br\nF\nI" } });
    await st().runStep(step);
    const left = new Set(st().leaving.flatMap((l) => l.atoms.map((a) => a.id)));
    const second = st().model.atoms.filter((a) => !here.has(a.id)).map((a) => a.id);
    expect(second.some((id) => first.includes(id))).toBe(false);
    expect(first.every((id) => left.has(id))).toBe(true);
    expect(second.every((id) => st().appeared[id] != null)).toBe(true);
    documentOf(store)!.undo();
    expect(st().model.atoms.map((a) => a.id)).toEqual(expect.arrayContaining(first));
    expect(first.every((id) => st().appeared[id] != null)).toBe(true);
    expect(second.every((id) => st().leaving.some((l) => l.atoms.some((a) => a.id === id)))).toBe(true);
  });
});
