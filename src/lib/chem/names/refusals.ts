/** Why a name was not read: each sentence once. */
const quoted = (s: string) => `"${s}"`;
const ELEMENT: Record<string, string> = { C: "Carbon", N: "Nitrogen", O: "Oxygen", S: "Sulfur" };

export const notAWord = (before: string, rest: string) => (before ? `Not read after ${quoted(before)}: ${quoted(rest)} is no part of a name Meno knows.` : `${quoted(rest)} is no part of a name Meno knows.`);
export const notBeside = (word: string) => `${quoted(word)} is a name that Meno reads by itself, but not with what stands beside it here.`;
export const noSide = (label: string) => `${label} is said where Meno knows no plane of the rings that alpha and beta are told from. R or S says it there.`;
export const endsEarly = (before: string) => `The name is not whole, or Meno does not know how it ends: ${quoted(before)}.`;
export const openBracket = (from: string) => `A bracket opened at ${quoted(from)} is not closed.`;
export const strayBracket = (c: string) => `The bracket ${quoted(c)} closes nothing.`;
export const aminoOnly = (word: string) => `"${word}" is read before an amino acid only.`;
export const noPlace = (locant: string, on: string) => `Locant ${locant} is not on ${quoted(on)}.`;
export const taken = (locant: string, on: string) => `At ${locant} of ${quoted(on)} no oxygen is left for what is named there.`;
export const noOxide = (locant: string, on: string) => `The atom at ${locant} of ${quoted(on)} cannot take the oxygen of such an oxide.`;
export const noRoom = (el: string, locant: string) => `${ELEMENT[el] ?? el}${locant && locant !== el ? ` ${locant}` : ""} would have too many bonds.`;
export const noIsotopeThere = (label: string, locant: string) => (locant ? `There is no hydrogen or atom for ${quoted(label)} at ${locant}.` : `There are not as many places for ${quoted(label)} as the name says.`);
export const isotopeOpen = (label: string) => `The name does not say where ${quoted(label)} is.`;
export const isotopeCount = (label: string, n: number, places: number) => `${n} of ${quoted(label)}, and ${places} places for them.`;
export const nowhere = (what: string, on: string) => `There is no place for ${quoted(what)} on ${quoted(on)}.`;
export const ringTooSmall = (n: number) => `A ring has three atoms or more, not ${n}.`;
export const groupsForPlaces = (groups: number, places: number, on: string) => `${groups} ${groups === 1 ? "group is" : "groups are"} named for ${places} ${places === 1 ? "place" : "places"} on ${quoted(on)}.`;
export const twoSides = (locant: string) => `The sides given at ${locant} do not go together.`;
/** R or S, and alpha or beta, given for one place. */
export const twoHands = (locant: string, hand: string, side: string) => `${hand} and ${side}${locant ? ` at ${locant}` : " at one centre"} do not go together: the one says the other arrangement than the other does.`;
const listed = (all: readonly string[]) => (all.length > 1 ? `${all.slice(0, -1).join(", ")} and ${all[all.length - 1]}` : all[0]);
export const cannotStand = (locants: readonly string[]) => `The configurations ${locants.length ? `at ${listed(locants)}` : "given"} cannot all be as the name says them: no ring system can be built so, or they hang on a place the name leaves open.`;
export const onlyRelative = (locant: string) => `The name says how two centres of its parent stand to each other, and not how they stand to the one${locant ? ` at ${locant}` : ""}.`;
/** R or S for an axis (P-92.1.2.2.1, P-93.5.5.1): two rings that cannot turn past each other. */
export const axisHand = (label: string) => `${label} is given without a place. If it is the hand of the axis between two rings, which cannot turn past each other, Meno does not hold that from a name: without "(${label})" the name is read, for both hands.`;
export const notACentre = (label: string, locant: string) => `${label} is given ${locant ? `at ${locant}` : "without a place"}, where the structure has nothing it can say.`;
export const acidUnclear = (on: string) => `"${on}" has an O(-) on a phosphorus or sulfur that also has hydrogen, which no acid or anion has.`;
export const onlyOnCarbon = (group: string) => `${quoted(group)} is two nitrogens on a carbon atom, and here there is none for it.`;
export const ketoneAtEnd = (name: string) => `${quoted(name)} puts a ketone at the end of a chain, where its C=O is an aldehyde: another place is meant, or another ending.`;
export const hydroxyThere = (at: string, of: string) => `${quoted(of)} already has a hydroxy group at ${at}, and no other group on oxygen is put there.`;
export const unclear = (word: string) => `${quoted(word)} by itself does not say one compound.`;
export const placesNeeded = (word: string, n: number) => `${quoted(word)} is a ring with ${n} atoms that are not carbon, and does not say where they stand: their places go before its name.`;
export const halogenInRing = (word: string) => `${quoted(word)} would have a halogen atom in its ring, and does not say where or with how many bonds.`;
export const racemicOrEach = '"(R,S)" and "(RS)" without places may mean a racemate or one letter for each centre, and this compound has more than one: give the places, as in "(2R,3S)-" or, for a racemate, "(2RS,3SR)-".';
export const smallHand = (letter: string, name: string) => `"${letter}-" in small letters may be the old sign of rotation or "${letter.toUpperCase()}-" typed small, and for ${name} these are two compounds: write "${letter.toUpperCase()}-", or "(${letter === "d" ? "+" : "-"})-" for the sign.`;
export const severalRacemic = '"RS" stands in more than one pair of brackets, and the name does not say whether these centres are turned together.';
export const manyCentres = (label: string) => `${label} is given without a place, and it could stand at several.`;
export const handUnfit = (hand: string) => `${quoted(hand)} is given to an amino acid that has no such centre here, or another one than its descriptors say.`;
export const threeUnfit = "The descriptors given are not those of this amino acid, in either hand: its two centres stand to each other as its name says.";
export const cisUnclear = (word: string) => `${quoted(word)} does not say which two groups it is about here.`;
export const hydrogenUnfit = (on: string) => `The hydrogen given does not fit the double bonds of ${quoted(on)}.`;
export const manyPlaces = (on: string) => `${quoted(on)} is attached at more than one place, which Meno does not read yet.`;
export const fusedUnfit = (said: string, on: string) => `${quoted(said)} does not say how the rings of ${quoted(on)} are fused.`;
export const fusedPlaces = (ring: string) => `${quoted(ring)} needs the places of its atoms, in square brackets before it.`;
/** 3S-8.2: what is beside an opened ring has R and S only. */
export const openedSide = (label: string) => `${label} is said of a ring that is open, or that turns freely beside one. R or S says it there.`;
export const bridgeSide = (on: string) => `The name does not say on which side ${quoted(on)} is, as in "5alpha,6alpha-epoxy".`;
export const facing = (on: string) => `The groups of this name are on both of the rings that face each other in ${quoted(on)}. Meno's structure does not say which of them are above one another, so that two compounds would read alike.`;
export const spiroUnfit = (said: string, on: string) => `${quoted(said)} does not say an atom that the rings of ${quoted(on)} can share.`;
export const bridgeUnfit = (on: string) => `The bridges of ${quoted(on)} do not fit its rings: a place is not there, or its atom has no bond left for one.`;
export const fusedOwn = (on: string) => `The rings of ${quoted(on)} have a name and numbers of their own, and these are not the rule's: Meno reads that name only.`;
export const fusedUnnumbered = (on: string) => `Meno does not number the rings of ${quoted(on)} yet.`;
export const overBudget = "The name can be read in more ways than Meno tries.";
export const boundHydride = (name: string) => `The hydrogen of ${quoted(name)} is not known to be the ion H-: Meno reads hydrides of ions only of lithium to caesium and calcium to barium.`;
export const unbalanced = "The charges of the ions named do not cancel.";
export const notAnIon = (what: string, role: string) => `${quoted(what)} is not ${role === "anion" ? "an anion" : "a cation"}, which has to stand here.`;
export const nothing = "There is no name to read.";

/** Why a structure has no name: each sentence once. */
const CLASSES: Record<string, string> = {
  "peroxy acid": "peroxy acids", anhydride: "anhydrides", "acid halide": "acid halides", hydrazide: "hydrazides", carbonic: "carbonates, carbamates and ureas", cyanate: "cyanates and cyanamides",
  thio: "thio acids and their kin", thiourea: "thioureas", thioester: "thio acids and their kin", thioketone: "thioketones", amidine: "amidines", imidic: "imidic acids and their esters", "sulfur acid": "acids of sulfur and their kin", "sulfur oxoacid": "acids of sulfur and their kin",
  oxoacid: "acids of phosphorus, boron and arsenic", pseudoester: "esters of other acids than carboxylic ones and alcohols of carbon", hydroperoxide: "peroxides", hydroxylamine: "hydroxylamines", "N-halo amine": "amines with a halogen on nitrogen",
  "hydroxy on a heteroatom": "OH groups on other atoms than carbon", ester: "esters whose acids are not one parent",
};
const no = (what: string) => `Meno does not name ${what} yet.`;
export const noClass = (name: string) => no(CLASSES[name] ?? `this kind of ${name}`);
export const noIons = no("ions");
export const noRadicals = no("radicals and atoms of an unusual valence");
export const noOpen = no("structures with open places or groups only named");
export const noIsotopes = "Meno does not yet know how to say in a name where the isotopes of this structure are.";
export const noSeveral = no("salts and structures of several parts");
export const noRepeats = no("repeating units without a count");
export const noRing = no("this ring system");
export const noGroupOn = (el: string) => no(`groups joined through ${(ELEMENT[el] ?? el).toLowerCase() === el.toLowerCase() ? el : ELEMENT[el].toLowerCase()} in this way`);
export const noParent = (el: string) => no(`compounds built on ${el === "C" ? "this carbon skeleton" : (ELEMENT[el]?.toLowerCase() ?? el)}`);
export const noConfiguration = "The configuration is one that Meno cannot say in a name yet.";
export const tooLarge = "The structure is too large to be numbered for a name.";
export const noStructure = "There is no structure to name.";
export const noName = "Meno has no name for this structure.";
export const noDerivative = (word: string, of: string) => `"${of}" has no one place that makes its ${word}.`;
export const racemicResidue = "DL says nothing certain in a peptide, whose other centres may stand either way to it: name each compound.";
export const noPeptideLink = (word: string) => `"${word}" has no place in this peptide: no free nitrogen, or no free acid group, where the name says.`;
export const sugarPrefixes = (name: string) => `The prefixes of ${quoted(name)} speak of another number of centres than its chain has.`;
export const sugarRing = (name: string) => `The chain of ${quoted(name)} cannot close such a ring.`;
export const sugarOpen = (name: string) => `${quoted(name)} is said to be a chain and a ring at once.`;
export const groupOn = (group: string, name: string) => `What ${quoted(group)} puts on ${quoted(name)} is not read.`;
export const openLipid = (name: string) => `${quoted(name)} is a class of compounds: the acids on its glycerol are not said.`;
export const lipidShorthand = (name: string) => `${quoted(name)} counts atoms and double bonds: where the double bonds are is not said.`;
export const openAcyl = (name: string) => `${quoted(name)} is a class of compounds: the acid on its nitrogen is not said.`;
export const sugarPlaces = (group: string, name: string) => `${quoted(group)} is named for another number of places than it is given in ${quoted(name)}.`;
export const sugarBranch = (row: string) => `${quoted(row)} has a bracket that closes before its bond: a branch is written with the bond in its brackets, "[...yl-(1->6)]-", and a sugar of the chain without brackets.`;
export const sugarDeoxy = (group: string, locant: string, name: string) => `${quoted(group)} at ${locant} of ${quoted(name)} needs "deoxy" there, or an O before it.`;
export const sugarAnomer = (name: string) => `The centre that alpha and beta of ${quoted(name)} are told by is not there.`;
export const nucleosideGroup = (name: string) => `What stands on the nucleoside of ${quoted(name)} is not read: its sugar's places have primes, its base's none.`;
export const nucleosideEster = (name: string) => `The ester of ${quoted(name)} is named for another number of places than it is given.`;
export const nucleosideHands = "Its sugar is not the D-ribose, joined beta, of the nucleosides with kept names.";
export const nucleotideOther = "A phosphate on its sugar is joined to something that is not named in a nucleotide here.";
export const nucleosideOnOxygen = "What stands on an oxygen or sulfur of its base is not named on a nucleoside here.";
export const nucleotidePlace = (name: string) => `${quoted(name)} does not say which OH the phosphate is on: "3'-" or "5'-" before it does.`;
export const nucleotideHydrogens = (name: string) => `The hydrogens of ${quoted(name)} are not those of its phosphate, or may be on more than one of its oxygens.`;
export const noSteroid = "Meno finds neither a steroid's skeleton nor a sugar in this structure.";
export const openCentre = (locant: string) => `A steroid's name states the configuration at ${locant}, and the structure does not.`;
export const mirrored = "This is the mirror image of a steroid, whose name (ent-) Meno does not write.";
export const offSteroid = "The senior group of this structure is not on the steroid, and its name is the systematic one.";
export const severalAcids = "Meno does not settle which of this structure's ester acids is the senior one.";
export const entAfterHands = "\"ent-\" stands before the whole name; after a side or a hand Meno cannot tell which of them it turns.";
export const openSugar = (locant: number) => `A sugar's name states the configuration at ${locant}, and the structure does not.`;
export const onAglycone = "The sugar is a group on a larger compound or on one with a senior group: Meno writes no name of a sugar for it yet.";
export const nitrogenOnSugar = "Nucleosides and other N-glycosides have no name of a sugar here yet.";
export const sugarsInRing = "Sugars that are joined into a ring have no name of a sugar here yet.";
export const sugarAcetal = "The configuration of an acetal's own carbon has no place in the sugar's name yet.";
export const sugarGroup = "A group on this sugar has no place in a sugar's name here.";
export const whichKetone = (of: string) => `${quoted(of)} does not say where its ketone is, and general use has no one place for it.`;
/** A sugar on a thiophenol or its like, whose place is not said. */
export const noHydroxyFor = (name: string) => `${quoted(name)} does not say what the sugar is on: the compound has no OH group.`;
export const whichHydroxy = (of: string) => `${quoted(of)} does not say which of several hydroxy groups it is on, and general use has no one place for it.`;
export const noLactone = (of: string) => `${quoted(of)} does not have one acid and one hydroxy group on the third carbon from it, as a gamma-lactone is made of.`;
export const noLactoneThere = (of: string) => `The two places do not both have a hydrogen on ${quoted(of)} and one atom between them, as the lactone of a ring of five needs.`;
export const fewerHydroxy = (of: string, has: number, n: number) => `${quoted(of)} has ${has} OH group${has === 1 ? "" : "s"}, and the name has ${n} groups for ${has === 1 ? "it" : "them"}.`;
export const noHydroxyAt = (place: string, of: string) => `Place ${place} of ${quoted(of)} has no one hydroxy group for the group said to be there.`;
export const noEsterThere = (of: string) => `Not every place the acid of ${quoted(of)} is said to be on has one hydroxy group.`;
export const noKetal = (of: string) => `The name does not say surely which oxygens of ${quoted(of)} the ketal is on, or that place has none for it.`;
export const nucleosideOxygen = (name: string) => `${quoted(name)} does not say which oxygen of the sugar is not there: the place is missing, as in "2'-deoxy".`;
export const nucleosideNitrogen = (at: string, name: string) => `The nitrogen at ${at} of ${quoted(name)} has no hydrogen: with a group there the base is a cation or another form, which the name does not say.`;
export const signAgainstLetters = (name: string, sign: string) => `Letters and sign do not go together: ${quoted(name)} is the (${sign}) one.`;
export const mesoNone = (name: string) => `${quoted(name)} has no arrangement with R and S centres that is its own mirror image, so "meso" is not read here.`;
export const mesoSeveral = (name: string, n: number) => `${quoted(name)} can be meso in ${n} ways, and "meso" does not say which: R and S at the places do.`;
export const mesoTooMany = (name: string) => `${quoted(name)} has too many centres to say which of their arrangements "meso" is: R and S at the places do.`;
export const signAgainstHand = (name: string, sign: string) => `Hand and sign do not go together: ${quoted(name)} is the (${sign}) one.`;
export const twoWaysBack = (one: string, other: string) => `Put back in front of its parent, the name is ${quoted(one)} or ${quoted(other)}, which are two compounds.`;
export const notPutBack = (name: string) => `${quoted(name)} is a name turned round, and its parts do not go back to one name here.`;
export const notOnAll = (of: string, has: number, n: number) => `${quoted(of)} has ${has} OH groups and the name has ${n === 1 ? "one group" : `${n} groups`} for them: where ${n === 1 ? "it stands" : "they stand"} is not said.`;
export const ofTwo = (name: string) => `${quoted(name)} is in use for two compounds, with the group on one ring or on the other. The name of the group and its ring in full says which.`;
