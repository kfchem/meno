# Figures from files

How to have Meno make figures of structures, pictures of molecules in 3D and whole workspaces from files, by a list written in advance, for a report with many of them or for a program that writes one.

The figures are drawn by the same code as Meno's page, so they look as the page does. Nothing is clicked: what to make stands in a manifest, a text file in JSON that names the files and says what to do with each. It can be written by hand or by a program, kept beside the files, and run again when they change.

## What it needs {#needs}

These are commands of Meno's source code, not of the installed app.

1. Install [Node.js](https://nodejs.org/) 22 or later.
2. Get Meno's source code from [github.com/kfchem/meno](https://github.com/kfchem/meno).
3. In its folder, run `npm install` once.

Pictures in 3D also need a browser of the Chromium family on the computer, such as Chromium, Google Chrome or Microsoft Edge. `npm run still -- --check` says whether one is found and can draw.

## Running it {#running}

In the folder of the source code:

- `npm run draw-figures -- path/to/manifest.json` draws structures, each figure an SVG file.
- `npm run still -- path/to/manifest.json` draws molecules in 3D, each figure a PNG file.
- `npm run build-document -- path/to/manifest.json` builds a workspace, a .meno file that Meno opens.

The files a manifest names, and the folder it writes to, are found from the manifest's own folder. Atoms and bonds are named by their number in their file, counted from 1.

## Figures of structures {#structures}

A small manifest, of one figure with two structures and a reaction arrow between them:

`{ "version": 1, "out": "figures", "figures": [ { "name": "scheme-1", "items": [ { "file": "1.mol", "id": "1", "arrowAfter": { "over": "H2, Pd/C" } }, { "file": "2.mol", "id": "2", "value": "85 %" } ] } ] }`

The manifest itself takes:

- `version` - the version it is written in, `1` ([What is kept](#kept)).
- `out` - the folder the figures are written to; left out, the manifest's own.
- `style` - the drawing style: `meno`, `acs1996`, `rsc`, `wiley` or `nature`; left out, `meno`. A figure may have its own.
- `figures` - the figures, each with a `name`, which is its file's name, and its `items`, which stand in a row, or in a grid of `columns` to a row.

An item takes:

- `file` - a .mol, .sdf or .rxn file; for an .sdf file, `record` says which of its records, the first if left out.
- `id` and `value` - the lines under the structure. `value` may be a list, a line for each, such as one energy by each of three methods.
- `keepLayout` - `true` draws the file's own layout; left out, Meno lays the structure out. A reaction file is always drawn as it is.
- `highlight` - `atoms` and `bonds` with a colour behind them, and the `color`, such as `#ffd400`; for several colours, a list of such parts.
- `arrowAfter` - a reaction arrow to the next item of the row, with the words `over` and `under` it.
- `links` - arrows between two atoms, each `from` one `to` another. `heads` says which ends have a head (`both`, `from`, `to` or `none`), `head` how it is drawn (`open` or `filled`), `dash` whether the line is dashed, `side` the side its arc stands on (`left` or `right`), and `color` its colour.
- `electrons` - electron-pushing arrows, each `from` where the electrons leave `to` where they go; `half`, set to `true`, moves one electron, and `color` sets the colour.

An end of an arrow is an atom's number, or one of `{ "atom": 4 }`, `{ "atom": 4, "h": true }` for the hydrogens written in that atom's label (arrows between atoms only), and, for electrons, `{ "bond": 2 }` or `{ "gap": [1, 5] }`, the gap between two atoms where a bond forms.

## Pictures in 3D {#pictures-3d}

A manifest of one picture, of a geometry in an XYZ file:

`{ "version": 1, "out": "pictures", "figures": [ { "name": "ts1", "xyz": "ts1.xyz", "distances": [[3, 9]], "noStick": [[3, 9]], "view": [3, 5, 9] } ] }`

`version`, `out` and `figures` are as above; `out` is needed here. A figure takes:

- `name` and `xyz` - the picture's name, and its XYZ file; `frame` says which frame of it, the first if left out.
- `distances` - pairs of atoms measured as Meno measures a distance: a dashed line, with its length written on its middle.
- `noStick` - pairs drawn with no stick between them, for a bond that is forming or breaking.
- `numbers` - atoms marked with their number, such as those that react; `true` marks every atom, to find which is which. They read best on balls: in `licorice`, a bond that rises toward the viewer can cover a number.
- `style` - how the molecule is drawn: `balls`, `glossy`, `outlined`, `print`, `pastel`, `modelKit`, `licorice` (Sticks) or `space`; left out, `balls`. Beside `figures`, it holds for all of them. In a large molecule, `licorice` shows every hydrogen and still leaves room to see what is behind.
- `hydrogens` - `false` leaves out the hydrogens on carbon.
- `view` - three atoms whose plane faces the reader, or two that lie left to right; left out, the molecule stands as Meno first shows its file.
- `notes` - `false` leaves out what Meno writes over a molecule in a picture, such as that its bond orders are not known. Beside `figures`, it holds for all of them.
- `dpi` - `300`, `600` or `1200`; left out, `600`.

## A workspace {#workspace}

A manifest of a workspace with a text, a structure and a molecule in 3D:

`{ "version": 1, "title": "Two ethers", "out": "report.meno", "entries": [ { "text": "aim.md" }, { "structure": "1.mol", "id": "1" }, { "molecule3d": "1.xyz", "conformers": true } ] }`

`version` is as above, and `style` is a drawing style, as for [figures of structures](#structures). `title` stands over everything; `out` is the .meno file, named as the manifest is if left out; `width` is how wide a row grows, in bond lengths, 100 if left out. `entries` are put on the page in reading order, each one of:

- `text` - a Markdown file, with the `name` it has on the page.
- `structure` - a .mol, .sdf or .rxn file, with its name `id` under it, and `record` and `keepLayout` as above.
- `molecule3d` - an .xyz file, with its `name`; `conformers`, set to `true`, makes its frames a set of conformers.
- `break` - `true`: the row ends here.

## When something is wrong {#mistakes}

A mistake stops the run and is said in words: which figure and item it is in, the field, and what the field takes. Nothing is left out without a word. A file that holds a molecule in 3D is refused as a flat structure, not flattened.

A field with a name the manifest does not have is refused too, so a slip in spelling does not pass unseen. Only `draw-figures`, given a manifest that says no `version`, passes such a field over and says so.

## What is kept in later versions {#kept}

A manifest written today is read by later versions of Meno. Its fields keep their names and what they do; new ones may be added, and leave a manifest already written as it was. Should a field ever have to change, that is a new `version`, and manifests of version 1 go on being read. A manifest that says no `version` is one of version 1.

The drawing may still change: a later Meno draws a figure as that Meno draws it on its page.

The form of each manifest is also written down as a JSON Schema, which an editor or a program can check a manifest by: for [structures](https://github.com/kfchem/meno/blob/main/scripts/figure/draw/manifest-v1.schema.json), [pictures in 3D](https://github.com/kfchem/meno/blob/main/scripts/figure/still/manifest-v1.schema.json) and [workspaces](https://github.com/kfchem/meno/blob/main/scripts/document/manifest-v1.schema.json). A manifest may name its schema in `$schema`, for the editor; Meno reads nothing from it.
