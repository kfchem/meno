import { describe, expect, it, vi } from "vitest";
import { anyUnsavedTab, tellLeavingAtOnce, tellUnsavedWork } from "./unsavedWork";

describe("unsaved work told to the app", () => {
  it("is unsaved when any tab has unsaved work", () => {
    expect(anyUnsavedTab([])).toBe(false);
    expect(anyUnsavedTab([{ dirty: false, office: false }, { dirty: undefined, office: false }])).toBe(false);
    expect(anyUnsavedTab([{ dirty: false, office: false }, { dirty: true, office: false }])).toBe(true);
  });

  it("does not count a tab held for an Office document", () => {
    expect(anyUnsavedTab([{ dirty: true, office: true }])).toBe(false);
  });

  it("sends the answer under the command's name", () => {
    const send = vi.fn().mockResolvedValue(undefined);
    tellUnsavedWork(true, send as never);
    expect(send).toHaveBeenCalledWith("unsaved_state", { unsaved: true });
  });

  it("says the chemist leaves at once, and goes on where the app does not take it", async () => {
    const send = vi.fn().mockResolvedValue(undefined);
    await tellLeavingAtOnce(send as never);
    expect(send).toHaveBeenCalledWith("leave_at_once");
    await expect(tellLeavingAtOnce(vi.fn().mockRejectedValue(new Error("no such command")) as never)).resolves.toBeUndefined();
  });
});
