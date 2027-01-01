# Releasing Meno

A release is a draft on the project's GitHub Releases, built by
`.github/workflows/release.yml` from a tag. The Menos already installed
look for `latest.json` there (`src-tauri/src/update.rs`) and update
themselves - so nothing reaches them until the draft is published.

## Once: the updater's signing key

Every update is signed, and an installed Meno installs only what its
public key (`plugins.updater.pubkey` in `src-tauri/tauri.conf.json`)
checks. The private key is the maintainer's, and stays out of the
repository.

1. Make the key pair, choosing a password when asked:

   ```bash
   npx tauri signer generate -w "$HOME/.tauri/meno-updater.key"
   ```

   This writes the private key (`meno-updater.key`) and the public key
   (`meno-updater.key.pub`).
2. Keep the private key and its password somewhere safe, with a copy
   elsewhere. Losing them means the Menos installed can no longer be
   updated: they would have to be installed again by hand. (A new key can
   be brought in by an update signed with the old one, which carries the
   new public key.)
3. On GitHub, under Settings › Secrets and variables › Actions, add two
   repository secrets: `TAURI_SIGNING_PRIVATE_KEY` (the private key file's
   contents) and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` (its password).
4. Put the public key file's contents in `plugins.updater.pubkey`.

This is not code signing (Authenticode, Apple's Developer ID): without
that, Windows' SmartScreen warns about an installer downloaded for the
first time, and macOS will not open Meno until it is let through once
(see The Mac, below, where the Mac's signing is taken up). Updates themselves are checked with the updater's
key, whether or not the apps are code-signed, and code signing can be
taken up, or dropped, at any release.

## The workflows' actions, pinned

Every action the workflows use (`.github/workflows/*.yml`) is pinned to a
full commit, its version in a comment beside it -
`uses: tauri-apps/tauri-action@<sha> # v0.6.2` - never a tag, which can be
moved to other code: the release workflow hands tauri-action the updater's
signing key. To take up a newer version, take its commit from the action's
own repository - `gh api repos/<owner>/<repo>/git/ref/tags/<tag>`, and, where
that names a tag object, `gh api repos/<owner>/<repo>/git/tags/<sha>` for the
commit it is on - read what changed between the two, and put the commit and
its version in every workflow that uses it, in a change of its own.

## Each release

One list, in the order it is done. Each line says what to do, and *Right:*
how to see that it is. Stop at the first line that is not right: a draft
that fails one is not published.

In the commands, `v0.2.0` stands for the version being released and
`v0.1.0` for the last one published.

Builds carry PDFium's library (docs/PDF.md): `node scripts/fetch-pdfium.mjs`
fetches it at the release pinned there, checks its SHA-256 and puts it in
`src-tauri/pdfium/<system>/` - the CI and the release workflow run it
before building, and a build on a computer of one's own needs it once.

The type check of the whole app needs more memory than Node allows itself
on a computer with little of it (about 2 GB where there are 8 or fewer):
`npm run build` and `npm run typecheck` give it 6 GB
(`--max-old-space-size`), so that a build does not stop there. The type
check gives as much to the scripts that run the app's own code, which it
reads all at once (`scripts/typecheck.mjs`, `scripts/tsconfig.json`).

### Before the tag

1. On a branch, raise the version, the same in `package.json` and
   `src-tauri/Cargo.toml` (the app takes its version from `package.json`),
   and in the two lock files, `package-lock.json` and `src-tauri/Cargo.lock`.
   Never a version whose last number is 99: that is a Meno made to be
   tried before a release, from any branch (`0.1.99`), and it does not
   update itself - it neither looks for a newer Meno nor asks to
   (`src-tauri/src/update.rs` `made_to_try`). To make one, give the build
   its version: `npx tauri build --config '{"version":"0.1.99"}'`.
   *Right:* `git diff --stat` shows those four files, and
   `npm run check:tauri` passes.
2. On the same branch, bring the third-party notices up to date
   (`npm run notices`, see *Third-party notices*, below). *Right:*
   `scripts/licenses/notices.test.mjs` passes, in `npm test`.
3. See which files Meno carries no longer since the last release, and add
   each to the Windows installer's hook (see *What an installed Meno does*,
   below) - each the installer carried, that is, as `bundle.resources` in
   `src-tauri/tauri.windows.conf.json` picks them (a plugin's
   `requirements.in` is not among them):

   ```bash
   git diff --name-status --diff-filter=DR v0.1.0 -- src-tauri/resources
   ```

   *Right:* every such file listed is named in `src-tauri/windows/hooks.nsh`.
4. Write the release notes: what a user can do now that they could not, and
   what was put right. *Right:* each thing they name is in `main`.
5. Merge the branch into `main` as usual, and wait for CI's run on the
   commit that is to be tagged:

   ```bash
   git fetch origin
   gh run list --workflow ci.yml --commit "$(git rev-parse origin/main)"
   ```

   *Right:* the run is complete and every job passed. It runs the frontend's
   typecheck, lint, tests and build on Linux, the tests on Windows, and the
   Rust check, clippy and tests on Windows and macOS. A run cancelled
   because a later push came is no result: run it again.
6. CI does not run the frontend's tests on a Mac: run `npm test` there, on
   that commit. *Right:* it passes. Look through CI's test counts for Linux
   and Windows too: a suite that did not run is not a suite that passed.
7. On a Mac and on Windows, build that commit (`npm run tauri build`) and
   run the GUI scenarios whose names begin `conformance-`, and any for what
   changed since the last release (`scripts/gui/README.md`). *Right:* each
   shot shows what the head of its scenario says it must. What a scenario
   needs and was not there (a plugin, a sample file) is said, not passed
   over.
8. With nothing else running on the computer, time Clean-up:
   `npm run layout-timing-command`. *Right:* it passes, and its times are
   not clearly longer than the last release's, timed on the same computer.
9. Render a film with molecules that change in it, on a Mac and on Windows
   (*Render…* on a molecule's menu, with the plugin that renders). *Right:*
   each film plays through, with no frame missing and nothing jumping.

### The tag and the draft

10. Tag `main` with the version, prefixed `v`, and push that tag alone:

    ```bash
    git tag v0.2.0 origin/main
    git push origin v0.2.0
    ```

    *Right:* `gh run list --workflow release.yml` shows a run for the tag.
    (The workflow refuses a tag that is not the version in both
    `package.json` and `Cargo.toml`.)
11. Wait for the run. It builds the Windows installer (NSIS, per user) and
    its update, then the Mac's disk image and its update, signs the updates,
    and puts them all on a **draft** release with `latest.json`. The Mac job
    waits for the Windows one: each reads `latest.json`, adds its own and
    puts it back whole. *Right:* both jobs passed, each with its step *The
    update is signed for this version*. Never publish the draft of a run
    that failed.
12. Fetch the draft's files into an empty folder:
    `gh release download v0.2.0 --dir <folder>`. *Right:* there are six -
    `Meno_0.2.0_x64-setup.exe` and its `.sig`, `Meno_0.2.0_aarch64.dmg`,
    `Meno_aarch64.app.tar.gz` and its `.sig`, and `latest.json`.
13. Read `latest.json`. *Right:* its `version` is `0.2.0`; it names an
    update for `windows-x86_64` and for `darwin-aarch64`, at this tag's
    files; and each `signature` is what the `.sig` file of the file it names
    holds.
14. Check that the Menos installed will accept each update: from the
    repository, run this on `Meno_0.2.0_x64-setup.exe` and on
    `Meno_aarch64.app.tar.gz`, each beside its `.sig`, with the last
    release's `plugins.updater.pubkey` in `src-tauri/tauri.conf.json`
    (the key has not changed unless this release changes it on purpose):

    ```bash
    node -e '
    const c = require("node:crypto"), fs = require("node:fs");
    const b64 = (s) => Buffer.from(s, "base64");
    const line = (s) => b64(b64(s).toString().split("\n")[1]);
    const pub = line(require("./src-tauri/tauri.conf.json").plugins.updater.pubkey);
    const sig = line(fs.readFileSync(process.argv[1] + ".sig", "utf8"));
    const key = c.createPublicKey({ key: Buffer.concat([b64("MCowBQYDK2VwAyEA"), pub.subarray(10)]), format: "der", type: "spki" });
    const hash = c.createHash("blake2b512").update(fs.readFileSync(process.argv[1])).digest();
    const ok = sig.subarray(2, 10).equals(pub.subarray(2, 10)) && c.verify(null, hash, key, sig.subarray(10));
    console.log(ok ? "signed with this key" : "NOT signed with this key");
    process.exit(ok ? 0 : 1);
    ' <folder>/Meno_aarch64.app.tar.gz
    ```

    *Right:* `signed with this key`, for both.
15. Put the release notes on the draft's page. *Right:* the draft shows
    them. (`latest.json`'s `notes` were written as the workflow ran and do
    not change; Meno does not show them for now.)

### The draft, on Windows and on a Mac

Do every line of this part on both. Keep a copy of `settings.json`
beforehand (`scripts/gui/README.md` says where it is). What Meno asks
before it uses the network is answered by the person at the computer.

16. With the last release installed, make a workspace to open later: a
    drawing, a molecule in 3D and a PDF of your own making, saved as a
    `.meno`. *Right:* the file is there; Settings, *Network* reads the last
    version.
17. Install the draft over it, as a person would: on Windows open the
    installer; on a Mac open the disk image and drag Meno over the one in
    Applications. *Right:* it installs without error (a Mac may need letting
    through once, see *The Mac*, below).
18. Start Meno. *Right:* its window and page show, Settings, *Network* reads
    the new version, and what was set before is still set.
19. Open the workspace of step 16, save it, close it and open it again.
    *Right:* each time everything is where it was and looks as it did, and
    nothing says an error.
20. Run one calculation (a plugin's step of a workflow, or an optimisation
    of a molecule). *Right:* it ends done, its result is on the page, and
    its output can be opened.
21. Open a PDF, scroll it, select some of its text, and keep it in a saved
    workspace. *Right:* its pages are sharp, the text selects, and it is
    there when the workspace is opened again.
22. Copy a drawing and a molecule in 3D, and paste into a slide program.
    *Right:* each looks as it does on the page. On Windows, double-click the
    pasted structure: it opens in the new Meno.
23. Open each section of Settings in turn: *General*, *Drawing*, *3D*,
    *Chemistry*, *Files*, *Calculations*, *Conversations*, *Plugins*,
    *Dictionary* and *Network*. *Right:* each shows its contents, none is
    empty or says an error. (A Mac may ask to use a key Meno keeps, since
    each build is signed anew.)
24. Look at each kind of 3D view:
    - a molecule in its primary and its secondary style (double-click it);
    - a PDB entry, as ribbons with what is bound as atoms;
    - an orbital or a density;
    - a set of conformers, stepped through, and laid out as a grid;
    - a vibration, moving;
    - the style's preview in Settings, *3D*;
    - a slide with a molecule in 3D, presented;
    - a rendered picture and a rendered film.

    *Right:* each draws whole, turns smoothly and leaves no blank or black
    patch.
25. Try the update from the last version to the end. A draft's
    `latest.json` is not yet where installed Menos look, so give the last
    version the draft's update the way the updater would: put the last
    release back (and its `settings.json`); then on Windows run
    `Meno_0.2.0_x64-setup.exe /S /UPDATE`, and on a Mac quit Meno and
    replace `Meno.app` with the one in `Meno_aarch64.app.tar.gz`. *Right:*
    Meno starts, reads the new version and opens the workspace of step 16;
    on a Mac, `codesign --verify --deep --strict` on the app says nothing.
    That Meno fetches and installs it by itself can only be seen after
    publishing (step 28).

### Publishing

26. Publish the draft. The Menos installed find it the next time they look -
    shortly after they start, and once a day while they run. *Right:* the
    release is marked the latest, and
    `https://github.com/kfchem/meno/releases/latest/download/latest.json`
    names the new version.
27. Publishing also rebuilds the website (`.github/workflows/pages.yml`).
    *Right:* its run passed, and the site's download buttons give the new
    version and its files' sizes. If the release's files are ever named
    otherwise, change `ASSETS` in `scripts/site/release.mjs` to match.

### After publishing

28. On a Mac and on Windows, start the last release with *Keep Meno up to
    date* on, and leave it. *Right:* within a minute or so a notice says the
    new version is ready. Quit Meno, start it again: Settings, *Network*
    reads the new version, and *Up to date*.
29. Read the plugins' list with Meno's own reader, as the released version
    reads it (one entry it refuses blocks the whole list). In a checkout of
    the released tag, after `npm ci`:

    ```bash
    curl -sSfL -o <folder>/catalogue-2.json https://github.com/kfchem/meno-plugins/releases/download/catalogue/catalogue-2.json
    npx tsx -e 'import("./src/lib/plugins/catalogue.ts").then(({ acceptCatalogue }) => {
      const read = acceptCatalogue(JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8")));
      if ("why" in read) { console.error(read.why); process.exit(1); }
      console.log(read.catalogue.plugins.map((p) => p.id + " " + p.version).join("\n"));
    })' <folder>/catalogue-2.json
    ```

    *Right:* it prints every plugin offered with its version, and no reason
    for refusing. Do it again after any plugin is published.

An installed Meno checks more than the signature itself: the signature's
trusted comment must carry the version `latest.json` announces
(`requireSignedVersion` in `tauri.conf.json`), so that an older release
cannot be passed off as a newer one. The Tauri CLI writes that version
from 2.12 on; an update signed without it is refused by every Meno from
0.1.1 on, which is what each job's last step guards against.

## The package for web pages

`npm run build-web` builds the element for any page (docs/ARCHITECTURE.md, *A
structure shown in any page*) into `dist-web/`, and that folder is the package
`@kfchem/meno` as npm takes it: `scripts/web/packaged.ts` gives it its
`package.json`, with the version of the app's own, so that there is one number to
raise; its declarations, taken from the element's source; and its README
(`scripts/web/package/README.md`). It needs no other package.
`scripts/browser/packaged.test.ts` holds all of it to the built files and to the source.

Before it is published, at the commit of the release's tag:

```sh
npm run browser-package
```

packs it, which sends nothing, unpacks it, and works in the README's examples in a
browser: with the folder beside the page, with it on another site, and in a site
that imports it, built by Vite and as it is being written. *Right:* `all held`.

**The first time**, by hand, by the maintainer, as no workflow can be trusted
with a package that is not there yet. With npm 11.15 or later, signed in to npm
with two-factor authentication:

```sh
npm ci && npm run build-web
cd dist-web
npm pack --dry-run     # read the list of files and the version
npm publish            # public, as its package.json says
```

*Right:* `npm view @kfchem/meno version` gives the number. A version once
published is never published again, even if it is taken back: what was wrong in
it is put right in the next.

**From then on**, by a workflow, with no token kept anywhere. Once, on npmjs.com,
in the package's settings, a trusted publisher is added: GitHub Actions, the
repository `kfchem/Meno`, the workflow's file name `web-package.yml`, and staged
publishing alone allowed. npm checks nothing when it is saved, and drops it where nothing was
published through it within two days: add it when a version is about to go out.
The workflow (*Web package*, on the page *Actions*) is then run with the release's tag. It builds, tests and packs, and
`npm stage publish` leaves the version with npm, where nobody can install it yet.
The maintainer looks at it on npmjs.com and approves or rejects it there, with
two-factor authentication.

## Third-party notices

Meno carries the licences of the software by others it is built with, in
`src-tauri/resources/licenses/`, and shows them in Settings (General,
*Licences*). Most are files of their own, written by hand: PDFium's and
those of what it is built with (`PDFium-*`, docs/PDF.md), pdfium-render's,
the typefaces' (IBM Plex, Arimo) and ACCeL's. Every licence that comes
with PDFium's archive must be among the `PDFium-*` files, saying the same:
`scripts/fetch-pdfium.mjs` stops where one is missing there or says
otherwise, on each system it fetches the archive for (the CI's and the
release's, Windows among them). Where one system's archive words a licence
otherwise than the others', that system's copy is carried as well,
`PDFium-<name>-<system>`: the macOS archive's PDFium licence has its lines
marked as comments (`//`) and the Windows and Linux archives' has not, so
`PDFium-pdfium-macos.txt` is the macOS archive's and `PDFium-pdfium.txt`
the others'. The rest are in one file,
`THIRD-PARTY-NOTICES.txt`, which `npm run notices`
(`scripts/licenses/notices.mjs`) writes - offline, from what is on this
computer:

- **The npm packages in Meno's window**: the app is built as `npm run
  build` builds it, into a folder of its own (`dist/` is left alone), and
  every module that goes into its output - the workers' too, and the style
  sheets Tailwind's come in by - is put down to the package it is in.
  Vite's and Rolldown's helpers that the build writes in are theirs.
  A package that is installed but not in the output (a type package, a
  build tool, one whose code is shaken out) is not named.
- **The Rust crates built into Meno's program**: what a build for each
  system Meno is built for links (`TARGETS`: the Mac on Apple silicon and
  Intel, and 64-bit Windows) - `cargo tree --offline -e normal --target`,
  Meno's normal dependencies and theirs, proc-macros among them, not build
  scripts' or tests', with features unified as a build unifies them - and
  the systems taken together.

For each: its name, version and licence as its manifest gives them, where
its source is kept, and every licence and notice file at the top of its
folder (`LICENSE*`, `LICENCE*`, `COPYING*`, `NOTICE*`, `COPYRIGHT*`,
`UNLICENSE*`), in full; a text already given is named, not repeated. A
crate under a licence that asks for its source to be offered (the MPL 2.0:
cssparser, selectors and others) also says where: its repository, and its
version on crates.io. A crate with no licence file of its own is given its
licence's standard text only where it comes with another crate here and
names no one (the Apache License 2.0's, the MPL 2.0's), and says where it
was taken from. A crate or an npm package with no licence file, under a
licence whose text carries its authors' own copyright line (MIT, BSD), is
given the text its repository holds, read from its published page at the
commit its version was published from (a crate's `.cargo_vcs_info.json`,
an npm package's `gitHead` in its registry entry) - a text read as
documentation is, never a package or archive fetched - kept in
`scripts/licenses/upstream/` and named, with where and when it was read, in
`scripts/licenses/upstream.json`; so is the licence of what such a crate
carries without its licence (Microsoft's WebView2 SDK, whose loader
webview2-com-sys links in on Windows), and, under `carried`, the licence of
others' code that an npm package carries in its own files without it, read
from where that code is kept (troika-three-text's builds of Typr.ts,
woff2otf, fflate and @unicode-font-resolver/client; motion-utils' easing,
modified from bezier-easing). The script lists what it gave as it runs,
with every licence that asks more than a notice; the test fails while any
crate or npm package has no text, a text read is for a version no longer
built in, or a plugin whose own code has a licence of its own (a `LICENSE`
in its folder) is not named in the notices' head.

Run it when a dependency changes, and before each release. Beside the
notices it writes `scripts/licenses/bundled.json` - each package's name,
version and licence, and the crates in `Cargo.lock` that are not built in -
which `scripts/licenses/notices.test.mjs` checks, in `npm test`:

- it builds the window again and fails if the npm packages in it, their
  versions or licences are not those recorded, or if `package-lock.json`
  installs another version of one;
- it fails if `Cargo.lock` holds a crate, or a version of one, that is
  neither recorded as built in nor as left out - any crate added, removed
  or updated;
- it fails if a package recorded has no notice in the file.

**The element for any page** (`npm run build-web`, docs/ARCHITECTURE.md, *A
structure shown in any page*) has notices of its own, as its files are
served without the app. The same command writes them, in the same form,
from a build of the element read in the same way:
`src/web/THIRD-PARTY-NOTICES.txt`, kept beside the element's sources since
what is in `src-tauri/resources/licenses/` is carried by the app. It gives
the npm packages of the part that shows a structure and of the part that
edits one, its workers' included, each part apart; there is no Rust in it.
Its head names the notices kept in files of their own that go with these
files, each only where they hold what it is for: IBM Plex's where its
typefaces are among them, Arimo's and ACCeL's where the source files that
hold their work are (`OTHER_NOTICES` in the script). A typeface with no
notice kept for it stops the script. `scripts/licenses/bundledElement.json`
is its record.

The build puts all of them into `dist-web/` with Meno's own `LICENSE`, so
that whoever serves the files serves their licences too, and opens every
script with one line that points there, `/*! Licences:
THIRD-PARTY-NOTICES.txt */`, written after the scripts are made smaller.
Run `npm run notices` when what the element holds changes: a package more
or less in either part, or one of its versions.
`scripts/licenses/elementNotices.test.mjs` builds the element and fails
where a file of it holds a package the notices do not name, or they name
one no file holds, by part; where a notice is not among the built files;
and where a script does not open with the line.

What it cannot see: a crate already in `Cargo.lock` that a change of
features or of systems brings into the program or takes out of it, with
the lock unchanged (Cargo's graph is not worked out in the test, as the
frontend job has neither Cargo nor the crates' sources); and code by others
copied into Meno's own sources or carried in a package's files without its
own licence file, which the notices' head and `NOTES` in the script name
by hand - each found by reading the package's files that go into the
window - with their texts in `upstream.json`.

## The Windows installer

The installer is Tauri's default NSIS template with Meno's changes
(`src-tauri/windows/installer.nsi`, named as `bundle.windows.nsis.template`
in `tauri.windows.conf.json`; the changes are listed at its top and marked
where they are):

- Opened, it asks nothing. One small window - no title bar, the corners
  and shadow Windows 11 gives a window it is asked to round, Meno's
  wordmark, a bar in Meno's colours and *Installing Meno…* - shows while
  it installs Meno for the user (where Meno was, or `%LOCALAPPDATA%\Meno`),
  then says *Starting Meno…* and opens it. In the taskbar it is *Meno*,
  with Meno's icon (`installerIcon`).
- An installation already there is installed over, as an update is,
  not uninstalled first; a desktop shortcut is made, as the finish page
  used to by default.
- If Meno is running, it asks to close it before its window shows;
  declined, it ends having done nothing. If installing stops part way (a
  file that cannot be written, and *Abort* chosen), it says Meno could not
  be installed and ends - the window has no button to close it by.
- Quiet runs - an update's `/S /UPDATE`, with `/R` and `/ARGS` to start
  Meno again - show nothing and do what Tauri's do. The uninstaller is
  Tauri's, its page asking whether to delete Meno's data included.

The wordmark is drawn from `site/assets/wordmark-light.svg` into bitmaps,
one for each display scale (`src-tauri/windows/installer/logo-*.bmp`, by
`pwsh scripts/icons/installer-logo.ps1` on Windows); a new wordmark means
running it again.

The template names the tauri-cli whose default it was made from, and
`npm run check:tauri` fails when `@tauri-apps/cli` is another version: take
the default `installer.nsi` of both versions from Tauri's repository
(`crates/tauri-bundler/src/bundle/windows/nsis/`, at each version's tag),
carry what changed between them into Meno's, and change the version at its
top. Then build the installer and try it: opened, over an earlier Meno and
as an update (`/S /UPDATE`), and uninstalled.

## The Mac

The workflow builds Meno for Apple silicon only. Meno carries no `uv`: it
fetches the build pinned for the computer it runs on (`src-tauri/src/tools.rs`),
so an Intel build would need only its own runner.

Where the repository has no Apple signing secrets (below), it is signed
**ad hoc** (`signingIdentity: "-"`, in the build's configuration), the whole
bundle, and not with Apple's Developer ID. Without that the bundle would carry only the linker's
signature on its executable, and macOS would not open a Meno downloaded
that way at all ("“Meno” is damaged and can't be opened"), short of
clearing its quarantine in a terminal.

Signed ad hoc, as seen on macOS 26 (with a local update standing in for
a release's):

- **The first time**, macOS will not open it: "“Meno” Not Opened - Apple
  could not verify “Meno” is free of malware...", with *Done* and *Move to
  Trash*. Apple's way to let it through, since macOS 15 (a right-click ›
  Open no longer does it): drag Meno from the disk image into
  Applications and open it there, choose *Done*, then in System Settings ›
  Privacy & Security choose *Open Anyway* for Meno, give the password
  asked for, and open it. Once is enough.
- **Updates** are not asked about: Meno downloads them itself, so macOS
  does not take them for something from the internet (the app put in
  place carries no quarantine). The app is replaced where it is as Meno
  quits, or restarts into it, and opens as before.
- **Where Meno cannot write** to the folder it is in - a user who is not
  an administrator, with Meno in Applications - macOS asks for an
  administrator's name and password as Meno quits with an update; cancelled,
  Meno stays as it was (started again as it was, where it was quitting to
  restart into the update). Meno opened straight from the disk image cannot
  replace itself; nor, perhaps, one opened from Downloads without being
  moved first, which macOS may run from a read-only copy.
- An ad hoc signature changes with every build, so a permission macOS
  keeps for Meno (a protected folder, say) may be asked for again after an
  update. A Developer ID signature would keep them.

### Signed with Apple's Developer ID

With the secrets below in the repository, the Mac job signs Meno with the
Developer ID, hardened, has Apple notarize it, and staples the ticket to the
app, to the app inside the update, and to the disk image. macOS then opens
it without asking, and keeps the permissions it was given across updates.
**Without the secrets the job is as it was: signed ad hoc, as above.**
Nothing else changes between the two: `scripts/release-config.mjs` writes the
build's configuration (`--config .release-config.json`) and says which it is
in the job's log ("macos: ad hoc" or "macos: Developer ID").

Once, for the account holder:

1. Join the Apple Developer Program (99 USD a year) and make a *Developer ID
   Application* certificate; export it with its key as a `.p12`, and take
   its base64 text.
2. Make an App Store Connect API **team** key (Users and Access ›
   Integrations; an individual key has no issuer), and keep its `.p8` file, which
   can be downloaded only once.
3. Add these repository secrets (Settings › Secrets and variables ›
   Actions); values are never written in the repository:
   - `APPLE_CERTIFICATE`: the `.p12`, base64.
   - `APPLE_CERTIFICATE_PASSWORD`: the password it was exported with.
   - `APPLE_SIGNING_IDENTITY`: the certificate's full name, as
     `security find-identity -v -p codesigning` shows it
     (`Developer ID Application: Name (TEAMID)`).
   - `KEYCHAIN_PASSWORD`: any new random text; it protects only the
     keychain the run makes for itself.
   - `APPLE_API_ISSUER`, `APPLE_API_KEY`: the issuer and key IDs shown
     with the API key.
   - `APPLE_API_KEY_P8`: the whole text of the `.p8` file.

   All of them or none: with some missing, the job fails and says which
   (a Mac would otherwise be given an app that is signed and not notarized,
   or the other way round).

The job's steps, in `.github/workflows/release.yml`:

- *What the app is signed with* (`scripts/mac/signing.sh`) puts the
  certificate in a keychain of the run's own and the API key in a file, both
  in the runner's temporary folder, and runs `scripts/release-config.mjs`.
  Signed, that names the identity and, for the build, the entitlements file
  `src-tauri/Entitlements.developer-id.plist` in place of the ad hoc build's
  `Entitlements.plist`: Tauri merges `--config` over `tauri.macos.conf.json`,
  so the one key `bundle.macOS.entitlements` is replaced and nothing else.
- Tauri's build then signs the bundle (the hardened runtime, and PDFium's
  library inside it with the same identity), has Apple notarize the app, and
  staples it; the update (`Meno.app.tar.gz`) is made from that app.
- *The app and its disk image are signed and notarized*
  (`scripts/mac/signed.sh`) checks the signature, the hardened runtime flag,
  Gatekeeper's verdict, and the ticket on the app and on the app in the
  update, then does the same for the `.dmg` (Tauri does it for the app only)
  and puts it in the draft in place of the one the build uploaded. The draft
  of a run that fails here must not be published.

**To try it without a release**: on GitHub, Actions > *Mac signing, a trial* >
*Run workflow*. It builds the branch chosen with the same two scripts, makes
no release, and keeps the disk image and the update with the run for three
days. Run it once the secrets are in, and again when one of them is replaced.

The hardened runtime carries no exception: PDFium's library is signed with
the app's identity, so library validation takes it; the web view's scripts
run in the system's web content process; the programs Meno starts (helper
environments, downloaded tools) are processes of their own. If a first
signed build shows one of these wrong, the exception goes in
`Entitlements.developer-id.plist`, with its reason beside it.

Renewal: a Developer ID certificate issued by Apple's present authority (G2, the
one to choose where Apple asks) is valid for a year, and so is the membership. An expired certificate cannot sign a new release, and
a lapsed membership stops notarization; apps already released keep opening.
To renew, make a new certificate, replace `APPLE_CERTIFICATE`,
`APPLE_CERTIFICATE_PASSWORD` and `APPLE_SIGNING_IDENTITY`, and release. A new
API key replaces the three `APPLE_API_*` secrets. The `uv` inside Meno is
already signed and notarized by its makers.

## What an installed Meno does

- It looks only when the user has allowed it (the `app-update` purpose,
  asked once) and Meno is not offline; each connection is shown and
  recorded like any other (`docs/ARCHITECTURE.md`, The network).
- A newer version is downloaded in the background and checked against the
  public key; it is installed as Meno quits (on Windows, the NSIS
  installer, quietly; on a Mac, the app replaced where it is), or at once
  through a restart the user asks for - after any unsaved work is asked
  about: thrown away or saved, Meno restarts into the update; cancelled,
  Meno stays as it was and the restart is forgotten. On Windows not while
  jobs wait or run: the installer ends every process of Meno.exe, the jobs' runners
  among them, so the update waits - the notice and Settings say for how
  many - and goes in at a quit with none, downloaded again after the next
  start.
- On Windows, the installer registers Meno's class for Office again (its
  `--register-ole` hook), so structures in documents keep opening in the
  Meno installed.
- On Windows, an installer over an earlier version leaves the files that
  version had and this one has not; its hook (`src-tauri/windows/hooks.nsh`)
  deletes those, each by name - since 0.1.8, the uv, RDKit lock and
  chemistry worker 0.1.6 and before carried; since 0.1.9, the Gaussian
  input plugin's files 0.1.7 carried (`resources\plugins\gaussian-input`,
  its folder too, once empty). **A release that stops carrying a file
  adds it there.** (A Mac's app is replaced whole.)
- On Windows, the installer it ran stays in the temporary folder
  (`%TEMP%\Meno-<version>-updater-…`, some 17 MB), since Meno has ended
  by then; the next Meno to start takes it away, once it is ten minutes
  old. A Mac leaves nothing behind: Meno itself unpacks the update and
  puts it in place, and the temporary folders it used go with it.
