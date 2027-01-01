import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createWorkspaceDocument, emptyWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { addStep } from "./model";
import { clickedOpen, DOUBLE_CLICK_MS } from "./cardOpen";
import { flowAlone, selectedAlone, stepEnterOpens } from "./clickAgain";

// A step or a set is selected by a click, and changed by a click again: a click on one not selected, or on one of more selected,
// selects it alone and does no more; a click on one that was the whole selection as it was pressed opens a step to its options, or
// makes a set the current one; Enter on a step selected alone opens it (docs/WORKFLOWS.md, *Selected, then opened*). Known answers by hand.

/** A Filter (step 1; its sets 2 and 3) and an Energy step (4; its set 5), with two carbons (6 and 7, bond 8) beside them. */
function page() {
  let doc = addStep(emptyWorkspaceDocument(), "filter", 0, 0);
  doc = addStep(doc, "energy", 300, 0, {}, "tightbind");
  doc = { ...doc, model: { atoms: [{ id: 6, el: "C", x: -40, y: 0, r: 0.3 }, { id: 7, el: "C", x: -38.5, y: 0, r: 0.3 }], bonds: [{ id: 8, a: 6, b: 7, order: 1 }] }, nextId: 20 };
  const d = createWorkspaceDocument();
  d.reset(doc);
  const store = createEditorStore(d);
  connectStoreToDocument(store, d);
  return { store, st: () => store.getState() };
}
const flowSel = (st: { selFlow: { sets: Set<number>; steps: Set<number> } }) => ({ sets: [...st.selFlow.sets].sort(), steps: [...st.selFlow.steps].sort() });

describe("a step or a set the whole selection", () => {
  it("is so only with nothing else selected, of any kind", () => {
    const { st } = page();
    expect(page().st().steps.map((s) => s.id)).toEqual([1, 4]);
    expect(flowAlone(st(), { step: 1 })).toBe(false);
    st().selectAlone("step", 1);
    expect(flowAlone(st(), { step: 1 })).toBe(true);
    expect(flowAlone(st(), { step: 4 })).toBe(false);
    // (a set of the same number is not the step)
    expect(flowAlone(st(), { set: 1 })).toBe(false);
    st().selectAlone("set", 2);
    expect(flowAlone(st(), { set: 2 })).toBe(true);
    expect(flowAlone(st(), { step: 1 })).toBe(false);
    // (with another step, another set, or atoms selected too: not alone)
    st().selectFlow({ sets: [], steps: [1, 4] });
    expect(flowAlone(st(), { step: 1 })).toBe(false);
    st().selectFlow({ sets: [2], steps: [1] });
    expect(flowAlone(st(), { step: 1 })).toBe(false);
    expect(flowAlone(st(), { set: 2 })).toBe(false);
    st().selectAlone("step", 1);
    st().selectStructure(6);
    st().selectFlow({ sets: [], steps: [1] }, true);
    expect(flowSel(st())).toEqual({ sets: [], steps: [1] });
    expect(st().sel.atoms.size).toBe(2);
    expect(flowAlone(st(), { step: 1 })).toBe(false);
  });
});

describe("a click that is not a click again", () => {
  it("on a step not selected: it selected alone, its options not opened, the current set kept; its click told back", () => {
    const { store, st } = page();
    st().selectStructure(6);
    st().setWorkflowView({ chosenSet: 5 });
    expect(selectedAlone(store, { step: 4 }, 1000)).toEqual({ step: 4, at: 1000, wasOpen: false });
    expect(flowSel(st())).toEqual({ sets: [], steps: [4] });
    expect(st().sel.atoms.size).toBe(0);
    expect([st().openStep, st().chosenSet]).toEqual([null, 5]);
  });

  it("on a set not selected: it selected alone, not made the current one; no click told back", () => {
    const { store, st } = page();
    st().selectAlone("step", 1);
    expect(selectedAlone(store, { set: 3 }, 1000)).toBeNull();
    expect(flowSel(st())).toEqual({ sets: [3], steps: [] });
    expect(st().chosenSet).toBeNull();
  });

  it("on one of more selected: it selected alone, as a file browser does - never opened", () => {
    const { store, st } = page();
    st().selectFlow({ sets: [2, 5], steps: [1, 4] });
    selectedAlone(store, { step: 1 }, 1000);
    expect(flowSel(st())).toEqual({ sets: [], steps: [1] });
    expect(st().openStep).toBeNull();
    st().selectFlow({ sets: [2, 5], steps: [1] });
    selectedAlone(store, { set: 5 }, 1000);
    expect(flowSel(st())).toEqual({ sets: [5], steps: [] });
    expect(st().chosenSet).toBeNull();
  });

  it("on a step open but not selected: it selected, left open; a second click on it soon after - a double-click - shuts it", () => {
    const { store, st } = page();
    st().setWorkflowView({ openStep: 4 });
    const first = selectedAlone(store, { step: 4 }, 1000);
    expect(first).toEqual({ step: 4, at: 1000, wasOpen: true });
    expect([st().openStep, flowAlone(st(), { step: 4 })]).toEqual([4, true]);
    // (the second, a click again on it now selected alone: cardOpen's rule, the first click kept)
    expect(clickedOpen(st().openStep, 4, first, 1000 + DOUBLE_CLICK_MS - 1)).toBeNull();
    // (later, a click again: it stays open)
    expect(clickedOpen(st().openStep, 4, first, 1000 + DOUBLE_CLICK_MS + 1)).toBe(4);
  });

  it("on a step shut and not selected, double-clicked: selected by the first, opened by the second and left open", () => {
    const { store, st } = page();
    const first = selectedAlone(store, { step: 1 }, 1000);
    expect(first).toEqual({ step: 1, at: 1000, wasOpen: false });
    expect(st().openStep).toBeNull();
    expect(clickedOpen(st().openStep, 1, first, 1100)).toBe(1);
  });
});

describe("a click again, as Workflow2D wires it", () => {
  // (its sets' tabs and its shut cards are drawn by WebGL, its presses handed on by the page's regions: read as written - the whole
  //  selection decided as it was pressed, a click again its edit, any other click selecting it alone)
  const layer = readFileSync(join(__dirname, "../components/Workflow2D.tsx"), "utf8");
  it("does the step's or the set's edit only where it was the whole selection as it was pressed", () => {
    expect(layer).toMatch(/const again = flowAlone\(st, part\);\s*const letGo = \(\) => \{\s*if \(again\) click\(\);\s*else selectedByClick\(part\);\s*\};\s*const done = \(_ev: PointerEvent, moved: boolean\) => \{\s*if \(!moved\) letGo\(\);/);
    // (let go where it was pressed, by a drag of the selection or before a long press would take it: the same click - utils/holdPress)
    expect(layer).toMatch(/dragSelection\(store, worldOf, from, done\);/);
    expect(layer).toMatch(/holdOrMove\(store, worldOf, e, thing, \{ moved: [^\n]*, click: letGo \}/);
    expect(layer).toMatch(/if \(asSelected\(e, \{ set: set\.id \}, \(\) => store\.getState\(\)\.setWorkflowView\(\{ chosenSet: set\.id \}\)\)\) return;/);
    expect(layer).toMatch(/if \(asSelected\(e, \{ step: step\.id \}, open\)\) return;/);
  });
  it("selects one not selected by a click, never opening or choosing it", () => {
    expect(layer).toMatch(/setMoving\(false\);\s*if \(!moved\) selectedByClick\(\{ set: set\.id \}\);/);
    expect(layer).toMatch(/setMoving\(false\);\s*if \(!moved\) selectedByClick\(\{ step: step\.id \}\);/);
    expect(layer).toMatch(/const selectedByClick = \(part: FlowPart\) => \{\s*const step = selectedAlone\(store, part, performance\.now\(\)\);\s*if \(step\) clicked\.current = step;/);
  });
});

describe("Enter on a step", () => {
  const key = (more: Record<string, unknown> = {}) => ({ key: "Enter", ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, repeat: false, isComposing: false, target: { tagName: "BODY", getAttribute: () => null }, ...more });
  it("selected alone opens it; with anything else selected, or none, nothing", () => {
    const { st } = page();
    expect(stepEnterOpens(key(), st())).toBeNull();
    st().selectAlone("step", 4);
    expect(stepEnterOpens(key(), st())).toBe(4);
    st().selectFlow({ sets: [], steps: [1, 4] });
    expect(stepEnterOpens(key(), st())).toBeNull();
    st().selectAlone("set", 2);
    expect(stepEnterOpens(key(), st())).toBeNull();
    st().selectAlone("step", 4);
    st().selectStructure(6);
    st().selectFlow({ sets: [], steps: [4] }, true);
    expect(stepEnterOpens(key(), st())).toBeNull();
  });
  it("is Enter alone, pressed once, where no field, button or menu has the keys", () => {
    const { st } = page();
    st().selectAlone("step", 1);
    expect(stepEnterOpens(key(), st())).toBe(1);
    for (const more of [{ key: "a" }, { shiftKey: true }, { ctrlKey: true }, { metaKey: true }, { altKey: true }, { repeat: true }, { isComposing: true }])
      expect(stepEnterOpens(key(more), st())).toBeNull();
    for (const target of [{ tagName: "INPUT" }, { tagName: "TEXTAREA" }, { tagName: "DIV", isContentEditable: true }, { tagName: "DIV", dataset: { textField: "" } }, { tagName: "BUTTON" }, { tagName: "A" }, { tagName: "DIV", getAttribute: (n: string) => (n === "role" ? "menuitem" : null) }])
      expect(stepEnterOpens(key({ target }), st())).toBeNull();
    expect(stepEnterOpens(key({ target: { tagName: "CANVAS", getAttribute: () => null } }), st())).toBe(1);
  });
});

describe("Enter, as the workspace's keys have it", () => {
  const keys = readFileSync(join(__dirname, "../Workspace.tsx"), "utf8");
  it("opens the step selected alone to its options - not while a gesture, a talk or a menu has the page", () => {
    expect(keys).toMatch(/\} else if \(stepEnterOpens\(e, st\) != null && !busy && !st\.presenting && !menu && thisPage\.root\.querySelector\('\[role="menu"\]'\) == null\) \{[^}]*?e\.preventDefault\(\);\s*st\.setWorkflowView\(\{ openStep: stepEnterOpens\(e, st\) \}\);/);
  });
});
