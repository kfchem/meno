// The text identity writes for each structure of Meno's corpora, against the one it has written before (testdata/identityTexts.json): what
// a file keeps of a structure is made of it, so a change of how the text is searched for must leave every one of them as it is.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { hashed, identity, identityUntied, type IdentityInput } from "../../../../lib/chem/identity";
import { faceOnSystems } from "../../../../lib/chem/perception/faceOn";
import { analogues } from "../../../../lib/layout/testdata/analogues";
import { fromSmiles } from "../../../../lib/layout/testdata/fromSmiles";
import { CORPUS } from "../configuration/corpus";
import { namedDrawn } from "../utils/quickAddSmiles";
import { structureInputOf } from "../workflow/entries";
import { complexesKept, unpacked } from "./complexesKept";
import { IDENTITY_CASES } from "./testdata/identityCases";
import { measured } from "../../../../testing/timeouts";

const ROOT = resolve(__dirname, "../../../../..");
const KEPT = resolve(__dirname, "testdata/identityTexts.json");
const molecules = (file: string): { smiles: string; label: string }[] => JSON.parse(readFileSync(resolve(ROOT, "scripts/layout", file), "utf8")).molecules;

type Named = { name: string; input: IdentityInput };
// (an entry of the configuration corpus drawn by a label has no SMILES)
const written = (smiles: readonly string[]): Named[] => smiles.filter(Boolean).map((s) => ({ name: s, input: fromSmiles(s) }));
/** Each corpus by its name, its structures in its own order. */
async function corpora(): Promise<Record<string, Named[]>> {
  const drawn = (name: string, model: Parameters<typeof structureInputOf>[0]): Named => ({ name, input: structureInputOf(model).input });
  return {
    analogues: written(analogues().map((a) => a.smiles)),
    molecules: written(molecules("molecules.json").map((m) => m.smiles)),
    heldout: written(molecules("heldout.json").map((m) => m.smiles)),
    configurations: written(CORPUS.map((c) => c.smiles)),
    "identity cases": written(IDENTITY_CASES.map((c) => c.smiles)),
    organometallics: molecules("organometallics.json").map((m) => drawn(m.label, namedDrawn(m.label))),
    complexes: [...(await complexesKept()).values()].map((k) => drawn(k.name, unpacked(k))),
  };
}

/** What is kept of a text: its hash; "-" for one that was not worked out in full, of which there is none. */
const kept = ({ input }: Named): string => {
  const { text, complete } = identity(input);
  return complete ? hashed(text) : "-";
};

/** Whether a ligand of it is bound to a metal face-on: drawn to its middle, or with a line to each of its atoms. */
const boundFaceOn = ({ input }: Named): boolean => input.atoms.some((a) => a.pi) || faceOnSystems(input.atoms, input.bonds).length > 0;
/** The texts of those, written another way since: on a line of their own, so that the others' stay the ones written before. */
const FACE_ON = "bound face-on";

/**
 * Those written another way since a small cage's bridgeheads say each other's hand (lib/chem/perception/stereo/units `tiesWithin`): each
 * such a cage with a bridgehead drawn with no hand of its own - quinine's nitrogen, adamantane and its groups on phosphorus, cubane, the two nitrogens of Selectfluor. Written with no tie followed they
 * are the ones written before, letter for letter: what a file of an older version is read by.
 */
const TIED = ["COC1=CC2=C(C=CN=C2C=C1)[C@H]([C@@H]3C[C@@H]4CCN3C[C@@H]4C=C)O", "C1C2CC3CC1CC(C2)C3", "C12C3C4C1C5C2C3C45", "Selectfluor", "AdBrettPhos", "AdBrettPhos Pd G2", "AdBrettPhos Pd G3", "AdBrettPhos Pd G4"];
const keptUntied = ({ input }: Named): string | undefined => {
  const was = identityUntied(input);
  return was?.complete ? hashed(was.text) : undefined;
};

/** Whether it has an unpaired electron, which belongs to its pi system (lib/chem/perception/openShell): one on a ligand bound face-on stays that ligand's, and of the structures here DPPH alone has one. */
const openShell = ({ input }: Named): boolean => input.atoms.some((a) => a.radical);

describe("the texts identity writes", () => {
  it("are, for every structure of the corpora, those it has written before; for one with a ligand bound face-on, those of its one form", { timeout: measured(15_600) }, async () => {
    const all = await corpora();
    const others = Object.values(all).flat().filter(boundFaceOn);
    if (process.env.WRITE_IDENTITY_TEXTS || !existsSync(KEPT)) {
      const was: Record<string, string> = existsSync(KEPT) ? JSON.parse(readFileSync(KEPT, "utf8")) : {};
      const lines = Object.entries(all).map(([name, list]) => [name, list.map((s, i) => ((boundFaceOn(s) || TIED.includes(s.name)) && was[name]?.split(" ")[i]) || kept(s)).join(" ")]);
      writeFileSync(KEPT, `{\n${[...lines, [FACE_ON, others.map(kept).join(" ")]].map(([name, texts]) => `  ${JSON.stringify(name)}: ${JSON.stringify(texts)}`).join(",\n")}\n}\n`);
    }
    const { [FACE_ON]: faceOn, ...before }: Record<string, string> = JSON.parse(readFileSync(KEPT, "utf8"));
    expect(others.length).toBe(25);
    expect(Object.values(all).flat().filter(openShell).map((s) => s.name)).toEqual(["DPPH"]);
    expect(others.flatMap((s, i) => (faceOn.split(" ")[i] === kept(s) ? [] : [s.name]))).toEqual([]);
    expect(Object.keys(before)).toEqual(Object.keys(all));
    expect(Object.values(before).join(" ")).not.toContain("-");
    const tied: string[] = [];
    for (const [corpus, list] of Object.entries(all)) {
      const was = before[corpus].split(" ");
      expect([corpus, was.length]).toEqual([corpus, list.length]);
      const now = list.map(kept);
      const changed = list.flatMap((s, i) => (now[i] !== was[i] && !boundFaceOn(s) ? [{ s, was: was[i] }] : []));
      tied.push(...changed.map(({ s }) => s.name));
      expect(changed.flatMap(({ s, was }) => (keptUntied(s) === was ? [] : [`${corpus}: ${s.name}`]))).toEqual([]);
    }
    expect(tied).toEqual(TIED);
  });
});
