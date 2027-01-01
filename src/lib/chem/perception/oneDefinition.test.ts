/**
 * The ratchet: one definition per concept, kept (foundation, design section 2 and the inventory).
 *
 * Each concept the core is to define once has its copies still standing outside it listed in `STILL_APART`, each with the part of the foundation that
 * moves it. The test fails (a) where a listed copy is no longer declared where the table says - the line must be deleted with the copy, so the list
 * only shrinks - and (b) where a declaration of one of these concepts stands outside the core and outside the table: a copy made anew.
 *
 * What it does not catch: a copy under a name that is none of the patterns, one declared inside another function, one as a method, an `interface X`
 * or an `export default`; a copy of the rule with no name of its own. That is a reviewer's to see. A new entry in the table needs a reason a reviewer accepts: a copy that stays by design
 * says why (`why`), the layout's own choice of ring set, a display.
 */
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { measured } from "../../../testing/timeouts";

const SRC = resolve(__dirname, "../../..");
const CORE = __dirname;
/** A path with forward slashes, as the table writes one, on Windows too. */
const slash = (p: string) => p.split(sep).join("/");

export type Copy = { concept: string; file: string; name: string; part: number | string; why?: string };

/** The names that declare each concept, as a top-level declaration: what (b) looks for. */
export const CONCEPTS: Record<string, RegExp> = {
  rings: /^(?:export )?(?:async )?(?:function|const) (inSmallRing|ringThrough|ringsThrough|smallRings|ringBonds|ringParts|smallestRings|ringsAlike|withSmallRings|smallestSets|ringSetsToTry|sixCycles|ringsOf)\b/,
  metals: /^(?:export )?(?:function|const) (METALS|isMetal|NOT_METALS|IONIC|COUNTED|BRIDGED_TO)\b/,
  valence: /^(?:export )?(?:function|const) (VALENCE|VALENCES|HIGHER|OUTER|HIGHEST|PYRAMID_VALENCE|VALENCE_ELECTRONS|D_ORBITAL_VALENCE|NORMAL_VALENCES|BONDS_LEFT|CARRIERS|octetValence|SECOND_PERIOD)\b/,
  parity: /^(?:export )?(?:function|const) (parity|permutationParity)\b/,
  volume: /^(?:export )?(?:function|const) (drawnVolume|volumeSign|handedness|signedVolume)\b/,
  "stereo types": /^(?:export )?type (Tetrahedral|CisTrans|Axial|Cumulated|ConfiguredCentre|ConfiguredDouble|NumberingCentre|RingDouble|StereoElement|Configuration)\b/,
  // a run of cumulated double bonds, and the atom an axis's or a cumulene's end runs on through (perception/stereo/runs.ts, part 4)
  runs: /^(?:export )?(?:function|const) (cumulatedRuns|runsThrough|runsOfDrawing|linearMiddle)\b/,
  "depth read": /^(?:export )?(?:function|const) (withRecognisedDepth|recogniseChair|recogniseHaworth)\b/,
  // Meno's rule for an aromatic ring (perception/aromatic.ts): no copy of it outside the core
  "aromatic rule": /^(?:export )?(?:function|const) (aromaticAtoms|piElectrons|MOST_PI|RING_LONE_PAIR)\b/,
  // a structure's symmetry and canonical order: the one refinement and search (perception/symmetry.ts, part 6)
  symmetry: /^(?:export )?(?:function|const) (symmetryClasses|symmetryOrbits|canonicalRanks|canonicalText|canonicalWritten|canonicalSearched|settleBudget|withStereo|isomorphisms|coreMatches|matchedAtoms)\b/,
  // which atoms of three keep a configuration by their lone pair, and which have one (perception/stereo/lonePairs.ts)
  "lone pair": /^(?:export )?(?:function|const) (lonePairCentres|lonePairOfThree|lonePairs|pyramidal|protonatedAmineHeld)\b/,
  // how many lone pairs an atom has, from its valence electrons, charge, bonds and unpaired electrons (perception/lonePairs.ts `lonePairsAt`)
  "lone pair count": /^(?:export )?(?:function|const) (lonePairsAt|electronsBonded|hasLonePair|MAIN_GROUP_ELECTRONS|twoLonePairsOnFour)\b/,
  // an atom's hydrogens that are no atoms of their own, counted over its bonds (perception/hydrogens.ts `hydrogenCounts`)
  "hydrogen count": /^(?:export )?(?:function|const) (implicitOf|hydrogensOf|undrawnHydrogens|hydrogenCounts)\b/,
  // a plain hydrogen, the one test, and the one fold of them into the atoms they are on (perception/fold.ts)
  "plain hydrogen": /^(?:export )?(?:function|const) (isPlainH|plainH|plainHydrogen|plainHydrogenAtoms|hydrogensFolded|foldedOf)\b/,
  // other tests of a ring as aromatic, each its own by design - a ring drawn so, a ring flat in space - and none Meno's rule or its forms
  "aromatic tests": /^(?:export )?(?:function|const) (aromaticRing|aromaticBonds|isFlat)\b/,
  // a configuration read from atoms' places in space (perception/stereo/from3d.ts, part 14 D); the copies under names of no pattern -
  // compareBonding's `cis`, referenceNumbering's `across`, settle's inner `handedness` - are a reviewer's to see, as the header says
  "from places": /^(?:export )?(?:function|const) (configuredFrom|runsFrom3d|runsIn3d)\b/,
  // a sugar unit and chain, and the rings drawn as a sugar's ring (perception/sugars.ts)
  sugars: /^(?:export )?(?:function|const) (sugarsOf|ringsDrawnAsSugars)\b/,
  // the elements an atom that is a centre of four groups may be (perception/stereo/candidates.ts `CENTRE_ELEMENTS`)
  "centre elements": /^(?:export )?(?:function|const) (CENTRE_ELEMENTS|CENTRES)\b/,
  // where two groups at a place are alike, the one test every comparison of configurations asks (perception/stereo/alike.ts `alikeIn`)
  "alike groups": /^(?:export )?(?:function|const) (alikeIn|twoAlike|groupsAlike)\b/,
  // too many bonds: the one rule (perception/overBonded.ts) - no judge of its own beside it, the page's, a file's or a figure's
  "too many bonds": /^(?:export )?(?:function|const) (overBonded|tooMany|mostTaken|bridgesMetals|takesArrows|IODINE_TAKES|MANY_JUDGED)\b/,
  // a lent bond, the one form it is written and compared in, and the atom that lends it (perception/lentBond.ts)
  "lent bond": /^(?:export )?(?:function|const) (lentForm|lentBond|lender)\b/,
  // an acyl carbon and its kind - an acid's carbonyl, an ester's, an amide's, a ketone's (perception/acyls.ts): no test of its own beside it
  acyls: /^(?:export )?(?:function|const) (acylsOf|acylKind|isAcyl|isCarbonyl|isAcidCarbonyl|carbonylOf|OF_AN_ACID)\b/,
  // a peptide's residues - an alpha carbon, its N, its carbonyl carbon, its side chain - their peptide bonds and runs, and the main chain at an
  // alpha carbon reached from any side (perception/residues.ts): the layout asks it and keeps no test of its own
  residues: /^(?:export )?(?:function|const) (backbone|backboneOnward|alphaCarbon|alphaCarbons|isAlphaCarbon|residuesOf|residueOf|residueRuns|peptideBonds|sideChainOf)\b/,
  // which places are open - can carry a configuration, carry none, and one would say something (perception/stereo/open.ts `openIn`):
  // no rule of its own beside it, by first atoms or by groups of atoms alike
  "open places": /^(?:export )?(?:function|const) (openIn|placesOpen|atomKinds|lineCentres|stereocentreLike)\b/,
  // two rings bridged, rings bridged as a set, a cage, a cage core, a cage's atoms and the sizes they are read at (perception/cages.ts):
  // the layout, the stereo count, the CIP and the UI ask it, and none keeps a test of its own
  cages: /^(?:export )?(?:function|const) (sharesThreeAtoms|shares3|bridged|bridgedRings|allBridged|isCage|cageCore|cageAtoms|solidSized|CAGE_MOST_ATOMS|CAGE_MOST_RING|WHOLE_SOLID_MOST_ATOMS|BRIDGE_MOST)\b/,
  // the atoms a file states a valence for, where a reader would count hydrogens otherwise than the core, and the valence it states
  // (lib/chem/molWriter `statedValences`, the one rule both writers ask): no second list of them beside it
  "stated valence": /^(?:export )?(?:function|const) (statedValences|valencesStated|metalBoundValences|valenceWritten|VALENCE_STATED)\b/,
};

/**
 * The copies still standing outside the core, by concept, with the part of the foundation (docs: the design's section 5) that moves each. The
 * counts are the inventory's: a copy under a pattern's name that the inventory did not list is added as it is found.
 */
export const STILL_APART: Copy[] = [
  // rings: one perception, and the "smallest ring through" searches, the bridge test and the ring-system groupers onto it
  { concept: "rings", file: "lib/chem/ordersFromGeometry.ts", name: "smallRings", part: 2, why: "every simple cycle of three to six atoms, not a smallest set: its flatness test is asked of each (not moved in part 2)" },
  { concept: "rings", file: "lib/chem/protonation.ts", name: "smallRings", part: 2, why: "returns the smallest ring through each bond, each once, its atoms in order: the core's set holds two of bicyclo[2.2.2]octane's three six-rings, this returns all three, so the lists are not the same sets (not moved in part 2)" },
  { concept: "rings", file: "ui/features/Workspace/utils/expandPlace.ts", name: "ringsThrough", part: 2, why: "the rings through two neighbours of one atom, the shortest way round from one to the other, their atoms in order: another question than a smallest set (not moved in part 2)" },
  { concept: "rings", file: "ui/features/Workspace/utils/molecule3d.ts", name: "ringsOf", part: 2, why: "the smallest ring through each bond, each once (up to eight atoms), its atoms in order: the lists differ from a smallest set where rings tie, as protonation's (not moved in part 2)" },
  { concept: "rings", file: "ui/features/Workspace/utils/rings.ts", name: "ringsOf", part: 2, why: "the rings at a point of the page, for the UI: it takes its rings from the core and tests where the pointer is (display)" },
  { concept: "rings", file: "lib/layout/bridge.ts", name: "withSmallRings", part: 2, why: "the layout's own choice of ring set for a bridged system" },
  { concept: "rings", file: "lib/layout/cage.ts", name: "sixCycles", part: 2, why: "the six-cycles of a cage, the layout's own search" },
  { concept: "rings", file: "lib/layout/ringSets.ts", name: "ringSetsToTry", part: 2, why: "the layout's own choice of ring sets to try" },
  { concept: "rings", file: "lib/fileForms/cageCentresMarked.ts", name: "ringBonds", part: "by design", why: "a converter of saved files, which uses nothing of the rest of Meno (docs/FILE-IO.md, *Files saved by earlier builds*): the rule as it was for the form it converts, on the JSON alone, whatever the core comes to say later" },
  { concept: "rings", file: "lib/fileForms/cageCentresMarked.ts", name: "smallRings", part: "by design", why: "a converter of saved files, which uses nothing of the rest of Meno (docs/FILE-IO.md, *Files saved by earlier builds*): the rule as it was for the form it converts, on the JSON alone, whatever the core comes to say later" },
  // metals: every list in one file under its name (perception/elements.ts); what stands apart is a name for a set of it, or a test of its own
  { concept: "metals", file: "lib/layout/perceive.ts", name: "isMetal", part: 3, why: "the core's drawnRoundMetal under the name its importers use: a re-export, going as they move" },
  { concept: "metals", file: "lib/fileForms/arrangementsUntold.ts", name: "METALS", part: "by design", why: "a converter of saved files, which uses nothing of the rest of Meno (docs/FILE-IO.md, *Files saved by earlier builds*): the core's drawnRoundMetal as it was for the form it converts, and a test holds the two alike" },
  { concept: "metals", file: "lib/fileForms/electronsOfMetals.ts", name: "METALS", part: "by design", why: "a converter of saved files, which uses nothing of the rest of Meno (docs/FILE-IO.md, *Files saved by earlier builds*): the core's metal, without those no file of that form could have a ligand bound face-on to, and a test holds it to that list" },
  { concept: "metals", file: "lib/fileForms/pairsLentToMetals.ts", name: "METALS", part: "by design", why: "a converter of saved files, which uses nothing of the rest of Meno (docs/FILE-IO.md, *Files saved by earlier builds*): the core's metal up to lawrencium, and a test holds it to that list" },
  // valence tables: one count, one table (hydrogens and valence)
  { concept: "valence", file: "lib/figure/read.ts", name: "BONDS_LEFT", part: 12 },
  // the lone pair: the CIP's own count stands apart by design
  { concept: "lone pair", file: "lib/chem/cip/prepare.ts", name: "lonePairs", part: "14 B", why: "the conventions' count, for describing a configuration given (a carbanion's lone pair counted with its charge, its fourth place a phantom): not which atoms keep one - the core's rule would refuse a carbanion's label (cip.test.ts); asked of the core's count (lonePairsAt) of the atom as the conventions leave it" },
  { concept: "metals", file: "lib/chem/drawingFrom3d.ts", name: "IONIC", part: "stays", why: "a question of its own: the metals an anion's atoms hold as an ion where they stand in 3D, so that a line to the anion's middle atom is none - the lanthanides among them, zinc and aluminium not" },
  // the count of lone pairs: the layout's table and test, onto the core's count with the layout's own callers
  { concept: "lone pair count", file: "lib/layout/perceive.ts", name: "MAIN_GROUP_ELECTRONS", part: "to move", why: "the layout's own table of valence electrons, for twoLonePairsOnFour: goes once that asks the core's count (At and Rn, which only this table holds, added to the core's first)" },
  { concept: "lone pair count", file: "lib/layout/perceive.ts", name: "twoLonePairsOnFour", part: "to move", why: "whether an atom of four bonds keeps two lone pairs, for the layout's angles: to be asked of the core's count (lonePairsAt) with its callers" },
  // the hydrogen count: each onto the core's one count, in its file's queue (the order's section 4)
  { concept: "hydrogen count", file: "lib/chem/protonation.ts", name: "hydrogensOf", part: "stays", why: "a question of its own: the hydrogens a site can hold with and without its bonds to metals (each form offered), a P and an S at their higher valences where the bonds pass the lower (an H-phosphonate's P-H, which the core's count does not give: for the chemistry check, part 12's fixes)" },
  { concept: "hydrogen count", file: "lib/layout/drawingOf.ts", name: "undrawnHydrogens", part: "stays", why: "a drawing's count, the page's and a figure's structure's: a valence a file sets on the atom first, else the core's hydrogenCounts (part 12c)" },
  // a plain hydrogen: each a variant for its own question, named, or onto the core's test in its file's queue
  { concept: "plain hydrogen", file: "lib/chem/substructure.ts", name: "plainH", part: "stays", why: "a match ignores a map number (a named variant); else the core's test: one single bond to an atom neither an H nor a metal of the d or f block" },
  { concept: "plain hydrogen", file: "ui/features/Workspace/workflow/substituents.ts", name: "isPlainH", part: 12, why: "an option typed as H, not a drawn atom: an H, not D or T, with no charge - a question of its own: part 12c" },
  { concept: "plain hydrogen", file: "ui/features/Workspace/chem/hydrogensFolded.ts", name: "hydrogensFolded", part: "by design", why: "which H a layout counts with the stereocentre it is on: a use of the core's plain hydrogens (./stereoOf `plainHydrogensOf`), by the drawing's bonds, not a rule" },
  // the types for a centre, a double bond, an axis, a whole configuration
  { concept: "stereo types", file: "lib/chem/stereoOpen.ts", name: "StereoElement", part: 14 },
  { concept: "stereo types", file: "lib/chem/smiles.ts", name: "Configuration", part: 14 },
  { concept: "stereo types", file: "lib/entry.ts", name: "StereoElement", part: 14 },
  { concept: "stereo types", file: "lib/chem/referenceNumbering.ts", name: "NumberingCentre", part: 14 },
  { concept: "stereo types", file: "lib/layout/macrocycle.ts", name: "RingDouble", part: 14 },
  // the layout's names for what the core now defines: re-exports, staged, each going as its consumers move
  { concept: "stereo types", file: "lib/layout/stereo.ts", name: "Tetrahedral", part: 14, why: "re-exported from the core: no consumer's import line changes in the PR that made the core" },
  { concept: "stereo types", file: "lib/layout/stereo.ts", name: "Axial", part: 14, why: "re-exported from the core, as Tetrahedral" },
  { concept: "stereo types", file: "lib/layout/stereo.ts", name: "Cumulated", part: 14, why: "re-exported from the core, as Tetrahedral (part 14 A)" },
  { concept: "stereo types", file: "lib/layout/perceive.ts", name: "CisTrans", part: 14, why: "re-exported from the core, as Tetrahedral" },
  // symmetry: the layout's ranks and the Kekule ranker onto the core's refinement and search (parts 6a, 6b); the orbits of the aromatic form
  // identity's until part 13; and the matchers of two graphs, which are not the symmetry of one
  { concept: "symmetry", file: "lib/layout/ranks.ts", name: "canonicalRanks", part: "by design", why: "the layout's name for the core's canonical ranks of the input its Molecule was perceived from: written over the core's search (part 6b), not a second one" },
  { concept: "symmetry", file: "lib/chem/identity.ts", name: "symmetryOrbits", part: 13, why: "the orbits of the aromatic form, over the core's orbits as drawn: identity's own until part 13" },
  { concept: "symmetry", file: "lib/chem/accelMapper.ts", name: "isomorphisms", part: "by design", why: "a matcher of two graphs, not the symmetry of one" },
  { concept: "symmetry", file: "lib/layout/scaffold.ts", name: "coreMatches", part: "by design", why: "a matcher of two graphs, not the symmetry of one" },
  { concept: "symmetry", file: "lib/layout/morph.ts", name: "matchedAtoms", part: "by design", why: "a matcher of two graphs, not the symmetry of one" },
  { concept: "runs", file: "lib/chem/stereoOpen.ts", name: "cumulatedRuns", part: "by design", why: "groups the double bonds a structure leaves open by the runs they are in: written over the core's runs (part 4), not a second finder of them" },
  // tests of a ring as aromatic that are not Meno's rule nor its two forms (perception/aromatic.ts): each answers a question of its own
  { concept: "aromatic tests", file: "lib/chem/aromaticSides.ts", name: "aromaticRing", part: "stays", why: "display, by design: a ring drawn with its double bonds in turn, for the side its second lines are drawn on" },
  { concept: "aromatic tests", file: "lib/chem/contract.ts", name: "aromaticBonds", part: "stays", why: "by design, of a drawing: a six-ring drawn alternating, matched as a group's ring when Clean-up writes groups by their labels" },
  { concept: "aromatic tests", file: "lib/chem/reactionMap.ts", name: "aromaticBonds", part: "stays", why: "a use of the core's aromaticForm, not a rule: its bonds of order 4 as a set of atom pairs" },
  { concept: "aromatic tests", file: "ui/features/Workspace/utils/becoming.ts", name: "aromaticBonds", part: "stays", why: "a use of the core's aromaticForm, not a rule: the bonds it writes otherwise than they are drawn, so that a second line that only lies on another bond of the ring is no bond made or broken" },
  { concept: "aromatic tests", file: "lib/chem/ordersFromGeometry.ts", name: "isFlat", part: "stays", why: "from geometry, by design: a ring flat in space, where orders are read from 3D coordinates" },
  { concept: "aromatic tests", file: "lib/chem/protonation.ts", name: "isFlat", part: "stays", why: "by its bonds, by design: a five- or six-ring each of whose atoms has a multiple bond or is N, O or S - flat, for where an H goes; no count of electrons" },
  // where two groups are alike: identity's form of the one test and the page's by atom id are askers of it; a name of another question
  { concept: "alike groups", file: "lib/chem/identity.ts", name: "groupsAlike", part: "by design", why: "the one test asked of the structure as identity compares it, by the input's atoms: a use of the core's alikeIn, not a rule" },
  { concept: "alike groups", file: "ui/features/Workspace/chem/alikeGroups.ts", name: "alikeIn", part: "by design", why: "the one test asked of a drawing by atom id, through identity's groupsAlike: a use, not a rule" },
  { concept: "alike groups", file: "lib/nodes/base.ts", name: "alikeIn", part: "stays", why: "another question under the name: whether two values of a step's setting (a method, a basis) are written alike" },
  // which places are open: identity's form of the one answer is an asker of it
  { concept: "open places", file: "lib/chem/identity.ts", name: "placesOpen", part: "by design", why: "the one answer asked of the structure as identity compares it, by the input's atoms: a use of the core's openIn, not a rule" },
  { concept: "open places", file: "ui/features/Workspace/chem/blocks3d.ts", name: "openIn", part: "stays", why: "another question under the name: what a block made in 3D leaves open of what its count said, by the drawing's ids" },
  // a file's rule over the core's count, by design: what a file states, not a count
  { concept: "stated valence", file: "lib/chem/molWriter.ts", name: "statedValences", part: "by design", why: "a file's rule: which atoms a MOL file states a valence for and what it states - its bonds' orders as written and the core's hydrogenCounts - so that a reader leaves the core's hydrogens; no count of its own, and the one rule the 2D and the 3D writer ask" },
];

/** The top-level declarations in a file's text that a concept's pattern names: name and line. */
export function declarationsIn(text: string, concept: RegExp): { name: string; line: number }[] {
  return text.split("\n").flatMap((l, i) => {
    const m = concept.exec(l);
    return m ? [{ name: m[1], line: i + 1 }] : [];
  });
}

/** Whether a file declares or re-exports `name`: as a top-level declaration, or in an `export type { ... }` list. */
export function declares(text: string, name: string): boolean {
  const decl = new RegExp(`^(?:export )?(?:async )?(?:function|const|type|class) ${name}\\b`, "m");
  const reexport = new RegExp(`^export type \\{[^}]*\\b${name}\\b[^}]*\\}`, "m");
  return decl.test(text) || reexport.test(text);
}

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return name === "node_modules" || p === CORE || name === "test" ? [] : files(p);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [p] : [];
  });
}

describe("one definition per concept: the ratchet", () => {
  it("lists each copy once, by concept, file and name", () => {
    const seen = new Set<string>();
    for (const c of STILL_APART) {
      const id = `${c.concept}|${c.file}|${c.name}`;
      expect([id, seen.has(id)]).toEqual([id, false]);
      seen.add(id);
      expect(Object.keys(CONCEPTS)).toContain(c.concept);
    }
  });

  it("finds every listed copy still declared where it is said to be: a copy that moved takes its line out of the table", () => {
    const missing = STILL_APART.filter((c) => {
      try {
        return !declares(readFileSync(join(SRC, c.file), "utf8"), c.name);
      } catch {
        return true;
      }
    }).map((c) => `${c.file} ${c.name}`);
    expect(missing).toEqual([]);
  });

  it("finds no declaration of a concept outside the core that the table does not list: a copy made anew", () => {
    const listed = new Set(STILL_APART.map((c) => `${c.file}|${c.name}`));
    const found = files(SRC).flatMap((f) => {
      const text = readFileSync(f, "utf8");
      const file = slash(relative(SRC, f));
      return Object.values(CONCEPTS).flatMap((re) => declarationsIn(text, re).map((d) => ({ file, ...d })));
    });
    const unlisted = found.filter((d) => !listed.has(`${d.file}|${d.name}`)).map((d) => `${d.file}:${d.line} ${d.name}`);
    expect(unlisted).toEqual([]);
  }, measured(1_200));

  it("gives a reason for each copy that is to stay by design, and a part for each that is to move", () => {
    for (const c of STILL_APART) expect([c.file, c.name, typeof c.part === "number" || !!c.why]).toEqual([c.file, c.name, true]);
  });
});

describe("the ratchet's own reading, so that it bites", () => {
  it("finds a new copy of a concept: a ring search, a metal list, a parity, a type for a centre, the aromatic rule, a hydrogen count, a plain hydrogen, a lone pair's rule and its count, a symmetry search, a test of rings bridged or a cage", () => {
    expect(declarationsIn("export function ringThrough(g, a) {}\nconst x = 1;\n", CONCEPTS.rings)).toEqual([{ name: "ringThrough", line: 1 }]);
    expect(declarationsIn("const METALS = new Set([]);\n", CONCEPTS.metals)).toEqual([{ name: "METALS", line: 1 }]);
    expect(declarationsIn("function parity(p: number[]) {}\n", CONCEPTS.parity)).toEqual([{ name: "parity", line: 1 }]);
    expect(declarationsIn("export type Tetrahedral = { volume: 1 | -1 };\n", CONCEPTS["stereo types"])).toEqual([{ name: "Tetrahedral", line: 1 }]);
    expect(declarationsIn("export function aromaticAtoms(rings, electrons) {}\nconst MOST_PIXELS = 1;\n", CONCEPTS["aromatic rule"])).toEqual([{ name: "aromaticAtoms", line: 1 }]);
    expect(declarationsIn("export function symmetryOrbits(g) {}\nconst settleBudgets = 1;\n", CONCEPTS.symmetry)).toEqual([{ name: "symmetryOrbits", line: 1 }]);
    expect(declarationsIn("function lonePairs(p, a) {}\nexport function lonePairsIn3d() {}\n", CONCEPTS["lone pair"])).toEqual([{ name: "lonePairs", line: 1 }]);
    expect(declarationsIn("const PAIRED = new Set([]);\nexport function hasLonePair(a) {}\nexport function lonePairsOn(a) {}\n", CONCEPTS["lone pair count"])).toEqual([{ name: "hasLonePair", line: 2 }]);
    expect(declarationsIn("function implicitOf(atoms, bonds) {}\nconst hydrogensOfThem = 1;\n", CONCEPTS["hydrogen count"])).toEqual([{ name: "implicitOf", line: 1 }]);
    expect(declarationsIn("const isPlainH = (a) => a.el === 'H';\nconst plainHydrogens = 1;\n", CONCEPTS["plain hydrogen"])).toEqual([{ name: "isPlainH", line: 1 }]);
    expect(declarationsIn("function aromaticRing(ring) {}\nconst isFlatter = 1;\n", CONCEPTS["aromatic tests"])).toEqual([{ name: "aromaticRing", line: 1 }]);
    expect(declarationsIn("export function configuredFrom(bonds, places) {}\nconst configuredFromAbove = 1;\n", CONCEPTS["from places"])).toEqual([{ name: "configuredFrom", line: 1 }]);
    expect(declarationsIn("const CENTRES = new Set(['C']);\nconst CENTRES_SEEN = 1;\n", CONCEPTS["centre elements"])).toEqual([{ name: "CENTRES", line: 1 }]);
    expect(declarationsIn("function isCarbonyl(mol, c) {}\nconst isCarbonylish = 1;\n", CONCEPTS.acyls)).toEqual([{ name: "isCarbonyl", line: 1 }]);
    expect(declarationsIn("function backbone(mol, a, parent, children) {}\nconst backbones = 1;\n", CONCEPTS.residues)).toEqual([{ name: "backbone", line: 1 }]);
    expect(declarationsIn("const isAlphaCarbon = (mol, c) => true;\nfunction residueRunsDrawn() {}\n", CONCEPTS.residues)).toEqual([{ name: "isAlphaCarbon", line: 1 }]);
    expect(declarationsIn("function lineCentres(atoms, bonds) {}\nconst openInside = 1;\n", CONCEPTS["open places"])).toEqual([{ name: "lineCentres", line: 1 }]);
    expect(declarationsIn("function metalBoundValences(model) {}\nconst statedValencesSeen = 1;\n", CONCEPTS["stated valence"])).toEqual([{ name: "metalBoundValences", line: 1 }]);
    expect(declarationsIn("function bridgedRings(rings) {}\nconst isCaged = 1;\nexport const CAGE_MOST_ATOMS = 16;\n", CONCEPTS.cages)).toEqual([
      { name: "bridgedRings", line: 1 },
      { name: "CAGE_MOST_ATOMS", line: 3 },
    ]);
  });

  it("leaves a use, a local and an import alone: only a declaration counts", () => {
    expect(declarationsIn("const r = ringThrough(g, a);\n  const ringsOf = 1;\nimport { isMetal } from './x';\n", CONCEPTS.rings)).toEqual([]);
    expect(declarationsIn("import type { Tetrahedral } from './x';\n", CONCEPTS["stereo types"])).toEqual([]);
  });

  it("tells a declaration from its absence, and sees a re-export", () => {
    expect(declares("export function ringThrough() {}", "ringThrough")).toBe(true);
    expect(declares("const something = 1;", "ringThrough")).toBe(false);
    expect(declares('export type { Axial, Tetrahedral };', "Axial")).toBe(true);
    expect(declares("// function ringThrough", "ringThrough")).toBe(false);
  });
});
