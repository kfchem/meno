/**
 * The website's page for agents (site/agents/index.html, served as agents/) and its twin in plain text (site/llms.txt): the one
 * address a person sends an agent. Both are made here from one source, so that the two never differ, and are committed as made, as
 * the website is built without installing anything (docs/MANUAL.md, *The website's page for agents*).
 *
 * The words are written here, in English. Two things are not typed: the tools' names, in their order, from `outsideTools()`, each
 * with a short line of its own here - a tool without its line, or a line without its tool, is refused - and *What it never does*,
 * from the manual's page for agents. `npm run manual-agents` writes both files (agents.stage.ts); agentsSite.test.ts holds them to
 * what this makes.
 */
import { outsideTools } from "../../src/ui/features/Workspace/conversation/outside";

const SITE = "https://kfchem.github.io/meno/";
const REPO = "https://github.com/kfchem/meno";

/** Where each made file lies, from the repository's root. */
export const HTML_FILE = "site/agents/index.html";
export const TEXT_FILE = "site/llms.txt";

/** What Meno is, and what the page is for. */
const WHAT =
  "Meno is a free and open source desktop app for chemists, for Windows and Mac: draw a molecule, see it in 3D, look through its conformers and run calculations on it, with the paper you are reading beside it. It is pre-alpha.";
const PAGE_FOR = "What an agent - a program that works for a person - can do in Meno, and what it can make from files without the app.";

/** A tool in a line, in plain words: its exact words and form are on the manual's page. */
const TOOL_LINES: Record<string, string> = {
  join: "Join a conversation, with the code the person gives.",
  joined: "Say which conversation the session is joined to, and what it may do there.",
  leave: "End the join, when the person asks.",
  list: "List what lies in the conversation's reach, and what of it the person has selected.",
  read: "Read one thing in full: a structure's atoms, bonds and SMILES, a molecule in 3D, a text.",
  search: "Find the structures that are the compound a SMILES names, or hold it.",
  look: "See a picture of what lies in the conversation's frame.",
  ask: "Ask the person to pick an atom of a structure.",
  put: "Add something new: a structure from a SMILES, a reaction arrow, a text, a workflow step.",
  change: "Change what is there: set, delete, move, turn, rewrite, clean up, number or grow.",
};

/** The scripts that make something from a manifest, without the app: each one's folder, command and what it makes. */
const SCRIPTS = [
  { folder: "scripts/figure/draw", run: "npm run draw-figures -- manifest.json", makes: "Figures of structures, as SVG: rows and grids with their captions, reaction arrows, highlights and arrows between atoms." },
  { folder: "scripts/figure/still", run: "npm run still -- manifest.json", makes: "A still picture of a molecule in 3D, as PNG, from an XYZ file, with chosen distances measured." },
  { folder: "scripts/document", run: "npm run build-document -- manifest.json", makes: "A workspace (.meno) to open in Meno: texts, structures from MOL, SD and RXN files, molecules in 3D from XYZ files." },
] as const;

const MANUAL_AGENTS = "manual/en/agents/";
/** The manual's pages an agent is sent to, both files linking each: where, its name, and what the twin says of it. */
const MANUAL_PAGES: readonly { page: string; name: string; holds: string }[] = [
  { page: MANUAL_AGENTS, name: "The manual's page for agents", holds: "each tool in its exact words and form" },
];
const readme = (folder: string) => `${REPO}/blob/main/${folder}/README.md`;

/** The tools' names with their lines, in the order a program is given them. */
export function toolLines(names: readonly string[] = outsideTools().tools.map((t) => t.name), lines: Record<string, string> = TOOL_LINES): [string, string][] {
  const without = names.filter((n) => !(n in lines));
  const over = Object.keys(lines).filter((n) => !names.includes(n));
  if (without.length || over.length) throw new Error(`the website's page for agents: a tool without its line (${without.join(", ")}), or a line without its tool (${over.join(", ")})`);
  return names.map((n) => [n, lines[n]]);
}

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** A line of the manual's Markdown as HTML: *italic*, the manual's way of naming what the app says, and nothing else of Markdown. */
function words(text: string): string {
  if (/`|\]\(|\*\*/.test(text)) throw new Error(`the website's page for agents: words it does not read: ${text}`);
  return escape(text).replace(/\*([^*]+)\*/g, "<i>$1</i>");
}

/** *What a session never does*, from the manual's page for agents: its list, and the paragraph after it. */
export function neverOf(manualPage: string): { items: string[]; after: string } {
  const lines = manualPage.split("\n");
  const from = lines.findIndex((l) => /^## .+ \{#never\}$/.test(l));
  if (from < 0) throw new Error("the manual's page for agents: no section {#never}");
  const to = lines.findIndex((l, i) => i > from && l.startsWith("## "));
  const section = lines.slice(from + 1, to < 0 ? undefined : to).filter((l) => l.trim() !== "");
  const items = section.filter((l) => l.startsWith("- ")).map((l) => l.slice(2));
  const rest = section.filter((l) => !l.startsWith("- "));
  if (!items.length || rest.length !== 1) throw new Error("the manual's page for agents: section {#never} is a list and one paragraph after it");
  return { items, after: rest[0] };
}

/** The plain-text twin: what Meno is, and the few links. */
export function textMade(): string {
  return [
    "# Meno",
    "",
    `> ${WHAT}`,
    "",
    PAGE_FOR,
    "",
    `- [For agents](${SITE}agents/): what an agent can do in Meno, how it is joined, and what it never does`,
    ...MANUAL_PAGES.map((m) => `- [${m.name}](${SITE}${m.page}): ${m.holds}`),
    ...SCRIPTS.map((s) => `- [${s.folder}](${readme(s.folder)}): \`${s.run}\``),
    `- [The repository](${REPO})`,
    "",
  ].join("\n");
}

/** The page. */
export function htmlMade(manualPage: string): string {
  const never = neverOf(manualPage);
  const list = (items: string[]) => items.map((i) => `          <li>${i}</li>`).join("\n");
  return `<!doctype html>
<!-- Made by scripts/site/agentsSite.ts (npm run manual-agents): change the words there. -->
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>For agents - Meno</title>
<meta name="description" content="${escape(PAGE_FOR)}">
<meta name="color-scheme" content="light dark">
<meta name="theme-color" content="#f6fafc" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#0e1217" media="(prefers-color-scheme: dark)">
<link rel="icon" href="../assets/favicon.svg" type="image/svg+xml">
<link rel="canonical" href="${SITE}agents/">
<link rel="alternate" type="text/plain" href="../llms.txt">
<link rel="stylesheet" href="../style.css">
</head>
<body>
<div class="honeycomb" aria-hidden="true"></div>

<header class="top">
  <div class="wrap">
    <a class="brand" href="../" aria-label="Meno">
      <svg viewBox="0 0 2464 399" aria-hidden="true"><use href="../assets/wordmark.svg#mark"/></svg>
    </a>
    <nav aria-label="Site">
      <a href="../manual/">Manual</a>
      <a href="../#download">Download</a>
      <a href="${REPO}">GitHub</a>
    </nav>
  </div>
</header>

<main class="wrap doc">
  <span class="eyebrow">For agents</span>
  <h1>What an agent can do in Meno.</h1>
  <p class="lead">${escape(WHAT)}</p>
  <p>This page is for an agent, a program that works for a person, and for the person who works with one. In plain text: <a href="../llms.txt">llms.txt</a>.</p>

  <section aria-labelledby="in-h">
    <h2 id="in-h">In the app</h2>
    <p>An agent reads and changes what a person has shown it, and never more. It works in one conversation on the page: inside that conversation's frame, or over the whole page where the person turns that on, and only as far as the conversation's switches let it. What it changes is lit on the page and waits for the person to keep or discard it.</p>
  </section>

  <section aria-labelledby="join-h">
    <h2 id="join-h">How it is joined</h2>
    <p>The person joins it: one conversation's card to one session.</p>
    <ol>
      <li>Once, the person adds the plugin <i>Sessions outside Meno</i>, copies the command from Settings, <i>Conversations</i>, and gives it to the agent's program as a server of tools.</li>
      <li>On a conversation, the person presses <i>Join a session</i>, and Meno shows a code.</li>
      <li>The person gives the code to the session, which calls <code>join</code> with it and gets a key for its later calls.</li>
    </ol>
    <p>A join never comes back by itself. On Windows, a program outside Meno cannot connect yet.</p>
  </section>

  <section aria-labelledby="tools-h">
    <h2 id="tools-h">The tools</h2>
    <dl class="tools">
${toolLines().map(([n, l]) => `      <div><dt><code>${n}</code></dt><dd>${escape(l)}</dd></div>`).join("\n")}
    </dl>
    <p>Each tool's exact words and form are on <a href="../${MANUAL_AGENTS}#tools">the manual's page for agents</a>.</p>
  </section>

  <section aria-labelledby="never-h">
    <h2 id="never-h">What it never does</h2>
    <ul>
${never.items.map((i) => `      <li>${words(i)}</li>`).join("\n")}
    </ul>
    <p>${words(never.after)}</p>
  </section>

  <section aria-labelledby="files-h">
    <h2 id="files-h">Without the app</h2>
    <p>With a copy of <a href="${REPO}">the repository</a> and its dependencies installed, an agent can make figures and documents from files. Each script reads a manifest, a JSON file saying what to make; its README describes the manifest and what else it needs. These are development scripts, not part of the app, and a manifest's fields may change from one version of Meno to the next.</p>
    <dl class="scripts">
${SCRIPTS.map((s) => `      <div><dt><code>${escape(s.run)}</code></dt><dd>${escape(s.makes)} <a href="${readme(s.folder)}">README</a></dd></div>`).join("\n")}
    </dl>
  </section>

  <section aria-labelledby="links-h">
    <h2 id="links-h">Links</h2>
    <ul>
${list([
  ...MANUAL_PAGES.map((m) => `<a href="../${m.page}">${m.name}</a>`),
  ...SCRIPTS.map((s) => `<a href="${readme(s.folder)}">${s.folder}/README.md</a>`),
  `<a href="${REPO}">The repository</a>`,
])}
    </ul>
  </section>
</main>

<footer>
  <div class="wrap">
    <svg class="foot-mark" viewBox="0 0 2464 399" role="img" aria-label="Meno"><use href="../assets/wordmark.svg#mark"/></svg>
    <p>Meno is pre-alpha: its interface and the files it saves may change without notice. It is free and open source under the Apache License 2.0, at <a href="${REPO}">github.com/kfchem/meno</a>. The website's <a href="../#disclaimer-h">disclaimer</a> holds for this page too.</p>
  </div>
</footer>
</body>
</html>
`;
}
