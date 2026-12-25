/**
 * What a step is on, as the list of steps shows it (./StepList): a structure, an arrow and what else is drawn as a small picture, as
 * Export draws it; a molecule in 3D, a picture, a PDF and a text by its name.
 */
import type { DrawingStyle } from "../../../../lib/chem/style";
import { refAtoms } from "../../../../lib/chem/reference";
import { isFree } from "../../../../lib/chem/relation";
import { partOf } from "../chem/cleanUp";
import { drawingSvg } from "../fileActions";
import type { Drawn, EditorState, Thing } from "../store/types";
import { refPageOf } from "../utils/relations";
import { drawingKey } from "../workflow/entries";
import { groupOfThings } from "./stepThings";

type Page = Pick<EditorState, "model" | "arrows" | "pluses" | "captions" | "shapes" | "inks" | "cycles" | "relations" | "molecules3d" | "pictures" | "pdfs" | "texts" | "aromaticEnabled" | "aromaticRings">;

const NOTHING = { atoms: [], bonds: [] };

/** What is drawn of a thing, and a key its drawing is the same by; null where nothing of it is, or it is not on the page. */
function drawnOfThing(page: Page, t: Thing): { part: Drawn; key: string } | null {
  if ("structure" in t) {
    const ids = groupOfThings(page, [t]).atoms;
    return ids.length ? { part: partOf(page.model, new Set(ids)), key: `structure|${drawingKey(page.model, ids)}` } : null;
  }
  const one = <T extends { id: number }>(all: readonly T[], as: (x: T) => Partial<Drawn>) => {
    const x = all.find((y) => y.id === t.id);
    return x ? { part: { ...NOTHING, ...as(x) }, key: `${t.thing}|${JSON.stringify(x)}` } : null;
  };
  switch (t.thing) {
    case "arrow":
      return one(page.arrows, (a) => ({ arrows: [a] }));
    case "plus":
      return one(page.pluses, (p) => ({ pluses: [p] }));
    case "caption":
      // (its words alone: what they belong to is not drawn with them)
      return one(page.captions, ({ arrow: _arrow, of: _of, branch: _branch, ...c }) => ({ captions: [c] }));
    case "shape":
      return one(page.shapes, (s) => ({ shapes: [s] }));
    case "ink":
      return one(page.inks, (k) => ({ inks: [k] }));
    case "cycle":
      return one(page.cycles, (c) => ({ cycles: [c] }));
    case "relation": {
      // (an arrow or an orbital on the atoms: with the structures it is drawn on - an orbital free on the page, alone)
      const r = page.relations.find((x) => x.id === t.id);
      if (r && isFree(r)) return { part: { atoms: [], bonds: [], relations: [r] }, key: `relation|${JSON.stringify(r)}` };
      const on = r?.ends.flatMap((e) => refAtoms(e, refPageOf(page.model)) ?? []) ?? [];
      const ids = groupOfThings(page, on.map((structure) => ({ structure }))).atoms;
      return r && ids.length ? { part: { ...partOf(page.model, new Set(ids)), relations: [r] }, key: `relation|${drawingKey(page.model, ids)}|${JSON.stringify(r)}` } : null;
    }
    default:
      return null;
  }
}

/** The small pictures drawn, by what they show: drawn once each, the latest kept. */
const drawn = new Map<string, string | null>();
const DRAWN_KEPT = 300;

/** A thing as a small picture, made to fit where it is put; null where it has none (`thingName`). */
export function smallPicture(page: Page, t: Thing, style: DrawingStyle): string | null {
  const of = drawnOfThing(page, t);
  if (!of) return null;
  const key = `${of.key}|${JSON.stringify(style)}|${page.aromaticEnabled}|${JSON.stringify(page.aromaticRings)}`;
  const had = drawn.get(key);
  if (had !== undefined) return had;
  let svg: string | null = null;
  try {
    svg = drawingSvg(of.part, { aromaticEnabled: page.aromaticEnabled, aromaticRings: page.aromaticRings }, style)
      // (as large as there is room for)
      .replace(
        /^<svg([^>]*?) width="([\d.e+-]+)" height="([\d.e+-]+)"/,
        (_m, rest: string, w: string, h: string) => `<svg${rest} width="${w}" height="${h}" style="max-width:100%;max-height:100%;width:auto;height:auto"`,
      );
  } catch {
    // (what cannot be drawn alone: by its name)
  }
  if (drawn.size >= DRAWN_KEPT) drawn.delete(drawn.keys().next().value!);
  drawn.set(key, svg);
  return svg;
}

/** What a thing is called where it has no small picture: its own name, or what it is. */
export function thingName(page: Page, t: Thing): string {
  if ("structure" in t) return "Structure";
  const named = (all: readonly { id: number; name?: string }[], kind: string) => all.find((x) => x.id === t.id)?.name?.trim() || kind;
  switch (t.thing) {
    case "molecule":
      return named(page.molecules3d, "Molecule in 3D");
    case "picture":
      return named(page.pictures, "Picture");
    case "pdf":
      return named(page.pdfs, "PDF");
    case "text":
      return named(page.texts, "Text");
    case "arrow":
      return "Arrow";
    case "relation":
      return page.relations.find((x) => x.id === t.id)?.kind === "orbital" ? "Orbital" : "Arrow";
    case "plus":
      return "+";
    case "caption":
      return "Words";
    case "shape":
      return "Shape";
    case "ink":
      return "Handwriting";
    case "cycle":
      return "Cycle";
  }
}
