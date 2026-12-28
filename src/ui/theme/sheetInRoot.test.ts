import { describe, expect, it } from "vitest";
import { firstValues } from "./sheetInRoot";

// (that a browser needs it, and that the parts then look as in the app's page: scripts/browser)
describe("the first values of a sheet's registered properties, in a root of its own", () => {
  it("are given on everything in the root and on what holds it, in the framework's first layer: one without a value is unset", () => {
    const rules = [
      { name: "--tw-border-style", initialValue: "solid", inherits: false },
      { cssText: ".border{}" },
      { name: "--tw-ring-color", initialValue: null, inherits: false },
    ];
    expect(firstValues(rules)).toBe("@layer properties{:host,*,::before,::after,::backdrop{--tw-border-style:solid;--tw-ring-color:initial}}");
  });

  it("are none where nothing is registered, nor for one that is handed down, nor for a keyframes' name", () => {
    expect(firstValues([])).toBe("");
    expect(firstValues([{ name: "--a", initialValue: "1px", inherits: true }, { name: "meno-fade-in" }])).toBe("");
  });
});
