/**
 * The files the website's page of elements shows (site/embed/, embedPage.mjs), made again: adamantane with ideal angles, and a workspace
 * with an esterification, its words and a table of made-up numbers, by the app's own code (./shownScheme.ts). Run after a change of what is in them:
 *
 *   npx tsx scripts/site/shownFiles.ts
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const TO = new URL("../../site/embed/", import.meta.url);

/** Adamantane: its carbons on the diamond's lattice, so that every angle is a tetrahedron's; C-C 1.53 and C-H 1.09 angstrom. */
export function adamantane(): string {
  type V = [number, number, number];
  const all = [1, -1].flatMap((x) => [1, -1].flatMap((y) => [1, -1].map((z): V => [x, y, z])));
  const odd = (v: V) => v[0] * v[1] * v[2] < 0;
  const corners = all.filter((v) => !odd(v));
  const bridges = [0, 1, 2].flatMap((axis) => [2, -2].map((at) => [0, 0, 0].map((_, k) => (k === axis ? at : 0)) as V));
  const [cc, ch] = [1.53 / Math.sqrt(3), 1.09 / Math.sqrt(3)];
  const near = (a: V, b: V) => Math.hypot(...a.map((v, k) => v - b[k])) < 1.8;
  const carbons = [...corners, ...bridges];
  const atoms = carbons.map((at) => ({ el: "C", at: at.map((v) => v * cc) as V }));
  const bonds = corners.flatMap((a, i) => bridges.flatMap((b, j) => (near(a, b) ? [[i, corners.length + j]] : [])));
  carbons.forEach((c, i) => {
    const towards = i < corners.length ? [c] : all.filter((v) => odd(v) && !corners.some((other) => near(other, c) && other.every((x, k) => x - c[k] === v[k])));
    for (const to of towards) {
      bonds.push([i, atoms.length]);
      atoms.push({ el: "H", at: c.map((v, k) => v * cc + to[k] * ch) as V });
    }
  });
  const n = (v: number) => v.toFixed(4).padStart(10);
  const i3 = (v: number) => String(v).padStart(3);
  return [
    "Adamantane", "  ideal angles", "", `${i3(atoms.length)}${i3(bonds.length)}  0  0  0  0  0  0  0  0999 V2000`,
    ...atoms.map(({ el, at }) => `${at.map(n).join("")} ${el.padEnd(3)} 0  0  0  0  0  0  0  0  0  0  0  0`),
    ...bonds.map(([a, b]) => `${i3(a + 1)}${i3(b + 1)}  1  0`),
    "M  END", "$$$$", "",
  ].join("\n");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(new URL("adamantane.sdf", TO), adamantane());
  const vite = await createServer({ root: ROOT, server: { middlewareMode: true, hmr: false, watch: null }, appType: "custom", logLevel: "error", optimizeDeps: { noDiscovery: true } });
  try {
    const { scheme } = (await vite.ssrLoadModule("/scripts/site/shownScheme.ts")) as { scheme(): Promise<Uint8Array> };
    writeFileSync(new URL("scheme.meno", TO), await scheme());
  } finally {
    await vite.close();
  }
}
