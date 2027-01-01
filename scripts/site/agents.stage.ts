// Writes the made sections of the manual's page for agents, in every language (agents.ts), and then the website's page for agents
// with its twin in plain text (agentsSite.ts): `npm run manual-agents`, from the repository's root. The manual's page's own words
// are left as they are.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { it } from "vitest";
import { answersMade, answersOf, madeAgain, PAGE, toolsMade } from "./agents";
import { HTML_FILE, htmlMade, TEXT_FILE, textMade } from "./agentsSite";

it("writes the made sections of the page for agents", () => {
  const root = process.cwd();
  const { languages } = JSON.parse(readFileSync(resolve(root, "site/manual/contents.json"), "utf8")) as { languages: string[] };
  const made = { tools: toolsMade(), answers: answersMade(answersOf(readFileSync(resolve(root, "src-tauri/src/entrance.rs"), "utf8"))) };
  for (const language of languages) {
    const path = resolve(root, `site/manual/pages/${language}/${PAGE}.md`);
    writeFileSync(path, madeAgain(readFileSync(path, "utf8"), made, `pages/${language}/${PAGE}.md`));
  }
  mkdirSync(dirname(resolve(root, HTML_FILE)), { recursive: true });
  writeFileSync(resolve(root, HTML_FILE), htmlMade(readFileSync(resolve(root, `site/manual/pages/en/${PAGE}.md`), "utf8")));
  writeFileSync(resolve(root, TEXT_FILE), textMade());
});
