import { describe, expect, it } from "vitest";
import { askPress } from "./askPress";

const press = (key: string, more: Partial<KeyboardEvent> = {}) => ({ key, ctrlKey: false, metaKey: false, altKey: false, isComposing: false, ...more });

describe("a question's keys", () => {
  it("goes between its two answers on Tab, the highlight with the keys", () => {
    expect(askPress(press("Tab"), "main", false)).toBe("plain");
    expect(askPress(press("Tab"), "plain", false)).toBe("main");
    expect(askPress(press("Tab", { ctrlKey: true }), "main", false)).toBeNull();
  });

  it("leaves a field of the page its Tab and its Enter, and lets Escape through from anywhere", () => {
    expect(askPress(press("Tab"), "main", true)).toBeNull();
    expect(askPress(press("Enter"), "main", true)).toBeNull();
    expect(askPress(press("Enter", { isComposing: true }), "main", false)).toBeNull();
    expect(askPress(press("Enter"), "plain", false)).toBe("enter");
    expect(askPress(press("Escape"), "plain", true)).toBe("letGo");
  });
});
