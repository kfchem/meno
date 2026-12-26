// The text identity writes for each structure of Meno's corpora, against the one it has written before (testdata/identityTexts.json): what
// a file keeps of a structure is made of it, so a change of how the text is searched for must leave every one of them as it is.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { hashed, identity, type IdentityInput } from "../../../../lib/chem/identity";
import { analogues } from "../../../../lib/layout/testdata/analogues";
import { fromSmiles } from "../../../../lib/layout/testdata/fromSmiles";
import { CORPUS } from "../configuration/corpus";
import { namedDrawn } from "../utils/quickAddSmiles";
import { structureInputOf } from "../workflow/entries";
import { complexesKept, unpacked } from "./complexesKept";
import { IDENTITY_CASES } from "./testdata/identityCases";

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

describe("the texts identity writes", () => {
  it("are, for every structure of the corpora, those it has written before", { timeout: 120_000 }, async () => {
    const all = await corpora();
    if (process.env.WRITE_IDENTITY_TEXTS || !existsSync(KEPT)) {
      const lines = Object.entries(all).map(([name, list]) => `  ${JSON.stringify(name)}: ${JSON.stringify(list.map(kept).join(" "))}`);
      writeFileSync(KEPT, `{\n${lines.join(",\n")}\n}\n`);
    }
    const before: Record<string, string> = JSON.parse(readFileSync(KEPT, "utf8"));
    expect(Object.keys(before)).toEqual(Object.keys(all));
    expect(Object.values(before).join(" ")).not.toContain("-");
    for (const [corpus, list] of Object.entries(all)) {
      const was = before[corpus].split(" ");
      expect([corpus, was.length]).toEqual([corpus, list.length]);
      const now = list.map(kept);
      expect(list.flatMap((s, i) => (now[i] !== was[i] ? [`${corpus}: ${s.name}`] : []))).toEqual([]);
    }
  });
});
