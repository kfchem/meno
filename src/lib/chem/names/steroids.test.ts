/** Names of steroids (P-101, and the steroid recommendations of 1989): each centre's R or S, worked out by hand or stated in table 1 of 3S-2.4. */
import { describe, expect, it } from "vitest";
import { cipLabels } from "../cip";
import { readName } from "./read";
import { stereoparentOf } from "./stereoparents";

const one = (name: string) => {
  const r = readName(name);
  if ("stopped" in r) return r.stopped.said;
  return r.readings.length === 1 ? r.readings[0] : `${r.readings.length} readings`;
};
/** "8R 9S ..." of the parent's numbered atoms, which come first and in the order of their row. */
function labels(name: string, parent: string): string {
  const r = one(name);
  if (typeof r === "string") return r;
  const { locants } = stereoparentOf(parent, /19-nor/.test(name) ? [{ out: "19" }] : [])!;
  const l = cipLabels(r.input, { centres: r.input.atoms.flatMap((a, i) => (a.tetra ? [i] : [])), bonds: [] });
  return locants.flatMap((n, i) => { const x = l.centres.get(i); return x && "label" in x ? [[parseFloat(n.replace("^", ".")), n + x.label] as const] : []; }).sort((a, b) => a[0] - b[0]).map((x) => x[1]).join(" ");
}

describe("the hands of a steroid's name", () => {
  it.each([
    ["17beta-hydroxyandrost-4-en-3-one", "androstane", "8R 9S 10R 13S 14S 17S"],
    ["estra-1,3,5(10)-triene-3,17\u03b2-diol", "estrane", "8R 9S 13S 14S 17S"],
    ["cholest-5-en-3beta-ol", "cholestane", "3S 8S 9S 10R 13R 14S 17R 20R"],
    ["pregn-4-ene-3,20-dione", "pregnane", "8S 9S 10R 13S 14S 17S"],
    ["11beta,17,21-trihydroxypregn-4-ene-3,20-dione", "pregnane", "8S 9S 10R 11S 13S 14S 17R"],
    ["9-fluoro-11b,17,21-trihydroxy-16a-methylpregna-1,4-diene-3,20-dione", "pregnane", "8S 9R 10S 11S 13S 14S 16R 17R"],
    ["17alpha-ethynylestra-1,3,5(10)-triene-3,17beta-diol", "estrane", "8R 9S 13S 14S 17R"],
    ["3alpha,7alpha,12alpha-trihydroxy-5beta-cholan-24-oic acid", "cholane", "3R 5S 7R 8R 9S 10S 12S 13R 14S 17R 20R"],
  ])("%s", (name, parent, hands) => expect(labels(name, parent)).toBe(hands));
  // (table 1 of 3S-2.4 states the side chain's)
  it.each([["cholane", "20R"], ["cholestane", "20R"], ["ergostane", "20R 24S"], ["campestane", "20R 24R"], ["poriferastane", "20R 24S"], ["stigmastane", "20R 24R"], ["gorgostane", "20S 22R 23R 24R"]])(
    "5alpha-%s", (parent, chain) => expect(labels(`5alpha-${parent}`, parent).replace(/^.* (?=20)/, "")).toBe(chain));
});
const same = (a: string, b: string) => { const [x, y] = [one(a), one(b)]; expect(typeof x === "string" ? x : x.identity).toBe(typeof y === "string" ? `read: ${y}` : y.identity); };
describe("a steroid's name, each way it is written", () => {
  it.each([
    ["17\u03b2-hydroxyandrost-4-en-3-one", "(17beta)-17-hydroxyandrost-4-en-3-one"],
    ["5a-androstan-3b-ol", "5-alpha-androstan-3-beta-ol"],
    ["19-norandrostane", "estrane"], ["21-nor-5beta-pregnane", "17beta-methyl-5beta-androstane"], ["24-nor-5beta-cholane", "(20R)-24-nor-5beta-cholane"],
    ["ergosta-5,24(28)-dien-3beta-ol", "ergosta-5,24(24^1)-dien-3beta-ol"],
  ])("%s = %s", same);
  it("says nothing of 5 where the name does not", () => { const r = one("androstane"); expect(typeof r === "string" ? r : r.input.atoms[4].tetra).toBeUndefined(); });
  it.each(["17alpha-ethynyl-17alpha-hydroxyandrost-4-en-3-one", "5alpha-androst-4-ene", "20beta-hydroxy-5beta-pregnane", "2,10-secocholestane"])("is not read: %s", (n) => expect(typeof one(n)).toBe("string"));
  it.each(["5beta-cardanolide", "3beta,14-dihydroxy-5beta-card-20(22)-enolide", "bufa-20,22-dienolide", "(25R)-5alpha-spirostan-3beta-ol", "5alpha-furostan", "gonane", "D-homo-5alpha-androstane", "A-nor-5alpha-androstane"])("is read: %s", (n) => expect(typeof one(n)).toBe("object"));
});
