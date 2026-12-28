/**
 * The cards that ask how hydrogens are added stand beside the molecule they ask about, and what a row names is lit on it while the row is
 * pointed at (docs/WORKSPACE.md, *How it is protonated*).
 */
import { container, FakeNode } from "../../../test/fakeDom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { MotionGlobalConfig } from "motion/react";
import { inventedChain } from "../../../testing/inventedChain";
import { chainsAsked } from "./chem/chainProtonation";
import { formName, protonationOf } from "./chem/protonate";
import ChainHydrogensCard from "./ChainHydrogensCard";
import ProtonationCard from "./ProtonationCard";
import { DEFAULT_WORKSPACE_3D } from "../../../lib/chem/workspaceStyle3d";
import type { Molecule3D } from "./store/types";
import { besideMolecule, CHAINS_CARD, protonationCardSize } from "./utils/besideMolecule";

vi.mock("../../../lib/roles/worker", () => ({ chemWorker: async () => null, chemAtHand: async () => true }));
vi.mock("../../../lib/net/components", () => ({ componentsNamed: async () => null }));

MotionGlobalConfig.skipAnimations = true;
Object.assign(FakeNode.prototype, { getBoundingClientRect: () => ({ left: 0, top: 0, right: 100, bottom: 28, width: 100, height: 28 }), focus: () => {}, querySelector: () => null });
Object.assign(window, { setTimeout, clearTimeout });

const roots: Root[] = [];
afterEach(async () => {
  for (const r of roots.splice(0)) await act(async () => r.unmount());
});

/** Glycinamide's five atoms without hydrogens, its orders estimated: an amine to choose, and an amide's N that may be charged. */
const molecule = (at = { x: 0, y: 0 }): Molecule3D => ({
  id: 1,
  atoms: [["N", 0, 0], ["C", 1.47, 0], ["C", 2, 1.4], ["O", 1.3, 2.4], ["N", 3.3, 1.5]].map(([el, x, y]) => ({ el: el as string, x: x as number, y: y as number, z: 0 })),
  bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 1, a2: 2, order: 1 }, { a1: 2, a2: 3, order: 2 }, { a1: 2, a2: 4, order: 1 }],
  at,
  bondOrders: "estimated",
});
/** A canvas 1000 by 700 px, 50 px to an angstrom, the page's origin at its middle, `cover` px of its right side under the column. */
const canvas = (cover = 0) => ({ project: ({ x, y }: { x: number; y: number }) => ({ x: 500 + 50 * x, y: 350 - 50 * y }), room: () => ({ width: 1000, height: 700, cover }) });
const page = (m: Molecule3D) => ({ molecules3d: [m], turns3d: {}, frames3d: {}, docStyle3d: DEFAULT_WORKSPACE_3D });

describe("the card's place", () => {
  it("is beside the molecule, over none of it", () => {
    const p = protonationOf(molecule(), null)!;
    const size = protonationCardSize(p);
    // (high on the canvas, where the card stood over it; then at its right side; then with the column over the right; then low)
    for (const [m, cover] of [[molecule({ x: 0, y: 3 }), 0], [molecule({ x: 6, y: 0 }), 0], [molecule({ x: -5, y: 2 }), 300], [molecule({ x: 0, y: -4 }), 0]] as const) {
      const at = besideMolecule(page(m), 1, p.atoms, canvas(cover), size)!;
      // (a molecule's middle stands where it is put: the mean of these five atoms, by hand)
      const on = m.atoms.map((a) => ({ x: 500 + 50 * (m.at.x + a.x - 1.614), y: 350 - 50 * (m.at.y + a.y - 1.06) }));
      const high = Math.min(size.height, at.maxHeight);
      expect(on.filter((a) => a.x > at.left && a.x < at.left + size.width && a.y > at.top && a.y < at.top + high), JSON.stringify([m.at, at])).toEqual([]);
      expect([at.left >= 8, at.left + size.width <= 1000 - cover - 8, at.top >= 8, at.top + high <= 692]).toEqual([true, true, true, true]);
      // (where it stood: 12 px from the top, in the middle)
      if (m.at.y === 3) expect(on.some((a) => a.x > 280 && a.x < 720 && a.y > 12 && a.y < 12 + size.height)).toBe(true);
    }
  });

  it("is beside the part asked about, a ligand's atoms, not the whole of its entry", () => {
    const all = besideMolecule(page(molecule()), 1, null, canvas(), CHAINS_CARD)!;
    const amine = besideMolecule(page(molecule()), 1, [0], canvas(), CHAINS_CARD)!;
    // (the N at the left, 50 px to an angstrom: its right side is over two bonds nearer than the amide's)
    expect(all.left - amine.left).toBeGreaterThan(100);
    expect([all.top, all.maxHeight]).toEqual([8, 684]);
  });

  it("is said to the card, which stands there; with none, where it does by itself", () => {
    const beside = { left: 620, top: 90, maxHeight: 500 };
    const small = (at?: typeof beside) => renderToString(<ProtonationCard protonation={protonationOf(molecule(), null)!} beside={at} onAdd={async () => {}} onCancel={() => {}} onMark={() => {}} />);
    const asked = chainsAsked({ id: 1, at: { x: 0, y: 0 }, ...inventedChain([{ name: "LYS" }, { name: "GLY", end: true }]) })!;
    const chains = (at?: typeof beside) => renderToString(<ChainHydrogensCard asked={asked} beside={at} onAdd={async () => {}} onCancel={() => {}} onMark={() => {}} />);
    for (const card of [small, chains]) {
      expect(card(beside)).toMatch(/role="dialog"[^>]*left:620px;top:90px;max-height:500px/);
      expect(card(beside)).not.toMatch(/top-3|left-1\/2|right-3/);
      expect(card()).toContain("top-3");
    }
  });
});

type Props = { onClick?: () => void; onPointerEnter?: () => void; role?: string; "aria-label"?: string };
const props = (el: FakeNode) => (Object.entries(el).find(([k]) => k.startsWith("__reactProps$"))?.[1] ?? {}) as Props;

describe("what a row names", () => {
  it("is lit while the row is pointed at: the atom a form has its hydrogens on, and the atom to be charged; none once the list has shut", async () => {
    const p = protonationOf(molecule(), null)!;
    const lit: (number[] | null)[] = [];
    const at = container();
    const root = createRoot(at as unknown as Element);
    roots.push(root);
    await act(async () => root.render(<ProtonationCard protonation={p} onAdd={async () => {}} onCancel={() => {}} onMark={(a) => lit.push(a)} />));
    const all = (tag: string) => (at.ownerDocument.body as FakeNode).all(tag);
    const list = async (name: string) => {
      await act(async () => props(all("button").find((b) => props(b)["aria-label"]?.startsWith(name))!).onClick!());
      return all("div").filter((d) => props(d).role === "option");
    };
    // (the amine's N is the molecule's first atom)
    const amine = p.sites.findIndex((s) => s.title === "Amine" || s.changing.includes(0));
    const forms = await list(p.sites[amine].title);
    expect(formName(p.sites[amine].forms[0])).toContain("on atom 1");
    await act(async () => props(forms[0]).onPointerEnter!());
    expect(lit[lit.length - 1]).toEqual([0]);
    await act(async () => props(forms[0]).onClick!());
    expect(lit[lit.length - 1]).toBeNull();
    // (the others, each by its name in words)
    const others = await list("Charge another atom");
    expect(p.others.map((o) => o.label)).toContain("Nitrogen, atom 5");
    await act(async () => props(others.find((o) => o.textContent.includes("Nitrogen, atom 5"))!).onPointerEnter!());
    expect(lit[lit.length - 1]).toEqual([4]);
  });
});
