import { expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity);
};

// (worked out by hand: bonds b and c of the pyran meet at its C3, which is C2 of the chrysene. C1, C2, O3, C3a, S4, C5, C6, C6a with four ring bonds, C7, C8, C8a, C8b,
// C9, C10, C10a, C11 to C14, C14a, C14b, C15, C16, C16a, C16b: O and S at 3 and 4, P-25.3.1.3)
it.each([
  ["icosahydro-2H,3aH-chryseno[2,1-c]thieno[2,3-b]pyran-13-ol", "C1COC2SCCC23CCC4C5CCC6CCC(O)CC6C5CCC4C31"],
  ["icosahydro-2H,3aH-chryseno[2,1-c]thieno[2,3-b]pyran-5-one", "C1COC2SC(=O)CC23CCC4C5CCC6CCCCC6C5CCC4C31"],
])("%s: six rings with a carbon of three of them are numbered where the rules leave one numbering", (name, line) => {
  expect(read(name)).toEqual([identity(smilesInput(line)).text]);
});
