#!/usr/bin/env node
/**
 * The notices of the software by others that Meno is built with and carries
 * (docs/RELEASING.md, *Third-party notices*): the npm packages whose code is
 * in Meno's window, and the Rust crates built into its program - each one's
 * name, version and licence, and the licence and notice files that come
 * with it - written to src-tauri/resources/licenses/THIRD-PARTY-NOTICES.txt,
 * which the app carries and Settings shows. Run by hand before a release,
 * and whenever a dependency changes; the test beside this file fails while
 * the notices are behind the lock files.
 *
 *   npm run notices
 *
 * It writes as well the notices of the element that shows a structure in any
 * page (vite.web.config.ts), read off a build of it in the same way: the npm
 * packages in the part that shows and in the part that edits, each apart, to
 * src/web/THIRD-PARTY-NOTICES.txt, which that build puts beside its files.
 *
 * Nothing is fetched. What is in the window is read off a build of it (into
 * a folder of its own, dist/ untouched): every module that goes into its
 * output, the workers' included, mapped to the package it is in. What is in
 * the program is the graph Cargo resolves for the systems Meno is released
 * for, its normal dependencies from Meno on - proc-macros among them, as the
 * code they write is built in; not build scripts' or tests' - with each
 * crate's files read from its own folder in Cargo's registry. A crate with no
 * licence file is given its licence's standard text only where that text
 * comes with another crate here (as the Apache License 2.0's does); a crate
 * or a package whose licence names its authors (MIT, BSD) is given the text
 * its repository holds, kept beside this file (upstream.json); the rest are
 * named as having none.
 *
 * Beside the notices, scripts/licenses/bundled.json keeps each package's
 * name, version and licence, and the crates in the lock file that are not
 * built in, for the test to check the lock files against without Cargo;
 * and scripts/licenses/bundledElement.json the element's packages, and which
 * of the notices kept in files of their own go with it.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const LICENSES = join(ROOT, "src-tauri", "resources", "licenses");
export const NOTICES = join(LICENSES, "THIRD-PARTY-NOTICES.txt");
export const MANIFEST = join(ROOT, "scripts", "licenses", "bundled.json");
export const ELEMENT_NOTICES = join(ROOT, "src", "web", "THIRD-PARTY-NOTICES.txt");
export const ELEMENT_MANIFEST = join(ROOT, "scripts", "licenses", "bundledElement.json");

/**
 * The systems the program is built for. Released: the Mac on Apple silicon
 * and 64-bit Windows (.github/workflows/release.yml). The Intel Mac as well,
 * a system Meno's tools are pinned for (src-tauri/src/tools.rs), so that a
 * build for it is covered too; it adds no crate today.
 */
export const TARGETS = ["aarch64-apple-darwin", "x86_64-apple-darwin", "x86_64-pc-windows-msvc"];

/** A licence or notice file, by its name: at the top of a package's folder, not code. */
const LICENCE_FILE = /^(un)?licen[cs]e|^copying|^copyright|^notice/i;
const NOT_A_TEXT = /\.(rs|js|mjs|cjs|ts|d\.ts|json|toml|ya?ml|py|sh|html?)$/i;

/** Two strings compared by their code units, as no locale orders them otherwise. */
const byCode = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/** Versions in order: their numbers as numbers, the rest by code units. */
function byVersion(a, b) {
  const pa = a.split(/[.+-]/);
  const pb = b.split(/[.+-]/);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] ?? "";
    const y = pb[i] ?? "";
    if (x === y) continue;
    if (/^\d+$/.test(x) && /^\d+$/.test(y)) return Number(x) - Number(y);
    return byCode(x, y);
  }
  return 0;
}
const byNameVersion = (a, b) => byCode(a.name, b.name) || byVersion(a.version, b.version);

/** A licence file's text as the notices give it: LF line ends, no trailing spaces, no BOM, no blank lines at either end. */
export function cleanText(text) {
  return text
    .replace(/^﻿/, "")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((l) => l.replace(/[ \t]+$/, ""))
    .join("\n")
    .replace(/^\n+/, "")
    .replace(/\n+$/, "");
}

/** The licence and notice files at the top of `dir`, by name. */
function licenceFiles(dir) {
  return readdirSync(dir)
    .filter((n) => LICENCE_FILE.test(n) && !NOT_A_TEXT.test(n) && statSync(join(dir, n)).isFile())
    .sort(byCode)
    .map((n) => ({ name: n, text: cleanText(readFileSync(join(dir, n), "utf8")) }));
}

/** A repository as a link: npm's shorthands and `git+` prefixes made plain. */
function repositoryUrl(repo) {
  let url = typeof repo === "string" ? repo : repo?.url;
  if (!url) return null;
  url = url.replace(/^git\+/, "").replace(/\.git$/, "").replace(/^git:\/\//, "https://").replace(/^ssh:\/\/git@/, "https://");
  if (/^github:/.test(url)) url = `https://github.com/${url.slice("github:".length)}`;
  else if (/^[\w.-]+\/[\w.-]+$/.test(url)) url = `https://github.com/${url}`;
  return url;
}

/** An npm package's licence as its package.json gives it: `license`, or the older `licenses` list. */
function npmLicence(pkg) {
  if (typeof pkg.license === "string") return pkg.license;
  if (pkg.license?.type) return pkg.license.type;
  if (Array.isArray(pkg.licenses)) return pkg.licenses.map((l) => l.type ?? l).join(" OR ");
  return null;
}

/** Who an npm package is by, as its package.json says - its `author` and `contributors` - each without an address or a link. */
function npmAuthors(pkg) {
  return [pkg.author, ...(Array.isArray(pkg.contributors) ? pkg.contributors : [])]
    .map((a) => (typeof a === "string" ? a : a?.name ?? "").replace(/\s*<[^>]*>/, "").replace(/\s*\([^)]*\)/, "").trim())
    .filter(Boolean);
}

// ---------------------------------------------------------------- npm

/** What a build holds, before any of it is noted: its modules, its style sheets, and the files its assets were. */
const nothingYet = () => ({ modules: new Set(), styles: new Set(), assets: new Set() });

/** Plugins that note every module each output file of a build holds - the main bundle's and each worker's - and its assets, each in what `heldFor` gives for the file's name, an asset for those of the files that name it. */
function recording(heldFor) {
  const recorder = (tag) => ({
    name: `meno-notices-${tag}`,
    generateBundle(_options, bundle) {
      for (const file of Object.values(bundle)) {
        const held = heldFor(file.fileName);
        if (file.type === "chunk") {
          for (const [id, info] of Object.entries(file.modules)) {
            if (/\.css(\?|$)/.test(id)) held.styles.add(id);
            else if (info.renderedLength > 0) held.modules.add(id);
          }
        } else {
          const by = Object.values(bundle).filter((f) => f.type === "chunk" && f.code.includes(file.fileName.split("/").pop()));
          for (const to of by.length ? by.map((f) => heldFor(f.fileName)) : [held]) for (const name of file.originalFileNames ?? []) to.assets.add(name);
        }
      }
    },
  });
  return [
    recorder("main"),
    {
      // (the workers are built with their own plugins: the recorder added to them, after any the config has)
      name: "meno-notices-workers",
      config(config) {
        const theirs = config.worker?.plugins;
        config.worker = { ...(config.worker ?? {}), plugins: () => [...(theirs ? theirs() : []), recorder("worker")] };
      },
    },
  ];
}

/** What `configFile` builds, with `plugins` added, into a folder of its own that is gone after. */
async function builtAside(root, configFile, plugins) {
  const { build } = await import("vite");
  const out = mkdtempSync(join(tmpdir(), "meno-notices-"));
  try {
    return await build({
      root,
      configFile: join(root, configFile),
      logLevel: "silent",
      build: { outDir: out, emptyOutDir: true, reportCompressedSize: false },
      plugins,
    });
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

/** The npm packages whose code is in Meno's window: the app built as `npm run build` builds it, into a folder of its own. */
export async function bundledNpm(root = ROOT) {
  const held = nothingYet();
  await builtAside(root, "vite.config.ts", recording(() => held));
  return packagesIn(held, root);
}

/**
 * What the files of the element for any page hold, built as `npm run
 * build-web` builds them, into a folder of its own: for the part that shows
 * (with what copies it) and for the part that edits, its npm packages and the
 * notices kept in files of their own that go with it (`besideOf`); and the
 * files themselves, the text of each but the typefaces with it.
 */
export async function bundledElement(root = ROOT) {
  const shows = nothingYet();
  const edits = nothingYet();
  // (what copies is a build within that one: vite.web.config.ts gives it the plugins that `api.inApart` brings; a worker built whole is the page's)
  const apart = { name: "meno-notices-apart", api: { inApart: () => recording(() => shows) } };
  const { output } = await builtAside(root, "vite.web.config.ts", [...recording((name) => (/^(editing\/|\w+Worker)/.test(name) ? edits : shows)), apart]);
  for (const [part, held] of Object.entries({ shows, edits })) if (!held.modules.size) throw new Error(`nothing was noted of the part of the element that ${part}`);
  const part = (held) => ({ npm: packagesIn(held, root), beside: besideOf(held, root) });
  const text = (o) => (o.type === "chunk" ? o.code : Buffer.from(o.source).toString("utf8"));
  return { shows: part(shows), edits: part(edits), files: output.map((o) => ({ name: o.fileName, ...(/\.(woff2?|ttf|otf)$/.test(o.fileName) ? {} : { text: text(o) }) })) };
}

/**
 * The npm packages of what a build holds, with the style sheets they bring
 * (Tailwind's, by its `@import`). Each module is the package of the folder
 * after its last `node_modules/`; Vite's and Rolldown's own helpers, which
 * have no file, are theirs.
 */
function packagesIn({ modules, styles, assets }, root) {
  const nodeModules = realpathSync(join(root, "node_modules"));
  const found = new Map();
  const unplaced = [];
  const take = (dir) => {
    const lock = `node_modules/${relative(nodeModules, dir).split(sep).join("/")}`;
    if (found.has(lock)) return;
    const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
    found.set(lock, { name: pkg.name, version: pkg.version, license: npmLicence(pkg), repository: repositoryUrl(pkg.repository) ?? pkg.homepage ?? null, authors: npmAuthors(pkg), lock, dir });
  };
  const packageDirOf = (file) => {
    const real = existsSync(file) ? realpathSync(file) : file;
    const parts = real.split(sep);
    const at = parts.lastIndexOf("node_modules");
    if (at < 0) return null;
    const n = parts[at + 1]?.startsWith("@") ? 2 : 1;
    return parts.slice(0, at + 1 + n).join(sep);
  };

  for (const raw of modules) {
    const id = raw.split("?")[0];
    if (id.startsWith("\0")) {
      // (a helper the bundler writes in: `\0vite/...` is Vite's, `\0rolldown/...` Rolldown's)
      const name = id.slice(1).split("/")[0];
      const dir = findPackage(name, join(nodeModules, "vite"), nodeModules);
      if (dir) take(dir);
      else unplaced.push(raw);
      continue;
    }
    const dir = packageDirOf(id);
    if (dir) take(dir);
    else if (!existsSync(id) || !realpathSync(id).startsWith(realpathSync(root) + sep)) unplaced.push(raw);
  }
  for (const raw of styles) {
    const id = raw.split("?")[0];
    const dir = packageDirOf(id);
    if (dir) take(dir);
    for (const imported of styleImports(id, nodeModules)) take(imported);
  }
  for (const name of assets) {
    const dir = name.includes("node_modules") ? packageDirOf(join(root, name)) : null;
    if (dir) take(dir);
  }
  if (unplaced.length) throw new Error(`modules in the build that belong to no package:\n  ${unplaced.join("\n  ")}`);

  return [...found.values()].sort(byNameVersion).map((p) => ({ ...p, files: licenceFiles(p.dir) }));
}

/** The folder of the package `name` as Node finds it from `from`: each `node_modules` up to the root's. */
function findPackage(name, from, nodeModules) {
  for (let dir = from; ; dir = dirname(dir)) {
    const candidate = join(dir, "node_modules", name);
    if (existsSync(join(candidate, "package.json"))) return realpathSync(candidate);
    if (dir === dirname(nodeModules) || dir === dirname(dir)) break;
  }
  const top = join(nodeModules, name);
  return existsSync(join(top, "package.json")) ? realpathSync(top) : null;
}

/** The packages a style sheet brings in by `@import`, and those its own style sheets bring in turn. */
function styleImports(file, nodeModules, seen = new Set()) {
  if (seen.has(file) || !existsSync(file)) return [];
  seen.add(file);
  const out = [];
  const css = readFileSync(file, "utf8");
  for (const m of css.matchAll(/@import\s+(?:url\()?\s*["']([^"']+)["']/g)) {
    const spec = m[1];
    if (/^(https?:|data:)/.test(spec)) continue;
    if (spec.startsWith(".") || spec.startsWith("/")) {
      out.push(...styleImports(join(dirname(file), spec), nodeModules, seen));
    } else {
      const name = spec.startsWith("@") ? spec.split("/").slice(0, 2).join("/") : spec.split("/")[0];
      const dir = findPackage(name, dirname(file), nodeModules);
      if (!dir) throw new Error(`${file}: @import "${spec}" names no installed package`);
      out.push(dir);
    }
  }
  return out;
}

// ---------------------------------------------------------------- Rust

/**
 * The crates built into Meno's program: for each system in TARGETS, what a
 * build for it links - `cargo tree -e normal --target`, Meno's normal
 * dependencies and theirs (a proc-macro is one), their features unified as
 * a build unifies them - and the systems' crates taken together. Each one's
 * files are read from the folder of its own manifest, as cargo metadata
 * gives it.
 */
export function shippedCrates(root = ROOT) {
  const crates = new Map();
  const cwd = join(root, "src-tauri");
  // (every package in the lock, by name and version: where each is kept, and what its manifest says)
  const meta = JSON.parse(execFileSync("cargo", ["metadata", "--format-version", "1", "--locked", "--offline"], { cwd, maxBuffer: 256 * 1024 * 1024, encoding: "utf8" }));
  const packages = new Map(meta.packages.map((p) => [`${p.name}@${p.version}`, p]));
  for (const target of TARGETS) {
    // (what a build for `target` links: Cargo's tree along normal dependencies, its features unified as a build unifies
    // them - cargo metadata's graph turns on every feature any user asks for, build scripts' and tests' among them, and
    // so holds crates no build links)
    const tree = execFileSync("cargo", ["tree", "--locked", "--offline", "-e", "normal", "--target", target, "--prefix", "none", "-f", "{p}"], {
      cwd,
      maxBuffer: 64 * 1024 * 1024,
      encoding: "utf8",
    });
    for (const line of tree.split(/\r?\n/)) {
      const m = /^(\S+) v(\S+)/.exec(line);
      if (!m) continue;
      const p = packages.get(`${m[1]}@${m[2]}`);
      if (!p) throw new Error(`cargo tree names ${m[1]} ${m[2]}, which cargo metadata does not know`);
      if (p.id === meta.resolve.root) continue;
      if (!p.source) throw new Error(`${p.name} ${p.version} is not from a registry (${p.manifest_path}): give its notice by hand`);
      const key = `${p.name}@${p.version}`;
      if (!crates.has(key)) {
        const dir = dirname(p.manifest_path);
        const files = licenceFiles(dir);
        if (p.license_file && !files.some((f) => f.name === p.license_file)) {
          files.push({ name: p.license_file, text: cleanText(readFileSync(join(dir, p.license_file), "utf8")) });
        }
        crates.set(key, { name: p.name, version: p.version, license: p.license ?? null, repository: repositoryUrl(p.repository), authors: (p.authors ?? []).map((a) => a.replace(/\s*<[^>]*>/, "")), files });
      }
    }
  }
  const list = [...crates.values()].sort(byNameVersion);
  // (the lock's crates not built in: build scripts' and tests', and other systems'; Meno itself not among them)
  const meno = JSON.parse(execFileSync("cargo", ["metadata", "--format-version", "1", "--locked", "--offline", "--no-deps"], { cwd: join(root, "src-tauri"), encoding: "utf8" })).packages.map((p) => `${p.name}@${p.version}`);
  const lock = lockedCrates(readFileSync(join(root, "src-tauri", "Cargo.lock"), "utf8"));
  const leftOut = [...new Set(lock)].filter((k) => !crates.has(k) && !meno.includes(k)).sort(byCode);
  return { crates: list, leftOut };
}

/** A Cargo.lock's packages, each `name@version`, read without a TOML parser (as scripts/check-tauri-versions.mjs does). */
export function lockedCrates(lockText) {
  const out = [];
  let name = null;
  for (const raw of lockText.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === "[[package]]") name = null;
    else if (line.startsWith('name = "')) name = line.slice('name = "'.length, -1);
    else if (name && line.startsWith('version = "')) {
      out.push(`${name}@${line.slice('version = "'.length, -1)}`);
      name = null;
    }
  }
  return out;
}

// ---------------------------------------------------------------- the notices

/** Licences whose terms reach past permission and notice: each file, or the whole, to be offered as source. */
const COPYLEFT = /\b(MPL|LGPL|GPL|AGPL|EPL|CDDL|EUPL|CPL|OSL)-/;

/**
 * The standard texts a package with no licence file may be given: the one
 * that comes with most of the crates here under that licence, checked by
 * its opening words. Only licences whose text names no one - not the MIT
 * or BSD licences, whose copyright lines are each package's own.
 */
const STANDARD = [
  { id: "Apache-2.0", title: "Apache License 2.0", file: /apache/i, opens: /^\s*Apache License\s+Version 2\.0, January 2004/ },
  { id: "MPL-2.0", title: "Mozilla Public License 2.0", file: /./, opens: /^\s*Mozilla Public License Version 2\.0/ },
];

function standardTexts(crates) {
  const texts = new Map();
  for (const s of STANDARD) {
    const counts = new Map();
    for (const c of crates) {
      if (!new RegExp(`\\b${s.id.replace(/[.]/g, "\\.")}\\b`).test(c.license ?? "")) continue;
      for (const f of c.files) {
        if (!s.file.test(f.name) || !s.opens.test(f.text)) continue;
        const seen = counts.get(f.text) ?? { n: 0, from: `${c.name} ${c.version} (${f.name})` };
        seen.n++;
        counts.set(f.text, seen);
      }
    }
    const best = [...counts.entries()].sort((a, b) => b[1].n - a[1].n || byCode(a[1].from, b[1].from))[0];
    if (best) texts.set(s.id, { ...s, text: best[0], from: best[1].from });
  }
  return texts;
}

/** The notices beside this file, as its head names them. */
const OTHER_NOTICES = [
  { name: "PDFium-*", files: /^PDFium-/, what: "PDFium, and what it is built with" },
  { name: "pdfium-render-*", files: /^pdfium-render-/, what: "pdfium-render, the Rust crate Meno reaches PDFium through" },
  { name: "IBM-Plex-OFL.txt", files: /^IBM-Plex-/, what: "the IBM Plex typefaces", typeface: /(^|\/)IBMPlex[^/]*$/ },
  { name: "Arimo-OFL.txt", files: /^Arimo-/, what: "Arimo, which the outlines of Arial labels are worked out from", source: "src/lib/chem/arial.ts" },
  { name: "ACCeL-MIT.txt", files: /^ACCeL-/, what: "ACCeL, which Meno's reaction atom mapper is ported from", source: "src/lib/chem/accelMapper.ts" },
];

/**
 * Which of the notices in files of their own go with what a build holds: a
 * typeface's where its files are among the build's, and that of others' work
 * in Meno's own code where the source file it is in is (`typeface` and
 * `source` in OTHER_NOTICES). A typeface no notice is kept for stops it, as
 * does a source file that is no longer where its notice says.
 */
function besideOf({ modules, assets }, root) {
  const own = new Set([...modules].map((id) => relative(realpathSync(root), id.split("?")[0]).split(sep).join("/")));
  const typefaces = [...assets].filter((a) => /\.(woff2?|ttf|otf)$/i.test(a) && !a.includes("node_modules"));
  const unknown = typefaces.filter((a) => !OTHER_NOTICES.some((g) => g.typeface?.test(a)));
  if (unknown.length) throw new Error(`typefaces in the build with no notice kept for them:\n  ${unknown.join("\n  ")}`);
  const gone = OTHER_NOTICES.filter((g) => g.source && !existsSync(join(root, g.source)));
  if (gone.length) throw new Error(`${gone.map((g) => `${g.source}, which ${g.name} is kept for,`).join(" ")} is not there: say in OTHER_NOTICES where that code is now`);
  return OTHER_NOTICES.filter((g) => (g.typeface && typefaces.some((a) => g.typeface.test(a))) || (g.source && own.has(g.source))).map((g) => g.name);
}

/**
 * What the files of a package leave out, found by reading those that go into
 * the window: code by others it carries in itself, and where that code's
 * licence is to be found - its text, where it is not given elsewhere here,
 * read from where that code is kept and given with the package (upstream.json,
 * `carried`).
 */
const NOTES = {
  "@react-three/fiber":
    "Its build carries React's reconciler (react-reconciler), copyright Meta Platforms, Inc. and affiliates, under the MIT License: the text given for react, below.",
  "motion-utils":
    "Its cubic Bézier easing (dist/es/easing/cubic-bezier.mjs) is modified from Gaëtan Renaudeau's bezier-easing, as a comment in it says, which is under the MIT License: its text is given below.",
  "troika-three-text":
    "Its build (dist/) carries others' code, as built into its libs/, each named in a comment there with its licence: Typr.ts (libs/typr.factory.js), under the MIT License; woff2otf, under the Apache License 2.0, with fflate, under the MIT License (libs/woff2otf.factory.js); and @unicode-font-resolver/client 1.0.2 (libs/unicode-font-resolver-client.factory.js), under the MIT License. Their texts are given below, after its own.",
  "webview2-com-sys":
    "On Windows it links into Meno's program the WebView2 loader (WebView2LoaderStatic.lib) from Microsoft's WebView2 SDK, which comes with the crate; the SDK's own licence does not, and is given below as Microsoft publishes it.",
};

/**
 * Licence texts read from their published pages, for crates and npm packages
 * that ship none (upstream.json, upstream/): each at the commit its version
 * was published from, with where it was read and when - and what else it
 * carries whose licence it does not ship; and the licences of code by others
 * that a package carries in its own files without them (`carried`).
 */
const UPSTREAM = join(ROOT, "scripts", "licenses", "upstream.json");
const upstream = existsSync(UPSTREAM) ? JSON.parse(readFileSync(UPSTREAM, "utf8")) : { texts: [] };
const upstreamText = (file) => cleanText(readFileSync(join(ROOT, "scripts", "licenses", "upstream", file), "utf8"));
const upstreamOf = (kind, p) => upstream.texts.find((t) => (t.kind ?? "crate") === kind && t.for === p.name && t.version === p.version);
const carriedBy = (p) => (upstream.carried ?? []).filter((c) => c.in === p.name && c.version === p.version);

const RULE = "=".repeat(80);
const THIN = "-".repeat(80);

/** What writes each package's entry in one file of notices: a text already given in it is named, not given again; and what it met on the way. */
function entries(standard) {
  const firstSeen = new Map();
  const missing = [];
  const copyleft = [];

  const entry = (kind, p) => {
    const lines = [RULE, `${p.name} ${p.version}`, `License: ${p.license ?? "(none given)"}`];
    if (p.repository) lines.push(`Repository: ${p.repository}`);
    if (kind === "crate" && COPYLEFT.test(p.license ?? "")) {
      // (MPL-2.0 3.2: where the Source Code Form of what is carried can be had)
      lines.push(`Source Code Form: ${p.repository ? `${p.repository}, and ` : ""}https://crates.io/crates/${p.name}/${p.version}`);
      copyleft.push(`${p.name} ${p.version} (${p.license})`);
    } else if (kind === "npm" && COPYLEFT.test(p.license ?? "")) {
      copyleft.push(`${p.name} ${p.version} (${p.license})`);
    }
    if (!p.license) copyleft.push(`${p.name} ${p.version} (no licence given)`);
    lines.push(THIN);
    if (NOTES[p.name]) lines.push(NOTES[p.name], "");
    const own = `${p.name} ${p.version}`;
    let files = p.files;
    const read = !files.length ? upstreamOf(kind, p) : null;
    if (read) {
      // (no licence file comes with it: the text its repository holds at the commit it was published from, read from its page)
      const what = kind === "crate" ? "crate" : "package";
      const from = kind === "crate" ? "Cargo.toml" : "package.json";
      lines.push(`No licence file comes with this ${what}. Its licence's text is given as its repository holds it at the commit ${read.version} was published from (${read.commit}), read on ${read.read ?? upstream.read}: ${read.source}`);
      // (who it is by, as its own manifest says - and where that names no one, so said: no holder is added that neither gives)
      lines.push("", p.authors.length ? `Its authors, as its ${from} names them: ${p.authors.join(", ")}.` : `Its ${from} names no authors.`);
      files = [{ name: read.file, text: upstreamText(read.file) }];
      for (const a of read.also ?? []) {
        lines.push("", `${a.what} Read on ${read.read ?? upstream.read}: ${a.source}`);
        files.push({ name: a.file, text: upstreamText(a.file) });
      }
    } else if (!files.length) {
      // (the standard text stands for the whole licence only where the crate may be taken under it alone)
      const alone = !/\bAND\b/.test(p.license ?? "");
      const fallback = kind === "crate" && alone ? [...standard.values()].find((s) => new RegExp(`\\b${s.id.replace(/[.]/g, "\\.")}\\b`).test(p.license ?? "")) : null;
      if (fallback) {
        const which = /\bOR\b|\//.test(p.license) ? "one of the licences it is offered under" : "its licence";
        lines.push(`No licence file comes with this crate. The standard text of the ${fallback.title}, ${which}, is given as it comes with ${fallback.from}.`);
        files = [{ name: fallback.id, text: fallback.text, standard: true }];
        missing.push(`${own} (${p.license}): standard ${fallback.id} text given`);
      } else {
        const from = kind === "crate" ? "Cargo.toml" : "package.json";
        const authors = kind === "crate" && p.authors.length ? ` Its authors, as its manifest names them: ${p.authors.join(", ")}.` : "";
        lines.push(`No licence file comes with this ${kind === "crate" ? "crate" : "package"}. Its ${from} gives its licence as: ${p.license ?? "(none)"}.${authors}`);
        missing.push(`${own} (${p.license ?? "none"}): no text`);
      }
    }
    // (others' code it carries, whose licences it does not: each text read from where that code is kept, or a standard
    // one that names no one, its holders as the code itself names them - the copy of it already given above, where there
    // is one, else the one the crates bring)
    for (const c of kind === "npm" ? carriedBy(p) : []) {
      if (c.standard) {
        const s = standard.get(c.standard);
        if (!s) throw new Error(`${own}: no standard ${c.standard} text comes with any crate here, for what it carries`);
        const above = [...firstSeen.keys()].find((t) => s.opens.test(t));
        if (lines.at(-1) !== "") lines.push("");
        lines.push(c.what);
        files = [...files, { name: s.id, text: above ?? s.text, standard: true }];
      } else {
        if (lines.at(-1) !== "") lines.push("");
        lines.push(`${c.what} Read on ${c.read ?? upstream.read}: ${c.source}`);
        files = [...files, { name: c.file, text: upstreamText(c.file) }];
      }
    }
    for (const f of files) {
      const seen = firstSeen.get(f.text);
      if (seen) {
        lines.push("", `${f.standard ? `The ${f.name} text` : f.name}: the same text as for ${seen}, above.`);
      } else {
        firstSeen.set(f.text, `${own} (${f.standard ? `the standard ${f.name} text` : f.name})`);
        lines.push("", `${f.standard ? `The ${f.name} text` : f.name}:`, "", f.text);
      }
    }
    lines.push("");
    return lines.join("\n");
  };
  return { entry, missing, copyleft };
}

const NOT_AGAIN = ["A text already given in full is not given again: the package names its", "file and where the text was first given."];

/** A package as the records keep it. */
const recorded = (p) => ({ name: p.name, version: p.version, license: p.license, lock: p.lock });

/** The app's notices, and the record the test checks the lock files against. */
export function compose(npm, { crates, leftOut }) {
  const { entry, missing, copyleft } = entries(standardTexts(crates));
  const own = readdirSync(LICENSES).filter((n) => n !== "THIRD-PARTY-NOTICES.txt").sort(byCode);
  const groups = OTHER_NOTICES.filter((g) => own.some((n) => g.files.test(n)));
  const ungrouped = own.filter((n) => !OTHER_NOTICES.some((g) => g.files.test(n)));
  const head = [
    "THIRD-PARTY NOTICES",
    "",
    "Meno is licensed under the Apache License 2.0. It is built with, and",
    "carries, software by others, each under its own licence. This file gives,",
    "for each such package, its name, version and licence, where its source is",
    "kept, and the licence and notice files that come with it:",
    "",
    `  Part 1. npm packages in Meno's window (${npm.length})`,
    `  Part 2. Rust crates built into Meno's program (${crates.length})`,
    "",
    ...NOT_AGAIN,
    "",
    "These notices come with Meno in files of their own, beside this one:",
    "",
    ...groups.map((g) => `  ${g.name.padEnd(20)}${g.what}`),
    ...ungrouped.map((n) => `  ${n}`),
    "",
    "Written by scripts/licenses/notices.mjs (npm run notices) from a build of",
    "Meno and its lock files.",
    "",
  ];
  const text = [
    ...head,
    RULE,
    "Part 1. npm packages in Meno's window",
    "",
    ...npm.map((p) => entry("npm", p)),
    RULE,
    "Part 2. Rust crates built into Meno's program",
    `(for ${TARGETS.join(", ")})`,
    "",
    ...crates.map((c) => entry("crate", c)),
  ].join("\n");

  const manifest = {
    targets: TARGETS,
    npm: npm.map(recorded),
    crates: crates.map((c) => ({ name: c.name, version: c.version, license: c.license })),
    cratesLeftOut: leftOut,
  };
  return { text: `${text.replace(/\n+$/, "")}\n`, manifest, missing, copyleft };
}

/**
 * The element's notices (`bundledElement`), and the record its test checks
 * its build against, by which vite.web.config.ts puts the notices kept in
 * files of their own beside its files. `standard`: the standard texts the
 * app's crates bring (`standardTexts`), for what a package carries under one.
 */
export function composeElement({ shows, edits }, standard) {
  const { entry, missing, copyleft } = entries(standard);
  const beside = OTHER_NOTICES.filter((g) => [shows, edits].some((part) => part.beside.includes(g.name)));
  const where = (g) => (!shows.beside.includes(g.name) ? "the part that edits" : !edits.beside.includes(g.name) ? "the part that shows" : "both parts");
  const part = (title, { npm }) => [RULE, title, "", ...(npm.length ? npm.map((p) => entry("npm", p)) : ["None.", ""])];
  const text = [
    "THIRD-PARTY NOTICES",
    "",
    "These are the notices of Meno's element for web pages: meno-workspace.js",
    "and the files it fetches, in the folders beside it. Meno is licensed under",
    "the Apache License 2.0 (LICENSE, beside this file). The element's files",
    "carry software by others, each under its own licence. This file gives, for",
    "each such package, its name, version and licence, where its source is",
    "kept, and the licence and notice files that come with it:",
    "",
    `  Part 1. npm packages in the part that shows a structure and copies it (${shows.npm.length})`,
    `  Part 2. npm packages in the part that edits one, in editing/ (${edits.npm.length})`,
    "",
    ...NOT_AGAIN,
    "",
    "These notices come with the element in files of their own, beside this one:",
    "",
    ...beside.map((g) => `  ${g.name.padEnd(20)}${g.what} (${where(g)})`),
    "",
    "Written by scripts/licenses/notices.mjs (npm run notices) from a build of",
    "the element.",
    "",
    ...part("Part 1. npm packages in the part that shows a structure and copies it", shows),
    ...part("Part 2. npm packages in the part that edits one", edits),
  ].join("\n");
  const kept = ({ npm, beside }) => ({ npm: npm.map(recorded), beside });
  return { text: `${text.replace(/\n+$/, "")}\n`, manifest: { shows: kept(shows), edits: kept(edits) }, missing, copyleft };
}

/** Writes one set of notices and its record, and says what is in it, and what of it wants a look. */
function write(notices, record, { text, manifest, missing, copyleft }, holds) {
  writeFileSync(notices, text);
  writeFileSync(record, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`${relative(ROOT, notices)}: ${holds}, ${(Buffer.byteLength(text) / 1024).toFixed(0)} KB`);
  if (missing.length) console.log(`\nWith no licence file of their own:\n  ${missing.join("\n  ")}`);
  if (copyleft.length) console.log(`\nUnder a licence that asks more than a notice, or none:\n  ${copyleft.join("\n  ")}`);
}

async function main() {
  const npm = await bundledNpm();
  const rust = shippedCrates();
  write(NOTICES, MANIFEST, compose(npm, rust), `${npm.length} npm packages, ${rust.crates.length} crates`);
  const element = await bundledElement();
  console.log("");
  write(ELEMENT_NOTICES, ELEMENT_MANIFEST, composeElement(element, standardTexts(rust.crates)), `${element.shows.npm.length} npm packages in the part that shows, ${element.edits.npm.length} in the part that edits`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
