// Writes the website's page of elements (site/embed/index.html): five of Meno's elements for web pages at work, each with the lines that
// make it, which are the very lines of the page. Its words and examples are changed here, never in the page.
//
//   node scripts/site/embedPage.mjs
//
// Its files (site/embed/) are made by shownFiles.ts. The elements' own script comes from the package @kfchem/meno as built, which the
// website's build puts at meno/, beside the page's folder (docs/MANUAL.md, The website's page of elements).

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { SITE_URL } from "./manual.mjs";

const ROOT = new URL("../../", import.meta.url);
export const PAGE = "site/embed/index.html";
/** Where the page itself has the script: with the website's own files. */
export const HERE = "../meno/meno-workspace.js";

const escape = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The elements shown: each with its heading, what is said of it, and its lines. */
export const SHOWN = [
  {
    id: "look",
    title: "A structure to look at",
    says: "Point at it: it can be moved, zoomed, selected and copied. What you do here changes nothing on the page.",
    html: `<meno-workspace smiles="CC(=O)Oc1ccccc1C(=O)O" label="Aspirin"></meno-workspace>`,
  },
  {
    id: "edit",
    title: "One to edit, its SMILES under it",
    says: "Rest the pointer on an atom and type an element, or double-click the atom for a bond out of it. The page is told of each step.",
    html: `<meno-workspace id="drawing" edit="on" smiles="COc1cc(C=O)ccc1O" style="width: 100%; height: 300px"></meno-workspace>
<p>SMILES: <output id="smiles"></output></p>
<script>
  const say = async () => {
    smiles.textContent = await drawing.get("smiles");
  };
  drawing.addEventListener("ready", say);
  drawing.addEventListener("change", say);
</script>`,
  },
  {
    id: "molecule",
    title: "A molecule in 3D",
    says: "Adamantane, from an SD file. It turns until you press it; then turn it by a drag. Click two atoms and right-click to measure their distance.",
    html: `<meno-workspace src="adamantane.sdf" label="Adamantane" turning="on" style="width: 100%; height: 320px"></meno-workspace>`,
  },
  {
    id: "scheme",
    title: "A scheme, with its words and a table",
    says: "A workspace saved in Meno, put on the page as it is. The yields are made up.",
    html: `<meno-workspace src="scheme.meno" label="Methyl benzoate from benzoic acid" style="width: 100%; height: 420px"></meno-workspace>`,
  },
  {
    id: "ground",
    title: "On the page's own colour",
    says: "Without the white ground, a structure lies on whatever is behind it.",
    html: `<div style="background: #dcefe9; border-radius: 10px; padding: 24px; text-align: center">
  <meno-workspace ground="transparent" smiles="CN1C=NC2=C1C(=O)N(C)C(=O)N2C" label="Caffeine"></meno-workspace>
</div>`,
  },
];

/** The page, `script` being how an author writes where the script is (site/manual/contents.json). */
export function embedPage(script) {
  const line = (src) => `<script type="module" src="${src}"></script>`;
  const says = "Structures, molecules in 3D and whole workspaces from Meno in any web page, to be looked at or edited there: five at work, each with the lines that make it.";
  return `<!doctype html>
<!-- Made by scripts/site/embedPage.mjs: change the words there. -->
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Meno in a web page</title>
<meta name="description" content="${escape(says)}">
<meta name="color-scheme" content="light dark">
<meta name="theme-color" content="#f6fafc" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#0e1217" media="(prefers-color-scheme: dark)">
<link rel="icon" href="../assets/favicon.svg" type="image/svg+xml">
<link rel="canonical" href="${SITE_URL}embed/">
<link rel="stylesheet" href="../style.css">
${line(HERE)}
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
      <a href="https://github.com/kfchem/meno">GitHub</a>
    </nav>
  </div>
</header>

<main class="wrap doc">
  <span class="eyebrow">For your own page</span>
  <h1>Meno in a web page.</h1>
  <p class="lead">${escape(says)}</p>
  <p>Each needs Meno's script, once in the page. How to get it, and all that can be written: <a href="../manual/#web-pages">the manual's page</a>.</p>
  <pre class="lines" tabindex="0"><code>${escape(line(script))}</code></pre>
${SHOWN.map(
  ({ id, title, says: words, html }) => `
  <section aria-labelledby="${id}-h">
    <h2 id="${id}-h">${escape(title)}</h2>
    <p>${escape(words)}</p>
    <div class="shown">
${html}
    </div>
    <pre class="lines" tabindex="0"><code>${escape(html)}</code></pre>
  </section>`,
).join("\n")}
</main>

<footer>
  <div class="wrap">
    <svg class="foot-mark" viewBox="0 0 2464 399" role="img" aria-label="Meno"><use href="../assets/wordmark.svg#mark"/></svg>
    <p>Meno is pre-alpha: its interface and the files it saves may change without notice. It is free and open source under the Apache License 2.0, at <a href="https://github.com/kfchem/meno">github.com/kfchem/meno</a>.</p>
  </div>
</footer>
</body>
</html>
`;
}

/** How an author writes where Meno's script for web pages is: the one place it is said, for the manual and this page. */
export const scriptNamed = () => JSON.parse(readFileSync(new URL("site/manual/contents.json", ROOT), "utf8")).script;

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  writeFileSync(fileURLToPath(new URL(PAGE, ROOT)), embedPage(scriptNamed()));
  console.log(`${PAGE}: written`);
}
