import { beforeEach, describe, expect, it, vi } from "vitest";
import { measured } from "../../testing/timeouts";

describe("the settings a drawing is made by", () => {
  beforeEach(() => vi.resetModules());

  it("are Meno's own where the settings' store is not there, the same as the store's own", async () => {
    const { drawnBy } = await import("./drawnBy");
    const own = drawnBy();
    const { DEFAULT_APP_SETTINGS } = await import("./appSettings");
    expect(own).toEqual({ style3d: DEFAULT_APP_SETTINGS.style3d, colours: DEFAULT_APP_SETTINGS.colours, drawingStyle: DEFAULT_APP_SETTINGS.drawingStyle });
  }, measured(900));

  it("are the store's, as they are when asked for", async () => {
    const { drawnBy } = await import("./drawnBy");
    const { useAppSettings } = await import("./appSettings");
    expect(drawnBy()).toBe(useAppSettings.getState());
    const colours = { use: "okabe-ito", sets: [] };
    useAppSettings.setState({ colours });
    expect(drawnBy().colours).toBe(colours);
  });
});
