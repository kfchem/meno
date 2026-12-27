/**
 * Compounds by their common names, with no plugin (lib/chem/commonCompounds; docs/CTFILE.md, *Common compounds*): each typed, drawn as Quick
 * Add's field draws it, and read back from the drawing - its formula, the R or S of its centres and the E or Z of its double bonds,
 * all written here by hand.
 */
import { afterEach, describe, expect, it } from "vitest";
import { labelProblem, setCustomAbbreviations } from "../../../../lib/chem/abbreviations";
import { COMMON_COMPOUNDS } from "../../../../lib/chem/commonCompounds";
import { keptLabel, liveLabel } from "../../../../lib/chem/smartLabel";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { measured } from "../../../../testing/timeouts";
import { enterDoes, fieldReadings, fieldRows, readingSaid } from "../quickAddSmiles";
import { labelReading } from "../utils/labelTyping";
import { namedArriving } from "../utils/quickAddSmiles";
import { cipMarksOf } from "./cipMarks";
import { formulaOfDrawn, formulaWritten } from "./nameLookup";
import { resolve } from "./resolve";

/** Name, formula, and its centres and double bonds, each by its number in the compound's name, in the order the row's SMILES has them. */
const BY_HAND: readonly (readonly [name: string, formula: string, stereo?: string])[] = [
  ["lauric acid", "C12H24O2"],
  ["myristic acid", "C14H28O2"],
  ["palmitic acid", "C16H32O2"],
  ["stearic acid", "C18H36O2"],
  ["oleic acid", "C18H34O2", "9Z"],
  ["linoleic acid", "C18H32O2", "12Z 9Z"],
  ["linolenic acid", "C18H30O2", "15Z 12Z 9Z"],
  ["arachidonic acid", "C20H32O2", "14Z 11Z 8Z 5Z"],
  ["propionic acid", "C3H6O2"],
  ["butyric acid", "C4H8O2"],
  ["pivalic acid", "C5H10O2"],
  ["acrylic acid", "C3H4O2"],
  ["pyruvic acid", "C3H4O3"],
  ["lactic acid", "C3H6O3"],
  ["mandelic acid", "C8H8O3"],
  ["oxalic acid", "C2H2O4"],
  ["malonic acid", "C3H4O4"],
  ["succinic acid", "C4H6O4"],
  ["adipic acid", "C6H10O4"],
  ["maleic acid", "C4H4O4", "2Z"],
  ["fumaric acid", "C4H4O4", "2E"],
  ["malic acid", "C4H6O5"],
  ["tartaric acid", "C4H6O6"],
  ["citric acid", "C6H8O7"],
  ["ascorbic acid", "C6H8O6", "6S 5R"],
  ["salicylic acid", "C7H6O3"],
  ["phthalic acid", "C8H6O4"],
  ["terephthalic acid", "C8H6O4"],
  ["cinnamic acid", "C9H8O2", "2E"],
  ["nicotinic acid", "C6H5NO2"],
  ["4-nitrobenzoic acid", "C7H5NO4"],
  ["4-aminobenzoic acid", "C7H7NO2"],
  ["maleic anhydride", "C4H2O3"],
  ["succinic anhydride", "C4H4O3"],
  ["phthalic anhydride", "C8H4O3"],
  ["ethylene", "C2H4"],
  ["acetylene", "C2H2"],
  ["propylene", "C3H6"],
  ["isobutylene", "C4H8"],
  ["1,3-butadiene", "C4H6"],
  ["isoprene", "C5H8"],
  ["cyclohexene", "C6H10"],
  ["cyclopentadiene", "C5H6"],
  ["phenylacetylene", "C8H6"],
  ["cumene", "C9H12"],
  ["biphenyl", "C12H10"],
  ["trans-stilbene", "C14H12", "E"],
  ["cis-stilbene", "C14H12", "Z"],
  ["anthracene", "C14H10"],
  ["phenanthrene", "C14H10"],
  ["pyrene", "C16H10"],
  ["glycerol", "C3H8O3"],
  ["allyl alcohol", "C3H6O"],
  ["cyclohexanol", "C6H12O"],
  ["catechol", "C6H6O2"],
  ["resorcinol", "C6H6O2"],
  ["hydroquinone", "C6H6O2"],
  ["o-cresol", "C7H8O"],
  ["m-cresol", "C7H8O"],
  ["p-cresol", "C7H8O"],
  ["4-nitrophenol", "C6H5NO3"],
  ["1-naphthol", "C10H8O"],
  ["2-naphthol", "C10H8O"],
  ["bisphenol A", "C15H16O2"],
  ["phenolphthalein", "C20H14O4"],
  ["formaldehyde", "CH2O"],
  ["acetaldehyde", "C2H4O"],
  ["salicylaldehyde", "C7H6O2"],
  ["cinnamaldehyde", "C9H8O", "2E"],
  ["furfural", "C5H4O2"],
  ["vanillin", "C8H8O3"],
  ["2-butanone", "C4H8O"],
  ["cyclopentanone", "C5H8O"],
  ["cyclohexanone", "C6H10O"],
  ["acetophenone", "C8H8O"],
  ["benzophenone", "C13H10O"],
  ["acetylacetone", "C5H8O2"],
  ["benzoin", "C14H12O2"],
  ["1,4-benzoquinone", "C6H4O2"],
  ["ethyl acetoacetate", "C6H10O3"],
  ["diethyl malonate", "C7H12O4"],
  ["methyl acrylate", "C4H6O2"],
  ["methyl methacrylate", "C5H8O2"],
  ["methyl salicylate", "C8H8O3"],
  ["ethylene oxide", "C2H4O"],
  ["epichlorohydrin", "C3H5ClO"],
  ["benzylamine", "C7H9N"],
  ["4-nitroaniline", "C6H6N2O2"],
  ["piperazine", "C4H10N2"],
  ["acetamide", "C2H5NO"],
  ["benzamide", "C7H7NO"],
  ["acetanilide", "C8H9NO"],
  ["thiourea", "CH4N2S"],
  ["acrylonitrile", "C3H3N"],
  ["pyrazole", "C3H4N2"],
  ["oxazole", "C3H3NO"],
  ["thiazole", "C3H3NS"],
  ["pyrimidine", "C4H4N2"],
  ["pyrazine", "C4H4N2"],
  ["isoquinoline", "C9H7N"],
  ["benzofuran", "C8H6O"],
  ["benzothiophene", "C8H6S"],
  ["benzimidazole", "C7H6N2"],
  ["coumarin", "C9H6O2"],
  ["adenine", "C5H5N5"],
  ["guanine", "C5H5N5O"],
  ["cytosine", "C4H5N3O"],
  ["thymine", "C5H6N2O2"],
  ["uracil", "C4H4N2O2"],
  ["menthol", "C10H20O", "5R 2S 1R"],
  ["camphor", "C10H16O"],
  ["limonene", "C10H16"],
  ["geraniol", "C10H18O", "2E"],
  ["nicotine", "C10H14N2", "2S"],
  ["caffeine", "C8H10N4O2"],
  ["cholesterol", "C27H46O", "20R 17R 14S 13R 9S 8S 10R 3S"],
  ["testosterone", "C19H28O2", "13S 9S 8R 10R 14S 17S"],
  ["estradiol", "C18H24O2", "13S 9S 8R 14S 17S"],
  ["dopamine", "C8H11NO2"],
  ["serotonin", "C10H12N2O"],
  ["histamine", "C5H9N3"],
  ["adrenaline", "C9H13NO3", "1R"],
  ["glycine", "C2H5NO2"],
  ["alanine", "C3H7NO2"],
  ["valine", "C5H11NO2"],
  ["leucine", "C6H13NO2"],
  ["isoleucine", "C6H13NO2"],
  ["serine", "C3H7NO3"],
  ["threonine", "C4H9NO3"],
  ["cysteine", "C3H7NO2S"],
  ["methionine", "C5H11NO2S"],
  ["phenylalanine", "C9H11NO2"],
  ["tyrosine", "C9H11NO3"],
  ["tryptophan", "C11H12N2O2"],
  ["histidine", "C6H9N3O2"],
  ["lysine", "C6H14N2O2"],
  ["arginine", "C6H14N4O2"],
  ["aspartic acid", "C4H7NO4"],
  ["glutamic acid", "C5H9NO4"],
  ["asparagine", "C4H8N2O3"],
  ["glutamine", "C5H10N2O3"],
  ["aspirin", "C9H8O4"],
  ["paracetamol", "C8H9NO2"],
  ["ibuprofen", "C13H18O2"],
  ["naproxen", "C14H14O3", "2S"],
  ["benzocaine", "C9H11NO2"],
  ["lidocaine", "C14H22N2O"],
  ["diazepam", "C16H13ClN2O"],
  ["phenobarbital", "C12H12N2O3"],
  ["penicillin G", "C16H18N2O4S", "5R 6R 2S"],
];

/** And of those whose name alone leaves it open - or that is the mirror image of what the name alone means -, with the word that says it. */
const WITH_DESCRIPTOR: readonly (readonly [name: string, stereo: string])[] = [
  ["L-lactic acid", "S"],
  ["D-lactic acid", "R"],
  ["(R)-mandelic acid", "R"],
  ["L-malic acid", "S"],
  ["L-tartaric acid", "R R"],
  ["(2S,3S)-tartaric acid", "S S"],
  ["(S)-benzoin", "S"],
  ["(R)-epichlorohydrin", "R"],
  ["(+)-menthol", "S R S"],
  ["(-)-menthol", "R S R"],
  ["(1R)-camphor", "R R"],
  ["(-)-camphor", "S S"],
  ["(R)-limonene", "R"],
  ["(S)-limonene", "S"],
  ["(S)-ibuprofen", "S"],
  ["(R)-ibuprofen", "R"],
  ["L-alanine", "S"],
  ["D-alanine", "R"],
  ["L-valine", "S"],
  ["L-leucine", "S"],
  ["L-isoleucine", "S S"],
  ["L-serine", "S"],
  ["L-threonine", "R S"],
  ["L-cysteine", "R"],
  ["L-methionine", "S"],
  ["L-phenylalanine", "S"],
  ["L-tyrosine", "S"],
  ["L-tryptophan", "S"],
  ["L-histidine", "S"],
  ["L-lysine", "S"],
  ["L-arginine", "S"],
  ["L-aspartic acid", "S"],
  ["L-glutamic acid", "S"],
  ["L-asparagine", "S"],
  ["L-glutamine", "S"],
];

const style = styleOf(DEFAULT_STYLE_CHOICE);

/** What `name` typed is offered as, first, and what its drawing is read as: its formula, and its marks in the order of its atoms. */
async function drawn(name: string) {
  const first = resolve(name, "molecule").readings[0];
  if (first?.as !== "label") return { formula: "none", stereo: "" };
  const m = await namedArriving(first.label, style);
  // (R, S, E and Z are worked out where they are shown: shown everywhere here)
  const { centres, doubleBonds } = cipMarksOf({ ...m, atoms: m.atoms.map((a) => ({ ...a, stereoShown: true })), bonds: m.bonds.map((b) => ({ ...b, stereoShown: true })) });
  const formula = formulaOfDrawn(m);
  const marks = [...m.bonds.flatMap((b) => (doubleBonds.has(b.id) ? [[Math.min(b.a, b.b), doubleBonds.get(b.id)!] as const] : [])), ...centres];
  return { formula: formula ? formulaWritten(formula) : "none", stereo: marks.sort((a, b) => a[0] - b[0]).map(([, l]) => l).join(" ") };
}

describe("a compound by its common name", () => {
  it("is drawn as its name means it, and says no R, S, E or Z that the name does not", async () => {
    expect(BY_HAND.map(([name]) => name).sort()).toEqual(COMMON_COMPOUNDS.map((c) => c.label).sort());
    const read = [];
    for (const [name] of BY_HAND) read.push([name, await drawn(name)]);
    expect(read).toEqual(BY_HAND.map(([name, formula, stereo = ""]) => [name, { formula, stereo: stereo.replace(/\d+/g, "") }]));
  }, measured(1_500));

  it("with a descriptor before it is that one of its mirror images", async () => {
    const read = [];
    for (const [name] of WITH_DESCRIPTOR) read.push([name, (await drawn(name)).stereo]);
    expect(read).toEqual(WITH_DESCRIPTOR);
  }, measured(300));

  it("is found by each of its names, in any case, before a look-up; a name of several compounds is none of them", () => {
    for (const c of COMMON_COMPOUNDS)
      for (const name of [c.label, ...(c.also ?? []), c.label.toUpperCase(), c.label[0].toUpperCase() + c.label.slice(1)]) {
        const first = resolve(name, "molecule").readings[0];
        expect([name, first?.as === "label" && first.name]).toEqual([name, c.name]);
      }
    for (const name of ["glucose", "cresol", "citral", "benzoquinone", "naphthol", "stilbene"]) expect([name, resolve(name, "molecule").readings]).toEqual([name, []]);
  }, measured(1_400));
});

describe("an abbreviation of the chemist's own by a common compound's name", () => {
  afterEach(() => setCustomAbbreviations([]));
  /** What the field offers for `text`, aimed at a point or at an atom, and what Enter does. */
  const field = (text: string, on: "point" | "atom") => {
    const { readings, group } = fieldReadings(text, true, { on, draw: () => {} });
    const rows = fieldRows(readings, false, group);
    return [...rows.offered.map(readingSaid), enterDoes(rows, 0, false, group)];
  };

  it("is their group, in their capitals or in small letters, in the field and on an atom", () => {
    const before = field("thymine", "point");
    expect(before).toEqual(["thymine \u00b7 C5H6N2O2", "named"]);
    for (const label of ["thymine", "Thymine"]) {
      setCustomAbbreviations([{ label, smiles: "*N1C=C(C)C(=O)NC1=O", name: "thymin-1-yl" }]);
      for (const text of new Set(["thymine", label])) {
        expect([label, text, field(text, "point")]).toEqual([label, text, [`${label} \u00b7 C5H6N2O2`, "group"]]);
        expect([label, text, field(text, "atom")]).toEqual([label, text, ["thymin-1-yl \u00b7 C5H5N2O2", "group"]]);
        expect([label, text, keptLabel(text, labelReading), liveLabel(text, labelReading)]).toEqual([label, text, label, label]);
      }
      // (another common compound as ever)
      expect(field("menthol", "point")).toEqual(["menthol \u00b7 C10H20O", "named"]);
    }
    setCustomAbbreviations([]);
    expect(field("thymine", "point")).toEqual(before);
  });

  it("may be given that name, as none the dictionary had before may", () => {
    expect(COMMON_COMPOUNDS.map((c) => c.label).filter((l) => /^[a-z]\S*$/i.test(l) && l.length <= 24 && labelProblem(l) !== null)).toEqual([]);
    expect(labelProblem("proline")).toBe("proline already means proline.");
  });
});
