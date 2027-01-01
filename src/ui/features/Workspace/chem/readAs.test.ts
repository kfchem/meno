import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { describe, expect, it } from "vitest";

// A drawing's atom reaches a reader of elements only through `readAs` (chem/drawing; foundation part 3, B2): a propyl typed as Pr is given
// as the group's name, never as praseodymium. Asked of the app's code outside lib: every `isMetal` there is given `readAs(...)`, but where
// it reads what was made through it already - a layout's input, a drawing read (`drawingOf`), a map made of `readAs` - or a structure
// that was never a drawing (a SMILES's atoms). Those are listed here by file; one more is a new reader to route through `readAs`, or to
// list with what it reads.

const SRC = resolve(__dirname, "../../../..");
const READ_ALREADY: Record<string, number> = {
  // (a view of a layout's input, or of a plugin's model: arrangementNotGiven, arrangementsMarked)
  "ui/features/Workspace/chem/arrangementsMarked.ts": 2,
  // (a layout's input, made by layoutJob through readAs: relayoutFrom, oppositesKept; poseAllyls's map of readAs; and the drawing read,
  //  `drawingOf`, made through readAs: wedgeOctahedron; relayoutFrom's check of a six-bond metal with a tridentate, and which labels are a metal's donors',
  //  one at each end of a bond, on the layout's input)
  "ui/features/Workspace/chem/engineLayout.ts": 8,
  // (an atom holding a group passed by first: `a.abbrev || isMetal(a.el)`)
  "ui/features/Workspace/chem/etaBound.ts": 1,
  // (the drawing read, `drawingOf`, made through readAs; and identity's input, made so: which of its arrangements an older file's key was made with - readBefore;
  //  and what a label is bonded to, by the core's own reader of it, a held group its first atom - lib/chem/labelOnBonds `elementBeside`: labelsDrawnOut)
  "ui/features/Workspace/chem/identityOf.ts": 4,
  // (what a label is bonded to, by the same reader: a ligand of two C=C drawn out - expandAbbreviation)
  "ui/features/Workspace/chem/labelsWritten.ts": 1,
  // (the atoms of the MOL blocks the plugin made of a structure, halvesMade: a file's atoms, each an element - a held group went out written through readAs)
  "ui/features/Workspace/chem/openStereo.ts": 1,
  // (the centre an arrangement mark is put on, a metal or a six-bond main-group atom - an element's symbol, no label: arrangementSaid)
  "ui/features/Workspace/utils/arrangement.ts": 1,
  // (an end atom read through readAs on the line before: which go straight on - throughEnd)
  "ui/features/Workspace/utils/ringBySize.ts": 1,
  // (a layout's input, made by layoutJob through readAs: groupsRound)
  "ui/features/Workspace/chem/skeletonKept.ts": 1,
  // (the drawing read, `drawingOf`, made through readAs: which centres of five or six state their shape - shapesOfDrawing)
  "ui/features/Workspace/chem/shapesOfDrawing.ts": 1,
  // (the layout's own input, its atoms made through readAs: a metal of six whose chelates are given their room - chelatesRoom)
  "ui/features/Workspace/chem/chelatesRoom.ts": 1,
  // (the same input: a metal of six that a ring of three donors caps, and which end of a crossing bond is that metal - crownOnMetal, crownBehind)
  "ui/features/Workspace/chem/crownOnMetal.ts": 3,
  // (the same input: a bond between two metals - metalPairEven)
  "ui/features/Workspace/chem/metalPairEven.ts": 2,
  // (a file's drawing before it is on the page, each of its atoms an element: which of its bonds are a metal's, for its size - computeScaleForMols)
  "utils/importers.ts": 2,
  // (whether a structure can be read otherwise at all, by a label or a metal in it - a held group counts by its name; and the atoms made
  //  through readIn, which of them a metal's bond goes to: mayBeReadAnew, hydrogensThen)
  "ui/features/Workspace/chem/readSince.ts": 2,
  // (a conformer's own atoms, each an element - a molecule in 3D holds no label: which of its centres a metal's rings are round - MirrorImages)
  "ui/features/Workspace/workflow/mirrorImage.ts": 1,
};

// The other readers of an element's symbol - a valence (`canTakeBond`, `implicitHydrogens`, `valencesAt`) or a halogen (`HALOGEN.has`) - asked
// the same: given `readAs(...)`, or listed with what they read.
const READ_ALREADY_VALENCE: Record<string, number> = {
  // (a callback handed an element by a reader of a plugin's drawing - of a typed SMILES or of a molecule in 3D - which holds no label: squarePlanarMetal)
  "ui/features/Workspace/chem/arrangementsMarked.ts": 1,
  // (whether an atom's valence set by a file says more than its element's own: a held group carries none - its label no valence table's)
  "ui/features/Workspace/chem/cleanUp.ts": 1,
  // (the element read out of a label of one element and its H - OH's O - asked the H its bonds leave: labelsDrawnOut)
  "ui/features/Workspace/chem/identityOf.ts": 1,
  // (the atoms made through readIn, each label's taken for none: hydrogensThen)
  "ui/features/Workspace/chem/readSince.ts": 1,
  // (a figure's label read as an element, `read.kind === "element"`)
  "ui/features/Workspace/utils/figures.ts": 1,
  // (a text typed in the field that `readLabel` reads as an element with its charge, an ion alone: elementIon)
  "ui/features/Workspace/chem/resolve.ts": 1,
  // (a carbon, by its symbol, in a structure whose labels are drawn out first: a ring's group's kind for Draw as chair)
  "ui/features/Workspace/projections/fromFlat.ts": 1,
  // (a label typed that is an element's symbol and its H - CuH, SnH3 -, asked whether the drawing gives that element any)
  "ui/features/Workspace/utils/labelTyping.ts": 1,
};

// In the files that give their readers `readAs(...)`, a drawing atom's `el` put into a reader's input as it is (`el: a.el`) is listed with
// what it is for: one more is a reader given the label as an element.
const LABEL_AS_TEXT: Record<string, number> = {
  // (a layout's input, made by layoutJob through readAs: drawnThere)
  "ui/features/Workspace/chem/alikeAcross.ts": 1,
  // (the label as the canvas draws it, its group carried by `chemistry(a)`: showsLabel, drawnAs, labelsDrawn)
  "ui/features/Workspace/chem/engineLayout.ts": 3,
  // (the atoms of a label's group, each an element: the label drawn out - labelsAsAtoms)
  "ui/features/Workspace/chem/atomsHeld.ts": 1,
  // (the drawing read, `drawingOf`, made through readAs - runsOpenOf; identity's input, made so, a label with no group kept as a name -
  //  sameOnMetal)
  "ui/features/Workspace/chem/cleanUp.ts": 2,
  // (the element read out of a label of one element and its H - OH as O - in place of the label: labelsDrawnOut)
  "ui/features/Workspace/chem/identityOf.ts": 1,
  // (the drawing read, `drawingOf`, made through readAs: what a ring's groups are, for its two faces - facesDrawn)
  "ui/features/Workspace/chem/facesDrawn.ts": 1,
  // (the drawing read, `drawingOf`, made through readAs: a palladium precatalyst's donors - withChelatePairs)
  "ui/features/Workspace/chem/chelatePairs.ts": 1,
  // (a SMILES's own atom's element, given to the atom it makes; the drawing read, `drawingOf`, made through readAs - its centres placed anew: rewritten)
  "ui/features/Workspace/conversation/rewriteDraft.ts": 2,
  // (an atom's symbol, a carbon's where none is given: handed to readAs itself, with the group it holds - valenceTakenAt; and in a
  //  piece of the model, each atom whole with that group)
  "ui/features/Workspace/chem/drawing.ts": 2,
};

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return files(p);
    return /\.(ts|tsx)$/.test(name) && !/\.test\./.test(name) ? [p] : [];
  });
}

describe("a drawing's atom is read through readAs", () => {
  it("every isMetal, or the core's drawnRoundMetal, in the app's code outside lib is given readAs, but those listed with what they read", () => {
    const found: Record<string, number> = {};
    for (const f of [...files(join(SRC, "ui")), ...files(join(SRC, "utils"))]) {
      const n = (readFileSync(f, "utf8").match(/\b(?:isMetal|drawnRoundMetal\.has)\((?!readAs\()/g) ?? []).length;
      if (n) found[relative(SRC, f).split(sep).join("/")] = n;
    }
    expect(found).toEqual(READ_ALREADY);
  });

  it("every valence or halogen read in the app's code outside lib is given readAs, but those listed with what they read", () => {
    const found: Record<string, number> = {};
    for (const f of [...files(join(SRC, "ui")), ...files(join(SRC, "utils"))]) {
      const n = (readFileSync(f, "utf8").match(/\b(?:canTakeBond|implicitHydrogens|valencesAt|HALOGEN\.has)\((?!readAs\()/g) ?? []).length;
      if (n) found[relative(SRC, f).split(sep).join("/")] = n;
    }
    expect(found).toEqual(READ_ALREADY_VALENCE);
  });

  it("in a file whose readers are given readAs, an atom's el given as it is is only a label's text, listed", () => {
    const found: Record<string, number> = {};
    for (const f of [...files(join(SRC, "ui")), ...files(join(SRC, "utils"))]) {
      const text = readFileSync(f, "utf8");
      if (!/import [^;]*\breadAs\b[^;]*from "[./]*(?:chem\/drawing|lib\/layout\/drawingOf)"|import [^;]*\breadAs\b[^;]*from "\.\/drawing"/.test(text)) continue;
      const n = (text.match(/\bel: [A-Za-z_.!()]+\.el\b/g) ?? []).length;
      if (n) found[relative(SRC, f).split(sep).join("/")] = n;
    }
    expect(found).toEqual(LABEL_AS_TEXT);
  });
});
