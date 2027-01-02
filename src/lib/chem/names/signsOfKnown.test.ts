import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";
import { TABLE } from "./table/index";
import { OF_D_SUGARS, SIGN_OF_KNOWN } from "./table/signsOfKnown";
import { SIGN_OF_D } from "./table/sugars";

const id = (smiles: string) => identity(smilesInput(smiles)).text;
const mirror = (smiles: string) => smiles.replace(/@+/g, (m) => (m === "@" ? "@@" : "@"));
/** In the order they are given in. */
const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity);
};

// Worked by hand from R and S: morphine (5R,6S,9R,13S,14R), quinine (2S,4S,5R and R at the OH), quinidine (2R,4S,5R and S there), cocaine (1R,2R,3S,5S)
const MORPHINE = "CN1CC[C@]23[C@@H]4[C@H]1CC5=C2C(=C(C=C5)O)O[C@H]3[C@H](C=C4)O";
const QUININE = "COC1=CC2=C(C=CN=C2C=C1)[C@H]([C@@H]3C[C@@H]4CCN3C[C@@H]4C=C)O";
const QUINIDINE = "COC1=CC2=C(C=CN=C2C=C1)[C@@H]([C@H]3C[C@@H]4CCN3C[C@@H]4C=C)O";
const COCAINE = "CN1[C@H]2CC[C@@H]1[C@H]([C@H](C2)OC(=O)C3=CC=CC=C3)C(=O)OC";
const TESTOSTERONE = "C[C@]12CC[C@H]3[C@@H](CCC4=CC(=O)CC[C@]34C)[C@@H]1CC[C@@H]2O";
const L_TARTARIC = "OC(=O)[C@H](O)[C@@H](O)C(=O)O";

describe("a known name after its sign", () => {
  it.each<[string, string]>([
    ["(-)-morphine", MORPHINE],
    ["(\u2212)-Morphine", MORPHINE],
    ["(+)-morphine", mirror(MORPHINE)],
    ["(-)-quinine", QUININE],
    ["(+)-quinidine", QUINIDINE],
    // (the mirror image of quinidine, which is not quinine)
    ["(-)-quinidine", mirror(QUINIDINE)],
    ["(-)-cocaine", COCAINE],
    ["(+)-cocaine", mirror(COCAINE)],
    // a capital beside the sign says no more than the sign
    ["D-(-)-morphine", MORPHINE],
    ["L-(-)-cocaine", COCAINE],
    ["D-(-)-penicillamine", "CC(C)(S)[C@@H](N)C(=O)O"],
    ["(+)-penicillamine", "CC(C)(S)[C@H](N)C(=O)O"],
    ["(+)-biotin", "OC(=O)CCCC[C@@H]1SC[C@@H]2NC(=O)N[C@H]12"],
  ])("%s is the one compound", (name, smiles) => expect(read(name)).toEqual([id(smiles)]));

  it("is the same before a salt, whose acid keeps its own hand", () => {
    expect(read("(-)-cocaine hydrochloride")).toEqual([id(`${COCAINE}.Cl`)]);
    expect(read("(+)-cocaine hydrochloride")).toEqual([id(`${mirror(COCAINE)}.Cl`)]);
    expect(read("(-)-morphine sulfate")).toEqual([id(`${MORPHINE}.${MORPHINE}.OS(=O)(=O)O`)]);
    expect(read("(+)-morphine sulfate")).toEqual([id(`${mirror(MORPHINE)}.${mirror(MORPHINE)}.OS(=O)(=O)O`)]);
    expect(read("(+)-morphine L-tartrate")).toContain(id(`${mirror(MORPHINE)}.${L_TARTARIC}`));
    expect(read("(-)-morphine (2R,3R)-tartrate")).toContain(id(`${MORPHINE}.${L_TARTARIC}`));
    expect(read("(+)-pseudoephedrine hydrochloride")).toEqual([id("C[C@H](NC)[C@@H](O)c1ccccc1.Cl")]);
    // (a bitartrate is of the natural acid, (2R,3R))
    const TARTARIC = "O[C@H]([C@@H](O)C(O)=O)C(O)=O";
    expect(read("(-)-norepinephrine bitartrate")).toEqual([id(`NC[C@H](O)c1ccc(O)c(O)c1.${TARTARIC}`)]);
    expect(read("(+)-noradrenaline bitartrate")).toEqual([id(`NC[C@@H](O)c1ccc(O)c(O)c1.${TARTARIC}`)]);
  });

  it("gives both hands where the sign is not known here, the word's own first", () => {
    const both = [TESTOSTERONE, mirror(TESTOSTERONE)];
    for (const sign of ["(+)", "(-)"]) {
      expect(read(`${sign}-testosterone`), sign).toEqual(both.map(id));
      expect(read(`${sign}-testosterone butanoate`), sign).toEqual(both.map((s) => id(`${s}C(=O)CCC`)));
      expect(read(`${sign}-strychnine`), sign).toHaveLength(2);
    }
  });

  it("says D or L before a sugar with its sign", () => {
    expect(read("D-(+)-maltose")).toEqual(read("maltose"));
    expect(read("L-(-)-maltose")).toEqual(read("(-)-maltose"));
    expect(read("(-)-maltose")).not.toEqual(read("maltose"));
    expect(read("L-(+)-maltose")).toBe('Hand and sign do not go together: "L-maltose" is the (-) one.');
  });

  it("has each word of the table read by itself, and both of its hands", () => {
    for (const [word, sign] of SIGN_OF_KNOWN) {
      const own = read(word);
      expect(Array.isArray(own) ? "read" : own, word).toBe("read");
      expect(read(`(${sign})-${word}`), word).toEqual(own);
      const other = read(`(${sign === "+" ? "-" : "+"})-${word}`);
      expect(Array.isArray(other) && other.length === own.length && other.every((x) => !own.includes(x)), word).toBe(true);
    }
  }, 60_000);

  it("holds no word whose sign stands elsewhere", () => {
    const settled = new Set([...Object.keys(SIGN_OF_D), ...TABLE.filter((r) => r.hands?.["+"]).map((r) => r.word.replace(/[()]/g, ""))]);
    expect([...SIGN_OF_KNOWN.keys()].filter((w) => settled.has(w))).toEqual([]);
    expect([...OF_D_SUGARS].filter((w) => !SIGN_OF_KNOWN.has(w))).toEqual([]);
  });
});

it("answers a word that every table of the program has of its own", () => {
  expect(read("constructor")).toBe('"constructor" is no part of a name Meno knows.');
  expect(read("methyl constructor")).toBe('Not read after "methyl": "constructor" is no part of a name Meno knows.');
});

describe("a sign inside a name", () => {
  it("is a part's, and turns nothing else over", () => {
    expect(read("quinine (+)-2-chloropropanoate")).toEqual([id(`${QUININE}.CC(Cl)C(=O)O`)]);
    expect(read("cholesteryl (-)-2-methylbutanoate")).toEqual(read("cholesteryl 2-methylbutanoate"));
    expect(read("cholesteryl (-)-2-methylbutanoate")).toHaveLength(1);
  });
});

describe("a known word after a sign not known to be its own", () => {
  // (the word is one compound: its methyl is at 17, its azide at 3', and "beta" in it says no side)
  const both = (signed: string, systematic: string) => expect(read(signed)).toEqual([id(smiles(systematic)), id(mirror(smiles(systematic)))]);
  const smiles = (name: string) => { const r = readName(name); if ("stopped" in r || r.readings.length !== 1) throw new Error(name); return r.readings[0].smiles; };
  it.each([
    ["(+)-methyltestosterone", "17beta-hydroxy-17alpha-methylandrost-4-en-3-one"],
    ["(-)-azidothymidine", "1-[(2R,4S,5S)-4-azido-5-(hydroxymethyl)oxolan-2-yl]-5-methylpyrimidine-2,4(1H,3H)-dione"],
    ["(-)-betamethasone", "9-fluoro-11beta,17,21-trihydroxy-16beta-methylpregna-1,4-diene-3,20-dione"],
  ])("%s is that compound or its mirror image, its own first", both);
  it("(+)-kaurene is the mirror image of (-)-kaurene, which is ent-kaur-16-ene", () => {
    expect(read("(+)-kaurene")).toEqual([id(smiles("kaur-16-ene"))]);
    expect(read("(-)-kaurene")).toEqual([id(mirror(smiles("kaur-16-ene")))]);
  });
});
