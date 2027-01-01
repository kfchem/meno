import { describe, expect, it } from "vitest";
import { readName } from "./read";

const read = (name: string) => {
  const r = readName(name);
  return "readings" in r ? r.readings.map((x) => x.identity) : r.stopped.said;
};

/** Each by the menthanes' own numbers beside its systematic name, written down before the reader was asked. */
const SAME: [known: string, systematic: string][] = [
  ["p-menthane", "1-methyl-4-(propan-2-yl)cyclohexane"],
  ["para-menthane", "1-methyl-4-(propan-2-yl)cyclohexane"],
  ["m-menthane", "1-methyl-3-(propan-2-yl)cyclohexane"],
  ["o-menthane", "1-methyl-2-(propan-2-yl)cyclohexane"],
  ["p-mentha-1,8-diene", "1-methyl-4-(prop-1-en-2-yl)cyclohex-1-ene"],
  ["(4R)-p-mentha-1,8-diene", "(4R)-1-methyl-4-(prop-1-en-2-yl)cyclohex-1-ene"],
  ["m-mentha-1,8-diene", "1-methyl-3-(prop-1-en-2-yl)cyclohex-1-ene"],
  ["m-mentha-6,8-diene", "1-methyl-5-(prop-1-en-2-yl)cyclohex-1-ene"],
  ["o-menth-1-ene", "1-methyl-2-(propan-2-yl)cyclohex-1-ene"],
  ["p-mentha-1,3-diene", "1-methyl-4-(propan-2-yl)cyclohexa-1,3-diene"],
  ["p-mentha-1,4-diene", "1-methyl-4-(propan-2-yl)cyclohexa-1,4-diene"],
  ["p-mentha-1,5-diene", "2-methyl-5-(propan-2-yl)cyclohexa-1,3-diene"],
  ["p-mentha-1,4(8)-diene", "1-methyl-4-(propan-2-ylidene)cyclohex-1-ene"],
  ["p-mentha-1(7),2-diene", "3-methylidene-6-(propan-2-yl)cyclohex-1-ene"],
  ["p-mentha-1,3,5-triene", "1-methyl-4-(propan-2-yl)benzene"],
  ["p-menth-1-en-8-ol", "2-(4-methylcyclohex-3-en-1-yl)propan-2-ol"],
  ["p-menth-1-en-4-ol", "4-methyl-1-(propan-2-yl)cyclohex-3-en-1-ol"],
  ["p-mentha-1,8-dien-7-ol", "[4-(prop-1-en-2-yl)cyclohex-1-en-1-yl]methanol"],
  ["p-menthan-3-one", "5-methyl-2-(propan-2-yl)cyclohexan-1-one"],
  ["p-menth-4(8)-en-3-one", "5-methyl-2-(propan-2-ylidene)cyclohexan-1-one"],
  ["p-mentha-6,8-dien-2-one", "2-methyl-5-(prop-1-en-2-yl)cyclohex-2-en-1-one"],
  ["p-mentha-1(6),8-dien-2-one", "2-methyl-5-(prop-1-en-2-yl)cyclohex-2-en-1-one"],
  ["(1R,3R,4S)-p-menthan-3-ol", "(1R,2S,5R)-5-methyl-2-(propan-2-yl)cyclohexan-1-ol"],
  ["p-menthane-3,8-diol", "2-(2-hydroxypropan-2-yl)-5-methylcyclohexan-1-ol"],
  ["8-sulfanyl-p-menthan-3-one", "5-methyl-2-(2-sulfanylpropan-2-yl)cyclohexan-1-one"],
  ["p-menth-3-yl acetate", "5-methyl-2-(propan-2-yl)cyclohexyl acetate"],
  ["p-menthane-3-carboxamide", "5-methyl-2-(propan-2-yl)cyclohexane-1-carboxamide"],
  ["p-mentha-1,8-dien-7-al", "4-(prop-1-en-2-yl)cyclohex-1-ene-1-carbaldehyde"],
];

describe("the menthanes by their own numbers (P-101.2.7)", () => {
  it.each(SAME)("%s is %s", (known, systematic) => {
    const answer = read(systematic);
    expect(answer).toHaveLength(1);
    expect(Array.isArray(answer)).toBe(true);
    expect(read(known)).toEqual(answer);
  });

  it("refuses a bond or a place they do not have", () => {
    for (const name of ["p-menth-7-ene", "p-menth-10-ene", "p-menthan-11-ol", "p-menth-1(4)-ene", "menth-1-ene"]) expect(typeof read(name), name).toBe("string");
  });
});
