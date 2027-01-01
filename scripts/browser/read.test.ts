import { describe, expect, it } from "vitest";
import { consoleError, differing, orderCounts, sameAs } from "./read";

describe("what the browser page's check reads", () => {
  it("counts bonds by order, none of an order as 0", () => {
    expect(orderCounts([{ order: 1 }, { order: 2 }, { order: 1 }])).toEqual([2, 1]);
    expect(orderCounts([{ order: 2 }])).toEqual([0, 1]);
    expect(orderCounts([])).toEqual([]);
  });

  it("takes each kind of error the console says, and nothing else", () => {
    expect(consoleError("exception", { exceptionDetails: { text: "Uncaught", exception: { description: "TypeError: x" } } })).toBe("exception: TypeError: x");
    expect(consoleError("console", { type: "error", args: [{ value: "no" }, { description: "Error: y" }] })).toBe("console.error: no Error: y");
    expect(consoleError("console", { type: "assert", args: [] })).toBe("console.assert: ");
    expect(consoleError("console", { type: "warning", args: [{ value: "w" }] })).toBe("");
    expect(consoleError("log", { entry: { level: "error", text: "Failed to load resource", url: "http://127.0.0.1/a" } })).toBe("browser: Failed to load resource http://127.0.0.1/a");
    expect(consoleError("log", { entry: { level: "warning", text: "w" } })).toBe("");
  });

  it("says each value that differs between two pages, with its element, and that the elements do", () => {
    const button = { of: "button b", values: { color: "red", width: "1px" } };
    expect(differing([button], [{ of: "button b", values: { color: "red", width: "1px" } }])).toEqual([]);
    expect(differing([button], [{ of: "button b", values: { color: "blue", width: "1px" } }])).toEqual(["button b: color is red, and blue"]);
    expect(differing([button], [{ of: "button b", values: { color: "red" } }])).toEqual(["button b: width is 1px, and undefined"]);
    expect(differing([button], [])).toEqual(["not the same elements: 1 and 0"]);
  });
});

it("tells a picture that is another's to the byte, or to an engine's last digit, from one that is not", () => {
  expect(sameAs('<line x1="1.25" />', '<line x1="1.25" />')).toEqual({ same: true, said: "to the byte" });
  expect(sameAs('<line x1="0.30000000000000004" />', '<line x1="0.3" />').same).toBe(true);
  expect(sameAs('<line x1="0.301" />', '<line x1="0.3" />').same).toBe(false);
  expect(sameAs('<rect x1="0.3" />', '<line x1="0.3" />').same).toBe(false);
  expect(sameAs(null, "<svg />").same).toBe(false);
});
