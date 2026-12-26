// The text identity writes for each structure of Meno's corpora, against the one it has written before (testdata/identityTexts.json): what
// a file keeps of a structure is made of it, so a change of how the text is searched for must leave every one of them as it is.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { hashed, identity, type IdentityInput } from "../../../../lib/chem/identity";
import { faceOnSystems } from "../../../../lib/chem/perception/faceOn";
import { analogues } from "../../../../lib/layout/testdata/analogues";
import { fromSmiles } from "../../../../lib/layout/testdata/fromSmiles";
import { CORPUS } from "../configuration/corpus";
import type { Model } from "../store/types";
import { namedDrawn } from "../utils/quickAddSmiles";
import { structureInputOf } from "../workflow/entries";
import { complexesKept, unpacked } from "./complexesKept";
import { IDENTITY_CASES } from "./testdata/identityCases";

const ROOT = resolve(__dirname, "../../../../..");
const KEPT = resolve(__dirname, "testdata/identityTexts.json");
const molecules = (file: string): { smiles: string; label: string }[] => JSON.parse(readFileSync(resolve(ROOT, "scripts/layout", file), "utf8")).molecules;

/** A kept drawing with no unpaired electron on an atom a metal holds face-on: three were made while an allyl's end was marked with the one it gives its metal (./complexesKept.test names them). */
const asDrawnNow = (m: Model): Model => {
  const held = new Set(m.bonds.flatMap((b) => b.endpoints ?? []));
  return { ...m, atoms: m.atoms.map(({ radical, ...a }) => (radical && !held.has(a.id) ? { ...a, radical } : a)) };
};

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
    complexes: [...(await complexesKept()).values()].map((k) => drawn(k.name, asDrawnNow(unpacked(k)))),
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

/** Whether it has an unpaired electron, which belongs to its pi system (lib/chem/perception/openShell): one on a ligand bound face-on stays that ligand's, and no structure here has one. */
const openShell = ({ input }: Named): boolean => input.atoms.some((a) => a.radical);

describe("the texts identity writes", () => {
  it("are, for every structure of the corpora, those it has written before; for one with a ligand bound face-on, those of its one form", { timeout: 120_000 }, async () => {
    const all = await corpora();
    const others = Object.values(all).flat().filter(boundFaceOn);
    if (process.env.WRITE_IDENTITY_TEXTS || !existsSync(KEPT)) {
      const was: Record<string, string> = existsSync(KEPT) ? JSON.parse(readFileSync(KEPT, "utf8")) : {};
      const lines = Object.entries(all).map(([name, list]) => [name, list.map((s, i) => (boundFaceOn(s) && was[name]?.split(" ")[i]) || kept(s)).join(" ")]);
      writeFileSync(KEPT, `{\n${[...lines, [FACE_ON, others.map(kept).join(" ")]].map(([name, texts]) => `  ${JSON.stringify(name)}: ${JSON.stringify(texts)}`).join(",\n")}\n}\n`);
    }
    const { [FACE_ON]: faceOn, ...before }: Record<string, string> = JSON.parse(readFileSync(KEPT, "utf8"));
    expect(others.length).toBe(26);
    expect(Object.values(all).flat().filter(openShell)).toEqual([]);
    expect(others.flatMap((s, i) => (faceOn.split(" ")[i] === kept(s) ? [] : [s.name]))).toEqual([]);
    expect(Object.keys(before)).toEqual(Object.keys(all));
    expect(Object.values(before).join(" ")).not.toContain("-");
    for (const [corpus, list] of Object.entries(all)) {
      const was = before[corpus].split(" ");
      expect([corpus, was.length]).toEqual([corpus, list.length]);
      const now = list.map(kept);
      expect(list.flatMap((s, i) => (now[i] !== was[i] && !boundFaceOn(s) ? [`${corpus}: ${s.name}`] : []))).toEqual([]);
    }
  });
});
