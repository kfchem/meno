// Settings, Chemistry: which plugins look names up - every one that does, each with what it says it takes and whether it is added,
// none chosen over another (./RoleChoices; lib/plugins/accepts). Made-up plugins, put in place for this test alone.
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { renderToString } from "react-dom/server";
import { MANIFESTS, type InstalledPlugin } from "../../../lib/plugins/known";
import { setInstalled } from "../../../lib/plugins/inPlace";
import { pluginsFilling } from "../../../lib/calc/catalog";
import { useAppSettings } from "../../../lib/settings/appSettings";
import { takersSaid } from "../../../lib/plugins/accepts";
import RoleChoices from "./RoleChoices";
import type Select from "../../controls/Select";

// (the pull-downs as they are drawn, each one's choices kept: its list opens on a press, which no test here makes)
type Row = Parameters<typeof Select>[0];
const rows = vi.hoisted(() => ({ drawn: [] as unknown[] }));
vi.mock("../../controls/Select", async (actual) => {
  const real = (await actual<typeof import("../../controls/Select")>()).default;
  return { default: (row: Row) => (rows.drawn.push(row), real(row)) };
});

/** A plugin that looks names up at its own host, in place: what it takes as given. */
const finder = (id: string, name: string, accepts?: object): InstalledPlugin => ({
  id,
  version: "1.0.0",
  dir: `/data/plugins/${id}/1.0.0`,
  manifest: JSON.stringify({ id, name, version: "1.0.0", description: "Finds a structure by its name.", licence: "MIT", homepage: "https://example.org", environment: "uv", roles: [{ role: "names", hosts: [`${id}.example.org`], ...(accepts ? { accepts } : {}) }] }),
  grammars: {},
});

/** The rows under the names role, as Settings shows them: each plugin's name and what it takes. */
const rowsOf = (html: string) => [...html.matchAll(/<span class="shrink-0 text-xs text-gh-black">([^<]+)<\/span><span class="min-w-0 flex-1 text-right text-xs text-gh-gray">(.*?)<\/span>/g)].map((m) => `${m[1]}: ${m[2].replace(/<!-- -->/g, "")}`);

describe("the plugins that look names up, in Settings", () => {
  const before = MANIFESTS;
  const restore = () => setInstalled(before.map((m) => ({ id: m.id, version: m.version, dir: `/data/plugins/${m.id}/${m.version}`, manifest: JSON.stringify(m), grammars: {} })));
  beforeAll(() => {
    setInstalled([
      ...before.map((m) => ({ id: m.id, version: m.version, dir: `/data/plugins/${m.id}/${m.version}`, manifest: JSON.stringify(m), grammars: {} })),
      finder("english-names", "English Names", { characters: ["latin", "greek", "digits"] }),
      finder("japanese-names", "Japanese Names", { characters: ["kana", "kanji"], alongside: ["latin", "greek", "digits"] }),
      finder("any-names", "Any Names"),
    ]);
  });
  afterAll(restore);

  it("are each a row under the role, in Meno's order, with what it takes - and whether it is added - with nothing to choose", () => {
    const html = renderToString(<RoleChoices where="chemistry" />);
    expect(rowsOf(html)).toEqual([
      "Any Names: Any name",
      "English Names: Names in Latin letters, Greek letters and digits",
      "Japanese Names: Names with kana or kanji, and perhaps Latin letters, Greek letters or digits",
    ]);
    expect(html).toContain("A structure found by its name, in a database outside Meno");
    expect(html).not.toContain("Who does this: A structure found by its name");
    // (those taken away, or being taken away, said not to be added)
    const can = pluginsFilling("names");
    expect(takersSaid("names", can, (id) => id !== "any-names").map((t) => t.takes)).toEqual([
      "Any name",
      "Names in Latin letters, Greek letters and digits \u00b7 Not added",
      "Names with kana or kanji, and perhaps Latin letters, Greek letters or digits \u00b7 Not added",
    ]);
  });

  it("says nothing yet where no plugin looks names up", () => {
    restore();
    const html = renderToString(<RoleChoices where="chemistry" />);
    const at = html.indexOf("A structure found by its name, in a database outside Meno");
    expect(at).toBeGreaterThan(0);
    expect(html.slice(at, at + 200)).toContain("Nothing yet");
  });
});

describe("a role Meno does itself, in Settings", () => {
  const before = MANIFESTS;
  const inPlace = (more: InstalledPlugin[]) => setInstalled([...before.map((m) => ({ id: m.id, version: m.version, dir: `/data/plugins/${m.id}/${m.version}`, manifest: JSON.stringify({ ...m, roles: [] }), grammars: {} })), ...more]);
  /** A plugin that fills each of these, in place. */
  const draws = (id: string, name: string): InstalledPlugin => ({
    id,
    version: "1.0.0",
    dir: `/data/plugins/${id}/1.0.0`,
    manifest: JSON.stringify({ id, name, version: "1.0.0", description: "Draws structures.", licence: "MIT", homepage: "https://example.org", environment: "uv", roles: [{ role: "smiles" }, { role: "drawing" }, { role: "configurations" }] }),
    grammars: {},
  });
  /** The row of `name` in a part of Settings: its pull-down, or the words in its place. */
  const row = (where: "chemistry" | "molecules3d", name: string) => {
    rows.drawn.length = 0;
    const html = renderToString(<RoleChoices where={where} />);
    const select = (rows.drawn as Row[]).find((x) => x.label === `Who does this: ${name}`);
    return select ?? /<span[^>]*>([^<]*)</.exec(html.split(`>${name}</span>`)[1])![1];
  };
  const ROWS = [["chemistry", "Structures from SMILES", "smiles"], ["molecules3d", "Formulas drawn from molecules in 3D", "drawing"], ["molecules3d", "Which stereoisomer each molecule in 3D is", "configurations"]] as const;
  afterEach(() => useAppSettings.setState((s) => ({ ...s, plugins: { ...s.plugins, roles: {}, removed: [] } })));
  afterAll(() => setInstalled(before.map((m) => ({ id: m.id, version: m.version, dir: `/data/plugins/${m.id}/${m.version}`, manifest: JSON.stringify(m), grammars: {} }))));

  it.each(ROWS)("%s, %s: says Meno in plain words where no plugin fills it", (where, name) => {
    inPlace([]);
    expect(row(where, name)).toBe("Meno");
  });

  it.each(ROWS)("%s, %s: offers Meno first, taken where none was chosen, and each plugin after it; the choice is kept, and Meno's takes it away", (where, name, role) => {
    inPlace([draws("sketchkit", "Sketchkit"), draws("penwork", "Penwork")]);
    const now = () => row(where, name) as Row;
    expect(now().options).toEqual([{ value: "", label: "Meno" }, ...pluginsFilling(role).map((p) => ({ value: p.id, label: p.name }))]);
    expect(now().options).toHaveLength(3);
    expect(now().value).toBe("");
    now().onChange("penwork");
    expect([now().value, useAppSettings.getState().plugins.roles]).toEqual(["penwork", { [role]: "penwork" }]);
    // (taken away: Meno, the choice kept)
    useAppSettings.setState((s) => ({ ...s, plugins: { ...s.plugins, removed: ["penwork"] } }));
    expect([now().value, useAppSettings.getState().plugins.roles]).toEqual(["", { [role]: "penwork" }]);
    now().onChange("");
    expect([now().value, useAppSettings.getState().plugins.roles]).toEqual(["", {}]);
  });

  it("offers it beside the one plugin that fills it", () => {
    inPlace([draws("sketchkit", "Sketchkit")]);
    expect((row("chemistry", "Structures from SMILES") as Row).options.map((o) => o.label)).toEqual(["Meno", "Sketchkit"]);
  });
});
