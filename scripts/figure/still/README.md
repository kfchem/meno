# A still picture of a molecule in 3D

A development script, not part of the app. Its manifest is a promised
interface: one written today is read by later versions of Meno too (*The
manifest*, below). It gives one frame of an XYZ file as the picture Meno
itself draws of a molecule in 3D, as a PNG: lit balls and sticks with their
shading and shadow, chosen atom pairs measured as Meno measures them (a
dashed line, its distance written), seen from a view chosen by atoms. For a
report: a transition state with its forming bonds dashed and their lengths
shown, turned so that the reacting atoms are not hidden.

```
npm run still -- path/to/manifest.json      # draws the figures
npm run still -- --check                    # reports on the browser; draws nothing
npx --no-install vitest run --config scripts/figure/still/vitest.config.ts      # its tests
```

The manifest's path is taken from where the line is typed (`STILL_MANIFEST`
still works where no path is given). The run ends with status 0 where every
figure is written, otherwise not 0, with the reason written.

`--check` says, without drawing: the places it looked for a browser and the
one it found; whether that browser starts; whether it could make its
sandbox (the sandbox is never turned off); and the WebGL renderer a page in
it gets. It ends with status 0 only where a run could draw here.

It needs Node 22 or later and a browser of the Chromium family already on
the machine (Google Chrome, Chromium, Microsoft Edge, Brave). It looks for
one where the environment variable `STILL_BROWSER` says (and nowhere else,
then), else in the usual places, in this order: the Applications folders on
macOS; the program folders on Windows; on Linux `/opt/google/chrome/chrome`,
then the names of the common browsers on the PATH, then the caches of the
common headless-browser tools in the home folder, newest version first -
`~/.cache/ms-playwright/*/chrome-linux*/chrome`, then
`~/.cache/puppeteer/chrome/*/chrome-linux64/chrome`. With none found it stops
and says which variable to set.
It never downloads anything. Its test that draws a picture is skipped, and
says why, where there is no browser.

## How the picture is made

There is no second drawing here. The script builds a small page with Vite
(`page/entry.ts`) from the app's own picture code, serves it on the
loopback, and opens it in the browser started without a window, with a
throwaway profile folder and its debugging port on the loopback only. Each
figure is handed to the page over the DevTools protocol (Node's own
WebSocket); the page makes the PNG a copy of molecules in 3D alone puts on
the clipboard - the same calls, in the same order: the drawing laid out,
the molecule drawn by WebGL as the canvas draws it (large pictures in tiles,
as the app draws them), and the measured distances' values drawn over it by
the code the canvas draws them with: the same chip, as large and where the
canvas puts it.
The browser is then ended by its process id and its profile folder deleted,
on an interrupt (Ctrl-C, or a signal to end) too. The folder's removal is
tried again for a few seconds, as the browser may write a last file just
after it has ended; if it still cannot be removed, the run says so as a
warning with the folder's path and goes on, so the pictures are written all
the same.
Where the browser does not start, the whole of its error output is looked
through: if it could not make its sandbox, the run says that this machine does
not let it, and that a browser installed from its maker's system package
works where a copy in a home folder is refused; the sandbox is never turned
off by the script.
Where the page has no WebGL, or Meno does not draw the picture, the run
stops and says why, with the options the browser was started with; it never
gives another drawing instead.

The browser is started with these options (browser.ts `BROWSER_OPTIONS`):

- `--headless`: the new headless mode, with no window and no screen needed.
- `--use-angle=swiftshader` and `--enable-unsafe-swiftshader`: WebGL by the
  browser's own software GL. Without them a browser on a machine with a GPU
  gives the page its GPU, but one with no GPU or no screen may give it no
  WebGL at all; with them the picture is drawn the same way on any machine.
  The run says which WebGL the page has.
- options that keep the browser's own traffic off the network (no
  background networking, component updates, sync, extensions or pings).

`STILL_GL=gpu` starts the browser without the two software-GL options, so
that the page draws on the machine's GPU where the browser gives it one.
Both ways run the same drawing code; the software drawing is the default so
that one machine's picture equals another's.

## The manifest

One JSON file. `out` is the folder the pictures are written to, and each
`xyz` is a path - both relative to the manifest. A figure is written as
`<out>/<name>.png`. `version` is the version the manifest is written in, 1;
left out, it is 1.
`notes` and `style` may also stand at the manifest's top, beside `out` and
`figures`, to say it of every figure; a figure's own wins.

```json
{
  "version": 1,
  "out": "pictures",
  "figures": [
    {
      "name": "ts1",
      "xyz": "ts1.xyz",
      "frame": 1,
      "distances": [[3, 9], [5, 11]],
      "noStick": [[3, 9]],
      "numbers": [3, 9, 5, 11],
      "style": "balls",
      "hydrogens": true,
      "view": [3, 5, 9],
      "notes": false,
      "dpi": 600
    }
  ]
}
```

- `name`, `xyz`: as above. A name is a file name, without a folder.
- `frame`: which frame of the file, counting from 1; the first where left out.
- `distances`: pairs of atoms measured as Meno measures a distance: a
  dashed line, in depth among the atoms, and the distance in the unit and
  decimals Meno writes it in, on its chip where the canvas places it: on the
  middle of its own line, or, where another value is there already, just off it.
- `noStick`: pairs whose own stick is left out, so that only the dashed line
  shows. An XYZ file has no bonds: they are found by distance, so a pair
  that is forming or breaking may come out bonded.
- `numbers`: the atoms marked with their number, on them, as Meno shows atom
  numbers: a list of them - those that react, say, so that the text can speak of
  them - or `true` for every atom, to find which is which. A number too small to
  read in the picture, or with no room on its atom, is left out as Meno leaves it
  out, and the run says how many were. In Sticks a number stands where the sticks
  meet, and one that rises toward the viewer can cover it: a style with balls
  keeps it clear.
- `style`: how the molecule is drawn, one of Meno's styles in 3D: `balls` (Ball
  and stick, where left out), `glossy`, `outlined`, `print` (greys, for black and
  white), `pastel`, `modelKit` (Model kit), `licorice` (Sticks) or `space`
  (Space-filling). In a large molecule `licorice` keeps every hydrogen and still
  shows what is behind it: each is the end of a thin stick, not a ball.
- `hydrogens`: `true` (the default) draws every atom. `false` leaves out the
  hydrogens on carbon, as a look of Meno's can. Hiding hydrogens can mislead
  a reader about the molecule - how crowded an atom is, which way a group
  points, whether a carbon is a methyl or a methylene - so leave them in
  unless the picture is only for the heavy atoms; `"style": "licorice"` makes
  room without leaving any out. A number asked for on a hydrogen that is left
  out is refused; a distance to one is not drawn, and the run says so.
- `view`: three atoms - their plane faces the eye, the first two lying left to
  right, the third above that line; or two atoms - that pair lies left to
  right, and the rest of the molecule is spread as wide as it can be up and
  down; or none - as Meno first shows the file when it is opened, along the
  principal axes of its atoms as the file first has them, a symmetric one
  turned from there so that no atom hides another (docs/WORKFLOWS.md).
- `notes`: `true` (the default) writes what Meno says over a molecule in a
  picture made of it (see below); `false` leaves those notes out of the
  picture, the molecule and its measured values drawn as before.
- `dpi`: the picture's resolution, one of those Settings offers for a copied
  picture: 300, 600 or 1200; Settings' own, 600, where left out. The
  picture's size is the molecule's at the drawing style's own scale, as a
  copied picture's is (lower, as Meno makes it, only where it would be very
  large).

`margin` and `box` are refused: the picture is framed as Meno frames a
copied picture, round what it draws with a small margin of its own, and is
transparent round the molecule.

The manifest's form is written down in `manifest-v1.schema.json`, a JSON
Schema, and the script checks a manifest by that file: a field it does not
have, or one given what it does not take, is refused by name, with what it
takes. A field of version 1 keeps its name and what it does from one version of
Meno to the next, and a manifest that says no version is read as version 1, for
good; docs/MANIFESTS.md says what is kept and what is not. An editor that
checks JSON by a schema finds it where the manifest names it, in `"$schema"`:
Meno reads nothing from that field.

Atoms are numbered from 1, in the file's order, as they are counted in the
file. An atom number or a frame the file does not have, or a file that cannot
be read, stops the run with an error that names the figure and the number.

## What the picture is

The style is a new workspace's own (its drawing style and its styles in
3D), but for the `style` asked for. What Meno says over a molecule in a picture made of it is said here
too, unless `notes` is `false` - that its bond orders are not known (an XYZ
file has none), that its hydrogens on carbon are hidden. Sticks from an XYZ file show which atoms are
joined, not bond orders. Unlike a picture Meno copies, the PNG carries no record of
the structure to be pasted back: it is a still for a report, and a record
made outside a workspace from an XYZ file could pass for one Meno kept.
