import { describe, expect, it } from "vitest";
import { DEFAULT_STYLE_3D_CHOICE, withLookSetting, withRole } from "../../../lib/chem/style3d";
import { workspace3dOf } from "../../../lib/chem/workspaceStyle3d";
import { answeredWith, drawingName, keyOf, settingsDiffer, settingsStylesOf, styleAsk } from "./styleOffer";
import { connectStoreToDocument, createEditorStore } from "./store";
import { createWorkspaceDocument } from "./document";

const ACS = { preset: "acs1996", changes: {} };
const RSC = { preset: "rsc", changes: {} };
const MENO = { preset: "meno", changes: {} };

describe("a workspace offered Settings' styles", () => {
  const opened = settingsStylesOf(ACS, DEFAULT_STYLE_3D_CHOICE);
  const ws = { style: ACS, style3d: workspace3dOf(DEFAULT_STYLE_3D_CHOICE) };

  it("is asked only where Settings has changed since it was opened, or last answered", () => {
    // (Settings as it was when the workspace was opened: not asked, whatever the workspace is drawn in - someone else's style)
    expect(styleAsk({ ...ws, style: RSC }, opened, keyOf(opened))).toBeNull();
    // (Settings changed to another drawing style: asked, by name)
    const changed = settingsStylesOf(RSC, DEFAULT_STYLE_3D_CHOICE);
    expect(styleAsk(ws, changed, keyOf(opened))).toEqual({ drawing: { now: "ACS 1996", settings: "RSC" } });
    // (answered - kept - not asked again until Settings changes again)
    expect(styleAsk(ws, changed, keyOf(changed))).toBeNull();
    // (Settings changed to what the workspace has already: nothing to ask)
    expect(styleAsk({ ...ws, style: RSC }, changed, keyOf(opened))).toBeNull();
  });

  it("names the 3D styles in their roles where they differ, and a style changed in Settings as changed", () => {
    const swapped = withRole(DEFAULT_STYLE_3D_CHOICE, "primary", DEFAULT_STYLE_3D_CHOICE.secondary);
    const changed = settingsStylesOf(ACS, swapped);
    const ask = styleAsk(ws, changed, keyOf(opened))!;
    expect(ask.drawing).toBeUndefined();
    expect(ask.d3!.now).toBe(`${ws.style3d.primary.name} and ${ws.style3d.secondary.name}`);
    expect(ask.d3!.settings).toBe(`${ws.style3d.secondary.name} and ${ws.style3d.primary.name}`);
    expect(drawingName({ preset: "acs1996", changes: { bondLengthPt: 12 } })).toBe("ACS 1996, changed");
  });

  it("says what differs between two 3D styles of one name", () => {
    const { primary, secondary } = DEFAULT_STYLE_3D_CHOICE;
    const [first, second] = [ws.style3d.primary.name, ws.style3d.secondary.name];
    const asked = (choice: typeof DEFAULT_STYLE_3D_CHOICE) => styleAsk(ws, settingsStylesOf(ACS, choice), keyOf(opened))!.d3;
    const hidden = withLookSetting(DEFAULT_STYLE_3D_CHOICE, primary, "hydrogens", "carbonHidden");
    expect(asked(hidden)).toEqual({ now: `${first} (Hydrogens on carbon: Shown) and ${second}`, settings: `${first} (Hydrogens on carbon: Hidden) and ${second}` });
    // (in both, each its own)
    expect(asked(withLookSetting(hidden, secondary, "hydrogens", "carbonHidden"))!.settings).toBe(`${first} (Hydrogens on carbon: Hidden) and ${second} (Hydrogens on carbon: Hidden)`);
    // (a setting that is a number or a colour, or more than two: said as changed, as a drawing style is)
    expect(asked(withLookSetting(DEFAULT_STYLE_3D_CHOICE, primary, "roughness", 0.123))).toEqual({ now: `${first} and ${second}`, settings: `${first}, changed and ${second}` });
  });

  it("tells values apart by what they hold, not by the order their fields were made or read in", () => {
    expect(keyOf({ a: 1, b: { c: [1, 2], d: undefined } })).toBe(keyOf({ b: { c: [1, 2] }, a: 1 }));
    expect(keyOf({ a: 1 })).not.toBe(keyOf({ a: 2 }));
  });

  it("applied: its drawing style and its looks in 3D taken as one step, which one undo takes back", () => {
    const doc = createWorkspaceDocument(undefined, MENO, workspace3dOf(DEFAULT_STYLE_3D_CHOICE));
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const was = doc.getState();
    const settings = settingsStylesOf(ACS, withRole(DEFAULT_STYLE_3D_CHOICE, "primary", DEFAULT_STYLE_3D_CHOICE.secondary));
    const depth = doc.history().undoDepth;
    store.getState().adoptSettingsStyles(settings.drawing, settings.roles);
    expect(doc.getState().style).toEqual(ACS);
    expect(doc.getState().style3d.primary).toEqual(settings.roles.primary);
    // (its light, its own: kept)
    expect(doc.getState().style3d.scene).toEqual(was.style3d.scene);
    expect(doc.history().undoDepth).toBe(depth + 1);
    doc.undo();
    expect(doc.getState().style).toEqual(was.style);
    expect(doc.getState().style3d).toEqual(was.style3d);
  });

  it("tells which of a workspace's styles differ from Settings' - none where they are its own", () => {
    expect(settingsDiffer(ws, opened)).toBeNull();
    expect(settingsDiffer({ ...ws, style: RSC }, opened)).toEqual({ drawing: true, d3: false });
    const swapped = settingsStylesOf(ACS, withRole(DEFAULT_STYLE_3D_CHOICE, "primary", DEFAULT_STYLE_3D_CHOICE.secondary));
    expect(settingsDiffer(ws, swapped)).toEqual({ drawing: false, d3: true });
    expect(settingsDiffer({ ...ws, style: MENO }, swapped)).toEqual({ drawing: true, d3: true });
  });
});

describe("a workspace opened before Settings were read (the defaults are in the store until then)", () => {
  const defaults = settingsStylesOf(ACS, DEFAULT_STYLE_3D_CHOICE);
  const saved = settingsStylesOf(RSC, DEFAULT_STYLE_3D_CHOICE);
  const ws = { style: RSC, style3d: workspace3dOf(DEFAULT_STYLE_3D_CHOICE) };

  it("holds nothing to compare with before they are read, and asks nothing", () => {
    expect(answeredWith(null, false, defaults)).toBeNull();
    expect(styleAsk({ ...ws, style: MENO }, saved, answeredWith(null, false, defaults))).toBeNull();
  });

  it("takes them as they are when first read - a saved style that is not the default is not a change", () => {
    const answered = answeredWith(null, true, saved);
    expect(answered).toBe(keyOf(saved));
    expect(styleAsk({ ...ws, style: MENO }, saved, answered)).toBeNull();
  });

  it("keeps what it took: a change after they were read is asked, once", () => {
    const held = answeredWith(null, true, saved)!;
    // (taken once: later reads of the store give the same)
    expect(answeredWith(held, true, settingsStylesOf(MENO, DEFAULT_STYLE_3D_CHOICE))).toBe(held);
    const changed = settingsStylesOf(MENO, DEFAULT_STYLE_3D_CHOICE);
    expect(styleAsk(ws, changed, held)).toEqual({ drawing: { now: "RSC", settings: "Meno" } });
    // (answered: not again until they change again)
    expect(styleAsk(ws, changed, keyOf(changed))).toBeNull();
  });

  it("is as before where it was opened after they were read", () => {
    expect(answeredWith(null, true, defaults)).toBe(keyOf(defaults));
  });
});
