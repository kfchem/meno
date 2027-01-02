import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { readName } from "./read";
import { writeName } from "./write";

const identity = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity);
};

/** Hydroperoxides by their own ending, and peroxy acids and their esters (P-63.4, P-65.1.4, P-65.6.3.3.7). */
describe("names of hydroperoxides and peroxy acids read", () => {
  it.each([
    ["P-63.4.1", "ethaneperoxol", "ethyl hydroperoxide"],
    ["P-63.4.1", "ethane-1-peroxol", "ethyl hydroperoxide"],
    ["P-63.4.1", "2-phenylpropane-2-peroxol", "2-phenylpropan-2-yl hydroperoxide"],
    ["P-63.4.1", "3-methylcyclohex-2-ene-1-peroxol", "3-methylcyclohex-2-en-1-yl hydroperoxide"],
    ["P-63.4.1", "piperidine-1-peroxol", "1-hydroperoxypiperidine"],
    ["P-63.4.1", "pentane-1,5-diperoxol", "1,5-dihydroperoxypentane"],
    ["P-65.1.4.2", "3-carbonoperoxoylbenzoic acid", "3-(hydroperoxycarbonyl)benzoic acid"],
    ["P-65.1.4.1", "performic acid", "methaneperoxoic acid"],
    ["P-65.1.4.1", "peroxyformic acid", "methaneperoxoic acid"],
    ["P-65.1.4.2", "monoperoxyphthalic acid", "2-(hydroperoxycarbonyl)benzoic acid"],
    ["P-65.6.3.3.7.1", "tert-butyl ethaneperoxoate", "tert-butyl peracetate"],
    ["P-65.6.3.3.7.1", "tert-butyl benzenecarboperoxoate", "tert-butyl perbenzoate"],
  ])("%s: %s is %s", (_, name, same) => {
    const got = identity(name);
    expect(got).toHaveLength(1);
    expect(got).toEqual(identity(same));
  });
});
