/** The corner shows a workspace's own notice while that workspace is in front (../notices `of`). */
import { renderToString } from "react-dom/server";
import { expect, it, vi } from "vitest";
import type { Notice } from "../notices";
import NetworkToasts from "./NetworkToasts";

// (drawn to a string, a store is read as it was made: here, with two notices in it)
vi.mock("../notices", async (own) => {
  const real = await own<typeof import("../notices")>();
  const notices: Notice[] = [
    { id: "p", title: "Not in the print", text: "A picture could not be read.", stays: true, of: "tab 1" },
    { id: "w", title: "Plugin not added", text: "It is damaged.", stays: true },
  ];
  return { ...real, useNotices: (pick: (s: object) => unknown) => pick({ notices, dismiss: () => undefined }) };
});

it("shows what a print was made without in the workspace it was printed from alone, and the window's own everywhere", () => {
  const shown = (front: string | null) => ["Not in the print", "Plugin not added"].filter((t) => renderToString(<NetworkToasts onOpen={() => {}} front={front} />).includes(t));
  expect(shown("tab 1")).toEqual(["Not in the print", "Plugin not added"]);
  expect(shown("tab 2")).toEqual(["Plugin not added"]);
  expect(shown(null)).toEqual(["Plugin not added"]);
});
