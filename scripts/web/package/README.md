# @kfchem/meno

Chemical structures, molecules in 3D and whole workspaces in any web page, to
look at or to edit. It is the page of [Meno](https://kfchem.github.io/meno/),
a desktop workspace for chemists, as one custom element, `<meno-workspace>`:
what it draws is what the app draws.

## In a site that is built

```sh
npm install @kfchem/meno
```

```js
import "@kfchem/meno";
```

in a script of your site makes the element known, and `<meno-workspace>` can
then be written in any page that has the script:

```
<meno-workspace smiles="CC(=O)Oc1ccccc1C(=O)O"></meno-workspace>
```

The build has to follow addresses written `new URL("…", import.meta.url)`, as
Vite does: the typefaces and the workers, in which the longer work is done, are
files of their own. The built files have to stand on the same site as the page,
as a browser starts a worker from nowhere else. Where either is not so, use the
package's folder as it is:

## In a page without a build

Put the package's folder, `node_modules/@kfchem/meno` once it is installed, on
your site, here under the name `meno`, and write one script and one element:

```html
<!doctype html>
<meta charset="utf-8">
<title>Aspirin</title>
<script type="module" src="meno/meno-workspace.js"></script>

<meno-workspace smiles="CC(=O)Oc1ccccc1C(=O)O"></meno-workspace>
```

Open the page through a server: a browser loads no module from a file opened
by a double click. The files may also stand on another site than the page, if
that site lets other sites load them. Write the whole address of
`meno-workspace.js` then, with the version in it, as the other files are found
from there.

## What to show

- `smiles="CCO"`: a structure, laid out as Meno lays one out.
- `src="files/caffeine.mol"`: a file of your site: a molfile, an SD file, an
  RXN file, a molecule in 3D, a Meno workspace.
- `<script type="text/plain">` inside the element: the same as text.

## Looking and editing

A visitor can look closer at what is shown, turn a molecule in 3D and copy it.
With `edit="on"` they can change it too, on the same page as in the app:

```html
<meno-workspace id="drawn" edit="on" smiles="CCO" label="Ethanol" style="width: 480px; height: 320px"></meno-workspace>
<output id="written"></output>
<script type="module">
  const drawn = document.getElementById("drawn");
  drawn.addEventListener("change", async () => {
    document.getElementById("written").textContent = drawn.empty ? "" : await drawn.get("smiles");
  });
</script>
```

`get` gives the drawing as `"svg"`, `"smiles"`, `"molfile"`, `"sdf"` or
`"rxn"`. With a `name`, the element is a field of the form around it. Types
for TypeScript are in the package; the [manual](https://kfchem.github.io/meno/manual/)
has the rest.

## Size

What a page loads, compressed, without the typefaces:

- a structure from a SMILES, as a picture: 0.6 MB;
- once a visitor can look closer or edit: 2.5 MB in all;
- more as it is needed: copying, cleaning up, 3D work and the like are files of
  their own.

`parts="picture"` keeps an element to its picture, for a long list or a page
that must stay light.

## Licence

Apache License 2.0. The packages and typefaces built into the files keep their
own licences, in `THIRD-PARTY-NOTICES.txt` and the files it names. Leave them in
the folder when you copy it.
