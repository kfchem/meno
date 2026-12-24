// How much has come for a purpose, counted from Meno's record of its connections.
import { beforeEach, describe, expect, it } from "vitest";
import { watchComing } from "./coming";
import { useNetwork, type NetConnection } from "./network";

const conn = (over: Partial<NetConnection>): NetConnection =>
  ({ id: 1, taskId: "t", purpose: "python-env:plugin-a", label: "Setting up A", host: "files.example.org", port: 443, started: 1, ended: null, sent: 0, received: 0, outcome: "open", reason: null, ...over }) as NetConnection;

describe("watchComing", () => {
  beforeEach(() => useNetwork.setState({ connections: [] }));

  it("adds up what each connection of the purpose has had since it began - not another's, not the tool's own, not one from before", () => {
    useNetwork.setState({ connections: [conn({ id: 1, received: 500 })] });
    const told: number[] = [];
    const end = watchComing("python-env:plugin-a", ["tool.example.org"], (n) => told.push(n));
    const now = (...cs: NetConnection[]) => useNetwork.setState({ connections: [conn({ id: 1, received: 900 }), ...cs] });
    now(conn({ id: 2, received: 100 }));
    now(conn({ id: 2, received: 100 }), conn({ id: 3, received: 7, purpose: "python-env:plugin-b" }), conn({ id: 4, received: 9, host: "tool.example.org" }));
    now(conn({ id: 2, received: 250 }), conn({ id: 5, received: 50 }));
    // (the record drops its oldest: what that one had still counted)
    useNetwork.setState({ connections: [conn({ id: 5, received: 80 })] });
    end();
    useNetwork.setState({ connections: [conn({ id: 6, received: 1000 })] });
    expect(told).toEqual([100, 300, 330]);
  });
});
