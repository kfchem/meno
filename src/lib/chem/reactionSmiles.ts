/**
 * A reaction SMILES, "reactants>agents>products" (Daylight Theory Manual, chapter 3.5, *Reaction SMILES and Reaction SMARTS*): read into
 * its compounds, each a SMILES of its own that ./smiles reads and the page draws as it draws one alone. Its grammar is the manual's: two
 * ">", each of the three parts a SMILES or empty. What the manual leaves open is decided here, once:
 *
 * - a ">" is one of a reaction's outside brackets alone, and not where it ends a lent bond's "->" (./smilesText);
 * - a ring number opened in one part between dots and closed in another bonds the two, as in any SMILES, so they are one compound; none
 *   goes across a ">", each side being a SMILES by itself;
 * - ions side by side on one side whose charges add up to nothing are one salt, as ions drawn side by side are (./arrowSides) - but where
 *   the block between bars after it says which parts are one compound (`f:`, ./smilesBlock), that alone counts;
 * - several steps in one text, A>>B>>C, are refused: the manual's reaction is one, and has two ">".
 *
 * A fault is given its place in the whole text, as ./smiles gives one.
 */
import { readSmiles, ringDoublesCis, type SmilesRead } from "./smiles";
import { blockPlace, readBlock, unheldSaid, withBlock, type SmilesBlock } from "./smilesBlock";
import { MOST_CHARACTERS, SmilesError } from "./smilesError";
import { afterFault, type AfterSpace } from "./smilesText";

/** A reaction's three sides, in the order they are written. */
export const REACTION_SIDES = ["reactants", "agents", "products"] as const;
export type ReactionSide = (typeof REACTION_SIDES)[number];

/** One compound of a reaction SMILES: its own SMILES, with the block after it that says of its atoms what the reaction's does, and that SMILES read without it. */
export type ReactionCompound = { smiles: string; read: SmilesRead };

/** A reaction SMILES as read: each side's compounds in their order, and what the block after it says that no drawing of it holds (`unshown`, in a sentence). */
export type ReactionRead = Record<ReactionSide, ReactionCompound[]> & { unshown?: string };

/** A part of a side: what stands between two dots - or several such pieces that one ring number bonds -, its atoms by their places in the whole text, and its charge. */
type Part = { pieces: string[]; atoms: number[]; charge: number };

/** Where the ">" of the reaction in `word` are, from `start` on: outside brackets, a lent bond's "->" none. */
function arrowsOf(word: string, start = 0): number[] {
  const at: number[] = [];
  let inside = false;
  for (let i = 0; i < word.length; i++) {
    if (word[i] === "[") inside = true;
    else if (word[i] === "]") inside = false;
    else if (!inside && word.startsWith("->", i)) i++;
    else if (!inside && word[i] === ">") at.push(start + i);
  }
  return at;
}

/** Whether a text is a reaction SMILES, or one with a slip in it: its first word has two ">" or more of a reaction's. What has one alone is read, and refused, as a structure's SMILES. */
export const isReactionSmiles = (text: string): boolean => text.includes(">") && arrowsOf(withBlock(text).smiles).length > 1;

/**
 * A reaction SMILES's compounds. `after`: what follows a space, as ./smiles `readSmiles` takes it; `block`: the block between bars after it is
 * read with it, else it is text after a space. Throws a `SmilesError` where it is not one: the first fault in the text, its message saying
 * which side it is in.
 */
export function readReactionSmiles(text: string, { after = "refuse", block: blocks = false }: { after?: AfterSpace; block?: boolean } = {}): ReactionRead {
  if (text.length > MOST_CHARACTERS) readSmiles(text);
  const { smiles: word } = withBlock(text);
  const start = text.indexOf(word);
  const end = start + word.length;
  const arrows = arrowsOf(word, start);
  if (arrows.length !== 2)
    throw new SmilesError("reaction", `a reaction SMILES is one reaction, reactants>agents>products, with two > in it, and this has ${arrows.length}: give its steps one at a time`, { at: arrows[2] ?? start, length: 1 });
  if (word.length === 2) throw new SmilesError("empty", "it has nothing on either side of its arrow", { at: start, length: 2 });
  const bounds = [start - 1, ...arrows, end];
  // (each side read where it stands, spaces in place of what is before it, so that a fault's place and its words are the whole text's)
  let parts = 0;
  let atoms = 0;
  const sides = REACTION_SIDES.map((side, k) => {
    const [from, to] = [bounds[k] + 1, bounds[k + 1]];
    if (from === to) return { side, first: parts, of: [] as Part[], read: null };
    const read = ((): SmilesRead => {
      try {
        return readSmiles(" ".repeat(from) + text.slice(from, to));
      } catch (e) {
        throw e instanceof SmilesError ? new SmilesError(e.code, `in its ${side}, ${e.message}`, { at: e.at, length: e.length }) : e;
      }
    })();
    const of = partsOf(text, from, to, read, atoms);
    const first = parts;
    parts += of.length;
    atoms += read.atoms.length;
    return { side, first, of, read };
  });
  const place = blocks ? blockPlace(text) : null;
  const more = end < text.length && after === "refuse" ? afterFault(text, end, place) : null;
  if (more) throw more;
  const all = sides.flatMap((s) => s.read?.atoms ?? []);
  const said = place ? readBlock(text, place, atoms, (i) => all[i].el === "*", () => sides.every((s) => !s.read || ringDoublesCis(s.read.atoms.length, s.read.bonds, s.read.orders)), parts) : null;
  const sideOf = (part: number) => sides.findIndex((s) => part >= s.first && part < s.first + s.of.length);
  if (place && said?.compounds.some((g) => g.some((part) => sideOf(part) !== sideOf(g[0]))))
    throw new SmilesError("reaction", "between its bars it puts parts of two of its sides in one compound", { at: place.at, length: place.end - place.at });
  const out: ReactionRead = { reactants: [], agents: [], products: [] };
  for (const { side, first, of } of sides) {
    out[side] = compoundsOf(of, first, said).map((c) => {
      const smiles = c.flatMap((p) => p.pieces).join(".");
      const own = said ? blockFor(said, c.flatMap((p) => p.atoms)) : "";
      return { smiles: own ? `${smiles} ${own}` : smiles, read: readSmiles(smiles) };
    });
  }
  const unshown = said && unheldSaid(said.unheld);
  return unshown ? { ...out, unshown } : out;
}

/**
 * The parts of one side, `text` from `from` to `to`: cut at its dots - not at one inside parentheses, which goes with the atom before
 * them -, two bonded by a ring number one. Their atoms are numbered from `firstAtom` on, through the whole text.
 */
function partsOf(text: string, from: number, to: number, read: SmilesRead, firstAtom: number): Part[] {
  const cuts = [from];
  let [depth, inside] = [0, false];
  for (let i = from; i < to; i++) {
    const c = text[i];
    if (c === "[") inside = true;
    else if (c === "]") inside = false;
    else if (inside) continue;
    else if (c === "(") depth++;
    else if (c === ")") depth--;
    else if (c === "." && !depth) cuts.push(i + 1);
  }
  const pieces = cuts.map((at, k) => text.slice(at, k + 1 < cuts.length ? cuts[k + 1] - 1 : to));
  const pieceOf = read.places.atoms.map(({ at }) => cuts.reduce((found, cut, k) => (cut <= at ? k : found), 0));
  // (the first of the pieces each is one with)
  const one = pieces.map((_, k) => k);
  for (const b of read.bonds) {
    const [p, q] = [one[pieceOf[b.a1]], one[pieceOf[b.a2]]];
    if (p !== q) one.forEach((k, i) => void (k === Math.max(p, q) && (one[i] = Math.min(p, q))));
  }
  return [...new Set(one)].map((k) => {
    const mine = read.atoms.flatMap((_, i) => (one[pieceOf[i]] === k ? [i] : []));
    return { pieces: pieces.filter((_, i) => one[i] === k), atoms: mine.map((i) => firstAtom + i), charge: mine.reduce((sum, i) => sum + (read.atoms[i].charge ?? 0), 0) };
  });
}

/** A side's parts as its compounds, the first of them part `first` of the text: as the block says, where it says of any; else each its own, but ions side by side whose charges add up to nothing. */
function compoundsOf(parts: readonly Part[], first: number, said: SmilesBlock | null): Part[][] {
  if (said?.compounds.length) {
    const groups = said.compounds.map((g) => g.map((k) => parts[k - first]).filter((p) => p !== undefined));
    const seen = new Set<Part>();
    return parts.flatMap((p) => {
      if (seen.has(p)) return [];
      const g = groups.find((of) => of.includes(p)) ?? [p];
      for (const q of g) seen.add(q);
      return [parts.filter((q) => g.includes(q))];
    });
  }
  const out: Part[][] = [];
  for (let i = 0; i < parts.length; ) {
    let sum = parts[i].charge;
    let to = i + 1;
    while (sum && to < parts.length && parts[to].charge) sum += parts[to++].charge;
    if (sum) to = i + 1;
    out.push(parts.slice(i, to));
    i = to;
  }
  return out;
}

/** The block after one compound's own SMILES that says of its atoms - by their places in the reaction's text, in their order - what the reaction's says of them; "" where it says nothing. */
function blockFor(said: SmilesBlock, atoms: readonly number[]): string {
  const at = (of: ReadonlyMap<number, unknown>) => atoms.flatMap((atom, k) => (of.has(atom) ? [[atom, k] as const] : []));
  const labels = at(said.labels);
  const written = (label: string) => label.replace(/[^\w ()+'-]/g, (c) => `&#${c.charCodeAt(0)};`);
  const radicals = at(said.radicals).map(([atom, k]) => `^${said.radicals.get(atom)}:${k}`);
  const groups = at(said.groups).map(([atom, k]) => [said.groups.get(atom)!, k] as const);
  const kinds = [...new Set(groups.map(([g]) => (g.kind === "abs" ? "a" : `${g.kind === "and" ? "&" : "o"}${g.n}`)))];
  const features = [
    ...(labels.length ? [`$${atoms.map((atom) => written(said.labels.get(atom) ?? "").replace(/^R(\d+)$/, "_R$1")).join(";")}$`] : []),
    ...radicals,
    ...kinds.map((kind) => `${kind}:${groups.flatMap(([g, k]) => ((g.kind === "abs" ? "a" : `${g.kind === "and" ? "&" : "o"}${g.n}`) === kind ? [k] : [])).join(",")}`),
    ...(said.relative ? ["r"] : []),
  ];
  return features.length ? `|${features.join(",")}|` : "";
}
