/**
 * What the page still does once it is empty again (README.md): a few SMILES
 * typed in Quick Add, each drawing wiped after a while, and the processor
 * time of the page with all its workers read over twenty seconds once it has
 * settled.
 * Ends with an error where any takes more than `MOST` percent of a core.
 *
 *   npm run dev                               # the page, in a shell of its own
 *   npm run page-rest -- http://localhost:5173/
 */
import { foundBrowser, NO_BROWSER, withBrowserPage, type Page } from "../figure/still/browser";

const MOST = 2;
/** How long an emptied page is let come to rest - a notice goes, and the browser gives back the memory, in one piece of work of its own - and is then watched, in ms. */
const SETTLES = 25_000;
const WATCHED = 20_000;

/** Paclitaxel: 62 heavy atoms and eleven centres. */
const LARGE = "CC1=C2[C@@]([C@]([C@H]([C@@H]3[C@]4([C@H](OC4)C[C@@H]([C@]3(C(=O)[C@@H]2OC(=O)C)C)O)OC(=O)C)OC(=O)c5ccccc5)(C[C@@H]1OC(=O)[C@H](O)[C@@H](NC(=O)c6ccccc6)c7ccccc7)O)(C)C";
const FOURTEEN = "CC(=O)Oc1ccccc1C(=O)O.C[C@H](N)C(=O)O.OC[C@H]1O[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1O.CN1CCC[C@H]1c1cccnc1.Cn1cnc2c1c(=O)n(C)c(=O)n2C.C[C@@H](O)[C@H](N)C(=O)O.CC(C)Cc1ccc(cc1)[C@@H](C)C(=O)O.OC(=O)/C=C/c1ccccc1.C1CCCCC1.CC1(C)[C@@H]2CC[C@@]1(C)C(=O)C2.[Na+].[Cl-].c1ccc2[nH]ccc2c1.CCOC(=O)C";
const copies = (n: number) => Array(n).fill(LARGE).join(".");
/** What is typed, and how long the drawing stands before it is wiped, in s. */
const CASES: [name: string, smiles: string, stands: number][] = [
  ["14 different parts", FOURTEEN, 6],
  ["one large molecule", copies(1), 2],
  ["one large molecule", copies(1), 6],
  ["one large molecule", copies(1), 15],
  ["2 alike", copies(2), 6],
  ["4 alike", copies(4), 6],
  ["8 alike", copies(8), 2],
  ["8 alike", copies(8), 6],
  ["8 alike", copies(8), 15],
  ["16 alike", copies(16), 6],
];

const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

async function measured({ evaluate, send, browser }: Page): Promise<boolean> {
  /** The processor time of the page and its workers so far, in s. */
  const spent = async () => (await browser<{ processInfo: { type: string; cpuTime: number }[] }>("SystemInfo.getProcessInfo", {})).processInfo.reduce((s, p) => s + (p.type === "renderer" ? p.cpuTime : 0), 0);
  const share = async (ms: number) => {
    const [from, at] = [await spent(), Date.now()];
    await sleep(ms);
    return (100_000 * ((await spent()) - from)) / (Date.now() - at);
  };
  const key = async (name: string, code: string, vk: number, more: object = {}) => {
    for (const type of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key: name, code, windowsVirtualKeyCode: vk, ...(type === "keyDown" ? more : {}) });
    await sleep(100);
  };
  // (the page's own store, from the tree it is drawn from: how many atoms are on the page)
  const atoms = () =>
    evaluate<number>(`(() => {
      const root = document.getElementById("root");
      const todo = [root[Object.keys(root).find((k) => k.startsWith("__reactContainer"))]];
      while (todo.length) {
        const f = todo.pop();
        if (!f) continue;
        const v = f.memoizedProps?.value;
        if (typeof v?.getState === "function" && v.getState()?.model?.atoms) return v.getState().model.atoms.length;
        todo.push(f.sibling, f.child);
      }
      return -1;
    })()`);
  const come = async (is: (n: number) => boolean, what: string) => {
    for (const end = Date.now() + 100_000; !is(await atoms()); await sleep(100)) if (Date.now() > end) throw new Error(what);
  };

  await sleep(SETTLES);
  console.log(`the page untouched: ${(await share(WATCHED)).toFixed(1)} %`);
  let good = true;
  for (const [name, smiles, stands] of CASES) {
    await key(" ", "Space", 32, { text: " " });
    await key(" ", "Space", 32, { text: " " });
    await sleep(700);
    await send("Input.insertText", { text: smiles });
    await sleep(700);
    await key("Enter", "Enter", 13, { text: "\r" });
    await come((n) => n > 0, `${name}: not drawn`);
    const drawn = await atoms();
    await sleep(1000 * stands);
    // (all of it selected, by the key of either platform, and deleted)
    for (const modifiers of [4, 2]) await key("a", "KeyA", 65, { modifiers });
    await key("Backspace", "Backspace", 8);
    await come((n) => n === 0, `${name}: not wiped`);
    await sleep(SETTLES);
    const at = await share(WATCHED);
    good &&= at <= MOST;
    console.log(`${name} (${drawn} atoms), wiped after ${stands} s: ${at.toFixed(1)} %${at <= MOST ? "" : ` - more than ${MOST} %`}`);
  }
  return good;
}

const url = process.argv[2];
const browser = foundBrowser();
if (!url) throw new Error("Give the page's address, as `npm run dev` says it.");
if (!browser) throw new Error(NO_BROWSER);
if (!(await withBrowserPage(browser, url, `!!document.querySelector("canvas")`, measured))) process.exitCode = 1;
