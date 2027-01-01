# Meno in your own web page

`<meno-workspace>` is Meno's own page as one element of a web page: structures, molecules in 3D and whole workspaces to look at, turn and measure and, where the page's author allows it, to edit. How to put it into a page of your own: a group's site, supporting information, teaching notes.

## What it looks like {#looks}

What stands on the page is Meno's own page, without the window round it: no toolbar, no tabs, no icon. A reader sees the structure as a picture among the words. Pointing at it is enough to work with it: the drawing can be moved, zoomed, selected and copied, and a molecule in 3D turned and measured. Nothing has to be installed.

![A web page with a structure, a molecule in 3D and a reaction scheme among its words](page.webp)

[Meno in a web page](https://kfchem.github.io/meno/embed/) shows five of them at work, each with the lines that make it.

## The least to write {#least}

The files are the package `@kfchem/meno`. Put its folder, `node_modules/@kfchem/meno` once `npm install @kfchem/meno` has installed it, on your site, beside your page, under the name `meno`. Then write one script and one element:

```html
<!doctype html>
<meta charset="utf-8">
<title>Aspirin</title>
<script type="module" src="{{script}}"></script>

<p>Aspirin is the acetate of salicylic acid.</p>
<meno-workspace smiles="CC(=O)Oc1ccccc1C(=O)O"></meno-workspace>
```

The script is written once in a page, however many structures there are; the examples below leave it out. Open the page through a server, as your site gives it: a browser loads no such script from a file opened by a double click.

Meno is under the Apache License 2.0. The licences of all that is in the package are in its folder: keep them there when you copy it.

### In a site that is built {#built}

If your site is made by a build, install the package there:

```sh
npm install @kfchem/meno
```

and import it in a script of the site:

```js
import "@kfchem/meno";
```

`<meno-workspace>` can then be written in any page that has the script. Types for TypeScript are in the package.

- The build has to follow addresses written `new URL("…", import.meta.url)`: the typefaces and the workers, in which the longer work is done, are files of their own.
- The built files have to stand on the same site as the page, as a browser starts a worker from nowhere else.

Where either is not so, use the package's folder as it is, as above.

### With the files on another site {#elsewhere}

The package's folder may also stand on another site than the page, if that site lets other sites load its files. Write the whole address of `meno-workspace.js` in `src` then, with the version in it, as the other files are found from there. What a content security policy has to name is [below](#rules).

## What to show {#given}

A SMILES, in `smiles`, is drawn as Meno draws it. The atoms of a file stay where they are.

A MOL or RXN file can be written into the page:

```html
<meno-workspace label="Ethanol">
  <script type="text/plain">
ethanol
  drawn by hand

  3  2  0  0  0  0  0  0  0  0999 V2000
    0.0000    0.0000    0.0000 C   0  0
    1.2990    0.7500    0.0000 C   0  0
    2.5981    0.0000    0.0000 O   0  0
  1  2  1  0
  2  3  1  0
M  END
</script>
</meno-workspace>
```

Or it is a file on your site, its address in `src`. This is how to show a workspace saved in Meno (`.meno`), with its schemes, words, tables, pictures, 3D structures and slides:

```html
<meno-workspace src="scheme.meno" style="width: 100%; height: 360px"></meno-workspace>
```

- `src` takes MOL, SD, RXN, XYZ and PDB files, and `.meno` files. An SD file with several molecules is gone through as in Meno.
- Meno fetches that one file, and nothing else but its own. A file on another site is shown only if that site lets other sites read it.
- `label` is what a screen reader says. Without it, that is the formula.
- What cannot be read is not drawn: a small mark at the top right says why, the pointer on it.

## Looked at, or edited {#edit}

By itself an element is looked at, and what you put there stays as it is. A reader can:

- move the drawing by a drag, and zoom with the wheel after a click on it. Until then the wheel scrolls your page, and so does a finger until a tap;
- select, and copy with ⌘C or Ctrl+C: the SMILES for a text, a picture for a document, the structure for Meno. With nothing selected, all of it is copied;
- turn a molecule in 3D, and measure distances, angles and torsion angles by choosing its atoms;
- read a text or a table in the column at the side, and go through slides with *Present*, on the right-click menu;
- click elsewhere on your page, or press Escape, to give it the keys back.

With `edit="on"` a reader can change it, with the pointer, the keys and the menus of Meno ([Drawing structures](drawing)):

```html
<meno-workspace edit="on" smiles="COc1cc(C=O)ccc1O"></meno-workspace>
```

- Your own page and your files stay as they are. What a reader draws is gone when they leave the page, unless they save it or your page takes it ([A field in a form](#form), [Buttons of your own](#buttons)).
- ⌘S or Ctrl+S saves a `.meno` file on the reader's computer. ⌘O or Ctrl+O opens a file, and so does dropping one on the element.
- Leave out `smiles` and `src` to begin with an empty page.

![An element that is edited, a bond just drawn out of its ring](edited.webp)

## The ground and the size {#look}

The ground is white. With `ground="transparent"` the structure lies on your page's own colour. Nothing else changes: black bonds stay black, so choose a light colour.

```html
<div style="background: #dcefe9; padding: 24px">
  <meno-workspace ground="transparent" smiles="CN1C=NC2=C1C(=O)N(C)C(=O)N2C"></meno-workspace>
</div>
```

- A structure is as large as in a journal, so that all on a page have bonds of one length. `zoom="1.5"` shows it at one and a half times that, and `zoom="fit"` as large as its box.
- The box is as large as the drawing. Give it another size with `style`, as anything else in a page. An element that is edited is never smaller than 240 x 180 pixels.
- `drawing-style` draws a SMILES or a file in another of Meno's styles: `acs1996`, `rsc`, `wiley` or `nature`.
- When the page is printed, a structure prints as sharp as the page's own text. A molecule in 3D, and a drawing that is being edited, print as they were last seen on the screen. A molecule in 3D that has not been scrolled to yet leaves its place blank, so scroll through the page before you print it.

## A molecule in 3D {#molecules}

A file with the atoms' places in space is shown in 3D. With `turning="on"` the molecule turns by itself, once round in 20 seconds, until the reader first presses it or uses the wheel or a key on it. It does not turn for a reader whose system asks for less motion.

```html
<meno-workspace src="adamantane.sdf" turning="on" style="width: 320px; height: 260px"></meno-workspace>
```

With `edit="on"` a reader can also set a distance, an angle or a torsion angle ([3D structures](3d)).

## A field in a form {#form}

With a `name`, the element is a field of the form around it. The form sends what is drawn as SMILES, or as a MOL file with `form-value="molfile"`:

```html
<form action="/answers" method="post">
  <p>Draw the product of the reaction of benzaldehyde with methylmagnesium bromide, after work-up.</p>
  <meno-workspace edit="on" name="product" style="width: 420px; height: 260px"></meno-workspace>
  <p><button>Send</button> <button type="reset">Begin again</button></p>
</form>
```

An element with nothing on it sends an empty value. `disabled`, on the element or on a `fieldset` round it, leaves it to be looked at only.

## Buttons of your own {#buttons}

Meno shows no buttons for opening and saving, and a phone has no keys for them. Give your page its own:

```html
<p>
  <button onclick="drawing.open()">Open</button>
  <button onclick="drawing.save()">Save</button>
  <button onclick="drawing.undo()">Undo</button>
  <button onclick="drawing.cleanUp()">Clean up</button>
</p>
<meno-workspace id="drawing" edit="on" smiles="CC(=O)Nc1ccc(O)cc1"></meno-workspace>
```

To use what is drawn, listen for `change`, which comes after each step:

```html
<meno-workspace id="shown" edit="on" smiles="c1ccccc1"></meno-workspace>
<p>SMILES: <output id="smiles"></output></p>
<script>
  const say = async () => {
    smiles.textContent = await shown.get("smiles");
  };
  shown.addEventListener("ready", say);
  shown.addEventListener("change", say);
</script>
```

- `get` gives the structure as `"smiles"`, `"molfile"`, `"sdf"` or `"rxn"`, or its picture as `"svg"`. It is a promise, refused with a sentence where there is none of that kind: a molecule in 3D is given as `"sdf"` alone.
- `smiles` and `molfile`, read by a script, are what is drawn at that moment, with no promise. They are `null` until the reader has reached into the element, and where there is none of that kind.
- `value`, set by a script to a SMILES or a file's text, shows that instead. Read, it is what was given, not what has been drawn since.

## Leaving parts out {#parts}

An element has all of Meno that a browser can run. `parts` names what it should have, and the rest is not there, neither in the menus nor by the keys:

```html
<meno-workspace edit="on" parts="drawing" smiles="OC(=O)c1ccccc1O"></meno-workspace>
```

- `drawing` is always there: structures, arrows, words and marks. The others are `molecules`, `pictures`, `files`, `texts`, `slides`, `steps` and `results`. Write several with spaces between them.
- `parts="picture"` leaves the picture alone: it is copied whole and does nothing else, and the page stays light. This suits a long list of structures.

## A picture made beforehand {#beforehand}

A molecule in 3D takes a moment to come. Until then, a picture of your own can stand in its place: write an `img` into the element. It stays until the reader points at it.

```html
<meno-workspace src="adamantane.sdf" label="Adamantane" style="width: 320px; height: 260px">
  <img src="adamantane.webp" alt="Adamantane" width="320" height="260">
</meno-workspace>
```

An SVG exported from Meno can be written into the element in the same way. It is there before any script has run, and also where scripts are off. With the structure beside it, in `smiles` or `src`, the reader can work with it as well.

## If your site has strict rules {#rules}

Meno needs no `unsafe-eval`, and keeps nothing in the reader's browser. If your site sends a content security policy, this one is enough where Meno's files are on the same site:

```policy
default-src 'self'; script-src 'self' blob:; worker-src 'self' blob:; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'
```

- `'unsafe-inline'` is there for the sizes written in `style` in the examples of this page. Leave it out if you give the elements their sizes in a style sheet of your site.
- Keep the files on your own site if you can. From another site, they have to come with the header `Access-Control-Allow-Origin`, and the policy has to name that site under `script-src`, `font-src` and `connect-src`.
- Meno lays out large structures in a worker, beside the page. Where the policy forbids workers, it does so in the page itself: the drawing is the same.
- A page whose policy has `require-trusted-types-for 'script'` shows no structure. The element shows its small mark, and the mark's tip gives the browser's reason.
- Keep the package's folder whole, with its files' names as they are: each finds the others from where it is.

## What is not there {#not-there}

Some of Meno needs a program on the computer, and is in the app only:

- plugins and what they do, such as making a 3D structure from a drawing, and looking up a name that Meno does not read itself;
- running calculations, and conversations with an assistant;
- PDFs. In a workspace that holds one, its sheet keeps its place, blank, with its name. A copy saved from the page does not hold the PDF itself.

*Settings*, the tabs and the title bar are not there either. A talk is given on one screen: there is no presenter's view.

## Browsers {#browsers}

The element is tried in Google Chrome on a computer, with every example on this page. It has not been tried in Safari, in Firefox or on a phone: look at your page there before you rely on it.

## All that can be written {#names}

- **Attributes:** `smiles`, `src`, `label`, `edit`, `ground`, `zoom`, `drawing-style`, `turning`, `parts`, `name`, `form-value`, `disabled`.
- **In a script, to read and to set:** `value`, and every attribute by its name: `smiles`, `src`, `label`, `edit`, `ground`, `zoom`, `drawingStyle`, `turning`, `parts`, `name`, `formValue` and `disabled`. To read alone: `molfile`, `empty`, and `ready`, a promise settled once what was given is shown.
- **In a script, to call:** `get`, `copy`, `open`, `save`, `undo`, `redo`, `clear`, `cleanUp`. A browser lets `copy`, `open` and `save` work only from a reader's press, such as a click on a button. `open` and `save` need `edit="on"` and, where `parts` is written, `files` among them.
- **Events:** `ready`; `change`, after each step, with the number of structures in `detail.structures` and whether there is none in `detail.empty`; `editchange`, when `edit` changes, with what it is now in `detail.edit`; `error`, with a sentence on what went wrong in `detail.said` and its kind in `detail.code`: `structure`, `file` or `part`, a part of Meno that could not be loaded.
