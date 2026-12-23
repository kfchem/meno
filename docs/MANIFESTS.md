# The manifests of the figure and document scripts

Three scripts make Meno's pictures and workspaces from files, without the
app, each told what to make by a manifest, a JSON file:

| Command | Makes | Its manifest's form | Its fields explained |
|---|---|---|---|
| `npm run draw-figures` | figures of structures, as SVG | [`scripts/figure/draw/manifest-v1.schema.json`](../scripts/figure/draw/manifest-v1.schema.json) | [README](../scripts/figure/draw/README.md) |
| `npm run still` | pictures of molecules in 3D, as PNG | [`scripts/figure/still/manifest-v1.schema.json`](../scripts/figure/still/manifest-v1.schema.json) | [README](../scripts/figure/still/README.md) |
| `npm run build-document` | a workspace, as `.meno` | [`scripts/document/manifest-v1.schema.json`](../scripts/document/manifest-v1.schema.json) | [README](../scripts/document/README.md) |

A manifest is a promised interface: a program, or a person, may write one and
count on later versions of Meno reading it. The manual's page *Figures from
files* says the same to its readers.

## What is kept from one version of Meno to the next

- **The version.** A manifest says which version it is written in:
  `"version": 1`. Each of the three has versions of its own; there is one so
  far. A manifest that says none is read as version 1, for good.
- **A field of a version** keeps its name, the kinds of value it takes, what
  it does, and what holds where it is left out. It is not taken away.
- **Something may be added** to a version: a field that can be left out, or a
  further value of a field. A manifest written before it means what it meant.
- **A new version** comes only where a field has to mean something else, or to
  go. The versions before it go on being read, each by its own form.
- **An older Meno, given a newer manifest,** refuses it: a version it does not
  know first of all, then any field it does not know, by name. It does not
  draw something else than was asked for.

Not kept: the picture itself. The scripts draw with the app's own code, so a
figure drawn again by a later Meno shows what that Meno shows on its page: a
layout may be better, a label a little elsewhere. Nor are the words of a
refusal, or of what a run says; its status is, 0 where all went well and
otherwise not 0.

## How a manifest is checked

The written form of each is a JSON Schema (draft-07), kept beside its script.
The scripts check a manifest by that file itself (`scripts/figure/manifest.ts`),
so that what is written there is what is held. An editor that checks JSON by a
schema can be pointed at it: a manifest may name it in `"$schema"`, from which
Meno reads nothing.

- **A mistake is refused in words**, before any file is read: where it is, the
  field, what the field takes, and what it was given. Several are said
  together, a line each, ten at most.

      figure "table", item 2 ("1b"): "color" of "highlight" takes a colour written #rrggbb, not "red".
      figure "table", item 3 (1c.mol): "colour" is not a field here; the fields are file, record, keepLayout, ...

- **A field that is not known is refused.** One exception, for the manifests
  written before there was a version: `draw-figures` passed such a field over,
  so where a manifest of its says no version, it still does, and says so on
  the console. (A field of an arrow tied to atoms was always refused, and is.)
- **`null`** in a field that can be left out is that field left out.

What a schema cannot say is checked by the script, and refused in the same
way: two figures of one name; an `arrowAfter` in a grid or on a row's last
item; a `record` of a file that is no .sdf; an arrow tied to atoms whose two
ends are one; and, once the files are read, a number of an atom, a bond, a
record or a frame that its file does not have, an atom or a bond highlighted in
two colours, or a number asked for on a hydrogen that is left out.

## Adding a field

1. In the schema: its form, a `title` where its kind does not say what it takes
   (a refusal says the `title`), a `description` of what it does. It can be left
   out, and left out changes nothing.
2. In the script's own type, and what it does.
3. In `scripts/figure/manifest.test.ts`: right, in the manifest that uses every
   field, and wrong, with the words it is refused in. A line of version 1 is
   never taken out or loosened there.
4. In the script's README, and the manual's page in each language
   (`site/manual/pages/*/figures-from-files.md`).

The test fails until all four are done.
