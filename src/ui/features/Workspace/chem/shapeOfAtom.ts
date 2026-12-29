import { identityText } from "../../../../lib/chem/identity";
import { mirrored, octahedronOf, type Polyhedral } from "../../../../lib/chem/perception/polyhedral";
import type { Model } from "../store/types";
import { fragmentsHolding } from "./pieces";
import { partOf } from "./structuresIn";
import { identityInputOf } from "./identityOf";
import { shapeSaid } from "./shapesOfDrawing";

/**
 * What the drawing says of how the donors of the atom `id` stand, for its menu (./shapesOfDrawing `shapeSaid`): undefined where it is no
 * centre of five or six. Whether an octahedron's mirror image, not stated, is another compound is asked of identity: its two hands.
 */
export function shapeOfAtom(model: Model, id: number): string | undefined {
  const near = model.bonds.filter((b) => b.a === id || b.b === id).length;
  if (near !== 5 && near !== 6) return undefined;
  const [ids] = fragmentsHolding(model, [id]);
  if (!ids) return undefined;
  const part = partOf(model, ids);
  const { input } = identityInputOf(part);
  const m = part.atoms.findIndex((a) => a.id === id);
  const across = input.arrangements?.find((x) => x.metal === m);
  const matters = () => {
    const one = octahedronOf(m, across!.pairs);
    const text = (x: Polyhedral) => identityText({ ...input, shaped: [...(input.shaped ?? []), x] });
    return text(one) !== text(mirrored(one));
  };
  return shapeSaid(part, id, across?.pairs.length === 3, matters) ?? undefined;
}
