import { expect, it } from "vitest";
import { readName } from "./read";

const first = (name: string) => {
  const r = readName(name);
  if ("stopped" in r) throw new Error(`${name}: ${r.stopped.said}`);
  return r.readings[0].identity;
};
const said = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : "read";
};
const GLC = "alpha-D-glucopyranosyl";
const MAN = "alpha-D-mannopyranosyl";
const GAL = "beta-D-galactopyranose";

it("a bracket that closes before its bond is a branch to one reader and nothing to another, and is refused (2-Carb-37.3)", () => {
  for (const name of [
    `${GLC}-(1->2)-[${MAN}]-(1->6)-${GAL}`,
    `${GLC}-(1->2)-(${MAN})-(1->6)-${GAL}`,
    `${GLC}-(1->4)-[${GLC}-(1->2)-${MAN}]-(1->3)-${GAL}`,
    `methyl ${GLC}-(1->2)-[${MAN}]-(1->6)-beta-D-galactopyranoside`,
    `${GLC}-(1->2)-[${MAN}]-(1->6)-beta-D-galactopyranosyl-(1->4)-D-glucopyranose`,
  ]) expect(said(name), name).toMatch(/closes before its bond/);
});

it("with the bond in its brackets it is a branch, without brackets a sugar of the chain, and the two are different compounds", () => {
  const branch = first(`${GLC}-(1->2)-[${MAN}-(1->6)]-${GAL}`);
  const chain = first(`${GLC}-(1->2)-${MAN}-(1->6)-${GAL}`);
  expect(branch).toBe(first(`2-O-(${GLC})-6-O-(${MAN})-${GAL}`));
  expect(chain).toBe(first(`6-O-[2-O-(${GLC})-${MAN}]-${GAL}`));
  expect(branch).not.toBe(chain);
});

it("brackets around a whole row with nothing before it, and around an acid of two words, leave one meaning", () => {
  expect(first(`[${GLC}-(1->2)-${MAN}]-(1->6)-${GAL}`)).toBe(first(`${GLC}-(1->2)-${MAN}-(1->6)-${GAL}`));
  const acid = first(`${GLC}-(1->4)-(beta-D-glucopyranosyluronic acid)-(1->4)-${GAL}`);
  expect(acid).toBe(first(`${GLC}-(1->4)-beta-D-glucopyranuronosyl-(1->4)-${GAL}`));
  expect(said(`${GLC}-(1->4)-(methyl beta-D-glucopyranosyluronate)-(1->4)-${GAL}`)).toBe("read");
});

it("the prefixes before a bond are those of the sugar that is joined, in either order (P-102.7.2)", () => {
  const acid = "-(1->5)-3-deoxy-alpha-D-manno-oct-2-ulopyranosonic acid";
  for (const [one, other] of [
    ["2-deoxy-2-amino-beta-D-glucopyranosyl", "2-amino-2-deoxy-beta-D-glucopyranosyl"],
    ["2-deoxy-2-(propanoylamino)-beta-D-glucopyranosyl", "2-(propanoylamino)-2-deoxy-beta-D-glucopyranosyl"],
    ["2-deoxy-2-fluoro-alpha-D-mannopyranosyl", "2-fluoro-2-deoxy-alpha-D-mannopyranosyl"],
  ]) expect(first(one + acid), one).toBe(first(other + acid));
  expect(first("1-deoxy-1-fluoro-beta-D-fructofuranosyl-(2->6)-beta-D-glucopyranose")).toBe(first("6-O-(1-deoxy-1-fluoro-beta-D-fructofuranosyl)-beta-D-glucopyranose"));
});

it("a group in place of the anomeric OH of the last sugar is still its own", () => {
  const made = first(`${GLC}-(1->4)-1-(adenin-9-yl)-1-deoxy-beta-D-ribopyranose`);
  expect(made).toBe(first(`${GLC}-(1->4)-1-deoxy-1-(adenin-9-yl)-beta-D-ribopyranose`));
  expect(made).toBe(first(`4-O-(${GLC})-1-(adenin-9-yl)-1-deoxy-beta-D-ribopyranose`));
});
