/**
 * The row for an entry's waters on the card that asks how its chains' hydrogens are added (ChainHydrogensCard), used as a chemist
 * does: opened in place, a way chosen, what it gives and what it leaves said, and the choice given with the rest.
 */
import { container, type FakeNode } from "../../../test/fakeDom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MotionGlobalConfig } from "motion/react";
import { inventedChain, type InventedResidue } from "../../../testing/inventedChain";
import ChainHydrogensCard from "./ChainHydrogensCard";
import { chainsAsked, type ChainsAsked, type WatersAs } from "./chem/chainProtonation";

MotionGlobalConfig.skipAnimations = true;

const roots: Root[] = [];
afterEach(async () => {
  for (const r of roots.splice(0)) await act(async () => r.unmount());
});

/** The props React gave a node of the page. */
const props = (n: FakeNode) => (n as unknown as Record<string, Record<string, unknown>>)[Object.keys(n).find((k) => k.startsWith("__reactProps$"))!];
async function shown(asked: ChainsAsked) {
  const at = container();
  const root = createRoot(at as unknown as Element);
  roots.push(root);
  const [onAdd, onMark] = [vi.fn<(chosen: (string | null)[], waters: WatersAs) => Promise<void>>(async () => {}), vi.fn()];
  await act(async () => root.render(<ChainHydrogensCard asked={asked} onAdd={onAdd} onCancel={() => {}} onMark={onMark} />));
  const button = (name: string) => at.all("button").find((b) => (b.textContent ?? "").includes(name) || props(b)["aria-label"] === name)!;
  const press = (name: string) => act(async () => void (props(button(name)).onClick as (e: unknown) => void)({ stopPropagation() {}, preventDefault() {} }));
  return { at, button, press, onAdd, onMark, text: () => at.textContent ?? "", off: (name: string) => !!props(button(name)).disabled };
}
const CHAIN: InventedResidue[] = [{ name: "LYS" }, { name: "ALA" }, { name: "GLY", end: true }];
const asked = (extra: Parameters<typeof inventedChain>[1]) => chainsAsked({ id: 1, at: { x: 0, y: 0 }, ...inventedChain(CHAIN, extra) })!;

describe("the row for an entry's waters", () => {
  it("is changed in place: with hydrogens, taken off, and as in the entry again; what it gives is said, and given on", async () => {
    const card = await shown(asked({ waters: [[0, "O", 2.8], [1, "O", 2.8]] }));
    expect(card.text()).toContain("23 hydrogens, charge +");
    await card.press("Waters, 2: As in the entry");
    await card.press("With hydrogens");
    expect(card.text()).toContain("27 hydrogens, charge +");
    await card.press("Waters, 2: With hydrogens");
    await card.press("Taken off");
    expect(card.text()).toContain("23 hydrogens, charge +, 2 waters taken off");
    await card.press("Add hydrogens");
    expect(card.onAdd).toHaveBeenLastCalledWith(expect.any(Array), "off");
    await card.press("Waters, 2: Taken off");
    await card.press("As in the entry");
    await card.press("Add hydrogens");
    expect(card.onAdd).toHaveBeenLastCalledWith(expect.any(Array), "entry");
  });

  it("says that an entry's own links are not known where it was saved before they were kept, as a sentence by itself", async () => {
    const p = asked({ waters: [[0, "O", 2.8]] });
    const { linksRead: _, ...biopolymer } = p.of.biopolymer;
    const card = await shown(chainsAsked({ id: 1, at: { x: 0, y: 0 }, ...inventedChain(CHAIN, { waters: [[0, "O", 2.8]] }), biopolymer })!);
    expect(card.text()).not.toContain("not known");
    await card.press("Waters, 1: As in the entry");
    await card.press("Taken off");
    const said = card.at.all("p").map((s) => (s.textContent ?? "").trim()).filter((s) => s.includes("links"));
    expect(said).toEqual(["The entry's own links are not known here, and a water they name is taken off with the others. To have it stay, open the entry's file again."]);
  });

  it("says which are left without hydrogens, and lights the waters while the row is pointed at", async () => {
    const p = asked({ waters: [[0, "O", 2.8], [1, "O", 1.9]] });
    const card = await shown(p);
    await card.press("Waters, 2: As in the entry");
    await card.press("With hydrogens");
    expect(card.text()).toContain("1 water too near another atom for both to be there, left without hydrogens:");
    expect(card.text()).toContain("HOH 951 (A)");
    const row = card.at.all("div").filter((d) => props(d)?.onMouseEnter && (d.textContent ?? "").startsWith("Waters, 2"));
    (props(row[0]).onMouseEnter as () => void)();
    const { names, residueOf, residues } = p.of.biopolymer;
    expect(card.onMark.mock.lastCall![0].map((i: number) => `${names[i]} ${residues[residueOf[i]].seq}`)).toEqual(["O 950", "O 951"]);
  });

  it("while they are added, says what is being done, its choices still, and is as it was if that comes to nothing", async () => {
    const card = await shown(asked({ waters: [[0, "O", 2.8], [1, "O", 2.8]] }));
    const waits: { done: () => void; fails: (e: Error) => void }[] = [];
    card.onAdd.mockImplementation(() => new Promise<void>((done, fails) => void waits.push({ done, fails })));
    const still = () => card.at.all("div").some((d) => props(d)?.inert === true);
    await card.press("Waters, 2: As in the entry");
    await card.press("With hydrogens");
    expect(still()).toBe(false);
    await card.press("Add hydrogens");
    expect(card.text()).toContain("Adding 27 hydrogens…");
    expect([still(), card.off("Add hydrogens"), card.off("Cancel"), card.onMark.mock.lastCall![0]]).toEqual([true, true, false, null]);
    await act(async () => waits[0].fails(new Error("The molecule changed.")));
    expect(card.text()).toContain("The molecule changed.");
    expect([still(), card.off("Add hydrogens")]).toEqual([false, false]);
    await card.press("Waters, 2: With hydrogens");
    await card.press("Taken off");
    await card.press("Add hydrogens");
    expect(card.text()).toContain("Adding 23 hydrogens, taking off 2 waters…");
    expect(card.text()).not.toContain("The molecule changed.");
    await act(async () => waits[1].done());
    expect(card.text()).toContain("23 hydrogens, charge +, 2 waters taken off");
  });

  it("is all the card asks where the chains have their hydrogens: nothing to do until it is changed", async () => {
    const p = { ...asked({ waters: [[0, "O", 2.8]] }), chains: false, survey: { sites: [], left: [], given: [], disulfides: [], onMetal: [], linked: [], bonds: [], open: [], unsaid: { start: [], end: [] } } };
    const card = await shown(p);
    expect(card.text()).toContain("Hydrogens of its waters");
    expect(card.off("Add hydrogens")).toBe(true);
    await card.press("Waters, 1: As in the entry");
    await card.press("With hydrogens");
    expect(card.text()).toContain("2 hydrogens");
    expect(card.text()).not.toContain("charge");
    expect(card.off("Add hydrogens")).toBe(false);
    await card.press("Waters, 1: With hydrogens");
    await card.press("Taken off");
    expect(card.text()).toContain("1 water taken off");
    expect(card.text()).not.toContain("0 hydrogens");
    expect(card.off("Take off")).toBe(false);
    card.onAdd.mockImplementation(() => new Promise<void>(() => {}));
    await card.press("Take off");
    expect(card.onAdd).toHaveBeenLastCalledWith([], "off");
    expect(card.text()).toContain("Taking off 1 water…");
  });
});
