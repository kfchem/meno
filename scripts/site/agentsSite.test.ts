// The website's page for agents and its twin in plain text against what they are made from (agentsSite.ts): each file is what
// `npm run manual-agents` makes, byte for byte, and the page's tools, read back from it, are `outsideTools()`'s.
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { outsideTools } from "../../src/ui/features/Workspace/conversation/outside";
import { HTML_FILE, htmlMade, neverOf, TEXT_FILE, textMade, toolLines } from "./agentsSite";

const ROOT = resolve(__dirname, "../..");
const read = (path: string) => readFileSync(resolve(ROOT, path), "utf8");
const MANUAL = read("site/manual/pages/en/agents.md");
const names = () => outsideTools().tools.map((t) => t.name);
const links = (text: string, pattern: RegExp) => [...text.matchAll(pattern)].map((m) => m[1]);

/** The file in the repository that a link of either file leads to; none for the repository itself. */
function fileOf(link: string): string | null {
  const url = new URL(link, "https://kfchem.github.io/meno/agents/").href.replace(/#.*$/, "");
  if (url === "https://github.com/kfchem/meno") return null;
  const blob = "https://github.com/kfchem/meno/blob/main/";
  if (url.startsWith(blob)) return url.slice(blob.length);
  const site = "https://kfchem.github.io/meno/";
  if (!url.startsWith(site)) return null;
  const path = url.slice(site.length);
  const page = /^manual\/(en|ja)\/([a-z-]+)\/$/.exec(path);
  if (page) return `site/manual/pages/${page[1]}/${page[2]}.md`;
  if (path === "manual/") return "site/manual/contents.json";
  return `site/${path === "" || path.endsWith("/") ? `${path}index.html` : path}`;
}

describe("the website's page for agents", () => {
  it("is, with its twin in plain text, what `npm run manual-agents` makes, byte for byte", () => {
    expect(read(HTML_FILE)).toBe(htmlMade(MANUAL));
    expect(read(TEXT_FILE)).toBe(textMade());
  });

  it("names the tools a program is given, in their order: ten, as measured", () => {
    const shown = links(read(HTML_FILE), /<dt><code>([a-z-]+)<\/code><\/dt>/g);
    expect(shown).toEqual(names());
    expect(shown).toEqual(["join", "joined", "leave", "list", "read", "search", "look", "ask", "put", "change"]);
  });

  it("refuses a tool without its line, and a line without its tool", () => {
    expect(() => toolLines([...names(), "another"])).toThrow(/without its line \(another\)/);
    expect(() => toolLines(names().filter((n) => n !== "look"))).toThrow(/without its tool \(look\)/);
  });

  it("says what a session never does as the manual's page says it: six lines and a paragraph, as measured", () => {
    const never = neverOf(MANUAL);
    expect(never.items).toHaveLength(6);
    expect(read(HTML_FILE)).toContain("<li>It never runs a step: a step it adds runs only when the person runs it.</li>");
    expect(read(HTML_FILE)).toContain("It never keeps a change: each waits for the person's <i>Keep</i> or <i>Discard</i>.");
    const changed = MANUAL.replace("It never runs a step", "It never starts a step");
    expect(htmlMade(changed)).not.toBe(read(HTML_FILE));
    expect(() => neverOf(MANUAL.replace("{#never}", "{#no}"))).toThrow(/no section/);
  });

  it("links only to what is there, the twin giving the page's own address and the page the twin's", () => {
    const page = links(read(HTML_FILE), /(?:href)="([^"]+)"/g);
    const text = links(read(TEXT_FILE), /\]\(([^)]+)\)/g);
    expect(text).toContain("https://kfchem.github.io/meno/agents/");
    expect(page).toContain("../llms.txt");
    for (const link of [...page, ...text]) {
      const file = fileOf(link);
      if (file) expect(existsSync(resolve(ROOT, file)), `${link} -> ${file}`).toBe(true);
    }
    expect(read("site/index.html")).toContain('<a href="agents/">For agents</a>');
  });

  it("gives the scripts' commands as package.json has them", () => {
    const { scripts } = JSON.parse(read("package.json")) as { scripts: Record<string, string> };
    const run = links(read(TEXT_FILE), /`npm run ([a-z-]+) -- manifest\.json`/g);
    expect(run).toEqual(["draw-figures", "still", "build-document"]);
    for (const name of run) expect(scripts[name], name).toBeTruthy();
  });
});
