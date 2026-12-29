/**
 * The examples of the manual's page on Meno in one's own web page, taken out of its text, and the website's page of elements, opened as a
 * site gives them in a browser without a window (README.md), and each held to what the manual says of it (./examplesHeld.ts). Those with no
 * script of their own are opened under the content policy the manual gives, too. Ends with status 0 only where all of it held and no page's
 * console had an error.
 *
 *   npm run browser-examples            # the check
 *   npm run browser-examples -- <dir>   # and pictures for the manual, written there
 */
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { browserOptions, foundBrowser, NO_BROWSER, withBrowserPage, type Page } from "../figure/still/browser";
import { HERE } from "../site/embedPage.mjs";
import { parsePage } from "../site/manual.mjs";
import { builtModules } from "../web/built";
import { HELD } from "./examplesHeld";
import { picturesTaken } from "./examplesPictures";
import { errorsHeard, served, until } from "./served";

const ROOT = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const PAGE = "site/manual/pages/en/web-pages.md";
/** Those opened under the policy too. */
const UNDER_POLICY = ["least/1", "given/1", "given/2", "edit/1", "look/1", "molecules/1"];

type Example = { kind: string; text: string; section: string };

/** The page's examples by their names, a section and a place in it, and its policy. */
function examplesOf(source: string): { examples: Map<string, string>; policy: string } {
  const { examples } = parsePage(source, PAGE, undefined, { script: "/meno/meno-workspace.js" }) as { examples: Example[] };
  const named = new Map<string, string>();
  for (const { text, section, kind } of examples) {
    if (kind !== "html") continue;
    let k = 1;
    while (named.has(`${section}/${k}`)) k++;
    named.set(`${section}/${k}`, text);
  }
  const policies = examples.filter((e) => e.kind === "policy");
  if (policies.length !== 1) throw new Error(`${PAGE}: one policy, and it has ${policies.length}`);
  return { examples: named, policy: policies[0].text };
}

/** An example as a page of its own: as it is written, the script's line before it where it leaves it out. */
const whole = (text: string) => (text.startsWith("<!doctype") ? text : `<!doctype html>\n<meta charset="utf-8">\n<title>An example</title>\n<script type="module" src="/meno/meno-workspace.js"></script>\n${text}`);

async function main(): Promise<number> {
  const browser = foundBrowser();
  if (!browser) return console.error(NO_BROWSER), 1;
  const out = mkdtempSync(join(tmpdir(), "meno-examples-"));
  const errors: string[] = [];
  const servers: Server[] = [];
  try {
    const { examples, policy } = examplesOf(readFileSync(join(ROOT, PAGE), "utf8"));
    const [untold, gone] = [[...examples.keys()].filter((k) => !HELD[k]), Object.keys(HELD).filter((k) => !examples.has(k))];
    if (untold.length || gone.length) throw new Error(`examples nothing is held of: ${untold.join(", ") || "none"}; held of no example: ${gone.join(", ") || "none"}`);
    await builtModules(ROOT, join(out, "meno"));
    for (const folder of ["embed", "assets"]) cpSync(join(ROOT, "site", folder), join(out, folder), { recursive: true });
    cpSync(join(ROOT, "site/style.css"), join(out, "style.css"));
    const folder = join(out, "examples");
    mkdirSync(folder);
    cpSync(join(ROOT, "site/embed"), folder, { recursive: true });
    writeFileSync(join(out, "favicon.ico"), "");
    // (the picture its author would have made: any will do)
    cpSync(join(ROOT, "site/assets/icon-256.png"), join(folder, "adamantane.webp"));
    for (const [name, text] of examples) writeFileSync(join(folder, `${name.replace("/", "-")}.html`), whole(text));
    const open = await served(out);
    const strict = await served(out, [], { "content-security-policy": policy });
    // (and with no style let be that is written on an element, for those that have none)
    const stricter = await served(out, [], { "content-security-policy": policy.replace(" 'unsafe-inline'", "") });
    servers.push(open.server, strict.server, stricter.server);
    await withBrowserPage(browser, "about:blank", "true", async (page) => {
      await errorsHeard(page, errors);
      await page.send("Page.enable");
      await page.send("Emulation.setDeviceMetricsOverride", { width: 1000, height: 900, deviceScaleFactor: 1, mobile: false });
      await page.send("Emulation.setFocusEmulationEnabled", { enabled: true });
      const tried = async (url: string, name: string, where: string) => {
        const before = errors.length;
        try {
          await opened(page, `${url}examples/${name.replace("/", "-")}.html`);
          const id = await page.evaluate<string>(`(document.querySelector("meno-workspace").id ||= "it")`);
          const held = (what: string, is: boolean, said = "") => {
            console.log(`${is ? "held" : "NOT "} ${name}${where}: ${what}${said && `: ${said.slice(0, 120)}`}`);
            if (!is) errors.push(`${name}${where}: ${what}: ${said}`);
          };
          await HELD[name]({ page, id, held });
        } catch (e) {
          errors.push(`${name}${where}: ${e instanceof Error ? e.message : String(e)}`);
        }
        for (const said of errors.slice(before)) console.log(`NOT  ${name}${where}: ${said.slice(0, 400)}`);
      };
      for (const name of examples.keys()) await tried(open.url, name, "");
      for (const name of UNDER_POLICY) await tried((/ style="/.test(examples.get(name)!) ? strict : stricter).url, name, ", under the policy");
      await pageOfElements(page, open.url, errors);
      if (process.argv[2]) await picturesTaken(page, open.url, out, resolve(process.argv[2]));
    }, browserOptions());
  } catch (e) {
    errors.push(e instanceof Error ? e.message : String(e));
  } finally {
    for (const server of servers) server.closeAllConnections(), server.close();
    rmSync(out, { recursive: true, force: true });
  }
  if (errors.length) console.error([...new Set(errors)].slice(0, 20).join("\n"));
  console.log(`${errors.length ? "Not passed" : "Passed"}: the manual's examples of Meno in a web page`);
  return errors.length ? 1 : 0;
}

/** The page at `url` opened, its elements ready. */
async function opened(page: Page, url: string): Promise<void> {
  await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 1, y: 1 });
  await page.send("Page.navigate", { url });
  await until("the page's elements", () => page.evaluate<boolean>(`location.href === "${url}" && document.readyState === "complete" && !!document.querySelector("meno-workspace")?.ready`));
  await page.evaluate(`Promise.all([...document.querySelectorAll("meno-workspace")].map((e) => e.ready)).then(() => 1)`);
}

/** The website's page of elements: each shown, none with a mark, and the lines beside each those it is made by. */
async function pageOfElements(page: Page, url: string, errors: string[]): Promise<void> {
  await opened(page, `${url}embed/`);
  const them = `[...document.querySelectorAll("meno-workspace")]`;
  for (let k = 0; k < (await page.evaluate<number>(`${them}.length`)); k++) {
    await page.evaluate(`${them}[${k}].scrollIntoView({ block: "center" })`);
    await until(`element ${k + 1} of the page of elements`, () => page.evaluate<boolean>(`((e) => !e.empty && !!e.shadowRoot.querySelector(".page.shown, .frame > svg"))(${them}[${k}])`));
  }
  const said = await page.evaluate<string>(`${them}.map((e) => e.shadowRoot.querySelector(".mark:not([hidden])")?.textContent ?? "").join("")`);
  const script = await page.evaluate<string>(`document.querySelector("script[type=module]").getAttribute("src")`);
  const holds = !said && script === HERE;
  console.log(`${holds ? "held" : "NOT "} the page of elements: every one is shown, with no mark${said && `: ${said}`}`);
  if (!holds) errors.push(`the page of elements: ${said || script}`);
}

process.exit(await main());
