import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { firstValues, sizedAsInWindow } from "./sheetInRoot";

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

describe("a site's own letters' size, which a rem follows, in the element", () => {
  it("has no say in the sheet: each size is the pixels it is in Meno's window, and every name is as it was", () => {
    const css = String.raw`/*! don't: 1rem */ @media (min-width:40rem){.max-w-\[18rem\]{max-width:18rem}.min-w-\[min\(9\.5rem\,100\%\)\]{min-width:min(9.5rem,100%)}} :root,:host{--text-xs:.75rem;--one-2rem:calc(1.5/1rem)} .a{margin:-0.3125rem 1rem;content:"2rem";background:url(a/3rem.png)}`;
    expect(sizedAsInWindow(css)).toBe(
      String.raw`/*! don't: 1rem */ @media (min-width:640px){.max-w-\[18rem\]{max-width:288px}.min-w-\[min\(9\.5rem\,100\%\)\]{min-width:min(152px,100%)}} :root,:host{--text-xs:12px;--one-2rem:calc(1.5/16px)} .a{margin:-5px 16px;content:"2rem";background:url(a/3rem.png)}`,
    );
  });

  it("nor in a size written outside the sheet, on the part itself: none is in rem", () => {
    const src = fileURLToPath(new URL("../..", import.meta.url));
    const found = readdirSync(src, { recursive: true, encoding: "utf8" })
      .filter((f) => /\.tsx?$/.test(f) && !/\.(test|fixture)\./.test(f) && !f.endsWith("sheetInRoot.ts"))
      .filter((f) =>
        // (what is said of the code taken out, and a class's own size, which the sheet gives)
        /[\d}]rem\b/.test(
          readFileSync(`${src}/${f}`, "utf8")
            .replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$|\s\/\/ .*$/gm, "")
            .replace(/\[[^\s\]]*\]/g, ""),
        ),
      );
    expect(found).toEqual([]);
  });
});
