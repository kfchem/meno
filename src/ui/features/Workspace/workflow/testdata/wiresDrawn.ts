/**
 * A page's wires as Workflow2D draws them, none dragged, each through its points: gone round the cards and frames in their way and past
 * the names of the exits they leave (../look `wireRoute`), with the turns one takes back to the left, and those that would run on one
 * another each in a lane of its own (`wireLanes`). For the templates, whose words stand clear of them (../templateTexts.test,
 * scripts/templates/build).
 */
import type { WorkspaceDocument } from "../../document";
import { setName } from "../doers";
import { exitNames, exitWords } from "../exitNames";
import { intoNamed } from "../inputNames";
import { inputsOf } from "../kinds";
import { setTakes, stepTakes, wireRoute, type WireEnds, type WireRouted } from "../look";
import { goneRound, roundedWay, wireLanes } from "../wireLanes";
import { unseenSets } from "../onPage";
import { cardFrameOf, exitLane, givenAbove, wireStart, wiresPass, withinRepeat } from "../place";

export type Pt = { x: number; y: number };

export function wiresDrawn(doc: Pick<WorkspaceDocument, "sets" | "steps" | "wires">): Pt[][] {
  const [all, steps] = [doc.sets ?? [], doc.steps ?? []];
  const unseen = unseenSets(doc);
  const onPage = all.filter((b) => !unseen.has(b.id));
  const around = wiresPass(onPage, steps);
  const words = exitWords(exitNames(steps, (step, exit) => {
    const b = all.find((x) => x.made?.step === step && x.made.exit === exit);
    return b && unseen.has(b.id) ? setName(b, steps) : null;
  }));
  const routes: WireRouted[] = [];
  const route = (p: Pt, q: Pt, ends: WireEnds, own?: (typeof onPage)[number]) => routes.push(wireRoute(p, q, ends, goneRound(p, q, ends, around, own)));
  for (const w of doc.wires ?? []) {
    const from = all.find((b) => b.id === w.from.set);
    const to = steps.find((s) => s.id === w.to.step);
    if (!from || !to) continue;
    const by = from.made ? steps.find((s) => s.id === from.made!.step) : undefined;
    const inputs = inputsOf(to.kind);
    const k = Math.max(0, inputs.findIndex((x) => x.id === w.to.port));
    const lead = intoNamed(to, inputs[k].id, (port) => (doc.wires ?? []).filter((x) => x.to.step === to.id && x.to.port === port).length);
    route(wireStart(steps, from, w.from.exit), stepTakes(to, k), { ...(by ? { from: cardFrameOf(by), words: words.get(by.id), above: givenAbove(onPage, by, from.made!.exit) } : { from }), to: cardFrameOf(to), ...lead, ...withinRepeat(steps, by?.id, to.id) }, by ? undefined : from);
  }
  for (const b of onPage) {
    const by = b.made && steps.find((s) => s.id === b.made!.step);
    if (by) route(wireStart(steps, b), setTakes(b), { from: cardFrameOf(by), to: b, words: words.get(by.id), ...exitLane(onPage, by, b, around) }, b);
  }
  const round = routes.filter((r) => r.corners);
  const laned = wireLanes(round.map((r) => r.corners!), around);
  return routes.map((r) => (r.corners ? roundedWay(laned[round.indexOf(r)]) : r.pts));
}
