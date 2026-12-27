/**
 * Enter on the card of what was found in a text (FoundCard: a list of SMILES, coordinates) is its *Place*, wherever in the card the focus is.
 * The keys are sent to the elements of the mounted card and go through React's own listeners, as a browser's do; a button's own answer to
 * Enter and to Space, the press a browser makes of it, is made here where nothing prevented it.
 */
import { container, FakeNode } from "../../../test/fakeDom";
import { afterEach, describe, expect, it } from "vitest";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MotionGlobalConfig } from "motion/react";
import type { CoordinateStructure } from "../../../lib/io/coordinates";
import CoordinatesCard from "./CoordinatesCard";
import SmilesListCard from "./SmilesListCard";
import { smilesListIn } from "./utils/smilesList";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
MotionGlobalConfig.skipAnimations = true;

const roots: Root[] = [];
afterEach(async () => {
  for (const r of roots.splice(0)) await act(async () => r.unmount());
});

/** A card mounted, its elements, and events sent to them. */
async function mounted(card: ReactNode) {
  const at = container();
  const heard: { type: string; f: (e: unknown) => void; capture: boolean }[] = [];
  at.addEventListener = ((type: string, f: (e: unknown) => void, o?: boolean | { capture?: boolean }) => void heard.push({ type, f, capture: o === true || (typeof o === "object" && !!o.capture) })) as never;
  const root = createRoot(at as unknown as Element);
  roots.push(root);
  await act(async () => root.render(card));
  const send = async (type: string, target: FakeNode, more: object = {}) => {
    const e = { type, target, bubbles: true, cancelable: true, defaultPrevented: false, timeStamp: 1, detail: 1, button: 0, stopped: false, preventDefault: () => void (e.defaultPrevented = true), stopPropagation: () => void (e.stopped = true), ...more };
    await act(async () => {
      for (const capture of [true, false]) for (const l of heard) if (l.type === type && l.capture === capture) l.f(e);
    });
    return e;
  };
  const all = (tag: string) => at.all(tag);
  return {
    all,
    ticks: () => all("button").filter((b) => b.getAttribute("role") === "checkbox"),
    button: (words: string) => all("button").find((b) => b.textContent.startsWith(words))!,
    click: (el: FakeNode) => send("click", el),
    key: async (el: FakeNode, key: string, more: object = {}) => {
      const e = await send("keydown", el, { key, code: key === " " ? "Space" : key, keyCode: key === "Enter" ? 13 : 32, isComposing: false, repeat: false, shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, ...more });
      if (el.tagName === "BUTTON" && (key === "Enter" || key === " ") && !e.defaultPrevented) await send("click", el);
      return e;
    },
  };
}

const water: CoordinateStructure = { name: "water", bohr: false, atoms: [{ el: "O", x: 0, y: 0, z: 0 }], notes: [], warnings: [] };
const cards: [string, (does: { place: (names: string[]) => void; cancel: () => void; text: () => void }) => ReactNode][] = [
  ["a list of SMILES", (d) => <SmilesListCard list={smilesListIn("CCO ethanol\nCCN ethylamine")!} onPlace={(c) => d.place(c.map((x) => x.name!))} onText={d.text} onCancel={d.cancel} />],
  ["coordinates", (d) => <CoordinatesCard structures={[{ ...water, name: "ethanol" }, { ...water, name: "ethylamine" }]} onPlace={(c) => d.place(c.map((x) => x.name))} onText={d.text} onCancel={d.cancel} />],
];

describe.each(cards)("Enter on the card of %s", (_, card) => {
  const open = async () => {
    const did: string[] = [];
    const m = await mounted(card({ place: (names) => did.push(`place ${names.join(", ")}`), cancel: () => did.push("cancel"), text: () => did.push("text") }));
    return { ...m, did };
  };

  it("places from a name's field, from a tick and from the card itself; Space turns the tick", async () => {
    const m = await open();
    await m.key(m.all("input")[0], "Enter");
    expect(m.did).toEqual(["place ethanol, ethylamine"]);
    // (a tick turned by the pointer, and Enter on it: it stays as it was turned)
    await m.click(m.ticks()[1]);
    await m.key(m.ticks()[1], "Enter");
    expect(m.did.slice(1)).toEqual(["place ethanol"]);
    await m.key(m.ticks()[1], " ");
    expect([m.did.length, m.ticks()[1].getAttribute("aria-checked")]).toEqual([2, "true"]);
    // (the web view of the Mac gives a button pressed no focus: the card has it, and must be able to)
    const dialog = m.all("div").find((d) => d.getAttribute("role") === "dialog")!;
    expect(dialog.getAttribute("tabindex")).toBe("-1");
    const e = await m.key(dialog, "Enter");
    expect(m.did.slice(2)).toEqual(["place ethanol, ethylamine"]);
    // (and is no key of the page behind)
    expect([e.defaultPrevented, e.stopped]).toEqual([true, true]);
  });

  it("is once where Place has the focus, and another button's own on that one", async () => {
    const m = await open();
    await m.key(m.button("Place"), "Enter");
    await m.key(m.button("Paste as text"), "Enter");
    await m.key(m.button("Cancel"), "Enter");
    expect(m.did).toEqual(["place ethanol, ethylamine", "text", "cancel"]);
  });

  it("places nothing with nothing ticked, with a key beside it, or held down", async () => {
    const m = await open();
    const name = m.all("input")[0];
    for (const more of [{ shiftKey: true }, { ctrlKey: true }, { altKey: true }, { metaKey: true }, { repeat: true }]) await m.key(name, "Enter", more);
    await m.key(name, "a");
    for (const t of [0, 1]) await m.click(m.ticks()[t]);
    await m.key(name, "Enter");
    expect(m.did).toEqual([]);
  });

  it("is the input method's while it composes, and the card's again after", async () => {
    const m = await open();
    const name = m.all("input")[0];
    await m.key(name, "Enter", { isComposing: true });
    // (the Mac's web view: the composing over before the Enter that ends it comes)
    await m.key(name, "Enter", { keyCode: 229 });
    // (Windows: every key "Process", an Enter with nothing composed too)
    await m.key(name, "Process", { code: "Enter", keyCode: 229, isComposing: true });
    await m.key(name, "Process", { code: "KeyA", keyCode: 229 });
    expect(m.did).toEqual([]);
    await m.key(name, "Process", { code: "Enter", keyCode: 229 });
    await m.key(name, "Enter");
    expect(m.did).toEqual(["place ethanol, ethylamine", "place ethanol, ethylamine"]);
  });
});
