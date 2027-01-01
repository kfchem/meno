/**
 * A reaction SMILES on the page (lib/chem/reactionSmiles): what an RXN file of the same reaction gives. Each compound is read and drawn as
 * its own SMILES is (./fromSmiles `smilesDrawing`), one after another, and all are set out by the file's own layout (utils/importers
 * `schemeSetOut`): the reactants with a "+" between each two, the arrow, the products likewise, the agents over the arrow.
 */
import { REACTION_SIDES, isReactionSmiles, readReactionSmiles, type ReactionSide } from "../../../../lib/chem/reactionSmiles";
import type { DrawingStyle } from "../../../../lib/chem/style";
import { SmilesError } from "../../../../lib/chem/smilesError";
import { SmilesNotRead } from "../../../../lib/chem/smilesWhy";
import { atomsCentroid, drawnBox, schemeSetOut } from "../../../../utils/importers";
import type { Drawn } from "../store/types";
import { schemeRead } from "../utils/fileDrawn";
import { movedBy, numberedApart } from "../utils/renumbered";
import { smilesSaid, withoutStereoOpen } from "./openSaid";
import type { AfterSpace, SmilesLaidOut } from "./smilesLaidOut";

/** A reaction as it goes onto the page: its compounds' atoms in the order its text writes them, its arrow, its "+" signs, what is said of it, and each compound's atoms by their ids (`compounds`). */
export type ReactionDrawn = SmilesLaidOut & Pick<Drawn, "arrows" | "pluses"> & { compounds: Record<ReactionSide, number[][]> };

/** What a compound is called where something is said of it: by its side, and by its place there where that has several. */
const CALLED: Record<ReactionSide, string> = { reactants: "Reactant", agents: "Agent", products: "Product" };

/**
 * A reaction SMILES drawn, each compound by `drawing` (./fromSmiles `smilesDrawing`); null where `text` is none. One not read is refused
 * in the reader's words, with where (`SmilesNotRead`); one compound that cannot be laid out, and the reaction is not.
 */
export async function reactionDrawing(
  text: string,
  drawing: (smiles: string, style?: DrawingStyle, after?: AfterSpace, signal?: AbortSignal) => Promise<SmilesLaidOut>,
  { style, after = "refuse", block = true, signal }: { style?: DrawingStyle; after?: AfterSpace; block?: boolean; signal?: AbortSignal } = {},
): Promise<ReactionDrawn | null> {
  if (!isReactionSmiles(text)) return null;
  const read = (() => {
    try {
      return readReactionSmiles(text, { after, block });
    } catch (e) {
      throw e instanceof SmilesError ? new SmilesNotRead(e) : e;
    }
  })();
  const drawn: { side: ReactionSide; model: SmilesLaidOut }[] = [];
  const unshown: string[] = [];
  for (const side of REACTION_SIDES) {
    for (const [k, { smiles }] of read[side].entries()) {
      const model = await drawing(smiles, style, "refuse", signal);
      const said = smilesSaid(model);
      if (said) unshown.push(`${CALLED[side]}${read[side].length > 1 ? ` ${k + 1}` : ""}: ${said}`);
      drawn.push({ side, model: withoutStereoOpen(model) });
    }
  }
  if (read.unshown) unshown.push(read.unshown);
  // (the layout's order is a file's: the reactants, the products, then what stands over the arrow)
  const of = (side: ReactionSide) => drawn.flatMap((d, i) => (d.side === side ? [i] : []));
  const [reactants, agents, products] = REACTION_SIDES.map(of);
  const order = [...reactants, ...products, ...agents];
  const { moves, arrow, pluses } = schemeSetOut(
    order.map((i) => ({ box: drawnBox(drawn[i].model), centroid: atomsCentroid(drawn[i].model.atoms) })),
    { reactants: reactants.length, products: products.length },
  );
  const model = numberedApart(drawn.map((d, i) => movedBy(d.model, moves[order.indexOf(i)].x, moves[order.indexOf(i)].y)));
  let first = 0;
  const ids = drawn.map((d) => model.atoms.slice(first, (first += d.model.atoms.length)).map((a) => a.id));
  const scheme = schemeRead({ arrow, pluses }, 0, 0);
  return {
    ...model,
    arrows: scheme.arrows.map((a, i) => ({ id: i + 1, ...a })),
    ...(pluses.length ? { pluses: scheme.pluses.map((p, i) => ({ id: i + 1, ...p })) } : {}),
    ...(unshown.length ? { unshown } : {}),
    compounds: { reactants: reactants.map((i) => ids[i]), agents: agents.map((i) => ids[i]), products: products.map((i) => ids[i]) },
  };
}
