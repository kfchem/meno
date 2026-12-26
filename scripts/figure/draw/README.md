# Figures of structures drawn from a manifest

A development script, beside the round trip's: it draws a figure - several
structures in a row or a grid, a caption under each, a reaction arrow with
words over and under it, atoms and bonds highlighted, arrows between atoms and
electron-pushing arrows - as SVG, with Meno's own drawing code and without the
app. The use is a report's figures and tables of structures.

It is not part of the app. Its manifest is a promised interface: one written
today is read by later versions of Meno too (*The version*, below).

## Running it

From the repository's root, with the dependencies installed (`npm install`):

    npm run draw-figures -- path/to/manifest.json

The path is taken from where the line is typed; the run ends with status 0
where it went well, otherwise not 0, with the reason written. The environment
variable `MENO_DRAW_MANIFEST` still works where no path is given. It runs under Vitest, as the round trip's stages do, so that the
app's modules load as they do in its tests. Each figure is written as
`<name>.svg` in the manifest's `out` folder, and the run writes under its name
what each of its arrows between atoms ties (*Arrows tied to atoms*, below). As
in Export, each SVG carries the letters it uses of the typefaces Meno ships
(IBM Plex Sans), so it looks the same on a computer without them.

## The manifest

    {
      "version": 1,
      "style": "meno",
      "out": "figures",
      "figures": [
        {
          "name": "table-1",
          "columns": 3,
          "items": [
            { "file": "1a.mol", "id": "1a", "value": "85 %" },
            { "file": "1b.mol", "id": "1b", "value": "72 %", "highlight": { "atoms": [4], "bonds": [3], "color": "#ffd400" } },
            { "file": "1c.sdf", "id": "1c", "record": 2, "keepLayout": true }
          ]
        },
        {
          "name": "figure-3",
          "items": [
            { "file": "3.mol", "id": "3", "keepLayout": true, "links": [{ "from": 4, "to": 3 }, { "from": { "atom": 6, "h": true }, "to": 1, "heads": "to" }] },
            { "file": "4.mol", "id": "4", "electrons": [{ "from": 1, "to": { "gap": [1, 2] } }, { "from": { "bond": 1 }, "to": 3 }] }
          ]
        },
        {
          "name": "scheme-1",
          "style": "acs1996",
          "items": [
            { "file": "1a.mol", "id": "1a", "arrowAfter": { "over": "Pd/C, H2", "under": "rt, 2 h" } },
            { "file": "2a.mol", "id": "2a" }
          ]
        }
      ]
    }

Paths are from the manifest's folder.

- `version`: the version the manifest is written in, 1; left out, it is 1.
- `style` (manifest, and a figure's own over it): a style preset's id as the
  app's styles list has them (`meno`, `acs1996`, `rsc`, `wiley`, `nature`); the
  first where none is given.
- `out`: the folder the SVG files go to, from the manifest's folder.
- A figure: `name` (the file's name: letters, digits, `_`, `-`, `.`), `items`, and
  `columns` to put the items in a grid of that many to a row; without it they stand
  in one row.
- An item: `file` (.mol, .sdf or .rxn), `id` and `value` (the caption's lines,
  centred under the structure), `record` (an .sdf file's record, from 1; the
  first unless said), `keepLayout`, `highlight`, `arrowAfter`, `links` and
  `electrons`.
- `id` is the caption's first line, `value` the next, each a text or a number.
  `value` may be a list, a line for each: one energy by each of three methods,
  say.
- `highlight`: `atoms` and `bonds`, by number from 1 in the file's order (a MOL
  file's atom block and bond block; in an .rxn file, its molecules one after the
  other), and `color` (#rrggbb; yellow where not given). For more colours than
  one, a list of them, each part in its own:
  `"highlight": [{ "atoms": [1, 2], "color": "#ffd400" }, { "atoms": [5], "color": "#9ecbff" }]`.
  An atom or a bond in two colours is refused.
- `arrowAfter`: an arrow from this item to the next one of a row, with its words
  `over` and `under` it. The arrow is as long as the canvas draws it for
  its words, three bonds at the least and twelve ems of the labels at the most;
  words too long for it then go into lines (docs/EDITOR-2D.md, *Text*). Arrows are for
  rows: an item of a grid, or the last item of a row, cannot have one.

### The version

The manifest's form is written down in `manifest-v1.schema.json`, a JSON Schema,
and the script checks a manifest by that file. A field of version 1 keeps its
name and what it does from one version of Meno to the next, and a manifest that
says no version is read as version 1, for good; docs/MANIFESTS.md says what is
kept and what is not. An editor that checks JSON by a schema finds it where the
manifest names it, in `"$schema"`: Meno reads nothing from that field.

A field the form does not have is refused by name. In a manifest that says no
version it is passed over, as it was before there was one, and the run says so.

### Arrows tied to atoms

An item's `links` and `electrons` are arrows tied to its own atoms, as Meno's
page has them (docs/REFERENCES.md, *Relations*), each `{ "from": end, "to": end }`
with what is chosen of it. An end is named by number from 1 in the file's
order, as a highlight's atoms and bonds are:

- an atom: its number, or `{ "atom": n }`. A drawn H is an atom of the file,
  so which of two H's an arrow ends on is the one drawn with that number;
- the H's written in an atom's label - the H of OH, NH2 - as `{ "atom": n, "h": true }`,
  on a label that writes one;
- a bond, `{ "bond": n }`;
- the gap between two atoms where a bond forms, `{ "gap": [a, b] }`.

`links` are arrows between atoms: from one atom, or the H's written in its
label, to another (never a bond or a gap). What may be chosen: `heads` - `both`
unless set, or `from`, `to`, `none`; `head` - `open` unless set, or `filled`;
`dash` - `true` for a dashed line; `side` - `left` or `right` of the line from
`from` to `to`, where its arc stands (unset, as Meno lays it); and `color`
(#rrggbb; unset, the bonds' ink).

`electrons` are electron-pushing arrows: from where electrons leave - an atom's
lone pair, or a bond - to where they go - an atom, a bond or a gap (never the
H's written in a label). What may be chosen: `half` - `true` for one electron,
a half head - and `color`.

Each is laid and drawn by the code the canvas lays and draws the same arrow
by, so the figure's arrow is the one the page shows for the same drawing with
the same arrow drawn on it. An arrow between atoms that a MOL or SD file holds
(Meno writes one as data on its two atoms) is drawn too, before the
manifest's, as opening the file in Meno shows it.

For each arrow between atoms, the run writes what it ties in the words the
page's tip says of it: each end by its atom's number in its structure - a
one-structure file's own numbering - and, of a drawn H that is one of two
plain H's on its atom, which it is, pro-R or pro-S, read from the wedges as
the page reads it (docs/REFERENCES.md, *What a reference names*). Two H's
drawn flat are not told apart:

    figure-3.svg -> /path/to/figures
      item 1 ("3"): pro-R H on C1 - O3
      item 1 ("3"): H on O6 - C1

Two H's on one atom drawn on a wedge and a hash are drawn with `keepLayout`:
Meno's own layout lays out no drawing whose wedge says nothing it can keep,
and the run stops and says so.

## What it does

- Every structure is drawn at one bond length, the style's: a file's own scale is
  not kept (the reader makes a file's mean bond length the drawing's), so a file
  drawn small and one drawn large come out alike.
- Without `keepLayout`, Meno lays each structure out itself, as the app does for a
  file opened. With it, the file's coordinates are kept as they are, scaled
  and shifted and nothing else. An .rxn file is always drawn as it is: its
  own layout, arrow and plus signs.
- The items of a grid stand in cells as wide as the widest item and as tall as the
  tallest; the captions all lie at the one level under a row's structures, each
  centred on its own.
- An item's size is its structure's with its arrows tied to atoms: an arc laid
  outside the skeleton keeps clear of the next item and of the caption.
- A mistake stops the run with a message naming the figure and the item: in the
  manifest, the field, what it takes and what it was given, before any file is
  read; in a file, what is wrong with it - it is missing, it has no such atom,
  bond or record, it is not a flat structure:

      figure "f", item 1 ("1a"): "columns" is not a field here; the fields are file, record, keepLayout, id, value, highlight, arrowAfter, links, electrons.
      figure "f", item 2 ("1b"): "color" of "highlight" takes a colour written #rrggbb, not "red".
      figure "f", item 2 ("1b"): arrow 1 of "links", its "to": atom 9 is not in the file, which has 5 (numbered from 1).

  Nothing is skipped without saying so.

## What it does not do

- It does not write PNG or PDF: only SVG, so that no dependency is added. Turn the
  SVG into either with a tool of your own.
- It does not read SMILES: its input is files.
- It does not turn a structure onto a reference structure.
- A 3D file (a molfile with depth, an XYZ file) is refused, not drawn.

Fonts: the SVG's texts name the style's typeface, then Arial and Helvetica; a
viewer without the first draws a metric match or what it has. Captions are centred
by Meno's own measure of the text.

## Tests

`npx vitest run scripts/figure/draw` (they are part of the whole run). Their
answers are worked by hand, in their comments, from small molfiles typed in
`fixtures.ts`. Those of arrows tied to atoms (`arrows.test.ts`) also lay the
same arrow on the same file opened on a page, by the page's own calls, and
find the canvas's lines and heads in the SVG. Those of the manifest's form,
every field once right and once wrong, are with the other scripts' in
`scripts/figure/manifest.test.ts`.
