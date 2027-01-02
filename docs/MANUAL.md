# The manual

Meno's manual is part of the website, at
[kfchem.github.io/meno/manual/](https://kfchem.github.io/meno/manual/): how
to install Meno, and how to work in it, a part at a time. Every page is
there in English and in Japanese, and Japanese is not a translation added
after: a page goes up in both languages or not at all.

## Where it lives

| | |
|---|---|
| `site/manual/contents.json` | the languages; the pages, in order; the words of the frame around them (the bar, the column of pages, the footer) in each language |
| `site/manual/pages/<language>/<page>.md` | the pages, `index.md` the contents' own words |
| `site/manual/pictures/<page>/` | the pictures of a page, WebP, the same in every language |
| `site/manual/manual.css`, `manual.js` | the look, and the language switch |
| `scripts/site/manual.mjs` | the build |
| `scripts/site/manual.test.mjs` | its tests, and the build of the real pages |

Japanese text belongs in the repository here alone: in the pages under
`site/manual/pages/ja/` and in the Japanese words of `contents.json`.

## The front door and the switch

`/manual/` sends the reader on at once to `/manual/en/` or `/manual/ja/`:
the language they chose before, if they did, or else the first of their
browser's languages the manual has, or else English. A page's name after
`#` goes on to that page (`/manual/#installing`), which is how the
website's own page links to one. Without script it shows both languages.

Every page has the switch at the top right, each language named in itself. It goes to
the same page in the other language, at the same section - both languages
give their sections the same ids - and keeps the choice for the next visit
(`localStorage`, nothing else). Each page names its other language to search
engines (`hreflang`).

## Writing a page

A page is added to `contents.json` and written in both languages, with the
same sections, in the same order, under the same ids. The build refuses a
page one language has and the other has not, and sections that differ
between the two.

What the manual's Markdown is - anything else is refused, saying where:

- the page's title, `# Title`, first and once;
- sections, `## Heading {#id}` and `### Heading {#id}`, each with its id;
- paragraphs, lists (`- ` or `1. ` at each item, numbered in order, a line
  carried on indented by two spaces or more) and notes (`> ` at each line),
  each block between blank lines;
- examples, from a line ```` ```html ```` to a line ```` ``` ````, shown as they are, the same in
  every language; `{{script}}` in one is where Meno's script for web pages is,
  said once, as `script` in `contents.json`;
- pictures, `![what it shows](name.webp)`, a line of its own: a file of
  `site/manual/pictures/<page>/`, 1760 pixels wide as the others; one on no page
  is refused;
- within them, `` `code` ``, `*italic*`, `**bold**`, and links: to
  `https://...`, to another page by its name and a section if wanted
  (`installing#mac`), to a section of the same page (`#mac`), and to the
  website's own page (`/`, `/#download`). A link to nothing is refused.

The first paragraph says what the page is about: it stands under the title,
and it is the page's description in the contents and to search engines.

What a page says:

- What Meno does as it is, checked by running it - never copied from the
  design documents in `docs/` or the decisions in them.
- Plain words, one thing to do in a sentence, steps numbered.
- The names of things on screen exactly as the window shows them: in
  *italic* in English, in Japanese corner brackets in Japanese. Meno's own
  words are English in both languages, as Meno shows them. The words of
  Windows, macOS and the browser are the system's own: in Japanese, the
  Japanese system's, with the English after them in brackets (*Open
  Anyway* after macOS's Japanese for it).
- No characters that show differently from one system to another (circled
  numbers, Roman numerals as one character, half-width katakana and the
  like): the build refuses them.

## Building it

```
node scripts/site/release.mjs site _site
node scripts/site/manual.mjs site/manual _site/manual
python3 -m http.server --directory _site
```

then <http://localhost:8000/manual/>. The pages link to folders, so open
them through a server, not as files. `release.mjs` asks GitHub for the
latest release; without the network it leaves the website's page without
one, and the manual does not mind.

`npm test` builds the real pages along with the tests, so a page the build
would refuse fails there - and in CI, on every pull request.

## Sections made from the code

The page for agents (`agents`) says what a session of a program outside
Meno may do. Two of its sections are not written by hand: *The tools*
(`#tools`) is made from `outsideTools()` (`conversation/outside.ts`) - what
a session is told first, then each tool with its words and its form, as
the program is given them in `tools.json` - and *When it is not joined*
(`#answers`) from the backend's answers given in place of one
(`src-tauri/src/entrance.rs`). In each, the heading and the first
paragraph are the page's own words, in its language; what follows, to the
next section, is made by `scripts/site/agents.ts`, the same in both
languages, the tools' and the answers' words in English, as the session is
given them. After a tool or an answer changes, run

```
npm run manual-agents
```

and commit the pages; `scripts/site/agents.test.ts` fails until they are
made again, and reads the tools back from each page to check them against
`outsideTools()`: the same names in the same order, the same properties,
the same ones required. The page names no program: how to register the
command in one is on the plugin's own page.

## The website's page for agents

`agents/` on the website (`site/agents/index.html`) is the one address a
person sends an agent: what it can do in the app, how it is joined, what it
never does, and what it can make from files without the app.
`site/llms.txt` is its twin in plain text: what Meno is, and the few links.
Both are made by `scripts/site/agentsSite.ts` from one source and committed
as made - the website is built without installing anything - so their words
are changed there, never in the two files. The tools' names come from
`outsideTools()`, each with a short line written in the script, and *What it
never does* from the English manual's page for agents. The same
`npm run manual-agents` writes them, and `scripts/site/agentsSite.test.ts`
fails until it has been run: a tool added or taken away, a line without its
tool, the manual's list changed, or a file edited by hand. The page is in
English, as the website's front page is, which links to it from its foot.

## The page on Meno in one's own web page

What `web-pages` says of `<meno-workspace>` is held to the element itself: its
examples are taken out of the page's text, opened in a browser and worked in
(`npm run browser-examples`, [scripts/browser](../scripts/browser/README.md)), and
the list at its end is compared with the element's source (`webPages.test.ts`). An
example added there needs what is held of it in `scripts/browser/examplesHeld.ts`.
With a folder after `--`, the same command takes the page's pictures again.

## The website's page of elements

`embed/` on the website (`site/embed/index.html`) shows five elements at work, each
with its lines. It is made by `scripts/site/embedPage.mjs`, the element and the
lines from one text, and committed as made; its files by `scripts/site/shownFiles.ts`.
It takes the element's script from `meno/` on the website: the package's folder as
`npm run build-web` builds it, put there by the website's build. Without that folder
the page has its words and lines, and nothing in the elements' places.

## Finding it

Every page names its own address (canonical) and the same page in the other
language (hreflang), and has a title and a description of its own. The
website's `site/sitemap.xml` lists all of them; there is no robots.txt, as
crawlers read one only at a host's root, so the sitemap goes to the search
engines through their own consoles. The sitemap is written from the manual's build: after adding or
renaming a page, run

```
node scripts/site/sitemap.mjs
```

and commit the result; `sitemap.test.mjs` fails until it is up to date. The
home page carries its structured data (schema.org `SoftwareApplication`) in
`site/index.html`.

## Publishing

The Pages workflow (`.github/workflows/pages.yml`) builds the website, then
the manual into it (`_site/manual/`, in place of its sources), whenever
`site/` or the build changes on main, and when a release is published.

## How do I...?

A gallery of what Meno makes (`/manual/<language>/how-to/`), each opening
on the steps that make it, from the very first click: for each step its
words, then a picture of the window with the spot marked - the ring Meno's
own guides draw round a part - shown near the spot, its words readable, and
opening out to the whole window when clicked, or from the keyboard (Enter
or Space).

| | |
|---|---|
| `contents.json`, `howTo` | the pages, in the gallery's order |
| `site/manual/how-to/<page>/en.md`, `ja.md` | the words: the title, a paragraph on what it makes, and the steps, numbered, each beginning with its `{#id}` |
| `site/manual/how-to/<page>/steps.json`, `shots/` | the recording: each step's id, picture and mark, the result, what the page needs, and which Meno the pictures are of |
| `scripts/gui/tutorials/<page>.ps1` | the script it is recorded from |

The pictures and marks are never made by hand: they are recorded from the
script by the GUI harness on a Mac, which finds each spot by the name the
window gives it (`scripts/gui/README.md`, *Recording a how-to page*), and
recorded again whenever the window changes. The words are written here, in
both languages, and a recording never touches them. The build refuses words
whose steps are not the recording's - the same ids, in the same order - and
a recording whose pictures are not there, or whose marks are not what a mark
of their kind holds: a number that is not one, a step with no mark, a path
of fewer than two points; each said by its step. A step's id is one of its
own on the page: no section's, and not `page`, the page's own content's.

A question about the network is the reader's to answer, never a run's: its
yes (*Set up* on the card Meno shows as it first starts, *Allow and
download*) is recorded with `-NotDone` and left, answered no, and the steps
after it are recorded where it was already answered. The harness's guard
stops a run before any input that would answer one yes.

The pages list only the names in `howTo`: a tutorial not listed is not
built, and its files are not kept in the repository until it is recorded.
