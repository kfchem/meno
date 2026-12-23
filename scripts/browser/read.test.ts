import { describe, expect, it } from "vitest";
import { consoleError, molfileCounts } from "./read";

describe("what the browser page's check reads", () => {
  it("counts a molfile's atoms and its bonds by order", () => {
    const atom = "    0.0000    0.0000    0.0000 C   0  0";
    const mol = ["", "made by hand", "", "  3  2  0  0  0  0  0  0  0  0999 V2000", atom, atom, atom, "  1  2  2  0", "  2  3  1  0", "M  END"].join("\n");
    expect(molfileCounts(mol)).toEqual({ atoms: 3, orders: [1, 1] });
    expect(molfileCounts(mol.replace("  2  3  1  0", "  2  3  2  0"))).toEqual({ atoms: 3, orders: [0, 2] });
    expect(molfileCounts(null)).toEqual({ atoms: 0, orders: [] });
  });

  it("takes each kind of error the console says, and nothing else", () => {
    expect(consoleError("exception", { exceptionDetails: { text: "Uncaught", exception: { description: "TypeError: x" } } })).toBe("exception: TypeError: x");
    expect(consoleError("console", { type: "error", args: [{ value: "no" }, { description: "Error: y" }] })).toBe("console.error: no Error: y");
    expect(consoleError("console", { type: "assert", args: [] })).toBe("console.assert: ");
    expect(consoleError("console", { type: "warning", args: [{ value: "w" }] })).toBe("");
    expect(consoleError("log", { entry: { level: "error", text: "Failed to load resource", url: "http://127.0.0.1/a" } })).toBe("browser: Failed to load resource http://127.0.0.1/a");
    expect(consoleError("log", { entry: { level: "warning", text: "w" } })).toBe("");
  });
});
