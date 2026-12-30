/**
 * Every name of the dictionary that says a configuration - its reagents and ligands, each by its label, its other labels and with each of
 * its descriptors, and the symbols of residues, both hands - is put down as that compound, configuration and all: what is drawn, read
 * back from its wedges, is the compound its SMILES in the dictionary says. One whose name says R or S has those at its centres, or at its
 * axis, worked out from the drawing alone.
 */
import { describe, expect, it, vi } from "vitest";
import { cipSaid } from "../../../../lib/chem/cip/testdata/cipFrom";
import { axesWith, splitDescriptor, withConfiguration, type Enantiomers } from "../../../../lib/chem/enantiomers";
import { identity, type IdentityInput } from "../../../../lib/chem/identity";
import { LIGANDS } from "../../../../lib/chem/ligands";
import { REAGENTS } from "../../../../lib/chem/reagents";
import { RESIDUE_TABLE, residueRead } from "../../../../lib/chem/residueTable";
import type { SmilesAtom } from "../../../../lib/chem/smiles";
import { MENO } from "../../../../lib/chem/style";
import type { Axial } from "../../../../lib/layout/stereo";
import { fromSmiles } from "../../../../lib/layout/testdata/fromSmiles";
import { measured } from "../../../../testing/timeouts";
import type { Model } from "../store/types";
import { namedDrawn } from "../utils/quickAddSmiles";
import { namedArriving } from "./namedArriving";
import { identityInputOf, labelsDrawnOut } from "./identityOf";
import { resolve } from "./resolve";

// (Meno's own engine draws them: no plugin is asked)
vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

const mirrored = (smiles: string): string => smiles.replace(/@@?/g, (at) => (at === "@" ? "@@" : "@"));
const bare = (smiles: string): string => smiles.replace(/@/g, "");
const says = (smiles: string): boolean => /[@/\\]/.test(smiles);

/** The names of one entry: its labels alone, and after each of its descriptors, with whether that is the mirror image of its SMILES. */
const namesOf = ({ label, also = [], enantiomers: e }: { label: string; also?: string[]; enantiomers?: Enantiomers }): { name: string; hand: "as" | "mirror" | "none" }[] =>
  [label, ...also].flatMap((l) => [
    { name: l, hand: !e || e.plain ? ("as" as const) : ("none" as const) },
    ...(e?.as ?? []).map((d) => ({ name: `${d}-${l}`, hand: "as" as const })),
    ...(e?.mirror ?? []).map((d) => ({ name: `${d}-${l}`, hand: "mirror" as const })),
  ]);

/** Each name whose SMILES says a configuration, and the compound it names. A chiral one's label alone names neither enantiomer. */
const WRITTEN: { name: string; smiles: string }[] = [
  ...REAGENTS.flatMap((r) => (r.smiles && says(r.smiles) ? namesOf(r).map(({ name, hand }) => ({ name, smiles: { as: r.smiles!, mirror: mirrored(r.smiles!), none: bare(r.smiles!) }[hand] })) : [])),
  ...RESIDUE_TABLE.flatMap((r) => [r.symbol, ...(r.also ?? [])])
    .flatMap((s) => [s, `D-${s}`, `L-${s}`])
    .flatMap((name) => {
      const smiles = residueRead(name)?.smiles;
      return smiles && says(smiles) ? [{ name, smiles }] : [];
    }),
];

/** Each reagent, ligand and complex whose name says R or S of every centre it has, or of its axis: (S,S)-DPEN, (R)-BINAP. */
const LETTERED: { name: string; letters: string }[] = [...REAGENTS, ...LIGANDS].flatMap((r) =>
  namesOf(r).flatMap(({ name }) => {
    const letters = splitDescriptor(name)?.descriptor.match(/[RS]/g)?.join("");
    // (an axis R is M, one S is P)
    return letters ? [{ name, letters: r.enantiomers?.axial ? letters.replace("R", "M").replace("S", "P") : letters }] : [];
  }),
);

const read = (m: Model): IdentityInput => identityInputOf(labelsDrawnOut(m)).input;
const whatItIs = (input: IdentityInput): string => identity(input).text;
const letters = (input: IdentityInput): string => cipSaid(input).map((s) => s.split(":")[1]).sort().join("");

describe("a name that says a configuration", () => {
  it("is put down, and drawn out of its label, as the compound its SMILES says", { timeout: measured(4_000) }, async () => {
    const wrong: string[] = [];
    for (const { name, smiles } of WRITTEN) {
      const first = resolve(name, "molecule").readings[0];
      const meant = whatItIs(fromSmiles(smiles));
      const ways = { put: await namedArriving(name, MENO), drawn: namedDrawn(name) };
      if (first?.as !== "label") wrong.push(`${name}: read as ${first?.as}`);
      for (const [way, m] of Object.entries(ways)) if (whatItIs(read(m)) !== meant) wrong.push(`${name}, ${way}: ${letters(read(m))}, not ${letters(fromSmiles(smiles))}`);
    }
    expect(wrong).toEqual([]);
    expect(WRITTEN.length).toBeGreaterThan(280);
    expect(WRITTEN.map((w) => w.name)).toEqual(expect.arrayContaining(["NAD", "FAD", "FMN", "CoA", "SAM", "ATP", "dTTP", "D-Glc", "L-Ala", "(R)-CBS", "Shi's ketone"]));
  });

  it("has the R and S it says, at its centres or at its axis", { timeout: measured(3_000) }, async () => {
    const found: string[] = [];
    // (oxaliplatin's diamine is 1R,2R by its full name; a formula says each of its ligands')
    const all = [...LETTERED, { name: "oxaliplatin", letters: "RR" }, { name: "RuCl2[(S)-BINAP][(S,S)-DPEN]", letters: "PSS" }];
    for (const { name, letters: said } of all) {
      const has = letters(read(await namedArriving(name, MENO)));
      // (camphor's name may say one of its two centres, the other following from the bridge: C4 is as C1 is, but in its sulfonic acid, whose
      // C1 has the CH2S on it, the other way)
      const whole = said.length !== 1 ? said : name.endsWith("CSA") ? (said === "S" ? "SR" : "RS") : name.endsWith("camphor") ? said + said : said;
      if (has !== [...whole].sort().join("")) found.push(`${name}: ${has}, not ${whole}`);
    }
    expect(found).toEqual([]);
    expect(LETTERED.length).toBeGreaterThan(70);
  });

  it("typed in full is the same label", () => {
    for (const label of ["NAD", "FAD", "FMN", "CoA", "SAM"]) {
      const { name } = REAGENTS.find((r) => r.label === label)!;
      const first = resolve(name, "molecule").readings[0];
      expect([name, first?.as === "label" && first.label]).toEqual([name, label]);
    }
  });
});

describe("the configuration a label alone says", () => {
  const e: Enantiomers = { as: ["(R)"], mirror: ["(S)"] };
  const atoms: SmilesAtom[] = [{ el: "C", tetra: { neighbours: [1, 2, 3, -1], volume: 1 } }];
  const axes: Axial[] = [{ atoms: [0, 1], refs: [2, 3], sense: 1 }];

  it("is its SMILES's, atoms and axes, where it has no enantiomers to tell apart, and none where it has", () => {
    expect([withConfiguration(atoms, undefined, null), axesWith(axes, undefined, null)]).toEqual([atoms, axes]);
    expect([withConfiguration(atoms, { ...e, plain: true }, null), axesWith(axes, { ...e, plain: true }, null)]).toEqual([atoms, axes]);
    expect([withConfiguration(atoms, e, null), axesWith(axes, e, null)]).toEqual([[{ el: "C" }], undefined]);
  });
});
