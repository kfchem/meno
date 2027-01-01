import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { allylChain, etaHeld } from "../chem/eta";
import { structureFromSmiles } from "../chem/fromSmiles";
import type { Drawn, Model } from "../store/types";
import { DRAWN_PARTS, pageMounted } from "./pageMounted.fixture";
import { measured } from "../../../../testing/timeouts";

// The canvas's drawing mounted whole over one structure after another, as each is put down selected, comes into view, is pointed at
// bond by bond, is let go of and leaves: no part of it throws - one that did took the whole canvas with it (ui/layouts/ErrorBoundary).

// (the label's typeface, as the page has it once read; and a batch of labels that sets nothing)
vi.mock("../../../fonts/typefaces", async (actual) => ({ ...(await actual<object>()), useLabelFontUrl: () => "typeface-a.woff", useRunFontUrls: () => ({}), useCutUrls: () => ({}) }));
vi.mock("./textBatch", async (actual) => {
  const THREE = await import("three");
  class TextBatch {
    readonly root = new THREE.Group();
    has() {
      return false;
    }
    holds() {
      return false;
    }
    set() {}
    keepOnly() {}
    shown() {
      return true;
    }
    members() {
      return [][Symbol.iterator]();
    }
    setting() {
      return false;
    }
    fadeKey() {}
    onSynced() {
      return () => undefined;
    }
    dispose() {}
  }
  return { ...(await actual<object>()), TextBatch };
});

type Page = Awaited<ReturnType<typeof pageMounted>>;
const open: Page[] = [];
afterEach(async () => {
  for (const p of open.splice(0)) await p.unmount();
  vi.unstubAllGlobals();
});

const style = styleOf(DEFAULT_STYLE_CHOICE);
const typed = async (smiles: string) => (await structureFromSmiles(smiles, style)) as Model;

/** `m` put down on `page` as a structure typed is, and what each part threw as it came, was worked with, and went. */
async function through(page: Page, m: Model): Promise<string[]> {
  const st = () => page.store.getState();
  await page.does(() => st().pasteModel({ ...m, arrows: [], pluses: [] } as unknown as Drawn));
  // (selected as it is put down; its first frames, while it is small)
  for (let i = 0; i < 3; i++) await page.frame();
  const threw = page.threw();
  // (and made anew over it, as Reload makes the canvas)
  await page.anew();
  for (const b of st().model.bonds.filter((b) => b.endpoints?.length || b.a < 3)) await page.does(() => st().setHoveredFromId(b.id));
  await page.frame();
  await page.does(() => st().clearSel());
  await page.frame();
  await page.does(() => st().selectAll());
  await page.does(() => st().deleteSelection());
  await page.frame();
  return [...threw, ...page.threw()];
}

/** `m` with its allyl's chain drawn straight, its end carbons either side of the middle one. */
function straightened(m: Model): Model {
  const chain = allylChain(m.bonds.find((b) => b.endpoints?.length === 3)!, m.bonds)!;
  const [from, mid] = chain.map((id) => m.atoms.find((a) => a.id === id)!);
  return etaHeld({ ...m, atoms: m.atoms.map((a) => (a.id === chain[2] ? { ...a, x: 2 * mid.x - from.x, y: 2 * mid.y - from.y } : a)) });
}

const STOPPED = ["c1ccccc1[CH]2[CH]3[CH2][Pd]23(Cl)P(C)(C)C", "c1ccccc1[CH]2[CH]3[CH2][Ni]23(Cl)P(C)(C)C"];

describe("the canvas's drawing", () => {
  it("mounts, every part of it, over an empty page", async () => {
    const page = await pageMounted();
    open.push(page);
    expect(page.threw()).toEqual([]);
  });

  it("goes on being drawn with a cinnamyl chloride of palladium or nickel and a phosphine put down on it", async () => {
    const page = await pageMounted();
    open.push(page);
    for (const smiles of STOPPED) expect(await through(page, await typed(smiles)), smiles).toEqual([]);
  }, measured(1_350));

  it("and with an allyl whose chain is drawn straight, or ends where it begins", async () => {
    const page = await pageMounted();
    open.push(page);
    const m = await typed("[CH2]1[CH]2[CH2][Pd]12Cl");
    const [end, mid] = allylChain(m.bonds.find((b) => b.endpoints?.length === 3)!, m.bonds)!.map((id) => m.atoms.find((a) => a.id === id)!);
    expect(await through(page, straightened(m))).toEqual([]);
    expect(await through(page, etaHeld({ ...m, atoms: m.atoms.map((a) => (a.id === end.id ? { ...a, x: mid.x, y: mid.y } : a)) }))).toEqual([]);
  });

  // (metal complexes above all: allyls, dienes, rings, dimers, chelates, each on several metals; and structures of every other kind of mark)
  const allyls = ["[CH2]2[CH]3[CH2][M]23Cl", "C[CH]2[CH]3[CH2][M]23(Cl)P(C)(C)C", "[CH2]2[C]3(C)[CH2][M]23Cl", "c1ccccc1[CH]2[CH]3[CH2][M]23(Cl)P(C)(C)C", "c1ccccc1[CH]2[CH]3[CH](c4ccccc4)[M]23(Cl)P(C)(C)C", "C[C]2(C)[CH]3[CH2][M]23(Cl)P(C)(C)C", "c1ccccc1[C]2(c4ccccc4)[CH]3[CH2][M]23(Cl)P(C)(C)C", "COC(=O)[CH]2[CH]3[CH2][M]23(Cl)P(C)(C)C", "c1ccccc1[CH]2[CH]3[CH2][M]23(Cl)P(c4ccccc4)(c5ccccc5)c6ccccc6", "[CH2]2[CH]3[CH2][M]234Cl[M]56(Cl4)[CH2][CH]5[CH2]6"];
  const others = ["[CH]12[CH]3[CH]4[CH]5[CH]1[M]2345Cl", "[CH]12[CH]3[CH]4[CH]5[CH]6[CH]1[M]23456Cl", "[CH2]1[CH]2[CH]3[CH2][M]123Cl", "[CH2]1[CH2][M]1(Cl)Cl", "Cl[M]1(Cl)P(C)(C)CCP1(C)C", "O=C=[M](Cl)(Cl)P(C)(C)C", "Cl[M]1Cl[M](Cl)Cl1", "C[M](C)(Cl)N1C=CN(C)C1"];
  const plain = ["CC(=O)Oc1ccccc1C(=O)O", "C[C@H](N)C(=O)O", "C/C=C/C=C\\C", "[NH3+]CC([O-])=O", "CC=C=CC", "C[S+]([O-])CC", "C1CC2CCC1C2", "OC[C@H]1O[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1O", "[O-][N+](=O)c1ccccc1", "[2H]C([2H])([2H])O", "C[N+](C)(C)C.[Cl-]", "[CH3]", "c1ccc2ccccc2c1", "CCCCCCCCCCCC", "FC(F)(F)S(=O)(=O)O"];
  const sweep = [...["Pd", "Ni", "Pt", "Rh"].flatMap((metal) => [...allyls, ...others].map((s) => s.split("[M]").join(`[${metal}]`))), ...["Fe", "Ru", "Co", "Cr", "Mo", "Ti", "Zr", "Ir"].flatMap((metal) => [...allyls.slice(0, 4), ...others.slice(0, 4)].map((s) => s.split("[M]").join(`[${metal}]`))), ...plain];

  it("goes on being drawn with each of some hundred and fifty structures put down on it, no allyl of them drawn straight", { timeout: measured(9300) }, async () => {
    const page = await pageMounted();
    open.push(page);
    const wrong: string[] = [];
    let read = 0;
    for (const smiles of sweep) {
      const m = await typed(smiles).catch(() => null);
      if (!m) continue;
      read++;
      for (const e of await through(page, m)) wrong.push(`${smiles} ${e}`);
      for (const b of m.bonds) {
        const chain = b.endpoints?.length === 3 ? allylChain(b, m.bonds) : null;
        if (!chain) continue;
        const [p, q, r] = chain.map((id) => m.atoms.find((a) => a.id === id)!);
        const turn = Math.abs(Math.atan2((p.x - q.x) * (r.y - q.y) - (p.y - q.y) * (r.x - q.x), (p.x - q.x) * (r.x - q.x) + (p.y - q.y) * (r.y - q.y)));
        if (turn > (150 * Math.PI) / 180) wrong.push(`${smiles} straight`);
      }
    }
    expect(wrong).toEqual([]);
    expect(read).toBeGreaterThan(145);
  });

  it("is mounted here as the canvas has it: each part drawn within the drawing's layout is one of these, or named as another's", () => {
    const code = readFileSync(new URL("../Workspace.tsx", import.meta.url), "utf8");
    const within = code.slice(code.indexOf("<DrawnLayoutProvider>"), code.indexOf("</DrawnLayoutProvider>"));
    // (one of a part that may be fetched stands by its door: `{conversations && <conversations.Ask />}`, named in parts/conversations.ts)
    const behind = (door: string, name: string) => new RegExp(`^\\s*${name}: (\\w+),$`, "m").exec(readFileSync(new URL(`../parts/${door}.ts`, import.meta.url), "utf8"))?.[1] ?? `${door}.${name}`;
    const parts = [...within.matchAll(/^\s*(?:<|\{(\w+) && <\1\.)([A-Z][A-Za-z0-9]*)/gm)].map((m) => (m[1] ? behind(m[1], m[2]) : m[2]));
    // (what a PDF, a text, a picture, a slide or a pen draws, a tip, and what only makes shaders ready)
    const others = ["DrawnLayoutProvider", "PdfPictures", "Pdfs2D", "PdfColumn", "TextSheets2D", "Pictures2D", "InkWriting", "Renders2D", "Suspense", "DrawnAlone", "WarmShaders2D", "PositionTip", "Slides2D", "presenting.TalkPage"];
    expect(parts.filter((p) => !(p in DRAWN_PARTS) && !others.includes(p))).toEqual([]);
    expect(Object.keys(DRAWN_PARTS).filter((p) => !parts.includes(p))).toEqual([]);
    // (and the two that fail by themselves: DrawnAlone)
    expect([...within.matchAll(/<DrawnAlone part="(\w+)" of=\{tabId\}>\s*<(\w+)/g)].map((m) => [m[1], m[2]])).toEqual([["selection", "Selection2D"], ["marks", "DrawingMarks2D"]]);
  });
});
