import { expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity);
};
const only = (line: string) => [identity(smilesInput(line)).text];

it("the hydride of aluminium is alumane, and with a metal's ion before it the ion AlH4- (P-68.1, P-72.3)", () => {
  expect(read("aluminium trihydride")).toEqual(only("[AlH3]"));
  expect(read("aluminum trihydride")).toEqual(read("alumane"));
  for (const metal of ["potassium:K", "caesium:Cs"]) {
    const [word, el] = metal.split(":");
    expect(read(`${word} aluminium tetrahydride`), word).toEqual(only(`[${el}+].[AlH4-]`));
    expect(read(`${word} aluminum tetrahydride`), word).toEqual(read(`${word} aluminium hydride`));
  }
});

it("the hydrides of the alkali metals and of calcium to barium are of ions, with or without the number", () => {
  expect(read("rubidium hydride")).toEqual(only("[Rb+].[H-]"));
  expect(read("strontium hydride")).toEqual(only("[Sr+2].[H-].[H-]"));
  expect(read("barium dihydride")).toEqual(only("[Ba+2].[H-].[H-]"));
});

it("where the hydrogen is bonded or it is not settled the name is refused, also beside a metal whose hydride is of ions", () => {
  for (const name of ["zinc hydride", "zinc dihydride", "cadmium hydride", "magnesium hydride", "silver hydride", "copper(I) hydride", "iron(II) hydride", "aluminium(3+) hydride", "aluminium tetrahydride", "potassium zinc trihydride", "trisodium aluminium hexahydride"])
    expect(read(name), name).toMatch(/not known to be the ion H-/);
});

it("an organic cation keeps the ion H- beside it", () => {
  expect(read("tetramethylazanium hydride")).toEqual(only("C[N+](C)(C)C.[H-]"));
});
