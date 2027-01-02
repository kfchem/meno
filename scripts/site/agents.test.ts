// The manual's page for agents against the code it is made from (agents.ts): its tools are `outsideTools()`'s, read back from the
// page as a reader sees them, and each language's page is what `npm run manual-agents` makes, byte for byte.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { outsideTools } from "../../src/ui/features/Workspace/conversation/outside";
import { ANSWERS, answersMade, answersOf, asWords, inLines, madeAgain, PAGE, toolsMade, toolsRead } from "./agents";

const ROOT = resolve(__dirname, "../..");
const read = (path: string) => readFileSync(resolve(ROOT, path), "utf8");
const LANGUAGES = (JSON.parse(read("site/manual/contents.json")) as { languages: string[] }).languages;
const pageOf = (language: string) => read(`site/manual/pages/${language}/${PAGE}.md`);
const RUST = read("src-tauri/src/entrance.rs");
const made = () => ({ tools: toolsMade(), answers: answersMade(answersOf(RUST)) });

/** The tools as the program is given them: each one's name, its properties in order, and what it requires. */
const given = () => outsideTools().tools.map((t) => ({ name: t.name, properties: Object.keys(t.inputSchema.properties ?? {}), required: [...(t.inputSchema.required ?? [])] }));

describe("the page for agents", () => {
  it("is in every language of the manual, after Settings", () => {
    expect(LANGUAGES).toEqual(["en", "ja"]);
    const { pages } = JSON.parse(read("site/manual/contents.json")) as { pages: string[] };
    expect(pages.slice(-2)).toEqual(["settings", PAGE]);
  });

  for (const language of LANGUAGES) {
    it(`gives, in ${language}, the tools a program is given: the same names in the same order, each with the same properties and the same ones required`, () => {
      expect(toolsRead(pageOf(language), language)).toEqual(given());
    });

    it(`is, in ${language}, made again from the tools and the backend's answers, byte for byte: a tool added, taken away or changed asks for \`npm run manual-agents\``, () => {
      const page = pageOf(language);
      expect(madeAgain(page, made(), language)).toBe(page);
    });
  }

  it("gives the ten tools as measured: join by its code, then nine that each require the key join gave", () => {
    expect(toolsRead(pageOf("en"))).toEqual([
      { name: "join", properties: ["code"], required: ["code"] },
      { name: "joined", properties: ["key"], required: ["key"] },
      { name: "leave", properties: ["key"], required: ["key"] },
      { name: "list", properties: ["key"], required: ["key"] },
      { name: "read", properties: ["id", "as", "key"], required: ["id", "key"] },
      { name: "search", properties: ["smiles", "smarts", "how", "key"], required: ["how", "key"] },
      { name: "look", properties: ["names", "id", "question", "choice", "key"], required: ["key"] },
      { name: "ask", properties: ["id", "question", "key"], required: ["id", "question", "key"] },
      { name: "put", properties: ["what", "smiles", "name", "text", "kind", "by", "from", "to", "port", "head", "orbital", "on", "at", "way", "size", "swapped", "over", "under", "of", "stereoisomers", "numbers", "key"], required: ["what", "key"] },
      {
        name: "change",
        properties: ["command", "id", "drawn", "narrow", "order", "label", "charge", "radical", "options", "colour", "highlight", "kind", "heads", "head", "bold", "line", "lengths", "dash", "text", "turn", "show", "measure", "value", "forming", "marked", "ids", "by", "places", "angle", "over", "to", "smiles", "from", "tie", "group", "answers", "key"],
        required: ["command", "key"],
      },
    ]);
  });

  it("gives what a session is told first, and each tool's words, as the program is given them", () => {
    const page = pageOf("en");
    // (a paragraph's lines are one, a space between them)
    const words = (s: string) => s.replace(/`/g, "").replace(/([.;])\n(?=\S)/g, "$1 ");
    expect(words(page)).toContain(`> ${outsideTools().greeting}`);
    for (const t of outsideTools().tools) expect(words(page)).toContain(`\n${t.description}\n`);
  });

  it("gives the backend's answers in place of one, as entrance.rs writes them, in their order", () => {
    const answers = answersOf(RUST);
    expect(answers).toHaveLength(ANSWERS.length);
    expect(answers[0]).toBe('This session is not joined to a conversation in Meno. Ask the person to press "Join a session" on one and give you its code, then call join.');
    for (const language of LANGUAGES) expect(pageOf(language)).toContain(`\n\n${answers.map((a) => `- ${a}`).join("\n")}\n`);
  });

  it("is told when a tool is added without the page made again, or a tool's key is dropped from the page's form", () => {
    const page = pageOf("en");
    const { greeting, tools } = outsideTools();
    const more = { greeting, tools: [...tools, { ...tools[3], name: "another" }] };
    const again = madeAgain(page, { tools: toolsMade(more), answers: answersMade(answersOf(RUST)) });
    expect(again).not.toBe(page);
    expect(toolsRead(again).map((t) => t.name)).toEqual([...tools.map((t) => t.name), "another"]);
    // (the key's line of `look` taken out)
    const lines = page.split("\n");
    const at = lines.indexOf("### `look` {#tool-look}");
    const key = lines.findIndex((l, i) => i > at && l.startsWith('- `"key": '));
    const dropped = [...lines.slice(0, key), ...lines.slice(key + 1)].join("\n");
    expect(toolsRead(dropped)).not.toEqual(given());
    expect(toolsRead(dropped).find((t) => t.name === "look")!.properties).toEqual(["names", "id", "question", "choice"]);
  });
});

describe("words a program is given, as the manual shows them", () => {
  it("puts forms, mapped atoms and words with angle brackets in code, and leaves the rest", () => {
    expect(asWords('By its name ({"id": "molecule:3"}); a group [*:9], H [H:15].', "t")).toBe('By its name (`{"id": "molecule:3"}`); a group `[*:9]`, H `[H:15]`.');
    expect(asWords("regions (pdf:<SHA-256>/<page>/<left>,<top>). Then", "t")).toBe("regions (`pdf:<SHA-256>/<page>/<left>,<top>`). Then");
    expect(asWords('{"smiles": "[CH3:1]C(C)=O", "how": "same" | "holds"}', "t")).toBe('`{"smiles": "[CH3:1]C(C)=O", "how": "same" | "holds"}`');
    expect(asWords('a racemate "C[C@H](O)CC |&1:1|", or "|o1:1|"', "t")).toBe('a racemate "`C[C@H](O)CC |&1:1|`", or "|o1:1|"');
    expect(asWords('"plain" | "wedge", #rrggbb', "t")).toBe('"plain" | "wedge", #rrggbb');
  });

  it("gives a tool's words a line for each sentence and each part that ends with a semicolon, none parted in code or begun as a block", () => {
    expect(inLines('One of: "drawn" - a bond; "order" - its order. Then `{"a": 1; 2. 3}` as it is. - no list; 2. nor this. #no heading')).toBe(
      'One of: "drawn" - a bond;\n"order" - its order.\nThen `{"a": 1; 2. 3}` as it is. - no list; 2.\nnor this. #no heading',
    );
    const lines = pageOf("en").split("\n");
    const change = lines.indexOf("### `change` {#tool-change}");
    expect(lines.slice(change + 2, lines.indexOf("", change + 2)).length).toBeGreaterThan(20);
  });

  it("refuses what the manual's Markdown would read as its own", () => {
    expect(() => asWords("a lone * sign", "t")).toThrow(/t: words the manual's Markdown would read/);
    expect(() => asWords("a `tick`", "t")).toThrow(/backtick/);
    expect(() => asWords("a [link](there)", "t")).not.toThrow();
    expect(() => asWords("see [it] (now) and (x)](y)", "t")).toThrow(/would read/);
    expect(() => asWords("- a list", "t")).toThrow(/begin/);
  });
});
