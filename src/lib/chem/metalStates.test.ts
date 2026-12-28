import { describe, expect, it } from "vitest";
import { neutralCount, neutralState, nitrosylCation } from "./metalStates";

// Which bonds a neutral compound of a metal has: known compounds, and known ions of the same metals.
describe("a metal's bonds, those of a compound without a charge", () => {
  it("dimethylzinc's, titanium(IV) chloride's, cisplatin's, hexachloridotungsten's; not a tetrachloridozincate's, a hexacyanidoferrate's, a tetrachloridocuprate's", () => {
    const neutral = [neutralState("Zn", 2, 2, true), neutralState("Ti", 4, 4, false), neutralState("Pt", 2, 4, false), neutralState("W", 6, 6, false), neutralState("Al", 3, 4, false), neutralState("Fe", 3, 6, false)];
    const ions = [neutralState("Zn", 4, 4, false), neutralState("Fe", 6, 6, true), neutralState("Cu", 4, 4, false), neutralState("Al", 4, 4, false), neutralState("Sn", 6, 6, false), neutralState("Ag", 2, 2, false)];
    expect([neutral, ions]).toEqual([neutral.map(() => true), ions.map(() => false)]);
  });

  it("a state only so many donors go with: platinum(IV) six, platinum(II) four, gold(III) four, copper(I) four at most, rhodium(I) five", () => {
    expect([neutralState("Pt", 4, 4, false), neutralState("Pt", 4, 6, false), neutralState("Pt", 2, 6, false)]).toEqual([false, true, false]);
    expect([neutralState("Au", 1, 2, false), neutralState("Au", 1, 4, false), neutralState("Au", 3, 4, false), neutralState("Cu", 1, 4, false), neutralState("Cu", 1, 5, false)]).toEqual([true, false, true, true, false]);
    expect([neutralState("Rh", 1, 4, true), neutralState("Co", 1, 5, true), neutralState("Co", 1, 6, false)]).toEqual([true, true, false]);
  });

  it("two chlorides on an iron or a chromium are as well a cation's of state three; on a carbon-bound one, or on a nickel, they are not", () => {
    expect([neutralState("Fe", 2, 6, false), neutralState("Cr", 2, 6, false), neutralState("Fe", 2, 2, true), neutralState("Ni", 2, 4, false)]).toEqual([false, false, true, true]);
  });

  it("a manganese(I) or bismuth(V) with no carbon on it, and a copper(I) of a flat square, are an ion's", () => {
    expect([neutralState("Mn", 1, 6, false), neutralState("Mn", 1, 6, true), neutralState("Bi", 5, 5, false), neutralState("Bi", 5, 5, true)]).toEqual([false, true, false, true]);
    expect([neutralState("Cu", 1, 4, false, true), neutralState("Cu", 1, 4, false), neutralState("Cu", 2, 4, false, true), neutralState("Pt", 2, 4, false, true)]).toEqual([false, true, true, true]);
  });
});

// The electrons of known compounds, each metal's own and those its donors give: ferrocene's two rings ten, a carbonyl's or a phosphine's
// pair two, a chloride, a methyl or a hydride one.
describe("a carbon-bound metal's count of electrons, that of a compound without a charge", () => {
  it("eighteen: ferrocene's, hexacarbonylchromium's, methylpentacarbonylmanganese's; not hexacarbonyliron's twenty, a tricarbonyltrichloridorhenium's sixteen", () => {
    expect([neutralCount("Fe", 2, 10, 2, false), neutralCount("Cr", 0, 12, 6, true), neutralCount("Mn", 1, 11, 6, true)]).toEqual([true, true, true]);
    expect([neutralCount("Fe", 0, 12, 6, true), neutralCount("Re", 3, 9, 6, true), neutralCount("Rh", 1, 11, 4, false)]).toEqual([false, false, false]);
  });

  it("sixteen of group 9 with four donors, Vaska's complex, and of group 8 with five, a ruthenium's hydride, chloride and carbonyl with two phosphines; not of group 8 with four, a tetracarbonylferrate's", () => {
    expect([neutralCount("Ir", 1, 7, 4, true), neutralCount("Ru", 2, 8, 5, true), neutralCount("Fe", 0, 8, 4, true), neutralCount("Ir", 3, 7, 6, true)]).toEqual([true, true, false, false]);
  });

  it("sixteen of group 8 with five donors only where one of them at most is a carbonyl: three carbonyls and two cyanides on an iron are a dianion's", () => {
    expect([neutralCount("Ru", 2, 8, 5, true, 1), neutralCount("Ru", 4, 8, 5, false, 0), neutralCount("Fe", 2, 8, 5, true, 3), neutralCount("Ru", 2, 8, 5, true, 2)]).toEqual([true, true, false, false]);
  });

  it("with a nitrosyl and no carbon, more than eighteen are a cation's: four ammines, a chloride and a nitrosyl on a ruthenium; not three chlorides and two phosphines, nor an iron's two dithiocarbamates", () => {
    expect([nitrosylCation("Ru", 12), nitrosylCation("Ru", 10), nitrosylCation("Fe", 9), nitrosylCation("Ni", 12)]).toEqual([true, false, false, false]);
  });

  it("nothing is asked of a metal of another group, nor of one in a high state that no carbonyl or cyanide holds: hexamethyltungsten's twelve", () => {
    expect([neutralCount("Ni", 2, 10, 2, false), neutralCount("W", 6, 6, 6, false), neutralCount("Ru", 4, 8, 6, true)]).toEqual([true, true, false]);
  });
});
