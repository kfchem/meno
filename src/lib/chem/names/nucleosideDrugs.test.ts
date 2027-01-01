/** Drugs that are a base on a sugar, by their everyday names: each beside its systematic name, written down before the reader was asked. */
import { describe, expect, it } from "vitest";
import { readName } from "./read";

const read = (name: string) => {
  const r = readName(name);
  return "readings" in r ? r.readings.map((x) => x.identity) : r.stopped.said;
};

const SAME: [known: string, systematic: string][] = [
  ["cytarabine", "4-amino-1-[(2R,3S,4S,5R)-3,4-dihydroxy-5-(hydroxymethyl)oxolan-2-yl]pyrimidin-2(1H)-one"],
  ["cytarabine", "1-(beta-D-arabinofuranosyl)cytosine"],
  ["gemcitabine", "4-amino-1-[(2R,4R,5R)-3,3-difluoro-4-hydroxy-5-(hydroxymethyl)oxolan-2-yl]pyrimidin-2(1H)-one"],
  ["gemcitabine", "2'-deoxy-2',2'-difluorocytidine"],
  ["gemcitabine hydrochloride", "2'-deoxy-2',2'-difluorocytidine hydrochloride"],
  ["ribavirin", "1-[(2R,3R,4S,5R)-3,4-dihydroxy-5-(hydroxymethyl)oxolan-2-yl]-1H-1,2,4-triazole-3-carboxamide"],
  ["ribavirin", "1-(beta-D-ribofuranosyl)-1H-1,2,4-triazole-3-carboxamide"],
];

describe("drugs that are a base on a sugar", () => {
  it.each(SAME)("%s is %s", (known, systematic) => {
    const answer = read(systematic);
    expect(Array.isArray(answer), String(answer)).toBe(true);
    expect(answer).toHaveLength(1);
    expect(read(known)).toEqual(answer);
  });
});
