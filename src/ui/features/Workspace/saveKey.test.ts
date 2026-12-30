import { afterEach, describe, expect, it, vi } from "vitest";
import { PointerPage, pageEvent, type Part } from "../../../test/pointerPage";
import { keptBy } from "../../controls/keptOnLeaving";
import { askKeys } from "../../layouts/asking";
import type { Host } from "../../../lib/page/host";
import { askSave, hearOpenKey, hearSaveKey, keysOf } from "./saveKey";

/**
 * Ctrl/Cmd+S from wherever the keys are (docs/FILE-IO.md, *The save
 * keys*): pressed in a field that keeps its keys from the page behind it,
 * once for one press, with what is typed there and kept on leaving the
 * field in the file - and nothing where something else has the keys.
 */

const gone: (() => void)[] = [];
afterEach(() => {
  for (const f of gone.splice(0).reverse()) f();
});

type Field = Part & { matches: (s: string) => boolean; blur: () => void; focus: () => void; setSelectionRange: (a: number, b: number) => void; selectionStart: number | null; selectionEnd: number | null };

/** A page with a field in it that stops every key, as a name's or a message's does; and what was done, in order. */
function page(o: { kept?: boolean } = {}) {
  const win = new PointerPage(800, 600);
  const doc = win.part();
  const field = win.part(doc) as Field;
  const did: string[] = [];
  const files = { save: () => did.push("save"), saveAs: () => did.push("save as"), sizeAsked: undefined as unknown };
  Object.assign(field, {
    matches: () => o.kept === true,
    value: "a name",
    selectionStart: 2,
    selectionEnd: 3,
    blur: () => did.push("left"),
    focus: () => did.push("keys back"),
    setSelectionRange: (a: number, b: number) => did.push(`caret ${a}-${b}`),
  });
  // (what is behind the field hears none of its keys)
  field.addEventListener("keydown", (e: { stopPropagation: () => void }) => e.stopPropagation());
  Object.assign(doc, { activeElement: field });
  const stop = hearSaveKey(doc as never, () => files);
  gone.push(stop);
  const press = (more: Record<string, unknown> = {}) => {
    const e = pageEvent("keydown", { key: "s", ctrlKey: true, metaKey: false, shiftKey: false, altKey: false, repeat: false, isComposing: false, keyCode: 83, ...more });
    field.dispatchEvent(e);
    return e;
  };
  return { win, doc, field, files, did, press, stop };
}

describe("the save keys", () => {
  it("are heard from a field that keeps its keys to itself: Ctrl+S, Cmd+S, and with Shift Save As", () => {
    const p = page();
    expect(p.press().defaultPrevented).toBe(true);
    p.press({ ctrlKey: false, metaKey: true });
    p.press({ key: "S", shiftKey: true });
    p.press({ key: "S", ctrlKey: false, metaKey: true, shiftKey: true });
    expect(p.did).toEqual(["save", "save", "save as", "save as"]);
  });
  it("save once for one press, however long they are held - the rest of it not the webview's either", () => {
    const p = page();
    const held = [p.press(), p.press({ repeat: true }), p.press({ repeat: true })];
    expect(p.did).toEqual(["save"]);
    expect(held.map((e) => e.defaultPrevented)).toEqual([true, true, true]);
  });
  it("leave every other key to the field", () => {
    const p = page();
    for (const e of [p.press({ ctrlKey: false }), p.press({ key: "a", keyCode: 65 }), p.press({ key: "Enter", ctrlKey: false, keyCode: 13 })]) expect(e.defaultPrevented).toBe(false);
    expect(p.did).toEqual([]);
  });
  it("are an input method's while it composes a word", () => {
    const p = page({ kept: true });
    expect(p.press({ isComposing: true }).defaultPrevented).toBe(false);
    expect(p.press({ keyCode: 229 }).defaultPrevented).toBe(false);
    expect(p.did).toEqual([]);
  });
  it("do nothing while a question over the window waits for its answer, pressed in its own field or behind it", () => {
    const p = page();
    const keys = askKeys(
      (t) => (t as unknown) === p.field,
      () => p.did.push("no"),
    );
    gone.push(keys.done);
    p.win.addEventListener("keydown", keys.first as never, true);
    p.doc.addEventListener("keydown", keys.last as never);
    expect(p.press().defaultPrevented).toBe(true);
    expect(p.did).toEqual([]);
    keys.done();
    p.press();
    expect(p.did).toEqual(["save"]);
  });
  it("do not ask a second time while a save asks about its size", () => {
    const p = page();
    p.files.sizeAsked = { bytes: 600_000_000 };
    expect(p.press().defaultPrevented).toBe(true);
    p.press({ key: "S", shiftKey: true });
    expect(p.did).toEqual([]);
    p.files.sizeAsked = undefined;
    p.press();
    expect(p.did).toEqual(["save"]);
  });
  it("are not heard past what holds every key for the window: a talk being given, a drag", () => {
    const p = page();
    p.win.addEventListener("keydown", ((e: { stopPropagation: () => void }) => e.stopPropagation()) as never, true);
    p.press();
    expect(p.did).toEqual([]);
  });
  it("are heard no longer once the tab is behind another", () => {
    const p = page();
    p.stop();
    expect(p.press().defaultPrevented).toBe(false);
    expect(p.did).toEqual([]);
  });
});

describe("the open key", () => {
  it("is heard from a field that keeps its keys to itself, and by nothing while a question waits for its answer", () => {
    const p = page();
    gone.push(hearOpenKey(p.doc as never, () => void p.did.push("open")));
    const o = { key: "o", keyCode: 79 };
    expect(p.press(o).defaultPrevented).toBe(true);
    expect(p.did).toEqual(["open"]);
    p.press({ ...o, isComposing: true });
    const keys = askKeys(
      () => true,
      () => undefined,
    );
    gone.push(keys.done);
    expect(p.press(o).defaultPrevented).toBe(true);
    expect(p.did).toEqual(["open"]);
  });
});

describe("what is typed in the field as the workspace is saved from it", () => {
  it("is kept as leaving the field keeps it, before the save, and the caret put back where it was", () => {
    const p = page({ kept: true });
    p.press();
    expect(p.did).toEqual(["left", "keys back", "caret 2-3", "save"]);
  });
  it("stays as it is in a field that keeps nothing on leaving: a SMILES half typed, a question not sent", () => {
    const p = page({ kept: false });
    p.press();
    expect(p.did).toEqual(["save"]);
  });
  it("is kept by the field itself where it does that; where it cannot now, nothing is saved", () => {
    const p = page({ kept: true });
    const keep = vi.fn(() => (p.did.push("kept"), true));
    keptBy(p.field as never, keep);
    p.press();
    expect(p.did).toEqual(["kept", "save"]);
    keep.mockReturnValueOnce(false);
    p.press();
    expect(p.did).toEqual(["kept", "save"]);
  });
});

it("in an element the save and open keys are heard on the element itself, which has them where nothing in it does", () => {
  const el = new PointerPage(800, 600).part();
  const inner = new PointerPage(800, 600).part();
  const on = (at: Part) => ({ addEventListener: at.addEventListener.bind(at), removeEventListener: at.removeEventListener.bind(at) });
  const host = { ...on(el), inner: on(inner), active: () => null } as unknown as Host;
  const did: string[] = [];
  const stop = [hearSaveKey(keysOf(host), () => ({ save: () => did.push("save"), saveAs: () => did.push("save as") })), hearOpenKey(keysOf(host), () => void did.push("open"))];
  const press = (key: string) => {
    const e = pageEvent("keydown", { key, ctrlKey: true, metaKey: false, shiftKey: false, altKey: false, repeat: false, isComposing: false, keyCode: key.toUpperCase().charCodeAt(0) });
    el.dispatchEvent(e);
    return e.defaultPrevented;
  };
  expect([press("s"), press("o"), did]).toEqual([true, true, ["save", "open"]]);
  for (const f of stop) f();
  expect([press("s"), press("o"), did.length]).toEqual([false, false, 2]);
});

it("asked for by a page's own button, a save is the key's: whether it was saved, and nothing while a save asks about its size", async () => {
  const asked: string[] = [];
  const files = { save: async () => (asked.push("save"), true), saveAs: async () => (asked.push("save as"), false) };
  const none = { activeElement: null };
  expect([await askSave(none, files, "save"), await askSave(none, files, "saveAs"), await askSave(none, { ...files, sizeAsked: {} }, "save")]).toEqual([true, false, false]);
  expect(asked).toEqual(["save", "save as"]);
});
