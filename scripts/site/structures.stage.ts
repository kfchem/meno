/**
 * The structures behind the home page's heading (site/index.html, the hero's
 * `.float-layer`), drawn by Meno's own code: each read from its SMILES by
 * Meno's own reader (`drawnFromSmiles`), put on a new workspace's page and
 * laid out there by the app's Clean-up itself (`cleanUp`, chem/cleanUp: what
 * the page's Clean-up runs), and written as the SVG a drawing is copied and
 * exported as (`drawingSvg`), in the default style
 * (Meno's: ACS 1996's proportions - bond 14.4 pt, line 0.6 pt - IBM Plex Sans,
 * round ends). Its ink is made `currentColor`, so that the page's own colour
 * draws it in light and in dark; nothing else of the picture is changed. The
 * block between the two markers in site/index.html is written anew.
 *
 * From the repository's root:
 *
 *   npm run site-structures
 *
 * It runs under Vitest, as the figure script does (scripts/figure/draw), so
 * that the app's modules load as they do in its tests.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { MENO, styleOf } from "../../src/lib/chem/style";
import { cleanUp } from "../../src/ui/features/Workspace/chem/cleanUp";
import { createWorkspaceDocument } from "../../src/ui/features/Workspace/document";
import { connectStoreToDocument, createEditorStore } from "../../src/ui/features/Workspace/store";
import { drawingSvg } from "../../src/ui/features/Workspace/fileActions";
import { drawnFromSmiles } from "../../src/ui/features/Workspace/utils/smilesDrawn";

/** A bond's length on the page, in CSS px: the drawings are scaled to it, their lines with them (0.6 / 14.4 of it). */
const BOND_PX = 30;

/**
 * Each structure, its depth (how fast it drifts with the scroll, `--depth`)
 * and its turn (`--rot`). Where each lies is style.css's (`.mol-<slug>`), so
 * that a phone can have its own places: none under the heading's words.
 */
const STRUCTURES = [
  { name: "benzene", smiles: "c1ccccc1", depth: -0.35, rot: "-8deg" },
  { name: "butan-1-ol", smiles: "CCCCO", depth: -0.55, rot: "6deg" },
  { name: "cyclohexanone", smiles: "O=C1CCCCC1", depth: -0.8, rot: "12deg" },
  { name: "methyl acetate", smiles: "CC(=O)OC", depth: -0.25, rot: "-4deg" },
];

const BEGIN = "<!-- structures: written by scripts/site/structures.stage.ts (npm run site-structures) -->";
const END = "<!-- /structures -->";

/** A structure as Clean-up lays it out on a new workspace's page, with that workspace's style: the default. */
async function cleanedUp(smiles: string) {
  const doc = createWorkspaceDocument();
  // (its atoms first set in a row, a bond apart, so that what is drawn is Clean-up's layout alone, not the reader's)
  const read = drawnFromSmiles(smiles);
  const row = { ...read, atoms: read.atoms.map((a, i) => ({ ...a, x: i * 1.8, y: 0 })) };
  doc.reset({ ...doc.getState(), model: row, nextId: 2000 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  await cleanUp(store);
  const { aromaticEnabled, aromaticRings } = doc.getState();
  return { model: store.getState().model, style: styleOf(store.getState().docStyle), aromatic: { aromaticEnabled, aromaticRings } };
}

it("draws the hero's structures into site/index.html", async () => {
  const lines: string[] = [];
  for (const { name, smiles, depth, rot } of STRUCTURES) {
    const { model, style, aromatic } = await cleanedUp(smiles);
    // (a new workspace's style is the default, Meno's own)
    expect(style, `${name}: drawn in the default style`).toEqual(MENO);
    const at = new Map(model.atoms.map((a) => [a.id, a]));
    const lengths = model.bonds.map((b) => Math.hypot(at.get(b.a)!.x - at.get(b.b)!.x, at.get(b.a)!.y - at.get(b.b)!.y));
    const bond = lengths.reduce((s, l) => s + l, 0) / lengths.length;
    const svg = drawingSvg(model, aromatic, style);
    const vb = /viewBox="([-\d.e ]+)"/.exec(svg);
    expect(vb, `${name}: the picture has a viewBox`).not.toBeNull();
    const [, , w, h] = vb![1].split(" ").map(Number);
    // (its ink the page's: the style's black, as bonds and labels have it, made currentColor; the picture's own size taken off, the page sets it)
    const ink = new RegExp(MENO.bondColor!.replace("#", "#?"), "gi");
    const inline = svg
      .replace(ink, "currentColor")
      // (its numbers to a thousandth of a bond's length or finer - nothing that shows - so the page stays light)
      .replace(/-?\d+\.\d+(?:e[-+]?\d+)?/g, (n) => String(Number(Number(n).toFixed(3))))
      .replace(/ width="[^"]*" height="[^"]*"/, "")
      .replace("<svg ", `<svg width="${round(w / bond * BOND_PX)}" height="${round(h / bond * BOND_PX)}" `);
    expect(inline, `${name}: no ink but the page's`).not.toMatch(/#[0-9a-f]{6}/i);
    lines.push(`      <!-- ${name}, ${smiles} -->\n      <div class="mol mol-${name.replace(/[^a-z0-9]+/g, "-")}" style="width:${round(w / bond * BOND_PX)}px;--depth:${depth};--rot:${rot}">${inline}</div>`);
  }
  const file = resolve(process.cwd(), "site/index.html");
  const html = readFileSync(file, "utf8");
  const from = html.indexOf(BEGIN);
  const to = html.indexOf(END);
  expect(from >= 0 && to > from, "site/index.html has the two markers").toBe(true);
  writeFileSync(file, `${html.slice(0, from + BEGIN.length)}\n${lines.join("\n")}\n      ${html.slice(to)}`);
});

const round = (n: number) => Math.round(n * 10) / 10;
