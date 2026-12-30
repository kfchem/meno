// Settings, Chemistry: which plugins look names up - every one that does, each with what it says it takes and whether it is added,
// none chosen over another (./RoleChoices; lib/plugins/accepts). Made-up plugins, put in place for this test alone.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { MANIFESTS, type InstalledPlugin } from "../../../lib/plugins/known";
import { setInstalled } from "../../../lib/plugins/inPlace";
import { pluginsFilling } from "../../../lib/calc/catalog";
import { takersSaid } from "../../../lib/plugins/accepts";
import RoleChoices from "./RoleChoices";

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
