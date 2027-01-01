/**
 * Does a written picture show what the page shows? Each page of pages.ts is
 * drawn by the app's own page (a headless browser on the dev server) and by
 * each written form - the Export's SVG, the copied PNG, the copied EMF (as
 * EMF+ and as GDI) and a print frame's PDF - and the two are laid over each
 * other. README.md.
 *
 *   npm run dev -- --port 5199            (in another terminal)
 *   node scripts/figure/written/compare.mjs --url http://localhost:5199/ --out out [page ids]
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { browser } from "./cdp.mjs";

const args = process.argv.slice(2);
const option = (name, else_) => (args.includes(name) ? args.splice(args.indexOf(name), 2)[1] : else_);
const url = option("--url", "http://localhost:5199/");
const out = resolve(option("--out", "written-pictures"));
mkdirSync(out, { recursive: true });

const W = 1600;
const H = 1000;
const b = await browser({ width: W, height: H });
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const PAGE = `await import("/scripts/figure/written/page.ts")`;
const run = (body) => b.evaluate(`(async () => { const m = ${PAGE}; ${body} })()`);
const save = (path, dataUrl) => writeFileSync(path, Buffer.from(dataUrl.split(",")[1], "base64"));

async function open() {
  await b.send("Page.navigate", { url });
  for (let i = 0; i < 100; i++) {
    await wait(200);
    if (await b.evaluate(`!!document.querySelector("canvas")`).catch(() => false)) break;
  }
  await wait(1200);
}

/** A cmap left listing only the subtables a font reader of the page takes (as the app's shell hands a face on: src-tauri/src/fonts.rs). */
function plainCmap(cmap) {
  const records = Array.from({ length: cmap.readUInt16BE(2) }, (_, i) => Buffer.from(cmap.subarray(4 + 8 * i, 12 + 8 * i)));
  const kept = records.filter((r) => [4, 12].includes(cmap.readUInt16BE(r.readUInt32BE(4))));
  cmap.writeUInt16BE(kept.length, 2);
  kept.forEach((r, i) => r.copy(cmap, 4 + 8 * i));
}

/** Whether the face whose table directory is at `at` is bold, and italic, as its head table says. */
function cutAt(file, at) {
  for (let i = 0; i < file.readUInt16BE(at + 4); i++) {
    const entry = at + 12 + 16 * i;
    if (file.toString("latin1", entry, entry + 4) !== "head") continue;
    const mac = file.readUInt16BE(file.readUInt32BE(entry + 8) + 44);
    return { bold: !!(mac & 1), italic: !!(mac & 2) };
  }
  return { bold: false, italic: false };
}

/** The face of a font collection set so - its first such - as a font file of its own; a file of one face as it is. */
function faceOf(ttc, as) {
  if (ttc.toString("latin1", 0, 4) !== "ttcf") return ttc;
  const faces = Array.from({ length: ttc.readUInt32BE(8) }, (_, i) => ttc.readUInt32BE(12 + 4 * i));
  const at = faces.find((f) => cutAt(ttc, f).bold === as.bold && cutAt(ttc, f).italic === as.italic);
  if (at == null) return null;
  const n = ttc.readUInt16BE(at + 4);
  const head = Buffer.from(ttc.subarray(at, at + 12 + 16 * n));
  const tables = [];
  let offset = head.length;
  for (let i = 0; i < n; i++) {
    const entry = 12 + 16 * i;
    const from = head.readUInt32BE(entry + 8);
    const length = head.readUInt32BE(entry + 12);
    const table = Buffer.from(ttc.subarray(from, from + length));
    if (head.toString("latin1", entry, entry + 4) === "cmap") plainCmap(table);
    tables.push(table, Buffer.alloc((4 - (length % 4)) % 4));
    head.writeUInt32BE(offset, entry + 8);
    offset += length + ((4 - (length % 4)) % 4);
  }
  return Buffer.concat([head, ...tables]);
}

// The system's own typefaces, which the app reads through its shell and a browser cannot: handed to the page as the app would have them.
const SYSTEM_FONTS = {
  Arial: (cut) => `/System/Library/Fonts/Supplemental/Arial${cut}.ttf`,
  Helvetica: () => "/System/Library/Fonts/Helvetica.ttc",
  "Times New Roman": (cut) => `/System/Library/Fonts/Supplemental/Times New Roman${cut}.ttf`,
  "Courier New": (cut) => `/System/Library/Fonts/Supplemental/Courier New${cut}.ttf`,
};
const CUTS = [["", false, false], [" Bold", true, false], [" Italic", false, true], [" Bold Italic", true, true]];
const fonts = Object.entries(SYSTEM_FONTS).flatMap(([family, path]) =>
  CUTS.flatMap(([cut, bold, italic]) => {
    const face = existsSync(path(cut)) ? faceOf(readFileSync(path(cut)), { bold, italic }) : null;
    if (!face) console.log(`no file for ${family}${cut}: the page draws it in ${cut ? "its upright letters" : "its default typeface"}`);
    return face ? [{ family, bold, italic, data: face.toString("base64") }] : [];
  }),
);

const results = {};
try {
  await open();
  const all = await run(`return m.ids();`);
  const wanted = args.length ? all.filter(([id]) => args.includes(id)) : all;
  for (const [id, name] of wanted) {
    const said = b.said.length;
    try {
      await open();
      await run(`await m.useFonts(${JSON.stringify(fonts)});`);
      await run(`await m.load(${JSON.stringify(id)});`);
      const v = await run(`return await m.frame();`);
      const shot = await b.send("Page.captureScreenshot", { format: "png", clip: { x: v.left, y: v.top, width: v.W, height: v.H, scale: 1 } });
      const page = `data:image/png;base64,${shot.data}`;
      await run(`window.__written = await m.written(${JSON.stringify(v)});`);
      const got = await b.evaluate(`window.__written`);
      // the print: the browser's own PDF of the print frame's document, its pages drawn at the screen's own resolution
      const temp = mkdtempSync(join(tmpdir(), "written-pdf-"));
      await run(`await m.toPrint(window.__written.print);`);
      const pdf = await b.send("Page.printToPDF", { paperWidth: got.paper.width / 72, paperHeight: got.paper.height / 72, marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0, printBackground: true, pageRanges: "1" });
      writeFileSync(join(temp, "p.pdf"), Buffer.from(pdf.data, "base64"));
      execFileSync("pdftoppm", ["-png", "-singlefile", "-r", String(72 * v.ptPx), join(temp, "p.pdf"), join(temp, "p")]);
      got.out.pdf = `data:image/png;base64,${readFileSync(join(temp, "p.png")).toString("base64")}`;
      rmSync(temp, { recursive: true, force: true });

      const result = { name, ptPx: +v.ptPx.toFixed(2), notes: got.notes, forms: {} };
      save(join(out, `${id}-page.png`), page);
      writeFileSync(join(out, `${id}.svg`), got.svg);
      for (const [form, data] of Object.entries(got.out)) {
        const c = await run(`return await m.compare(${JSON.stringify(page)}, ${JSON.stringify(data)}, ${JSON.stringify(v)});`);
        const cut = async (u) => run(`return await m.crop(${JSON.stringify(u)}, ${JSON.stringify(c.box)});`);
        save(join(out, `${id}-${form}.png`), await cut(data));
        save(join(out, `${id}-${form}-over.png`), await cut(c.over));
        if (form === "svg") save(join(out, `${id}-page.png`), await cut(page));
        result.forms[form] = { blobs: c.blobs.length, area: +c.blobs.reduce((n, x) => n + x.area, 0).toFixed(1), far: Math.max(0, ...c.blobs.map((x) => x.far)), largest: c.blobs.slice(0, 8) };
      }
      results[id] = result;
      console.log(id, Object.entries(result.forms).map(([f, r]) => `${f} ${r.blobs}/${r.area}/${r.far}`).join("  "), got.notes.join("; "));
    } catch (e) {
      console.log(id, "FAILED", String(e.message).split("\n").slice(0, 4).join(" | "));
    }
    for (const line of b.said.slice(said, said + 3)) console.log("   page said:", line.slice(0, 200));
    writeFileSync(join(out, "results.json"), JSON.stringify(results, null, 1));
  }
} finally {
  await b.close();
}
