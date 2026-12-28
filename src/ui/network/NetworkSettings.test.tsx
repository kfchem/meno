import { renderToString } from "react-dom/server";
import { beforeEach, describe, expect, it } from "vitest";
import { askToConnect, revoke, useNetwork, type NetConnection } from "../../lib/net/network";
import { acceptAppSettings } from "../../lib/settings/appSettings";
import { Allowed, Row } from "./NetworkSettings";

const LOOKUP = "lookup:finder@names.example.org";
const settle = () => new Promise((go) => setTimeout(go, 0));
const shown = () => renderToString(<Allowed granted={useNetwork.getState().granted} />).replace(/<!-- -->/g, "").replace(/\s+/g, " ");

describe("Settings, Network: what was allowed", () => {
  beforeEach(() => useNetwork.setState({ available: true, offline: false, granted: [], connections: [], asking: null }));

  it("lists a plugin's look-up allowed, read back from the settings as they were saved, in words, to be withdrawn - whatever the state of its plugin", () => {
    // (as Meno starts: the settings read, what they allow taken - App `applyNetworkSettings`)
    const { granted } = acceptAppSettings({ network: { granted: ["app-update", LOOKUP] } }).network;
    useNetwork.setState({ granted });
    const html = shown();
    expect(html).toContain("Looking names up at names.example.org, for finder");
    expect(html).not.toContain(LOOKUP);
    expect(html.match(/Withdraw/g)).toHaveLength(2);
  });

  it("withdrawn, it is no longer listed - and the next look-up asks again", async () => {
    useNetwork.setState({ granted: [LOOKUP] });
    expect(await askToConnect({ purpose: LOOKUP, title: "Look names up?", detail: "", sources: [], hosts: ["names.example.org"] })).toBe(true);
    expect(useNetwork.getState().asking).toBeNull();
    await revoke(LOOKUP);
    expect(shown()).not.toContain("Looking names up");
    expect(shown()).toContain("Nothing yet.");
    const asked = askToConnect({ purpose: LOOKUP, title: "Look names up?", detail: "", sources: [], hosts: ["names.example.org"] });
    await settle();
    expect(useNetwork.getState().asking?.purpose).toBe(LOOKUP);
    useNetwork.getState().asking!.answer(false);
    expect(await asked).toBe(false);
  });
});

describe("Settings, Network: a connection made", () => {
  const conn = (c: Partial<NetConnection>): NetConnection => ({ id: 1, taskId: "t", purpose: "python-env:plugin-x", label: "Setting up", host: "pypi.org", port: 443, started: 1000, ended: 2500, sent: 5, received: 5, outcome: "done", ...c });
  const row = (c: Partial<NetConnection>) =>
    renderToString(<table><tbody><Row c={conn(c)} /></tbody></table>).replace(/<!-- -->/g, "").split("<td").slice(1).map((cell) => cell.replace(/^[^>]*>/, "").replace(/<[^>]*>/g, " ").trim().replace(/\s+/g, " "));

  it("says the proxy of this computer it went through under where it went, and nothing where it went straight there", () => {
    expect(row({ via: "proxy.example.org:8080" })[2]).toBe("pypi.org through proxy.example.org:8080");
    expect(row({ via: null })[2]).toBe("pypi.org");
    expect(row({ port: 8443 })[2]).toBe("pypi.org:8443");
  });

  it("says why, where the proxy did not let it", () => {
    const why = "this computer's proxy, proxy.example.org:8080, asks for a sign-in, which Meno cannot give";
    expect(row({ via: "proxy.example.org:8080", outcome: "failed", reason: why })[5]).toContain("which Meno cannot give");
  });
});
