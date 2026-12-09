import { afterEach, describe, expect, it, vi } from "vitest";

// What the page asked of Meno, in order; and what it refuses
const asked: string[] = [];
const refused = new Set<string>();
vi.mock("@tauri-apps/api/core", () => ({
  isTauri: () => true,
  invoke: async (command: string) => {
    asked.push(command);
    if (refused.has(command)) throw new Error("refused");
    return command === "update_state" ? { current: "0.1.0", phase: "ready", version: "0.1.1", notes: null, checked: null, error: null, held: 1 } : undefined;
  },
}));
vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({
    close: async () => void asked.push("close"),
    destroy: async () => void asked.push("destroy"),
  }),
}));

const { afterClosing, restartIntoUpdate, useUpdate, windowLeft } = await import("./update");

describe("what follows a closing of the window", () => {
  it("keeps the window when the question is cancelled or a save does not happen, asked to restart or not", () => {
    for (const restart of [true, false]) {
      expect(afterClosing("cancelled", restart)).toBe("stay");
      expect(afterClosing("unsaved", restart)).toBe("stay");
    }
  });

  it("restarts into the update when the window is left and a restart was asked for", () => {
    expect(afterClosing("none", true)).toBe("restart");
    expect(afterClosing("discarded", true)).toBe("restart");
    expect(afterClosing("saved", true)).toBe("restart");
  });

  it("only closes when the window is left and no restart was asked for", () => {
    expect(afterClosing("none", false)).toBe("close");
    expect(afterClosing("discarded", false)).toBe("close");
    expect(afterClosing("saved", false)).toBe("close");
  });
});

describe("restarting into the update through the window's closing", () => {
  afterEach(async () => {
    // (any restart asked for forgotten, and the record cleared)
    await windowLeft("cancelled");
    asked.length = 0;
    refused.clear();
    useUpdate.setState(null, true);
  });

  it("closes the window - so that unsaved work is asked about - and restarts only once the work is thrown away", async () => {
    await restartIntoUpdate();
    expect(asked).toEqual(["update_restart_check", "close"]);
    await windowLeft("discarded");
    expect(asked).toEqual(["update_restart_check", "close", "update_restart"]);
  });

  it("restarts once the work is saved, and at once when nothing was unsaved", async () => {
    await restartIntoUpdate();
    await windowLeft("saved");
    expect(asked.slice(2)).toEqual(["update_restart"]);
    asked.length = 0;
    await restartIntoUpdate();
    await windowLeft("none");
    expect(asked.slice(2)).toEqual(["update_restart"]);
  });

  it("does nothing when the question is cancelled, and a later closing only closes", async () => {
    await restartIntoUpdate();
    await windowLeft("cancelled");
    expect(asked).toEqual(["update_restart_check", "close"]);
    await windowLeft("none");
    expect(asked).toEqual(["update_restart_check", "close", "destroy"]);
  });

  it("forgets the restart when a save does not happen, the window kept", async () => {
    await restartIntoUpdate();
    await windowLeft("unsaved");
    expect(asked).toEqual(["update_restart_check", "close"]);
    await windowLeft("discarded");
    expect(asked.slice(2)).toEqual(["destroy"]);
  });

  it("neither closes nor restarts while jobs hold the update back, and says why", async () => {
    refused.add("update_restart_check");
    await restartIntoUpdate();
    expect(asked).toEqual(["update_restart_check", "update_state"]);
    expect(useUpdate.getState()?.held).toBe(1);
    await windowLeft("none");
    expect(asked.slice(2)).toEqual(["destroy"]);
  });

  it("closes the window still when Meno cannot be told to restart", async () => {
    refused.add("update_restart");
    await restartIntoUpdate();
    await windowLeft("discarded");
    expect(asked.slice(2)).toEqual(["update_restart", "destroy"]);
  });

  it("only closes a window left with no restart asked for", async () => {
    await windowLeft("discarded");
    expect(asked).toEqual(["destroy"]);
  });
});
