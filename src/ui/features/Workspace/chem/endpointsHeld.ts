/** The bonds from a metal to a ring's middle, as a part of a drawing keeps them (../document gives it on). */
import type { Bond, Model } from "../store/types";

/**
 * A part's haptic bonds kept to the ring they bind: where a bond's
 * endpoints are not all atoms of the part, the bond binds no ring and keeps
 * none (a plain bond to its star). Left as they were, endpoints named atoms
 * gone, drawn from nowhere, and a set round the complex took a frame of
 * NaN (a document fuzzer, 2026-10-13). An edit to the
 * drawing takes such a bond away with its star instead (chem/eta `etaHeld`).
 */
export function endpointsHeld(model: Model): Model {
  if (!model.bonds.some((b) => b.endpoints?.length)) return model;
  const there = new Set(model.atoms.map((a) => a.id));
  let changed = false;
  const bonds = model.bonds.map((b) => {
    if (!b.endpoints?.length || b.endpoints.every((e) => there.has(e))) return b;
    changed = true;
    const { endpoints: _gone, attach: _attach, ...rest } = b;
    return rest as Bond;
  });
  return changed ? { ...model, bonds } : model;
}
