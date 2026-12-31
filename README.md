<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="site/assets/wordmark-dark.svg">
    <img src="site/assets/wordmark-light.svg" alt="Meno" height="44">
  </picture>
</h1>

A workspace for chemists. Draw a molecule, see it in three dimensions, look
through its conformers, run calculations on it, and keep the paper you are
reading beside it, all on one page. Meno is meant to make these one continuous
line of thought rather than separate tasks in separate tools - see
[what Meno is for](docs/PURPOSE.md).

Website: <https://kfchem.github.io/meno/>

**Status: pre-alpha.** The interface and the files Meno saves may change from
one version to the next.

## Download

Download Meno from the [latest release](https://github.com/kfchem/meno/releases/latest),
under *Assets*. Pick the file for your computer:

| Computer | File | Needs |
| --- | --- | --- |
| Windows | `Meno_<version>_x64-setup.exe` | Windows 10 or 11, 64-bit (x64) |
| Mac | `Meno_<version>_aarch64.dmg` | A Mac with Apple silicon (M1 or later), macOS 13 or later |

The other files in a release (`latest.json`, `Meno_aarch64.app.tar.gz` and the
`.sig` files) are what Meno downloads when it updates itself; you do not need
them. There is no build for Intel Macs or Linux.

The [manual](https://kfchem.github.io/meno/manual/) goes through installing
too, in English and in Japanese.

### Windows

1. Download `Meno_<version>_x64-setup.exe` and open it.
2. If Windows says it protected your PC, choose *More info*, then *Run anyway*.
   Windows says this because Meno's installer is not signed with a
   certificate it knows.
3. The installer asks nothing. A small window shows while it installs Meno
   for your user account alone, so it needs no administrator's password,
   and Meno opens when it is done.
4. Afterwards, open Meno from the Start menu or the desktop.

### Mac

1. Download `Meno_<version>_aarch64.dmg` and open it.
2. Drag Meno into the Applications folder.
3. Open Meno from Applications. The first time, macOS says it could not verify
   that Meno is free of malware. Choose *Done*.
4. Open System Settings, then Privacy & Security. Under Security, choose
   *Open Anyway* beside the line about Meno, and give your password when
   asked.
5. Open Meno again. If macOS asks once more, choose *Open Anyway*. It
   remembers this, so you do it once.

macOS asks because Meno is not notarised by Apple. Open Meno from
Applications rather than from the disk image: a Meno opened from the disk
image cannot update itself.

### Updates

The first time you do something in Meno - put a structure down, open a file,
open Settings - it then asks whether it may keep itself up to date. If you
agree, it looks for a new version shortly after it starts and once a day
while it runs, downloads it in the background and installs it when you quit.
*Restart now* in the notice installs it at once. On Windows it waits while
calculation jobs are waiting or running, because installing would stop them:
it goes in when you quit with none. You can turn this on or off at any time
in Settings, Network, under *Keep Meno up to date*, and there too whether
each look shows its notice.

Meno connects to nothing without asking first, and shows every connection as
it is made. Click the globe at the top of the window to work offline: then
nothing goes out at all.

On a Mac, if Meno is in a folder your account cannot change (Applications, for
an account that is not an administrator), macOS asks for an administrator's
name and password as Meno quits with an update. If you cancel, Meno stays as it
was.

### Plugins and calculation programs

Some of Meno's work is done by plugins: chemistry from SMILES and 3D structures,
conformer searches, optimisations and energies, reading the outputs of
calculation programs. A plugin sets itself up the first time it is needed,
after Meno asks, by downloading what it needs into Meno's own folder. Settings,
Plugins lists them, and adds or removes them. Calculation programs you have
installed yourself are used where they are; Meno never downloads them.

### Uninstalling

- **Windows**: Settings, Apps, Installed apps, Meno, *Uninstall*. The
  uninstaller offers to delete Meno's data as well.
- **Mac**: drag Meno from Applications to the Bin.

Meno keeps its settings, its plugins' Python environments and downloads, and
calculation jobs in its own folder: `~/Library/Application Support/Meno` on a
Mac, with what it keeps of PDFs and downloaded ligand data in
`~/Library/Caches/Meno`. On Windows the settings are in `%APPDATA%\Meno`, and the
rest, which is large and of this computer alone, in `%LOCALAPPDATA%\Meno\data`.
Delete those folders to remove them too. Your own files are wherever you saved
them.

## What Meno does

- **Drawing**: structures in the ACS 1996 style, drawn by pulling bonds out of
  atoms; chains across a honeycomb; labels and abbreviations, charges, R and S;
  Clean-up; reactions with arrows, "+" signs and their conditions written on
  the page.
- **Molecules in 3D**: a drawing raised into a 3D model beside it, turned under
  the pointer and measured; conformers with their energies; trajectories frame
  by frame.
- **Calculations**: workflows drawn on the page around the structures they work
  on, run as jobs on your computer, each step keeping its runs.
- **PDFs, pictures and texts** on the page beside the drawing: read a PDF in a
  column, take its words and figures out onto the page.
- **Files**: a workspace saves as one `.meno` file. Meno opens MOL, SD, RXN,
  XYZ and PDB files and SMILES, exports all but XYZ, and reads the outputs of
  many calculation programs through plugins
  ([the whole list](docs/ARCHITECTURE.md#file-format-support)). Structures
  copy into other programs as pictures that Meno can open again.

## Development

Prerequisites:

- [Node.js](https://nodejs.org/) 20+ and npm
- [Rust](https://www.rust-lang.org/tools/install) (stable toolchain) for the Tauri backend
- Platform build tools required by Tauri v2 — see the [Tauri prerequisites guide](https://tauri.app/start/prerequisites/)

Setup and common commands:

```bash
npm install          # install frontend dependencies
node scripts/fetch-pdfium.mjs  # PDFium's library, pinned and checked, for the desktop app (docs/PDF.md)
npm run dev          # run the Vite dev server only (frontend, in a browser)
npm run tauri dev    # run the full desktop app (Rust + WebView)
npm run typecheck    # TypeScript typecheck only
npm run lint         # ESLint
npm test             # Vitest unit tests
npm run check:tauri  # Tauri crate/npm versions must match (tauri build fails otherwise)
npm run build        # tsc typecheck + production frontend build
npm run tauri build  # produce a desktop app bundle
```

Unit tests live next to the code as `*.test.ts(x)` and run in Node; they cover
pure logic only. The built app is checked with real pointer and keyboard input
by the harness in [`scripts/gui/`](scripts/gui/README.md), run by hand on
Windows and macOS.

The type check keeps what it learnt in `.cache/tsc/` (ignored by git), so the
next `npm run typecheck` or `npm run build` checks again only the files that
changed and those that depend on them; deleting the folder makes the next run
start from nothing. Nothing else changes: it reports the same errors.

Rust-side checks (run from `src-tauri/`):

```bash
cargo check   # typecheck the Tauri backend
cargo clippy  # lint the Tauri backend
cargo test    # run Rust tests
```

On Windows, compiling the Rust side also needs the MSVC build tools
("Desktop development with C++" in Visual Studio Build Tools).

Every text file has LF line endings, on Windows too: `.gitattributes` sees
to it, so git stores LF whatever an editor writes.

CI (`.github/workflows/ci.yml`) runs all of the above on every pull request:
typecheck, lint and build on Ubuntu, the tests on Ubuntu and on Windows, and
`cargo check` / `clippy` / `test` on Windows and on macOS. Releases are built by `.github/workflows/release.yml`
([`docs/RELEASING.md`](docs/RELEASING.md)). The website is in [`site/`](site/)
and is published to GitHub Pages by `.github/workflows/pages.yml`, with
the manual built into it ([`docs/MANUAL.md`](docs/MANUAL.md)).

Further reading: [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) (how the app
is structured, Tauri commands, supported file formats) and
[`docs/AUDIT-2026-09.md`](./docs/AUDIT-2026-09.md) (known issues and backlog).

## Known limitations

- Pre-alpha: a workspace saved by one version may not open the same way in a
  later one; the release notes say when that happens.
- Releases are built for Windows (x64) and Macs with Apple silicon only.
- The Windows installer is not code-signed, and the Mac app is signed ad hoc
  and not notarised, so each system asks once before opening it (see
  [Download](#download)). On a Mac, a permission given to Meno (to a protected
  folder, say) may be asked for again after an update.
- Some calculation plugins run only on some systems: the conformer search
  with CREST is not available on Windows, where *Conformers* uses RDKit alone
  ([`docs/WORKFLOWS.md`](docs/WORKFLOWS.md)).

## Disclaimer

Meno is provided "as is", without warranty of any kind, express or implied,
and its authors accept no liability for any loss or damage arising from its
use, as sections 7 and 8 of the Apache License 2.0 set out.

Meno is pre-alpha research software. The structures, 3D structures,
conformers, energies and other results it makes or reads may be wrong: check
them before relying on them. It is not meant for clinical, diagnostic,
regulatory or safety-critical use.

Plugins, and the calculation programs they run, are their own authors' work
under their own licences and terms; whether to install and use them is yours
to decide. Names of other software, systems and companies that appear here or
in Meno belong to their owners, and do not mean that they are affiliated with
Meno or endorse it.

## License

This repository is licensed under the **Apache License 2.0**. See [`LICENSE`](./LICENSE).

Meno's typefaces, IBM Plex Sans (upright and italic), IBM Plex Sans JP and IBM Plex Mono (`src/assets/fonts/`), are © IBM Corp. and licensed under the SIL Open Font License 1.1; see [`src-tauri/resources/licenses/IBM-Plex-OFL.txt`](./src-tauri/resources/licenses/IBM-Plex-OFL.txt), which the app carries with it. The font files are bundled unchanged, and carry the same notice in their own metadata: IBM Plex Sans's are those of IBM's @ibm/plex-sans 1.1.0 release (its Medium also as that release's WOFF, which the canvas reads), IBM Plex Mono's those of @ibm/plex-mono 2.5.0, and IBM Plex Sans JP's Regular is Google Fonts' copy of it, version 1.001 ([`google/fonts`](https://github.com/google/fonts), `ofl/ibmplexsansjp`).

The outlines Meno places Arial labels by before the system's own Arial has been read (`src/lib/chem/arial.ts`) are worked out from Arimo, © The Arimo Project Authors, licensed under the SIL Open Font License 1.1; see [`src-tauri/resources/licenses/Arimo-OFL.txt`](./src-tauri/resources/licenses/Arimo-OFL.txt). No font file is taken from Arial.

The wordmark's letters (`site/assets/wordmark*.svg`) are drawn from Orbitron, © The Orbitron Project Authors, licensed under the SIL Open Font License 1.1; see [`site/assets/fonts/Orbitron-OFL.txt`](./site/assets/fonts/Orbitron-OFL.txt). The website carries IBM Plex as the app does.

Meno reads and draws PDFs with PDFium, © The PDFium Authors, licensed under the BSD 3-Clause License (some files under the Apache License 2.0), as built by [`bblanchon/pdfium-binaries`](https://github.com/bblanchon/pdfium-binaries) (MIT). The app carries PDFium's library unchanged, and its licences and those of what it is built with - FreeType, HarfBuzz, ICU, libjpeg-turbo, OpenJPEG, libpng, zlib, Little CMS, Abseil, Anti-Grain Geometry, dragonbox, fast_float, simdutf and LLVM's libc - as `src-tauri/resources/licenses/PDFium-*`. Meno reaches it through the Rust crate pdfium-render, by Alastair Carey, licensed under the MIT License or the Apache License 2.0 and taken under the MIT License ([`src-tauri/resources/licenses/pdfium-render-MIT.txt`](./src-tauri/resources/licenses/pdfium-render-MIT.txt)). This software is based in part on the work of the Independent JPEG Group. Portions of this software are copyright © The FreeType Project (www.freetype.org). All rights reserved.

Meno's reaction atom mapper (`src/lib/chem/accelMapper.ts`) is ported from ACCeL, © 2021 Keisuke Fukaya, licensed under the MIT License, with its author's permission; see [`src-tauri/resources/licenses/ACCeL-MIT.txt`](./src-tauri/resources/licenses/ACCeL-MIT.txt), which the app carries with it.

The numbers of the force fields MMFF94 and MMFF94s are those published with T. A. Halgren's papers (J. Comput. Chem. 1996, 17, 490 to 641; 1999, 20, 720 to 748) and their supplementary material, written in a form of Meno's own. They stand by themselves in [`src/lib/chem/forcefield/mmff/tables`](./src/lib/chem/forcefield/mmff/tables/README.md); the tables are Copyright (c) Merck and Co., Inc., 1994 to 1999, all rights reserved, as they say themselves, and Meno's licence covers the code that reads them, not the numbers.

The npm packages in Meno's window and the Rust crates built into its program are each under their own licence; their names, versions, licences and notices are in [`src-tauri/resources/licenses/THIRD-PARTY-NOTICES.txt`](./src-tauri/resources/licenses/THIRD-PARTY-NOTICES.txt), which the app carries and shows, with the files above, in Settings (General, Licences).

Meno carries no plugin: each is got, when the chemist adds it, from [`kfchem/meno-plugins`](https://github.com/kfchem/meno-plugins), where each plugin's folder says its own licence - the Blender plugin's, for one, is the **GNU General Public License, version 3 or later**. A plugin stands apart from Meno, which takes nothing from it and speaks to it only through files and arguments ([`docs/PLUGINS.md`](./docs/PLUGINS.md)). A program a plugin fetches as it is set up - Blender's official build, for one - is fetched for Meno's own use and never shipped with Meno (*A program Meno fetches*).
