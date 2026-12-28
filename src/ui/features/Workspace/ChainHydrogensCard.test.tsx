import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { inventedChain, type InventedResidue } from "../../../testing/inventedChain";
import ChainHydrogensCard from "./ChainHydrogensCard";
import { chainsAsked } from "./chem/chainProtonation";

// Vitest runs in Node, with no page to mount on: the card as the server's
// renderer writes it, as it first shows.
const card = (residues: InventedResidue[], extra?: Parameters<typeof inventedChain>[1]) =>
  // (the marks React leaves between two pieces of one text left out)
  renderToString(<ChainHydrogensCard asked={chainsAsked({ id: 1, at: { x: 0, y: 0 }, ...inventedChain(residues, extra) })!} onAdd={async () => {}} onCancel={() => {}} onMark={() => {}} />).replace(/<!-- -->/g, "");

describe("the card that asks how a protein's residues are protonated", () => {
  it("a row for each kind, shut, saying what it stands at; histidine to choose, and no hydrogens added until it is", () => {
    const html = card([{ name: "GLY" }, { name: "HIS" }, { name: "LYS" }, { name: "HIS" }, { name: "GLU", end: true }]);
    expect([...html.matchAll(/aria-label="([^"]*)"/g)].map((x) => x[1])).toEqual(["Histidine, 2: Choose…", "Glutamic acid, 1: COO−", "Lysine, 1: NH3+", "Chain start, N, 1: Charged", "Chain end, C, 1: COO−"]);
    expect(html).not.toContain('role="menuitemradio"');
    expect(html).toContain("2 histidines to choose");
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Add hydrogens<\/button>/);
  });
  it("with no histidine, ready to add, and the hydrogens and the charge it gives", () => {
    const html = card([{ name: "LYS" }, { name: "ALA" }, { name: "ALA", without: ["CB"] }, { name: "GLY", end: true }]);
    // (Lys 15 with its NH3+ at its end too, Ala 5, Gly 3; 2 + 0 - 1)
    expect(html).toContain("23 hydrogens, charge +");
    expect(html).toContain("Atoms missing, left without hydrogens:");
    expect(html).toContain("ALA 3 (A) no CB");
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>Add hydrogens<\/button>/);
  });
  it("a row for its waters, last, as in the entry at first; none in an entry without any", () => {
    const labels = (html: string) => [...html.matchAll(/aria-label="([^"]*)"/g)].map((x) => x[1]);
    const chain: InventedResidue[] = [{ name: "LYS" }, { name: "ALA" }, { name: "GLY", end: true }];
    const html = card(chain, { waters: [[0, "O", 2.8], [1, "O", 2.8]] });
    expect(labels(html)).toEqual(["Lysine, 1: NH3+", "Chain start, N, 1: Charged", "Chain end, C, 1: COO−", "Waters, 2: As in the entry"]);
    expect(html).toContain("Hydrogens of its chains");
    expect(html).toContain("23 hydrogens, charge +");
    expect(labels(card(chain)).some((l) => l.startsWith("Waters"))).toBe(false);
  });
});
