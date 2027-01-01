/**
 * Escape, and the cards that ask how hydrogens are added, or show structures found in a text (../../controls/useCardEscape): the first one shuts the card, though the
 * canvas, which hears the same key before it, lets go of what is chosen and draws the card anew in between. A window's listeners
 * as the DOM has them, stood in for: one taken off while a key is on its way is not asked, and one put on is not either.
 */
import { container } from "../../../test/fakeDom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, useEffect, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { MotionGlobalConfig } from "motion/react";
import { InFront } from "../../layouts/inFront";
import { inventedChain } from "../../../testing/inventedChain";
import type { Molecule3D } from "./store/types";
import { chainsAsked } from "./chem/chainProtonation";
import { protonationOf } from "./chem/protonate";
import type { CoordinateStructure } from "../../../lib/io/coordinates";
import ChainHydrogensCard from "./ChainHydrogensCard";
import CoordinatesCard from "./CoordinatesCard";
import ProtonationCard from "./ProtonationCard";
import SmilesListCard from "./SmilesListCard";
import { smilesListIn } from "./utils/smilesList";

vi.mock("../../../lib/roles/worker", () => ({ chemWorker: async () => null, chemAtHand: async () => true }));
vi.mock("../../../lib/net/components", () => ({ componentsNamed: async () => null }));

MotionGlobalConfig.skipAnimations = true;

type Key = { key: string; defaultPrevented: boolean; preventDefault: () => void };
const heard = new Set<(e: Key) => void>();
const win = globalThis.window as unknown as Record<string, unknown>;
const [on, off] = [win.addEventListener, win.removeEventListener];
beforeEach(() => {
  win.addEventListener = (type: string, f: (e: Key) => void) => type === "keydown" && heard.add(f);
  win.removeEventListener = (_: string, f: (e: Key) => void) => heard.delete(f);
});
const roots: Root[] = [];
afterEach(async () => {
  for (const r of roots.splice(0)) await act(async () => r.unmount());
  heard.clear();
  Object.assign(win, { addEventListener: on, removeEventListener: off });
});

/** Escape pressed: every listener there as it is, in the order they were put on. */
async function escape(taken = false): Promise<Key> {
  const e: Key = { key: "Escape", defaultPrevented: taken, preventDefault: () => (e.defaultPrevented = true) };
  await act(async () => {
    for (const f of [...heard]) if (heard.has(f)) f(e);
  });
  return e;
}

/** A card on a canvas that hears each key before it, and is drawn anew by it: with a new function to shut the card each time. */
async function onCanvas(card: (shut: () => void) => ReactNode, front = true) {
  let shut = 0;
  function Canvas() {
    const [drawn, draw] = useState(0);
    useEffect(() => {
      const f = () => flushSync(() => draw((n) => n + 1));
      window.addEventListener("keydown", f);
      return () => window.removeEventListener("keydown", f);
    }, []);
    return (
      <InFront.Provider value={front}>
        <p>{drawn}</p>
        {card(() => shut++)}
      </InFront.Provider>
    );
  }
  const at = container();
  const root = createRoot(at as unknown as Element);
  roots.push(root);
  await act(async () => root.render(<Canvas />));
  return { at, shut: () => shut, drawn: () => at.all("p")[0].textContent };
}

const methylamine: Molecule3D = { id: 1, atoms: [{ el: "C", x: 0, y: 0, z: 0 }, { el: "N", x: 1.47, y: 0, z: 0 }], bonds: [{ a1: 0, a2: 1, order: 1 }], at: { x: 0, y: 0 }, bondOrders: "assigned" };
const coordinates: CoordinateStructure = { name: "water", bohr: false, atoms: [{ el: "O", x: 0, y: 0, z: 0 }], notes: [], warnings: [] };
const cards: [string, (shut: () => void) => ReactNode][] = [
  ["a ligand's or a small molecule's hydrogens", (shut) => <ProtonationCard protonation={protonationOf(methylamine, null)!} onAdd={async () => {}} onCancel={shut} onMark={() => {}} />],
  ["a protein's chains' hydrogens", (shut) => <ChainHydrogensCard asked={chainsAsked({ id: 1, at: { x: 0, y: 0 }, ...inventedChain([{ name: "LYS" }, { name: "GLY", end: true }]) })!} onAdd={async () => {}} onCancel={shut} onMark={() => {}} />],
  ["structures found in coordinates", (shut) => <CoordinatesCard structures={[coordinates]} onPlace={() => {}} onCancel={shut} />],
  ["a list of SMILES pasted", (shut) => <SmilesListCard list={smilesListIn("CCO\nCCN")!} onPlace={() => {}} onText={() => {}} onCancel={shut} />],
];

describe.each(cards)("Escape on the card of %s", (_, card) => {
  it("shuts it, the first one, though the same key drew it anew before the card heard it", async () => {
    const c = await onCanvas(card);
    const e = await escape();
    expect(c.drawn()).toBe("1");
    expect(c.shut()).toBe(1);
    expect(e.defaultPrevented).toBe(true);
  });
  it("is not its own where a list in it has had the key", async () => {
    const c = await onCanvas(card);
    await escape(true);
    expect(c.shut()).toBe(0);
  });
  it("is not its own while its tab is behind another", async () => {
    const c = await onCanvas(card, false);
    const e = await escape();
    expect(c.drawn()).toBe("1");
    expect(c.shut()).toBe(0);
    expect(e.defaultPrevented).toBe(false);
  });
});

/** Presses a button of a card by its words. */
const press = (at: { all: (tag: string) => { textContent: string | null }[] }, words: string) =>
  act(async () => {
    const el = at.all("button").find((b) => b.textContent?.startsWith(words));
    const props = Object.entries(el ?? {}).find(([k]) => k.startsWith("__reactProps$"))?.[1] as { onClick?: (e: unknown) => void } | undefined;
    if (!props?.onClick) throw new Error(`nothing to press named ${words}`);
    props.onClick({ detail: 1, button: 0, preventDefault() {}, stopPropagation() {} });
  });

it("Escape shuts the row open in a chains' card first, and then the card", async () => {
  const c = await onCanvas(cards[1][1]);
  await press(c.at, "Lysine");
  await escape();
  expect(c.shut()).toBe(0);
  await escape();
  expect(c.shut()).toBe(1);
});

it("Escape while a chains' hydrogens are being added lets the card go at once, and the adding with it, a row open or not", async () => {
  let adding = 0;
  const c = await onCanvas((shut) => <ChainHydrogensCard asked={chainsAsked({ id: 1, at: { x: 0, y: 0 }, ...inventedChain([{ name: "LYS" }, { name: "GLY", end: true }]) })!} onAdd={() => new Promise(() => void adding++)} onCancel={shut} onMark={() => {}} />);
  await press(c.at, "Lysine");
  await press(c.at, "Add hydrogens");
  expect([adding, c.shut()]).toEqual([1, 0]);
  await escape();
  expect(c.shut()).toBe(1);
});

it("Escape does not shut a ligand's card while its hydrogens are being added", async () => {
  let done = () => {};
  const c = await onCanvas((shut) => <ProtonationCard protonation={protonationOf(methylamine, null)!} onAdd={() => new Promise((r) => (done = () => r()))} onCancel={shut} onMark={() => {}} />);
  await press(c.at, "Add hydrogens");
  await escape();
  expect(c.shut()).toBe(0);
  await act(async () => done());
  await escape();
  expect(c.shut()).toBe(1);
});
