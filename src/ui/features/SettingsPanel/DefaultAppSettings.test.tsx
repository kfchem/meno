import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { FormatOpens } from "./DefaultAppSettings";

describe("a format's row in Settings, Files", () => {
  it("says Meno waits for the system while it is asked, and what opens it otherwise", () => {
    expect(renderToString(<FormatOpens meno={false} opens="Opens with Some Viewer" waiting />)).toContain(">Waiting for the system<");
    expect(renderToString(<FormatOpens meno={false} opens="Opens with Some Viewer" waiting={false} />)).toContain(">Opens with Some Viewer<");
  });
});
