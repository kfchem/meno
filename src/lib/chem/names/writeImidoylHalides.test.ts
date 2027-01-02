import { expect, test } from "vitest";
import { identity } from "../identity";
import { smilesInput } from "../../layout/smilesInput";
import { readName } from "./read";
import { writeName } from "./write";

const written = (s: string) => { const w = writeName(smilesInput(s)); return "name" in w ? { name: w.name, preferred: w.preferred } : null; };

/** The halide of an imidic acid: the name of its acyl group and the halide's word (P-65.5.1, P-65.1.7.2.2); =N-OH is N-hydroxy (P-65.1.3.3.1). */
test.each([
  ["CC(Cl)=N", "ethanimidoyl chloride", true],
  ["CC(Br)=Nc1ccccc1", "N-phenylethanimidoyl bromide", true],
  ["ClC=Nc1ccccc1", "N-phenylmethanimidoyl chloride", true],
  ["ClC(c1ccccc1)=NO", "N-hydroxybenzenecarboximidoyl chloride", true],
  ["COc1ccc(cc1)C(Cl)=NO", "N-hydroxy-4-methoxybenzene-1-carboximidoyl chloride", false],
  ["Cl/C(c1ccccc1)=N\\O", "(Z)-N-hydroxybenzenecarboximidoyl chloride", false],
  // (a ketone and an alcohol are junior to it, P-41)
  ["CC(=O)C(Cl)=NO", "N-hydroxy-2-oxopropanimidoyl chloride", true],
  ["OCCC(Cl)=NO", "N,3-dihydroxypropanimidoyl chloride", true],
])("%s is %s", (s, name, preferred) => {
  expect(written(s)).toEqual({ name, preferred });
  const r = readName(name);
  expect("stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity)).toEqual([identity(smilesInput(s)).text]);
});

test.each([
  ["an acid beside it, P-41", "OC(=O)c1ccc(cc1)C(Cl)=NO"],
  ["an ester beside it, P-41", "CCOC(=O)C(Cl)=NO"],
  ["an acyl chloride beside it, P-41", "ClC(=O)CC(Cl)=NC"],
  ["two of them", "ClC(CCC(Cl)=NO)=NO"],
  ["carbonimidic dichloride, P-65.2.1.3", "ClC(Cl)=Nc1ccccc1"],
  ["a carbonocyanidic acid's, P-65.2.1.4", "N#CC(Cl)=NO"],
])("no such name: %s", (_, s) => expect(written(s)).toBeNull());

// (not every place has the same group then)
test.each([
  ["FC(F)(F)C(Cl)=NO", "2,2,2-trifluoro-N-hydroxyethanimidoyl chloride"],
  ["FC(F)(F)C(=O)N(C)C", "2,2,2-trifluoro-N,N-dimethylacetamide"],
  ["FC(F)(F)C(F)(F)C(=O)N(C)C", "2,2,3,3,3-pentafluoro-N,N-dimethylpropanamide"],
])("the places on carbon are said beside a group on nitrogen, P-14.3.4.5: %s", (s, name) => expect(written(s)).toEqual({ name, preferred: true }));
