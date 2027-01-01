/** Names written of sugars in rows and branches (2-Carb-37, 2-Carb-21, 2-Carb-22): each structure put together by hand from its rings, the name worked out by the rule before. */
import { expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity, type IdentityInput } from "../identity";
import { readName } from "./read";
import { writeClassName } from "./write";

const input = (smiles: string) => fromSmiles(smiles) as unknown as IdentityInput;
const written = (smiles: string) => {
  const w = writeClassName(input(smiles));
  return "name" in w ? w.name.replace(/\u03b1/g, "alpha").replace(/\u03b2/g, "beta").replace(/\u2192/g, "->") : `none: ${w.none}`;
};
/** A ring by what is on its oxygens, each written from C1; `x` the bond digit, different for each ring. */
type On = { o2?: string; o3?: string; o4?: string; o6?: string };
const glc = (anomer: "a" | "b" | "", x: number, { o2 = "", o3 = "", o4 = "", o6 = "" }: On = {}, two = `O${o2}`) =>
  `[C${anomer === "a" ? "@@" : anomer === "b" ? "@" : ""}H]${x}[C@H](${two})[C@@H](O${o3})[C@H](O${o4})[C@@H](CO${o6})O${x}`.replace(/^\[CH\]/, "C");
const free = (anomer: "a" | "b" | "", x: number, on?: On, two?: string) => `O${glc(anomer, x, on, two)}`;
const NAC = "NC(C)=O";
const GLC = (anomer: string) => `${anomer}-D-glucopyranosyl`;

it("the structures here are glucose, as the names made by the rule say", () => {
  const same = (smiles: string, name: string) => {
    const r = readName(name);
    expect("stopped" in r ? r.stopped.said : r.readings[0].identity).toBe(identity(input(smiles)).text);
  };
  same(free("a", 1), "(2S,3R,4S,5S,6R)-6-(hydroxymethyl)oxane-2,3,4,5-tetrol");
  same(free("b", 1), "(2R,3R,4S,5S,6R)-6-(hydroxymethyl)oxane-2,3,4,5-tetrol");
});

it("a branch is in square brackets, and of two rows of one length that on the lower place is the main one (2-Carb-37.3)", () => {
  expect(written(free("", 1, { o4: glc("a", 2), o6: glc("a", 3) }))).toBe(`${GLC("alpha")}-(1->4)-[${GLC("alpha")}-(1->6)]-D-glucopyranose`);
  expect(written(free("b", 1, { o3: glc("b", 2), o6: glc("a", 3) }))).toBe(`${GLC("beta")}-(1->3)-[${GLC("alpha")}-(1->6)]-beta-D-glucopyranose`);
});

it("the longest row is the main one, wherever it is joined, and the branches follow by their places", () => {
  expect(written(free("", 1, { o3: glc("b", 2), o6: glc("a", 3, { o4: glc("a", 4) }) }))).toBe(`${GLC("alpha")}-(1->4)-${GLC("alpha")}-(1->6)-[${GLC("beta")}-(1->3)]-D-glucopyranose`);
  expect(written(free("", 1, { o2: glc("b", 2), o3: glc("b", 3), o4: glc("a", 4, { o4: glc("a", 5) }), o6: glc("a", 6) }))).toBe(
    `${GLC("alpha")}-(1->4)-${GLC("alpha")}-(1->4)-[${GLC("beta")}-(1->2)]-[${GLC("beta")}-(1->3)]-[${GLC("alpha")}-(1->6)]-D-glucopyranose`);
});

it("a long branch on a higher place comes after a short one on a lower", () => {
  expect(written(free("", 1, { o3: glc("b", 2), o4: glc("a", 3, { o4: glc("a", 4, { o4: glc("a", 5) }) }), o6: glc("b", 6, { o4: glc("b", 7) }) }))).toBe(
    `${`${GLC("alpha")}-(1->4)-`.repeat(3)}[${GLC("beta")}-(1->3)]-[${GLC("beta")}-(1->4)-${GLC("beta")}-(1->6)]-D-glucopyranose`);
});

it("a branch has branches of its own", () => {
  expect(written(free("", 1, { o4: glc("a", 2, { o4: glc("a", 3) }), o6: glc("a", 4, { o3: glc("b", 5), o6: glc("a", 6) }) }))).toBe(
    `${GLC("alpha")}-(1->4)-${GLC("alpha")}-(1->4)-[${GLC("beta")}-(1->3)-[${GLC("alpha")}-(1->6)]-${GLC("alpha")}-(1->6)]-D-glucopyranose`);
});

it("N-acetylamino sugars, a glycoside and an alditol at the end of a branched row", () => {
  expect(written(free("", 1, { o4: glc("b", 2, {}, NAC), o6: glc("a", 3) }, NAC))).toBe(`2-acetamido-2-deoxy-beta-D-glucopyranosyl-(1->4)-[${GLC("alpha")}-(1->6)]-2-acetamido-2-deoxy-D-glucopyranose`);
  expect(written(`C${free("b", 1, { o4: glc("a", 2), o6: glc("a", 3) })}`)).toBe(`methyl ${GLC("alpha")}-(1->4)-[${GLC("alpha")}-(1->6)]-beta-D-glucopyranoside`);
  expect(written(`OC[C@H](O)[C@@H](O${glc("b", 2)})[C@H](O${glc("a", 3)})[C@H](O)CO`)).toBe(`${GLC("beta")}-(1->3)-[${GLC("alpha")}-(1->4)]-D-glucitol`);
});

it("a row of twelve sugars has its name", () => {
  let row = glc("a", 12);
  for (let x = 11; x > 1; x--) row = glc("a", x, { o4: row });
  expect(written(free("", 1, { o4: row }).replace(/([H\])O])(1[0-2])(?=[[)]|$)/g, "$1%$2"))).toBe(`${`${GLC("alpha")}-(1->4)-`.repeat(11)}D-glucopyranose`);
});

it("an acid in a row has the word of its acid after the group's, in brackets (2-Carb-22.2, 2-Carb-37.2)", () => {
  const acid = "[C@H]2[C@H](O)[C@@H](O)[C@H](O)[C@@H](C(=O)O)O2";
  expect(written(free("", 1, { o4: acid }))).toBe("(beta-D-glucopyranosyluronic acid)-(1->4)-D-glucopyranose");
  expect(written(free("", 1, { o4: acid, o6: glc("a", 3) }))).toBe(`(beta-D-glucopyranosyluronic acid)-(1->4)-[${GLC("alpha")}-(1->6)]-D-glucopyranose`);
});

// (C2: OR, COOH, C3 and O6, the alpha form 2R as free acid, ./sugarChains.test.ts has the centres 2R,4S,5R,6R,1'R,2'R)
const SIA = "(2R,4S,5R,6R)-5-acetamido-2,4-dihydroxy-6-[(1R,2R)-1,2,3-trihydroxypropyl]oxane-2-carboxylic acid";
const neu = (c2: string, x: number, tail = "", n = NAC) => `${c2.replace("x", String(x))}C[C@H](O)[C@@H](${n})[C@H]([C@H](O)[C@H](O)CO${tail})O${x}`;
const ALPHA = "[C@]x(C(=O)O)";

it("N-acetylneuraminic acid, alone and in a row (2-Carb-14.2)", () => {
  const r = readName(SIA);
  expect(identity(input(`O${neu(ALPHA, 1)}`)).text).toBe("stopped" in r ? "" : r.readings[0].identity);
  expect(written(`O${neu(ALPHA, 1)}`)).toBe("N-acetyl-alpha-neuraminic acid");
  expect(written(`O${neu("[C@@]x(C(=O)O)", 1)}`)).toBe("N-acetyl-beta-neuraminic acid");
  expect(written(free("", 1, { o4: glc("b", 2, { o3: neu(ALPHA, 3) }) }))).toBe(`N-acetyl-alpha-neuraminyl-(2->3)-${GLC("beta")}-(1->4)-D-glucopyranose`);
});

it("with anything else on it, and as a glycoside, the name made by the rule (2-Carb-21)", () => {
  const rule = (end: string, more = "") => `5-acetamido-${more}3,5-dideoxy-D-glycero-alpha-D-galacto-non-2-ulopyranos${end}`;
  expect(written(free("", 1, { o6: neu(ALPHA, 2, "C(C)=O") }))).toBe(`(${rule("ylonic acid", "9-O-acetyl-")})-(2->6)-D-glucopyranose`);
  expect(written(`CO${neu(ALPHA, 1)}`)).toBe(`methyl ${rule("idonic acid")}`);
  expect(written(`O${neu("[C@]x(C(=O)OC)", 1)}`)).toBe(`methyl ${rule("onate")}`);
});

it("two such acids one after the other are in the row, each in its brackets", () => {
  const kdo = (x: number, o4 = "") => `[C@]${x}(C(=O)O)C[C@@H](O${o4})[C@@H](O)[C@@H]([C@H](O)CO)O${x}`;
  expect(written(free("", 1, { o6: kdo(2) }))).toMatch(/^\(3-deoxy-(alpha|beta)-D-manno-oct-2-ulopyranosylonic acid\)-\(2->6\)-D-glucopyranose$/);
  expect(written(free("", 1, { o6: kdo(2, kdo(3)) }))).toBe("(3-deoxy-alpha-D-manno-oct-2-ulopyranosylonic acid)-(2->4)-(3-deoxy-alpha-D-manno-oct-2-ulopyranosylonic acid)-(2->6)-D-glucopyranose");
});

it("no name of sugars for a ring of them", () => {
  const ring = glc("a", 1, { o4: glc("a", 2, { o4: glc("a", 3, { o4: "7" }) }) }).replace("[C@@H]1", "[C@H]71");
  expect(written(ring)).toBe("none: Sugars that are joined into a ring have no name of a sugar here yet.");
});
