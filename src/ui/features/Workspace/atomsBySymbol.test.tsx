/**
 * No card that asks about a molecule names an atom by its element's symbol with a number, which reads as the so-manieth of its element:
 * by its group, its atoms lit, or by its number in the molecule - "atom 3" - and an entry's by the name it has there.
 */
import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import ProtonationCard from "./ProtonationCard";
import { formName, protonationOf, siteName } from "./chem/protonate";
import { ELEMENTS } from "../../../lib/chem/elements";
import type { AskedQuestion, Molecule3D } from "./store/types";
import { ASKED_AS, drawnNamed, wordsForAll, wordsOf } from "./workflow/asked";
import { hydrogensAsked } from "./workflow/hydrogensAsked";
import { setEntries } from "./workflow/entries";

const SYMBOLS = ELEMENTS.map((e) => e.symbol).sort((a, b) => b.length - a.length).join("|");
/** The atoms `text` names so: "O4", "C 9", "Cl12". */
const bySymbol = (text: string): string[] => text.match(new RegExp(`(?<![A-Za-z0-9])(?:${SYMBOLS}) ?[0-9]+(?![A-Za-z0-9])`, "g")) ?? [];

/** Heavy atoms alone, their bonds as given `[a, b, order]` from 1: nothing said of hydrogens. */
const heavy = (els: string, bonds: readonly (readonly [number, number, number])[], charges: Record<number, number> = {}): Molecule3D => ({
  id: 1,
  name: "",
  atoms: [...els].map((el, i) => ({ el, x: 1.5 * i, y: i % 2, z: 0, ...(charges[i + 1] ? { charge: charges[i + 1] } : {}) })),
  bonds: bonds.map(([a, b, order]) => ({ a1: a - 1, a2: b - 1, order })),
  at: { x: 0, y: 0 },
  bondOrders: "estimated",
}) as unknown as Molecule3D;
const GLYCINE = heavy("NCCOO", [[1, 2, 1], [2, 3, 1], [3, 4, 2], [3, 5, 1]]);
/** Malonic acid: two carboxyls alike. */
const MALONIC = heavy("OCOCCOO", [[1, 2, 1], [2, 3, 2], [2, 4, 1], [4, 5, 1], [5, 6, 2], [5, 7, 1]]);
const IMIDAZOLE = heavy("NCNCC", [[1, 2, 1], [2, 3, 2], [3, 4, 1], [4, 5, 2], [5, 1, 1]]);
const TRIMETHYLAMINE = heavy("CNCC", [[1, 2, 1], [2, 3, 1], [2, 4, 1]]);

const said = (m: Molecule3D) => {
  const p = protonationOf(m, null)!;
  const html = renderToString(<ProtonationCard protonation={p} onAdd={async () => {}} onCancel={() => {}} onMark={() => {}} />);
  const words = html.replace(/<[^>]*(?:aria-label|title)="([^"]*)"[^>]*>/g, " $1 ").replace(/<[^>]*>/g, " ");
  return [words, ...p.sites.flatMap((s) => [siteName(p, s), ...s.forms.map(formName)]), ...p.others.map((o) => o.label), p.why ?? ""].join(" | ");
};

describe("an atom in the words of a card that asks", () => {
  it("is found where it is named by symbol and number, and not in a group, a count, a charge or a map's numbers beside its bonds; hydrogen as a molecule, H2, reads the same", () => {
    expect(["Carboxyl O4, O5", "C 9", "Cl12 and N1"].map(bySymbol)).toEqual([["O4", "O5"], ["C 9"], ["Cl12", "N1"]]);
    expect(["CH3", "H2 split off", "3 H on atom 1", "C-O (2-12) formed", "Imidazolium (+)"].flatMap(bySymbol)).toEqual(["H2"]);
  });

  it("is told by its group, which of how many where several are alike, and by its number in the molecule: how it is protonated", () => {
    const names = (m: Molecule3D) => {
      const p = protonationOf(m, null)!;
      return p.sites.map((s) => siteName(p, s));
    };
    expect([names(GLYCINE).sort(), names(MALONIC), names(IMIDAZOLE)]).toEqual([["Amine", "Carboxyl"], ["Carboxyl (1 of 2)", "Carboxyl (2 of 2)"], ["Imidazole"]]);
    for (const m of [GLYCINE, MALONIC, IMIDAZOLE, TRIMETHYLAMINE]) expect(bySymbol(said(m))).toEqual([]);
    expect(said(IMIDAZOLE)).toContain("H on atom 1");
  });

  it("is an entry's by the name it has there", () => {
    const names = ["ND1", "CE1", "NE2", "CD2", "CG"];
    const entry = { ...IMIDAZOLE, biopolymer: { names, residueOf: names.map(() => 0), residues: [{ name: "LIG", seq: 1, iCode: "", chain: "A" }], chains: [] } } as unknown as Molecule3D;
    const p = protonationOf(entry, null)!;
    expect(p.sites.map((s) => siteName(p, s))).toEqual(["Imidazole ND1, NE2"]);
  });

  it("is in none of what a step's card asks and offers, of whatever kind", () => {
    const kinds = Object.keys(ASKED_AS) as AskedQuestion["kind"][];
    const of = (kind: AskedQuestion["kind"]) => ({ kind, every: 4, choices: ["a", "b"] });
    const words = kinds.flatMap((kind) => [ASKED_AS[kind], ...wordsOf(of(kind)).map(([, name]) => name), ...wordsForAll([of(kind), of(kind)]).map(([, name]) => name), drawnNamed(kind, 1, 4)]);
    expect(words.flatMap(bySymbol)).toEqual([]);
    const asked = [GLYCINE, MALONIC, IMIDAZOLE].flatMap((m) => {
      const entries = setEntries([m], "molecules").map((e) => ({ ...e, skeleton: true as const }));
      return hydrogensAsked(entries, [m], { answers: undefined }).left?.asked.map((q) => q.said) ?? [];
    });
    expect(asked.length).toBeGreaterThan(0);
    expect(asked.flatMap(bySymbol)).toEqual([]);
  });
});
