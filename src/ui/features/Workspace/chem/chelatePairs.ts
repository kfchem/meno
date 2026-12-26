/**
 * What the layout is told of which donors of a palladium precatalyst lie across from each other (lib/layout/arylAmine `arylAmineChelates`): as
 * drawn, or as its SMILES's mark or its places in 3D give it, where they do; where nobody gave it, as its crystals have them.
 */
import { pairingDrawn } from "../../../../lib/chem/arrangement";
import { arylAmineChelates } from "../../../../lib/layout/arylAmine";
import * as ownMath from "../../../../lib/ownMath";
import type { Model } from "../store/types";
import { arrangementMarked } from "../utils/arrangement";
import { drawingOf, readAs } from "./drawing";
import type { LayoutJob } from "./engineLayout";
import { labelsDrawnOut } from "./identityOf";

/** `job`, `part`'s, with those pairs, and the metals nobody gave them of (`LayoutJob.loose`): of a drawing nobody made (`job.asNew`) each but `job.arranged`, of one on the page those still marked so. */
export function withChelatePairs(job: LayoutJob, part: Model): LayoutJob {
  if (!part.atoms.some((a) => readAs(a) === "Pd")) return job;
  const whole = labelsDrawnOut(part);
  const { atoms, bonds } = drawingOf(whole);
  const place = new Map(job.ids.map((id, i) => [id, i]));
  const byId = new Map(part.atoms.map((a) => [a.id, a]));
  const found = arylAmineChelates({ atoms: atoms.map((a) => ({ el: a.el ?? "C", hs: a.hs, ...(a.charge ? { charge: a.charge } : {}) })), bonds: bonds.map(({ a, b, order }) => ({ a, b, order })) }).flatMap(({ metal, pairs }) => {
    const id = whole.atoms[metal].id;
    const donors = pairs.flat().map((d) => whole.atoms[d].id);
    if (![id, ...donors].every((d) => place.has(d))) return [];
    const m = byId.get(id)!;
    const loose = job.asNew ? !job.arranged?.has(id) : arrangementMarked(m, part.atoms, part.bonds);
    const drawn = loose ? null : pairingDrawn(donors.map((d) => ownMath.atan2(byId.get(d)!.y - m.y, byId.get(d)!.x - m.x)));
    const across = drawn ? drawn.flatMap((j, i) => (i < j ? [[donors[i], donors[j]]] : [])) : [donors.slice(0, 2), donors.slice(2)];
    return [{ loose, metal: place.get(id)!, pairs: across.map(([p, q]) => [place.get(p)!, place.get(q)!] as const) }];
  });
  if (!found.length) return job;
  const metals = new Set(found.map((x) => x.metal));
  return {
    ...job,
    loose: new Set(found.flatMap((x) => (x.loose ? [x.metal] : []))),
    input: {
      ...job.input,
      // (a chelate's metal has no form of its own, the X or the upright cross, to keep)
      atoms: job.input.atoms.map(({ fourForm, ...a }, i) => (fourForm && !metals.has(i) ? { ...a, fourForm } : a)),
      arrangements: [...(job.input.arrangements ?? []).filter((x) => !metals.has(x.metal)), ...found.map(({ metal, pairs }) => ({ metal, pairs }))],
    },
  };
}
