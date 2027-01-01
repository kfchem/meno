/**
 * A structure drawn in a conversation's frame made in 3D (`put`, "3D structure"; docs/CONVERSATIONS.md, *3D structures and figures
 * read*), as the person's *3D structure* makes one: the same plugins asked the same way (chem/asked3d), what the drawing leaves open
 * of its stereo asked first - here, of the model, as the person is asked by the card - its conformers as many as Settings has them,
 * within Settings' window, each stereoisomer the molecule it is. Put down in a row beside the drawing, rising out of it, inside the
 * frame and clear of what lies there (chem/besideDrawings `placeBeside`), through the page's own call (store `riseMolecules3d`), in the turn's
 * change set: lit till kept or discarded, at full strength. Its search is made whole before it is put down - none goes on after on the
 * page, as the person's may - so that what waits for Keep is what is kept.
 */
import type { Molecule3D } from "../store/types";
import { readRef } from "../../../../lib/chem/reference";
import { WINDOW_3D, useAppSettings } from "../../../../lib/settings/appSettings";
import { conformersOnPage, moleculeOf, pageRounds, turnedOver, withinWindow } from "../chem/make3d";
import { askWords, asksFirst, bareAtomsOf, bareWords, blocksOf, boxOf, openIn, takenOnPage, type Box } from "../chem/blocks3d";
import { placeBeside } from "../chem/besideDrawings";
import { isomersToMake } from "../chem/openStereo";
import { isProjection, onlyStandardSugarChairs } from "../projections/projection";
import { style3dOf } from "../style3dOf";
import { madeRoom } from "../utils/fitExtent";
import { lookOf, notesOf, poseOf, seenBounds, solidOf } from "../utils/molecule3d";
import type { WorkspaceDocument } from "../document";
import { frameOf, no, NO_ROOM, pdfsCover, type Changed, type PageCalls, type Planned } from "./change";
import { programsNow } from "./programs";
import { inScope, seenId, structureHolding, type Scope } from "./scope";
import { NO_SUCH } from "./tools";

/** A call that works: what a refusal ends with. */
export const MADE3D_EXAMPLE = '{"what": "3D structure", "of": "structure:12"}';
export const ONE_EXAMPLE = '{"what": "3D structure", "of": "structure:12", "stereoisomers": "one"}';

/** What the card says while a 3D structure is being made: the person's own words (Workspace `make3d`). */
export const MAKING_3D = "Making the 3D structure…";

/** What the person is told of a projection made in 3D (Workspace `make3d`): said in the answer, here. */
export const PROJECTION_SAID = "Made from the drawing's configuration. The conformation is not taken from the drawing.";

/** Why nothing was made where the person stopped the turn while it was being made. */
export const STOPPED_MAKING = "Stopped, as asked: no 3D structure was made";

/** Why nothing was made where the search gave nothing that is kept: none that stands, none with the configuration asked. */
export const NONE_KEPT = "No 3D structure could be made: the search kept none of what it gave";

/** What is put down: each molecule in 3D where it comes to rest, rising out of the drawing; the structure it is of; what is said of it. */
export type Made3DPlan = { made: Parameters<PageCalls["riseMolecules3d"]>[0]; of: string; notes: string[] };

/** The boxes of what stands on the page when a conversation's page is not given them as the page measures them (Context `boxes`): its drawings, arrows, "+" signs and molecules in 3D. */
function solidsOf(page: WorkspaceDocument): Box[] {
  const style = style3dOf({ docStyle3d: page.style3d });
  return (page.molecules3d ?? []).map((m) => {
    const b = seenBounds(poseOf(m, solidOf(m, style), lookOf(m)));
    return { x0: b.minX, x1: b.maxX, y0: b.minY, y1: b.maxY };
  });
}

const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

/**
 * The 3D structure of a structure in scope, planned: made by the plugins - which takes a while, a large one's minutes, said on the card
 * meanwhile in the table's words - and placed in the frame; or why not, in the person's own words where the person's would say it.
 * `signal` ends it - the person's Stop - the plugins' workers let go of, as the person's Stop lets them go.
 */
export async function plan3d(
  page: WorkspaceDocument,
  scope: Scope,
  args: Record<string, unknown>,
  signal: AbortSignal,
  boxes?: () => { x0: number; y0: number; x1: number; y1: number }[],
): Promise<Planned<Made3DPlan>> {
  const name = args.of as string;
  const read = readRef(name);
  if ("problem" in read) return no("That is not a name Meno gives", `${name.slice(0, 80)}: ${read.problem}`, MADE3D_EXAMPLE);
  const r = read.ref;
  const s = inScope(page, scope);
  const at = "structure" in r ? r.structure : "atom" in r && !r.h ? r.atom : null;
  if (at == null) return no("Only a structure is made in 3D", `${name.slice(0, 80)} is not one`, MADE3D_EXAMPLE);
  const id = structureHolding(s, at);
  if (id === undefined || ("structure" in r && id !== r.structure)) return { ok: false, why: NO_SUCH };
  const atoms = s.structureAtoms.get(id)!;
  const blocks = blocksOf(page.model, atoms);
  // (a bare atom - Na+, Cl- - left out, as the person's leaves it out: alone, it has none; beside others made, said which)
  const bare = bareAtomsOf(page.model, atoms);
  if (!blocks.length) return { ok: false, why: bare.length ? bareWords(bare, false) : "It is no molecule to make in 3D" };
  const notes = [...(bare.length ? [bareWords(bare, true)] : [])];
  if (blocks.some((b) => isProjection(page.model, new Set(b.atoms)) && !onlyStandardSugarChairs(page.model, new Set(b.atoms)))) notes.push(PROJECTION_SAID);
  const wanted = args.stereoisomers as "one" | "all" | undefined;
  try {
    const asked = await (await programsNow()).asked3d(signal);
    // (what the drawing leaves open of its stereo: asked first, as the person's card asks - Make one, or Make all)
    const open = await Promise.all(blocks.map(async (b) => openIn(b, await isomersToMake(asked.stereo, b.molblock, b.like, "all"))));
    if (signal.aborted) return { ok: false, why: STOPPED_MAKING };
    const asks = open.some(asksFirst);
    const words = askWords(open);
    if (asks && !wanted) return no(`${words.said} Say which to make: "stereoisomers" "one", or "all"`, "", ONE_EXAMPLE);
    if (asks && wanted === "all" && !words.all) return no(`${words.said} Too many to make all of them: make one`, "", ONE_EXAMPLE);
    const isomers = asks && wanted === "all" ? "all" : "one";
    const made: Made3DPlan["made"] = [];
    const look3d = style3dOf({ docStyle3d: page.style3d });
    const frame = frameOf(page, scope);
    const view: Box = { x0: frame.x0, x1: frame.x1, y0: frame.y0, y1: frame.y1 };
    const solids = solidsOf(page);
    // (each drawing's molecules, turned to lie over it, and how many notes the most of them says: placed together once all are made)
    const fromDrawings: { block: (typeof blocks)[number]; turned: ReturnType<typeof turnedOver>[]; notes: number }[] = [];
    type Rising = Made3DPlan["made"][number];
    // (each made, where it rises from - put where it comes to rest once all are made)
    const rising: (Omit<Rising, "m"> & { m: Omit<Rising["m"], "at"> })[] = [];
    for (const block of blocks) {
      // (within the window Settings gives, as many as the molecule needs in rounds where its plugin's search takes draws - as the person's)
      const settings = useAppSettings.getState();
      const window3d = settings.chemistry.window3d ?? WINDOW_3D;
      const rounds = pageRounds(block, settings.chemistry, asked.draws);
      if (rounds && "needs" in rounds) throw new Error(rounds.needs);
      const isomersMade = (await conformersOnPage(asked.chem, asked.stereo, block, isomers, asked.options, settings, rounds)).map((c) => withinWindow(c, window3d));
      if (signal.aborted) return { ok: false, why: STOPPED_MAKING };
      if (!isomersMade.length) return { ok: false, why: NONE_KEPT };
      // (several stereoisomers: their R and S shown, to tell them apart)
      const ms = isomersMade.map((c) => moleculeOf(c, block, isomersMade.length > 1));
      const turned = ms.map((m) => turnedOver(m, page.model, look3d));
      const said = Math.max(0, ...ms.map((m) => notesOf({ ...m, id: 0, at: { x: 0, y: 0 } }, solidOf({ ...m, id: 0, at: { x: 0, y: 0 } }, look3d), lookOf(m)).length));
      fromDrawings.push({ block, turned, notes: said });
      ms.forEach((m, i) => rising.push({ m, turn: turned[i].turn, from: turned[i].start, flat: turned[i].flat }));
    }
    // (each beside its own drawing, as the person's are, clear of what stands on the page - as the page measures it, where it is
    //  given that - inside the frame: chem/besideDrawings, the frame a view that does not move)
    const drawings = fromDrawings.map((d) => boxOf(d.block.drawn ?? d.block.part));
    const taken = [
      ...takenOnPage(page, blocks.flatMap((b) => b.atoms), solids),
      ...drawings,
      ...(boxes?.() ?? []).filter((b) => !drawings.some((d) => overlaps(b, d))),
      // (a PDF though a drawing lies on it: what is made of that one is put beside the PDF)
      ...pdfsCover(page),
    ];
    const room = madeRoom(Math.max(0, ...fromDrawings.map((d) => d.notes)));
    const rows = placeBeside(
      fromDrawings.map((d, i) => ({ drawing: drawings[i], items: d.turned })),
      view,
      { taken, room, fixedView: true },
    );
    if (!rows.inView) return { ok: false, why: NO_ROOM };
    const ats = rows.at.flat();
    rising.forEach((x, i) => made.push({ ...x, m: { ...x.m, at: ats[i] } }));
    return { ok: true, plan: { made, of: seenId("structure", id), notes } };
  } catch (e) {
    if (signal.aborted) return { ok: false, why: STOPPED_MAKING };
    return { ok: false, why: `No 3D structure could be made: ${e instanceof Error ? e.message : String(e)}` };
  }
}

/** How many conformers a molecule in 3D holds: the one it shows and its other frames. */
const conformersIn = (m: Omit<Molecule3D, "id">) => 1 + (m.frames?.length ?? 0);

/**
 * The molecules in 3D put down as the person's are (store `riseMolecules3d`) - neither selected nor shown: what the person has selected
 * and the view are theirs. Lit, at full strength, till kept or discarded. Gives each by its name, with how many conformers it holds.
 */
export function make3dPut(calls: PageCalls, p: Made3DPlan): Changed {
  const ids = calls.riseMolecules3d(p.made);
  if (!ids.length) return { ok: false, why: "It could not be put down" };
  return {
    ok: true,
    value: { of: p.of, molecules: ids.map((id, i) => ({ id: seenId("molecule", id), conformers: conformersIn(p.made[i].m) })), ...(p.notes.length ? { notes: p.notes } : {}) },
    lit: { atoms: [], bonds: [], molecules3d: ids },
  };
}
