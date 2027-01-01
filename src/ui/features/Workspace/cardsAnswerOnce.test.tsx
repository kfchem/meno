/**
 * A card at the top of the canvas answered by a double-click: its second click lands on it as it fades, and is not another answer
 * (theme/leaving). A click as the page has it: the handlers that capture, from the outermost in, then the button's own and out again.
 */
import { container, FakeNode } from "../../../test/fakeDom";
import { afterEach, expect, it, vi } from "vitest";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MotionGlobalConfig, PresenceContext } from "motion/react";
import { inventedChain } from "../../../testing/inventedChain";
import type { PythonPlugin } from "../../../lib/calc/catalog";
import type { Molecule3D } from "./store/types";
import { WRITERS } from "../../../lib/io/writers";
import { chainsAsked } from "./chem/chainProtonation";
import { protonationOf } from "./chem/protonate";
import AskCard from "./AskCard";
import ChainHydrogensCard from "./ChainHydrogensCard";
import ExportCard from "./ExportCard";
import OrdersCard from "./OrdersCard";
import ProtonationCard from "./ProtonationCard";
import RenderCard from "./render/RenderCard";

vi.mock("../../../lib/roles/worker", () => ({ chemWorker: async () => null, chemAtHand: async () => true }));
vi.mock("../../../lib/net/components", () => ({ componentsNamed: async () => null }));
MotionGlobalConfig.skipAnimations = true;
// (two of the cards are measured, to go over to another height)
const box = { x: 0, y: 0, left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
Object.assign(FakeNode.prototype, { getBoundingClientRect: () => box });

const roots: Root[] = [];
afterEach(async () => {
  for (const r of roots.splice(0)) await act(async () => r.unmount());
});

type Handlers = Record<string, ((e: object) => void) | undefined>;
const handlers = (n: FakeNode): Handlers => {
  const key = Object.keys(n).find((k) => k.startsWith("__reactProps$"));
  return key ? (n as unknown as Record<string, Handlers>)[key] : {};
};
async function click(n: FakeNode) {
  const up: FakeNode[] = [];
  for (let at: FakeNode | null = n; at; at = at.parentNode as FakeNode | null) up.push(at);
  let stopped = false;
  const e = { stopPropagation: () => (stopped = true), preventDefault: () => undefined };
  await act(async () => {
    for (const [name, way] of [["onClickCapture", [...up].reverse()], ["onClick", up]] as const)
      for (const at of way) {
        if (stopped) return;
        handlers(at)[name]?.(e);
      }
  });
}

const methylamine: Molecule3D = { id: 1, atoms: [{ el: "C", x: 0, y: 0, z: 0 }, { el: "N", x: 1.47, y: 0, z: 0 }], bonds: [{ a1: 0, a2: 1, order: 1 }], at: { x: 0, y: 0 }, bondOrders: "assigned" };
const plugin = { name: "Renderer", roleLooks: {}, roleMotions: {}, roleOptions: {} } as unknown as PythonPlugin;
const none = () => undefined;
const CARDS: [string, string, (answer: () => void) => ReactNode][] = [
  ["a question before something is done", "Leave it", (on) => <AskCard id="q" title="Sure?" plain={{ label: "Leave it", on }} main={{ label: "Do it", on: none }} onLetGo={none}>Words</AskCard>],
  ["a protein's chains' hydrogens", "Cancel", (on) => <ChainHydrogensCard asked={chainsAsked({ id: 1, at: { x: 0, y: 0 }, ...inventedChain([{ name: "LYS" }, { name: "GLY", end: true }]) })!} onAdd={async () => {}} onCancel={on} onMark={none} />],
  ["Export", "Cancel", (on) => <ExportCard writers={Object.values(WRITERS)} what={{ solid: true, reaction: false, drawn: false }} selected={[1]} known={() => ({})} skeletons={() => 0} bare={() => null} onExport={none} onCancel={on} />],
  ["bond orders from SMILES", "Cancel", (on) => <OrdersCard onGive={async () => null} onDone={on} />],
  ["a small molecule's hydrogens", "Cancel", (on) => <ProtonationCard protonation={protonationOf(methylamine, null)!} onAdd={async () => {}} onCancel={on} onMark={none} />],
  ["Render", "Cancel", (on) => <RenderCard plugin={plugin} motions={["turn"]} surfaces={false} onRender={none} onCancel={on} />],
];

it.each(CARDS)("the card of %s is answered once by a double-click", async (_, label, card) => {
  const answered = vi.fn();
  const at = container();
  const root = createRoot(at as unknown as Element);
  roots.push(root);
  const shown = (isPresent: boolean) => act(async () => root.render(<PresenceContext.Provider value={{ id: "t", initial: false, isPresent, custom: undefined, onExitComplete: none, register: () => none }}>{card(answered)}</PresenceContext.Provider>));
  await shown(true);
  const button = () => at.all("button").find((b) => b.textContent === label)!;
  await click(button());
  expect(answered).toHaveBeenCalledTimes(1);
  // (gone from what the canvas shows, fading on the page still)
  await shown(false);
  await click(button());
  expect(answered).toHaveBeenCalledTimes(1);
});
