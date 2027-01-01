/**
 * A set of conformers shows its lowest until one is picked (docs/WORKFLOWS.md, *Results*; utils/firstTurn `firstFrame`): whatever step
 * gave it, in whatever order it holds them, and as a file or a copy brings it back; and the one a person picked stays.
 */
import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from ".";
import { addMolecule3d, createWorkspaceDocument } from "../document";
import { readCarried3D } from "../utils/copyPaste";
import { carriedOf, readWorkspace, workspaceText } from "../utils/workspace";
import { setMolecules } from "../workflow/entries";
import type { StepKind } from "../workflow/kinds";
import type { Molecule3D } from "./types";
import "../../../../testing/runsThere";

const KCAL = 1 / 627.5094740631;
/** Butane's four carbons turned about the middle bond by `w` degrees: 180 anti, 65 gauche. */
function carbons(w: number): number[] {
  const [long, lean] = [1.53, ((180 - 112) * Math.PI) / 180];
  const turned = (w * Math.PI) / 180;
  const [out, up] = [long * Math.cos(lean), long * Math.sin(lean)];
  return [-out, up, 0, 0, 0, 0, long, 0, 0, long + out, up * Math.cos(turned), up * Math.sin(turned)];
}
const atomsOf = (xyz: readonly number[]) => [0, 1, 2, 3].map((i) => ({ el: "C", x: xyz[3 * i], y: xyz[3 * i + 1], z: xyz[3 * i + 2] }));
const bonds = [0, 1, 2].map((i) => ({ a1: i, a2: i + 1, order: 1 }));
/** Butane's conformers as they were given, each turned by its angle, at its energy above the anti one in kcal/mol. */
const butane = (given: readonly [number, number][]): Omit<Molecule3D, "id"> => ({
  atoms: atomsOf(carbons(given[0][0])),
  bonds,
  frames: given.slice(1).map(([w]) => carbons(w)),
  energies: given.map(([, e]) => -158 + e * KCAL),
  numbers: given.map((_, i) => i + 1),
  conformerSet: true,
  at: { x: 0, y: 0 },
});
const GAUCHE_FIRST: [number, number][] = [
  [65, 0.78],
  [180, 0],
  [-65, 0.78],
];

function page(m: Omit<Molecule3D, "id">) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  doc.edit("add", (d) => addMolecule3d(d, m));
  const st = () => store.getState();
  /** What a step gives of it, run. */
  const through = async (kind: StepKind, options: Record<string, string>) => {
    const input = st().sets.find((b) => !b.made)?.id ?? st().addSet({ x0: -6, y0: -6, x1: 6, y1: 6 });
    const step = st().addStep(kind, "meno", 400, 0);
    st().updateStep(step, { options });
    st().connect({ set: input }, step);
    await st().runStep(step);
    const made = st().sets.find((b) => b.made?.step === step && (b.made.exit ?? "out") === "out");
    return made ? setMolecules(st(), made) : [];
  };
  return { doc, st, through, shown: (id: number) => st().frames3d[id] ?? 0 };
}
/** The energy of each conformer `m` holds, in kcal/mol above the anti one, in its order. */
const above = (m: Pick<Molecule3D, "energies">) => m.energies!.map((e) => +((e + 158) / KCAL).toFixed(2));

describe("a set of conformers shows its lowest until one is picked", () => {
  const steps: [string, StepKind, Record<string, string>, number[]][] = [
    ["Remove duplicates", "duplicates", {}, [0.78, 0, 0.78]],
    ["Rank, the highest first", "rank", { property: "energy", order: "highest first", keep: "3" }, [0.78, 0.78, 0]],
    ["Filter", "filter", { conditions: "number ≥ 1", match: "all" }, [0.78, 0, 0.78]],
    ["Energy window", "energy-window", { window: "3" }, [0.78, 0, 0.78]],
  ];
  it.each(steps)("%s: the anti butane, the order of the entries as the step gave them", async (_name, kind, options, order) => {
    const { through, shown } = page(butane(GAUCHE_FIRST));
    const [m] = await through(kind, options);
    expect(above(m)).toEqual(order);
    expect(above(m)[shown(m.id)]).toBe(0);
  });

  it("the one picked stays, in the set it was picked in, whatever is done to the page after", async () => {
    const { st, through, shown } = page(butane(GAUCHE_FIRST));
    const id = st().molecules3d[0].id;
    expect(shown(id)).toBe(1);
    st().setFrame3d(id, 0);
    const [made] = await through("duplicates", {});
    expect(shown(id)).toBe(0);
    expect(shown(made.id)).toBe(1);
    st().setFrame3d(made.id, 2);
    st().addCaption("butane", 0, 8);
    expect([shown(id), shown(made.id)]).toEqual([0, 2]);
  });

  it("is undone and redone showing the one picked, the first too", () => {
    const { doc, st, shown } = page(butane(GAUCHE_FIRST));
    const id = st().molecules3d[0].id;
    st().setFrame3d(id, 0);
    doc.undo();
    expect(st().molecules3d).toHaveLength(0);
    doc.redo();
    expect(shown(id)).toBe(0);
    st().setFramesConformers(id, false);
    for (const go of [doc.undo, doc.undo, doc.redo]) go();
    expect(st().molecules3d[0].conformerSet).toBe(true);
    expect(shown(id)).toBe(0);
  });

  it("is saved and opened, copied and pasted, showing the one it showed; from a file that says none, the lowest", () => {
    for (const picked of [null, 0, 2]) {
      const a = page(butane(GAUCHE_FIRST));
      const id = a.st().molecules3d[0].id;
      if (picked != null) a.st().setFrame3d(id, picked);
      const text = workspaceText(a.st());
      const b = page(butane(GAUCHE_FIRST));
      b.st().openWorkspace(readWorkspace(text)!, true);
      expect(b.shown(b.st().molecules3d[0].id)).toBe(picked ?? 1);
      b.st().pasteModel({ atoms: [], bonds: [], molecules3d: carriedOf(a.st()) });
      expect(b.shown(b.st().molecules3d[1].id)).toBe(picked ?? 1);
    }
    const [{ frame, ...none }] = carriedOf(page(butane(GAUCHE_FIRST)).st());
    expect(frame).toBe(1);
    expect(readCarried3D(none)!.frame).toBe(1);
  });

  it("a page of an earlier version, whose set says no frame, opens at its first, as it was drawn; at the one it says, where it says one", () => {
    const a = page(butane(GAUCHE_FIRST));
    const now = JSON.parse(workspaceText(a.st()));
    for (const frame of [undefined, 2]) {
      const [{ frame: _shown, mayHoldCopies: _asked, ...set }] = now.molecules3d;
      const old = { ...now, version: 5, molecules3d: [{ ...set, ...(frame ? { frame } : {}) }] };
      const b = page(butane(GAUCHE_FIRST));
      b.st().openWorkspace(readWorkspace(JSON.stringify(old))!, true);
      expect(b.shown(b.st().molecules3d[0].id)).toBe(frame ?? 0);
    }
  });

  it("never one that failed, nor any but the first where which is the lowest is not known, or it is no set of conformers", () => {
    const failed = [null, { kind: "died" }, null];
    const shownOf = (m: Partial<Molecule3D>) => {
      const { st, shown } = page({ ...butane(GAUCHE_FIRST), ...m } as never);
      return shown(st().molecules3d[0].id);
    };
    expect(shownOf({})).toBe(1);
    expect(shownOf({ failed } as never)).toBe(0);
    expect(shownOf({ energies: [-158, NaN, -158.1] })).toBe(0);
    expect(shownOf({ energies: undefined })).toBe(0);
    expect(shownOf({ marksUnread: true })).toBe(0);
    expect(shownOf({ conformerSet: undefined })).toBe(0);
  });
});
