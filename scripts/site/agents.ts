/**
 * The manual's page for agents (site/manual/pages/<language>/agents.md): what a session of a program outside Meno may do. Two of
 * its sections are made here from Meno's own code, never typed: *The tools* from `outsideTools()` - what the session is told first,
 * then each tool with its words and its form, as the program is given them (`tools.json`) - and *When it is not joined* from the
 * answers Meno's backend gives in place of one (src-tauri/src/entrance.rs). In each of the two, the heading and the first paragraph
 * are the page's own words, in its language; everything after them, to the next section, is made here, the same in every language.
 *
 * `npm run manual-agents` writes them (agents.stage.ts); agents.test.ts holds the pages to what this makes, so that a tool added,
 * taken away or changed without the pages made again fails.
 */
import { outsideTools, type OutsideTool } from "../../src/ui/features/Workspace/conversation/outside";
import type { Form } from "../../src/ui/features/Workspace/conversation/takes";

/** The page's name in the manual. */
export const PAGE = "agents";

/** The sections made here, by their ids. */
export const MADE = ["tools", "answers"] as const;
export type Made = (typeof MADE)[number];

/** The backend's answers given in place of one, by their names in entrance.rs, in the order the page says them. */
export const ANSWERS = ["NOT_JOINED", "NOT_THIS_CHAT", "NOT_GOOD", "PERSON_ENDED", "PAGE_CLOSED", "GONE"] as const;

/** The id of a tool's own section. */
export const toolId = (name: string) => `tool-${name}`;

/** A value as JSON, with a space after each `:` and `,`, on one line. */
export function json(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(json).join(", ")}]`;
  if (v && typeof v === "object") return `{${Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}: ${json(x)}`).join(", ")}}`;
  return JSON.stringify(v);
}

/** The end of a bracket group that opens at `i`, `{` or `[`, counting both kinds and passing over what is in double quotes; -1, none. */
function closing(text: string, i: number): number {
  let depth = 0;
  let quoted = false;
  for (let j = i; j < text.length; j++) {
    const c = text[j];
    if (quoted) {
      if (c === "\\") j++;
      else if (c === '"') quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === "{" || c === "[") depth++;
    else if (c === "}" || c === "]") {
      depth--;
      if (depth === 0) return j;
    }
  }
  return -1;
}

/**
 * Words a program is given, as the manual's Markdown shows them as they are: each bracket group - a form, `{"id": "molecule:3"}`, or
 * a mapped atom, `[CH3:12]` - with the whole SMILES it stands in where one is quoted, and each word that holds an angle bracket,
 * `pdf:<SHA-256>/<page>`, in code; the rest as it is. Refused
 * where what is left would read as the manual's Markdown and not as the words: a `*`, a backtick, a link, a tag; `where` says whose.
 */
export function asWords(text: string, where: string): string {
  if (text.includes("`")) throw new Error(`${where}: a backtick, which the manual cannot show in code`);
  let out = "";
  let prose = "";
  const flush = () => {
    // (a word holding < or >, in code, its brackets and the stop after it left outside)
    out += prose.replace(/\S*[<>]\S*/g, (word) => {
      const m = /^(\(?)(.*?)([).,;:]*)$/.exec(word)!;
      return `${m[1]}\`${m[2]}\`${m[3]}`;
    });
    prose = "";
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    const end = c === "{" || c === "[" ? closing(text, i) : -1;
    if (end < 0) {
      prose += c;
      continue;
    }
    // (a SMILES in quotes that begins before its first bracket: all of it)
    const before = c === "[" ? /"([^\s"]+)$/.exec(prose)?.[1] : undefined;
    const last = before ? text.indexOf('"', end) : -1;
    if (before && last > 0) prose = prose.slice(0, -before.length);
    flush();
    const code = before && last > 0 ? before + text.slice(i, last) : text.slice(i, end + 1);
    out += `\`${code}\``;
    i = last > 0 ? last - 1 : end;
  }
  flush();
  const left = out.split("`").filter((_, k) => k % 2 === 0).join(" ");
  if (/\*|\]\(|<[a-z/!]/i.test(left)) throw new Error(`${where}: words the manual's Markdown would read as its own: ${JSON.stringify(left)}`);
  if (/^(\s|#|- |\d+\. |> |<|\||\* |\+ |---|___|!\[)/.test(out)) throw new Error(`${where}: words that begin as the manual's Markdown begins a block`);
  return out;
}

/**
 * Words as `asWords` gives them, in the lines of one paragraph: a line for each sentence, and for each part of one that ends with a
 * semicolon. The manual shows them as before, a space between two lines; but two changes that each say something new of a tool in a
 * sentence of its own then touch two lines, and Git lays them together, where one long line has them clash. Nothing in code is parted,
 * nor is a line begun as the manual's Markdown begins a block.
 */
export function inLines(words: string): string {
  return words
    .split("`")
    .map((part, k) => (k % 2 ? part : part.replace(/([.;]) (?=\S)(?!#|- |\d+\. |>|<|\||\+ |---|___|!\[)/g, "$1\n")))
    .join("`");
}

/** A tool's form, a line for each property - its JSON Schema, then its words - and last what it requires. */
function formLines(t: OutsideTool): string[] {
  const f = t.inputSchema;
  if (f.type !== "object" || !f.properties) throw new Error(`${t.name}: a tool takes one object, with its properties named`);
  const lines = Object.entries(f.properties).map(([name, p]) => {
    const { description, ...form } = p as Form;
    return `- \`${JSON.stringify(name)}: ${json(form)}\`${description ? ` - ${asWords(description, `${t.name}.${name}`)}` : ""}`;
  });
  lines.push(`- \`"required": ${json(f.required ?? [])}${f.additionalProperties === false ? ', "additionalProperties": false' : ""}\``);
  return lines;
}

/** *The tools*, after the section's own words: what a session is told first, as a note; then each tool, its words and its form. */
export function toolsMade(made: { greeting: string; tools: OutsideTool[] } = outsideTools()): string {
  const parts = [`> ${asWords(made.greeting, "the greeting")}`];
  for (const t of made.tools) {
    if (!/^[a-z0-9-]+$/.test(t.name)) throw new Error(`${t.name}: a tool's name in a-z, 0-9 and -, as a section's id takes it`);
    parts.push(`### \`${t.name}\` {#${toolId(t.name)}}`, inLines(asWords(t.description, t.name)), formLines(t).join("\n"));
  }
  return parts.join("\n\n");
}

/** The text of each of the backend's answers given in place of one, read from entrance.rs as written there: `pub const NAME: &str = "...";`. */
export function answersOf(rust: string, names: readonly string[] = ANSWERS): string[] {
  return names.map((name) => {
    const m = new RegExp(`^pub const ${name}: &str = "((?:[^"\\\\]|\\\\.)*)";$`, "m").exec(rust);
    if (!m) throw new Error(`entrance.rs: no pub const ${name}: &str = "..."; on a line of its own`);
    return m[1].replace(/\\(.)/g, (_, c: string) => {
      if (c !== '"' && c !== "\\") throw new Error(`entrance.rs: ${name} holds \\${c}, which this does not read`);
      return c;
    });
  });
}

/** *When it is not joined*, after the section's own words: each answer, as the session is given it. */
export function answersMade(answers: readonly string[]): string {
  return answers.map((a, i) => `- ${asWords(a, ANSWERS[i] ?? `answer ${i + 1}`)}`).join("\n");
}

/** Where a made section's made part lies in a page's lines: after its heading and its first paragraph, to the next section or the end. */
function madePart(lines: string[], id: Made, where: string): { from: number; to: number } {
  const heading = lines.findIndex((l) => new RegExp(`^## .+ \\{#${id}\\}$`).test(l));
  if (heading < 0) throw new Error(`${where}: no section {#${id}}`);
  let i = heading + 1;
  while (i < lines.length && lines[i].trim() === "") i++;
  if (i >= lines.length || /^(#|- |> )/.test(lines[i])) throw new Error(`${where}: section {#${id}} begins with a paragraph of its own words`);
  while (i < lines.length && lines[i].trim() !== "") i++;
  let to = i;
  while (to < lines.length && !lines[to].startsWith("## ")) to++;
  return { from: i, to };
}

/** A page with its made sections made again: each one's made part put in place of what was there. */
export function madeAgain(page: string, made: Record<Made, string>, where = PAGE): string {
  let lines = page.split("\n");
  for (const id of MADE) {
    const { from, to } = madePart(lines, id, where);
    const tail = to < lines.length ? [""] : [];
    lines = [...lines.slice(0, from), "", ...made[id].split("\n"), ...tail, ...lines.slice(to)];
  }
  const text = lines.join("\n");
  return text.endsWith("\n") ? text : `${text}\n`;
}

/** A tool as the page gives it, read back from its Markdown: its name, its properties in order, and what it requires. */
export type ToolRead = { name: string; properties: string[]; required: string[] };

/** The tools a page gives, read back from its section *The tools*, in order. */
export function toolsRead(page: string, where = PAGE): ToolRead[] {
  const lines = page.split("\n");
  const { from, to } = madePart(lines, "tools", where);
  const out: ToolRead[] = [];
  const last = (line: string) => {
    if (!out.length) throw new Error(`${where}: a form's line before any tool: ${line}`);
    return out[out.length - 1];
  };
  for (const line of lines.slice(from, to)) {
    let m;
    if ((m = /^### `([a-z0-9-]+)` \{#tool-([a-z0-9-]+)\}$/.exec(line))) {
      if (m[1] !== m[2]) throw new Error(`${where}: the section of ${m[1]} has the id of ${m[2]}`);
      out.push({ name: m[1], properties: [], required: [] });
    } else if ((m = /^- `"required": (\[[^\]]*\])/.exec(line))) {
      last(line).required = JSON.parse(m[1]) as string[];
    } else if ((m = /^- `"([^"]+)": \{/.exec(line))) {
      last(line).properties.push(m[1]);
    }
  }
  return out;
}
