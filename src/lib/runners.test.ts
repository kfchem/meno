import { describe, expect, it, vi } from "vitest";

const told: [string, unknown][] = [];
vi.mock("@tauri-apps/api/core", async (actual) => ({
  ...(await actual<typeof import("@tauri-apps/api/core")>()),
  invoke: async (command: string, args: { ids: string[] }) => {
    told.push([command, args]);
    return args.ids.includes("gone") ? { gone: "no job gone" } : {};
  },
}));

import { appsJobs } from "../test/appsJobs";
import { runnerOf, runners, THIS_COMPUTER } from "./runners";

appsJobs();

describe("the runners", () => {
  it("are this computer's alone for now, which has every job not named for another", () => {
    expect(runners().map((r) => r.id)).toEqual(["this-computer"]);
    expect(runnerOf()).toBe(THIS_COMPUTER);
    expect(runnerOf("4f1c2a9e-0b7d-4e55-9a3c-2f8e1d6b7a10")).toBe(THIS_COMPUTER);
    expect(runnerOf("this-computer")).toBe(THIS_COMPUTER);
    // (a job named for a runner there is not: this computer's, which says it has no such job)
    expect(runnerOf("cluster:1234")).toBe(THIS_COMPUTER);
  });

  it("stop the jobs of one press together, in one call - each told apart where one could not be", async () => {
    const stops = Promise.allSettled(["a", "gone", "b"].map((id) => THIS_COMPUTER.stop(id)));
    expect((await stops).map((s) => (s.status === "rejected" ? s.reason : "stopped"))).toEqual(["stopped", "no job gone", "stopped"]);
    await THIS_COMPUTER.stop("c");
    expect(told).toEqual([["jobs_stop", { ids: ["a", "gone", "b"] }], ["jobs_stop", { ids: ["c"] }]]);
  });
});
