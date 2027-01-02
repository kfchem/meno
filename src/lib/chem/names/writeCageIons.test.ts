/**
 * The names of ions whose nitrogen is in a cage (P-31.1.4.3.4, P-52.2.4.3, P-73.1, P-93.5.1, P-93.5.2): a bridged fused system whose bridged
 * name is not read back has von Baeyer's as its neutral compound has; hands that a cage gives its bridgeheads anyway are not said; and the
 * letter of a place between two mirror halves is that of the ion, not of its drawing without the charge.
 */
import { describe, expect, it } from "vitest";
import { identity } from "../identity";
import { smilesInput } from "../../layout/smilesInput";
import { readName } from "./read";
import { writeNames } from "./write";

const names = (smiles: string): string[] => { const w = writeNames(smilesInput(smiles) as never); return "names" in w ? w.names.map((n) => n.name) : []; };
const key = (smiles: string): string => identity(smilesInput(smiles) as never).text;
const readAs = (name: string): string[] => { const r = readName(name); return "readings" in r ? r.readings.map((x) => x.identity) : []; };

describe("ions of bridged fused systems", () => {
  const ion = "CCOC1=CC=C2[C@H]3Cc4ccc(O)c5c4[C@@]2(CC[NH+]3C)[C@H]1O5";
  // (the neutral compound is "...octadeca-7(18),8,10,14,16-pentaen-10-ol"; the charge is senior to the hydroxy group, P-41)
  it("have von Baeyer's name where the neutral compound has it, and so have their salts", () => {
    const said = names(`${ion}.[Br-]`);
    expect(said).toEqual(["(1S,5R,13R)-14-ethoxy-10-hydroxy-4-methyl-12-oxa-4-azapentacyclo[9.6.1.0^1,13.0^5,17.0^7,18]octadeca-7(18),8,10,14,16-pentaen-4-ium bromide"]);
    expect(readAs(said[0].replace(/ bromide$/, ""))).toEqual([key(ion)]);
  }, 60_000);
});

describe("hands that a cage gives its bridgeheads anyway", () => {
  const plain = "4-fluoro-1-(2-hydroxyethyl)-1-azabicyclo[2.2.2]octan-1-ium";
  it("are not said, on one of them or on both", () => {
    for (const s of ["FC12CC[N+](CCO)(CC1)CC2", "FC12CC[N@+](CCO)(CC1)CC2", "F[C@]12CC[N@+](CCO)(CC1)CC2", "F[C@@]12CC[N@@+](CCO)(CC1)CC2"]) expect(names(s)).toEqual([plain]);
    expect(names("F[C@]12CC[C@](Cl)(CC1)CC2")).toEqual(["1-chloro-4-fluorobicyclo[2.2.2]octane"]);
  }, 60_000);
  it("but one turned into the cage is no such compound, and has no name", () => {
    expect(names("F[C@]12CC[C@@](Cl)(CC1)CC2")).toEqual([]);
  }, 60_000);
  it("and a hand that another centre makes one of two is kept", () => {
    // (said as on carbon, where all are drawn: "(1S,2S,4R)-4-methylbicyclo[2.2.2]octan-2-ol")
    expect(names("C[N@@+]12CC[C@@H](CC1)[C@@H](O)C2")[0]).toBe("(1S,3R,4S)-3-hydroxy-1-methyl-1-azabicyclo[2.2.2]octan-1-ium");
    expect(names("C[N+]12CCC(CC1)[C@@H](O)C2")[0]).toBe("(3R)-3-hydroxy-1-methyl-1-azabicyclo[2.2.2]octan-1-ium");
    // (three unlike bridges: the N is a centre of its own - and its other hand is no such cage)
    expect(names("C[N@@+]12CCC[C@@H](C1)CC2")).toEqual(["(1S,5R)-1-methyl-1-azabicyclo[3.2.1]octan-1-ium"]);
    expect(names("C[N@+]12CCC[C@@H](C1)CC2")).toEqual([]);
  }, 60_000);
});

describe("a place between two mirror halves of an ion", () => {
  it("has its letter, r or s", () => {
    expect(names("O[C@H]1C[C@H]2CC[C@@H](C1)[N+]2(CC)CC")).toContain("(1R,3r,5S)-8,8-diethyl-3-hydroxy-8-azabicyclo[3.2.1]octan-8-ium");
    expect(names("O[C@@H]1C[C@H]2CC[C@@H](C1)[N+]2(CC)CC")).toContain("(1R,3s,5S)-8,8-diethyl-3-hydroxy-8-azabicyclo[3.2.1]octan-8-ium");
  }, 60_000);
});

describe("an ion whose nitrogen two rings share", () => {
  // (P-73.3.1, P-73.4; more of them in writeYlium.test.ts)
  it("has the name with its bonding number", () => {
    const w = writeNames(smilesInput("C1CCC[N+]11CCCC1") as never);
    expect(w).toMatchObject({ names: [{ name: "5\u03bb5-azaspiro[4.4]nonan-5-ylium", preferred: true }] });
  }, 60_000);
  it("but one in a cage, or with a group on it, is an \"ium\"", () => {
    for (const [s, name] of [["C[N+]12CCC(CC1)CC2", "1-methyl-1-azabicyclo[2.2.2]octan-1-ium"], ["C[N+]1(C)CCCC1", "1,1-dimethylpyrrolidin-1-ium"]]) expect(writeNames(smilesInput(s) as never)).toMatchObject({ names: [{ name, preferred: true }] });
  }, 60_000);
});
