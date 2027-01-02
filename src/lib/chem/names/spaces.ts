/**
 * An ester whose name has lost the space between the group and the acid (P-65.6.3.2.1 has it as a word of its own): "ethylacetate",
 * "ethyl-4-hydroxybenzoate", "bis(2-ethylhexyl)phthalate". By the letters alone it is an anion's with the group on its chain or ring, and in
 * general use it is the ester. Which comes first, and what after it, is said at `spaceLeftOut`; the words are in `table/spaces.ts`.
 */
import { identity, type IdentityInput } from "../identity";
import { chargeOf } from "./salts";
import { ANION_IN_USE, HAS_THE_GROUP, TAKES_THE_GROUP } from "./table/spaces";
import { RING_ENDS } from "./table/others";
import { textOf } from "./words";

/** The structures a name is read as, none where it is not read; `anion`: as the name of an anion. */
type Read = (text: string, anion?: true) => IdentityInput[];

const near = (m: IdentityInput, i: number) => m.bonds.flatMap((b) => (b.a === i ? [{ to: b.b, order: b.order }] : b.b === i ? [{ to: b.a, order: b.order }] : []));
/** Whether an atom is in a ring and has a double bond there: a place of an aromatic ring. */
function onArene(m: IdentityInput, i: number): boolean {
  return near(m, i).some(({ to, order }) => {
    if (order === 1 || m.atoms[to].el === "O") return false;
    const seen = new Set([to]);
    for (const at of seen) for (const n of near(m, at)) if (!(at === to && n.to === i)) seen.add(n.to);
    return seen.has(i);
  });
}
const acyl = (m: IdentityInput, i: number) => near(m, i).some((n) => n.order === 2 && /^[OS]$/.test(m.atoms[n.to].el));

/** What the group before the acid is, by the atom it is joined with: null where that is no carbon, or an acyl group's, or the group is none (as "2-ethyl"). */
function groupKind(group: string, read: Read): "alkyl" | "aryl" | null {
  const [m] = read(`${group} iodide`);
  // (two groups or more, as of a diester, are no iodide's)
  if (!m) return MANY.test(group.toLowerCase()) ? "alkyl" : null;
  // (a number the group does not need is the acid's: "2-ethylbutanoate")
  const place = PLACES.exec(group)?.[0];
  const bare = place ? read(`${group.slice(place.length)} iodide`) : [];
  if (bare.length === 1 && identity(bare[0]).text === identity(m).text) return null;
  // ("6-nonyl" of "2-hydroxy-6-nonylbenzoate" is no nonan-6-yl: the word is a group by itself, and the number its place on the acid)
  const word = LAST_PLACE.exec(group)?.[1];
  if (word && read(`${word} iodide`).length === 1) return null;
  const on = m.atoms.flatMap((a, i) => (a.el === "I" ? near(m, i).map((n) => n.to) : []));
  if (!on.length || on.some((i) => m.atoms[i].el !== "C" || acyl(m, i))) return null;
  return on.every((i) => onArene(m, i)) ? "aryl" : "alkyl";
}

/** Whether every acid group of an anion is on an aromatic ring: a group there has several places, and makes no acid known by its own name. */
const acidOnArene = (m: IdentityInput) => m.atoms.every((a, i) => a.el !== "O" || a.charge !== -1 || near(m, i).every((c) => near(m, c.to).every((n) => m.atoms[n.to].el === "O" || onArene(m, n.to))));

/** What says of the whole compound's hands how they are known stands before the whole of it. */
const OF_ALL = /^(?:rel|rac)-/i;
/** "(S)-", "(2E)-" and the like before the whole name: it is the acid's where the group has nothing it can say. */
const LETTERS = /^\((?:\d*[a-z]?'*[RSEZ])(?:,\d*[a-z]?'*[RSEZ])*\)-/;
const PLACES = /^\d+(?:,\d+)*-/;
/** A number right before the last word of a group. */
const LAST_PLACE = /(?:^|-)\d+-([a-z]+)$/i;
/** The number of groups said before them. */
const MANY = /^(?:di|tri|tetra|bis|tris|tetrakis)(?=[-(a-z])/;

type Split = { group: string; acid: string; mark: "-" | ")" | "" };

/** What stands in one pair of brackets, or the text itself. */
function unwrapped(group: string): string {
  const { as } = textOf(group);
  let depth = 0;
  for (let i = 0; i < as.length - 1; i++) {
    depth += as[i] === "(" ? 1 : as[i] === ")" ? -1 : 0;
    if (!depth) return group;
  }
  return as[as.length - 1] === ")" ? group.slice(1, -1) : group;
}
/** A ring's word with its own number and nothing else: "2-naphthyl". */
const ringAlone = (group: string) => {
  const [, place, word] = /^(\d)-([a-z]+)$/.exec(group.toLowerCase()) ?? [];
  return !!word && !!RING_ENDS[word]?.includes(place);
};

/** Every place outside brackets where a group ends and more follows. */
function splits(name: string): Split[] {
  const { as, low } = textOf(name);
  const all: Split[] = [];
  let depth = 0;
  for (let i = 1; i < name.length; i++) {
    if (as[i - 1] === "(") depth++;
    if (as[i - 1] === ")") depth--;
    if (depth || !/yl\)*$/.test(low.slice(0, i)) || as[i] === ")") continue;
    const hyphen = as[i] === "-";
    all.push({ group: name.slice(0, i), acid: name.slice(i + (hyphen ? 1 : 0)), mark: hyphen ? "-" : as[i - 1] === ")" ? ")" : "" });
  }
  return all;
}

/**
 * The readings of a name without a space that ends as an acid's anion, of which `anions` are those with the group on the acid (none where it is not read):
 * - a group with a number right after it and no hyphen ("methyl4-hydroxybenzoate"): the ester alone;
 * - a group that has no place of its own in the acid, or that a hyphen stands after: the ester, and the anion after it only where that has one place for the group;
 * - one alkyl group on an acid of two that has one place for it ("methylmalonate"): the anion, and after it the ester of one of the two;
 * - a group in brackets before an acid that has one place for it ("(2-oxocyclopentyl)acetate"): the anion, and the ester after it;
 * - an aryl group on a chain's acid ("phenylacetate"), a group that a prefix after it takes, a place said ("2-ethylbutanoate"): the anion alone.
 * Null where the anion, or what stopped it, is all there is.
 */
export function spaceLeftOut(name: string, anions: readonly IdentityInput[], read: Read): IdentityInput[] | null {
  const low = name.toLowerCase();
  if (!low.endsWith("ate") || /\s/.test(name) || ANION_IN_USE.test(low)) return null;
  const lead = OF_ALL.exec(name)?.[0] ?? "";
  const letters = LETTERS.exec(name.slice(lead.length))?.[0] ?? "";
  const all = splits(name.slice(lead.length + letters.length));
  const neutral = (ways: IdentityInput[]) => ways.length > 0 && ways.every((w) => chargeOf(w) === 0);
  const ester = (groups: string, acid: string, anion?: true): IdentityInput[] => {
    // (where something stands before the whole of it, the group needs no brackets of its own, and none are read there)
    if (lead && unwrapped(groups) !== groups) return ester(unwrapped(groups), acid, anion);
    const ways = read(`${lead}${groups} ${letters}${acid}`, anion);
    return ways.length || !letters ? ways : read(`${lead}${letters}${groups} ${acid}`, anion);
  };
  // (a number right after the group, with no hyphen: nothing but a space can have stood there, and the group is a word of its own)
  for (const { group, acid, mark } of all) {
    const ways = mark !== "-" && /^\d/.test(acid) && groupKind(group, read) ? ester(group, acid) : [];
    if (neutral(ways)) return ways;
  }
  /** The anion with the whole group on the acid, where that has one place for it: "3-methylbenzylsuccinate" has others too, with methyl on the chain. */
  const onAcid = ({ group, acid, mark }: Split) => {
    if (anions.length < 2 || mark || lead || letters) return anions.length === 1 ? [...anions] : [];
    const own = read(`(${group})${acid}`, true);
    return own.length === 1 && anions.some((a) => identity(a).text === identity(own[0]).text) ? own : [];
  };
  let second: IdentityInput[] | null = null;
  for (const { group, acid, mark } of all) {
    if (!mark && TAKES_THE_GROUP.test(acid.toLowerCase())) continue;
    if (anions.length && mark !== "-" && HAS_THE_GROUP.test(acid.toLowerCase())) continue;
    const kind = groupKind(group, read);
    // (an acid with several places for a ring that has its own number: the ester alone is said whole, P-14.3.4)
    if (kind === "aryl" && !mark && anions.length > 1 && ringAlone(group) && neutral(ester(group, acid))) return [...ester(group, acid), ...anions];
    if (!kind || (kind === "aryl" && mark !== "-" && !(anions.length && anions.every(acidOnArene)))) continue;
    // (where the anion is not read and could be what is meant, its name stays refused: "[...pyran-4-yl]acetate")
    if (!anions.length && mark !== "-" && /\d/.test(group) && !MANY.test(group.toLowerCase())) continue;
    const whole = ester(group, acid);
    const half = !whole.length && anions.length && anions.every((a) => chargeOf(a) === -2) ? ester(group, acid, true) : [];
    const ways = neutral(whole) ? whole : half.length === 1 && chargeOf(half[0]) === -1 ? half : [];
    if (!ways.length) continue;
    const after = onAcid({ group, acid, mark });
    if (ways === half && !mark && after.length) return [...after, ...half];
    // (the acid that is left is itself an ester's name without its space: of two groups, the one before the acid's own name is the whole of it)
    if (!mark && all.length > 1 && splits(acid).some((s) => !s.mark && groupKind(s.group, read) === "alkyl")) {
      second = second ?? [...ways, ...after];
      continue;
    }
    // (brackets stand for no space: before an acid with one place for the group they are the ones the group on it has, P-16.5.1)
    if (mark === ")" && anions.length === 1) return [...anions, ...ways];
    return [...ways, ...after];
  }
  // (two groups, each a word: "butylbenzylphthalate")
  if (all.length === 2 && anions.length > 1 && all.every((s) => !s.mark)) {
    const both = ester(`${all[0].group} ${all[1].group.slice(all[0].group.length)}`, all[1].acid);
    if (neutral(both)) return both;
  }
  return second;
}
