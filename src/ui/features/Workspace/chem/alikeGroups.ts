/**
 * Where two of an atom's groups are alike in a drawing: what the one comparison of two readings asks of each
 * (lib/chem/perception/stereo/compare `compared`, its `alike`), so that a unit at an atom whose groups are alike - a wedge on a CH of
 * two methyls - is no unit either side. The one test (lib/chem/identity `groupsAlike`, perception/stereo/alike), asked by atom id.
 */
import type { Alike } from "../../../../lib/chem/perception/stereo/compare";
import { groupsAlike } from "../../../../lib/chem/identity";
import type { Model } from "../store/types";
import { identityInputOf } from "./identityOf";

/**
 * Where two of an atom's groups in `model` are alike, by atom id: the one test (lib/chem/identity `groupsAlike`) of the structure as
 * identity reads the drawing (chem/identityOf `identityInputOf`), its configurations with it. Read once, where it is first asked.
 */
export function alikeIn(model: Model): Alike {
  let test: Alike | null = null;
  let index: Map<number, number> | null = null;
  return (at, besides) => {
    index ??= new Map(model.atoms.map((a, i) => [a.id, i]));
    const i = index.get(at);
    const b = besides == null ? undefined : index.get(besides);
    if (i == null || (besides != null && b == null)) return false;
    test ??= groupsAlike(identityInputOf(model).input);
    return test(i, b);
  };
}
