/** A sugar or a nucleoside as a group by a carbon that is not the anomeric one (2-Carb-31.2), against what each is, by hand, compared as structures. */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

const same = (smiles: string) => identity(smilesInput(smiles)).text;
const readings = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [] : r.readings.map((x) => identity(x.input).text);
};

/** The hands are those of adenosine, uridine, D-glucose and the open chain of D-fructose, whose OH at the place is gone. */
const ANSWERS: readonly (readonly [string, string])[] = [
  ["(5'-deoxyadenosin-5'-yl)(ethyl)(methyl)sulfonium", "CC[S+](C)C[C@H]1O[C@@H](n2cnc3c(N)ncnc32)[C@H](O)[C@@H]1O"],
  ["S-(5'-deoxyuridin-5'-yl)-L-cysteine", "N[C@@H](CSC[C@H]1O[C@@H](n2ccc(=O)[nH]c2=O)[C@H](O)[C@@H]1O)C(=O)O"],
  ["S-(2',5'-dideoxyadenosin-5'-yl)-L-cysteine", "N[C@@H](CSC[C@H]1O[C@@H](n2cnc3c(N)ncnc32)C[C@@H]1O)C(=O)O"],
  ["2-(6-deoxy-alpha-D-glucopyranos-6-yl)phenol", "Oc1ccccc1C[C@H]1O[C@H](O)[C@H](O)[C@@H](O)[C@@H]1O"],
];

describe("a sugar's group by another carbon", () => {
  it.each(ANSWERS)("%s", (name, smiles) => {
    expect(readings(name)[0]).toBe(same(smiles));
  });

  it("has the chain among its forms where no ring is said", () => {
    expect(readings("N-(1-deoxy-D-fructos-1-yl)glycine")).toContain(same("O=C(CNCC(=O)O)[C@@H](O)[C@H](O)[C@H](O)CO"));
  });

  it("is not read where its place still has the OH: it may be meant on the oxygen", () => {
    for (const name of ["ethyl(adenosin-5'-yl)(methyl)sulfonium", "ethyl(3'-deoxyadenosin-5'-yl)(methyl)sulfonium"]) expect(readName(name)).toHaveProperty("stopped");
  });
});
