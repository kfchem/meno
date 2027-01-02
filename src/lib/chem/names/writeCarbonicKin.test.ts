/** An imidic acid of one carbon with a group where carbonic acid has its other OH is one of carbonic acid's family (P-65.2.1.4, P-65.2.1.3): the name as a methanimidic acid is right and not said to be the preferred one. */
import { expect, test } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { writeName } from "./write";

test.each([
  ["N#CC(O)=NO", "1-cyano-N-hydroxymethanimidic acid", false],
  ["N#CC(OC)=N", "methyl 1-cyanomethanimidate", false],
  ["N#CC(=N)S", "1-cyanomethanimidothioic acid", false],
  // (with its hydrogen it is formic acid's, P-65.1.3.1, and a longer chain is no carbonic acid's)
  ["OC=NO", "N-hydroxymethanimidic acid", true],
  ["N#CCC(OC)=N", "methyl 2-cyanoethanimidate", true],
])("%s", (s, name, preferred) => expect(writeName(fromSmiles(s) as never)).toEqual({ name, preferred }));
