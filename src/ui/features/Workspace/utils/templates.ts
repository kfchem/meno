/**
 * Templates (docs/EDITOR-2D.md, *Templates*): drawings the chemist keeps by
 * a name, each put down again exactly as it was laid by that name typed in
 * Quick Add's field. Kept in Settings (lib/settings/appSettings
 * `SavedTemplate`) as Meno's own record of what a copy takes (./copyPaste
 * `recordText`), and read as that record is each time it is used - its
 * places, wedges and configuration, charges, labels, colours, fills and
 * aromatic circles with it, and one saved by an earlier Meno brought to the form of the day.
 */
import { labelTaken } from "../../../../lib/chem/abbreviations";
import { styleOf } from "../../../../lib/chem/style";
import { TEMPLATE_NAME_MOST, useAppSettings, type SavedTemplate } from "../../../../lib/settings/appSettings";
import { labelPtOf } from "../restyle";
import { labelsDrawnOut } from "../chem/identityOf";
import { formulaOfDrawn, formulaWritten } from "../chem/nameLookup";
import { ringSizeTyped } from "../chem/resolve";
import { drawnOf } from "../fileActions";
import type { Drawn, EditorState, Model } from "../store/types";
import { arrangementMarked, arrangementSaid } from "./arrangement";
import { partToCopy, readRecord, recordText } from "./copyPaste";
import { freeSelected, orbitalNamed } from "./orbitals";
import { atomsTaken } from "./selection";
import { inLineOpen } from "../../../../lib/chem/openAtLabel";

/** What of the page a template is made of: the atoms, and the arrows, "+" signs and words selected with them, by their ids. */
export type TemplateOf = { atoms: readonly number[]; arrows: readonly number[]; pluses: readonly number[]; captions: readonly number[] };

/** The state a template is taken from. */
type Page = Pick<EditorState, "model" | "relations" | "ringFills" | "aromaticEnabled" | "aromaticRings" | "arrows" | "pluses" | "captions" | "docStyle">;

/** What the selection gives a template (`TemplateOf`) - and whether anything selected is not of the drawing, and so is not kept (`more`: a molecule in 3D, a picture, a step, an orbital free on the page, brackets round the atoms). */
export function templateSelected(st: EditorState): { of: TemplateOf; more: boolean } {
  const others = [st.sel3d, st.selPictures, st.selPdfs, st.selSlides, st.selShapes, st.selInks, st.selCycles, st.selTexts, st.selFlow.sets, st.selFlow.steps];
  const atoms = atomsTaken(st.model, st.sel);
  // (brackets round the atoms, all of them there, go with a copy of them, selected or not: utils/partTaken)
  const bracketed = st.shapes.some((s) => s.around?.length && s.around.every((id) => atoms.has(id)));
  return {
    of: { atoms: [...atoms], arrows: [...st.selArrows], pluses: [...st.selPluses], captions: [...st.selCaptions] },
    more: others.some((s) => s.size > 0) || freeSelected(st).length > 0 || bracketed,
  };
}

/** `list` and those of `all` with `ids`, each once, in the page's order. */
const withChosen = <T extends { id: number }>(list: readonly T[] | undefined, all: readonly T[], ids: readonly number[]): T[] => {
  const taken = new Set([...(list ?? []).map((x) => x.id), ...ids]);
  return all.filter((x) => taken.has(x.id));
};

/**
 * The drawing a template keeps of the page `st`: what a copy of those atoms
 * takes (./copyPaste `partToCopy`), with the arrows, "+" signs and words
 * selected with them, and the lengths of the style it is drawn in, so that
 * it is converted where it is put down in another. Less what is this page's
 * and not the drawing's: a compound's number, a reaction's atom map, the
 * figure an atom or words were read from, the stack it is a record of. Null
 * where none of the atoms is there.
 */
export function templateTaken(st: Page, of: TemplateOf): Drawn | null {
  // (the drawing as it is shown: of a stack of drawings, the record on show)
  const { model, relations, ringFills, aromaticEnabled, aromaticRings } = st;
  const shown = drawnOf({ model, relations, ringFills, aromaticEnabled, aromaticRings, arrows: st.arrows, pluses: st.pluses, captions: st.captions });
  const part = partToCopy(shown, { atoms: new Set(of.atoms), bonds: new Set() }, null);
  if (!part) return null;
  const arrows = withChosen(part.arrows, st.arrows, of.arrows).map(({ atomMap: _m, ...a }) => a);
  const pluses = withChosen(part.pluses, st.pluses, of.pluses);
  const captions = withChosen(part.captions, st.captions, of.captions)
    .filter((c) => !c.number && !c.name)
    .map(({ from: _f, ...c }) => c);
  return {
    // (a mark of the figure it was read from is this page's; that nobody gave a metal's arrangement is the drawing's, or its lines would give it)
    atoms: part.atoms.map(({ seen: _s, unsure, nearly: _n, stack: _k, ...a }) => (arrangementMarked({ ...a, unsure }, part.atoms, part.bonds) ? { ...a, unsure: { said: [arrangementSaid(a.el)], as: unsure!.as } } : a)),
    bonds: inLineOpen(part).bonds.map(({ unsure: _u, nearly: _n, ...b }) => b),
    ...(part.relations?.length ? { relations: part.relations } : {}),
    ...(part.ringFills ? { ringFills: part.ringFills } : {}),
    ...(part.aromaticRings ? { aromaticRings: part.aromaticRings } : {}),
    ...(arrows.length ? { arrows } : {}),
    ...(pluses.length ? { pluses } : {}),
    ...(captions.length ? { captions } : {}),
    bondPt: styleOf(st.docStyle).bondLengthPt,
    labelPt: labelPtOf(st.docStyle),
  };
}

// (each template's drawing read once, for as long as Settings keeps that record)
const read = new WeakMap<object, Drawn | null>();

/** A template's drawing, as Meno reads its own record of one - its structures, arrows, "+" signs and words, and nothing else a record may hold; null where it does not read. */
export function templateDrawing(t: SavedTemplate): Drawn | null {
  let drawn = read.get(t.drawing);
  if (drawn === undefined) {
    const r = readRecord(JSON.stringify(t.drawing));
    drawn = r?.atoms.length
      ? {
          atoms: r.atoms,
          bonds: r.bonds,
          ...(r.relations?.length ? { relations: r.relations } : {}),
          ...(r.ringFills ? { ringFills: r.ringFills } : {}),
          ...(r.aromaticRings ? { aromaticRings: r.aromaticRings } : {}),
          ...(r.arrows?.length ? { arrows: r.arrows } : {}),
          ...(r.pluses?.length ? { pluses: r.pluses } : {}),
          ...(r.captions?.length ? { captions: r.captions } : {}),
          ...(r.bondPt ? { bondPt: r.bondPt } : {}),
          ...(r.labelPt ? { labelPt: r.labelPt } : {}),
        }
      : null;
    read.set(t.drawing, drawn);
  }
  return drawn;
}

/** A drawing's formula, its labels drawn out - all its structures together; "" where a label of it is none Meno knows, or a repeat unit's count is not stated. */
export function templateFormula(drawn: Model): string {
  const f = formulaOfDrawn(labelsDrawnOut({ atoms: drawn.atoms, bonds: drawn.bonds }));
  return f ? formulaWritten(f) : "";
}

/** A name as it is kept: the spaces about it gone, and those in it single. */
const nameKept = (name: string) => name.trim().replace(/\s+/g, " ");
/** A name as it is compared: of either width of letter (an input method's), its spaces single. */
const nameSaid = (name: string) => nameKept(name.normalize("NFKC"));

/**
 * The template a text typed names - the whole of it, in capitals or small -
 * and whether it is written as the template is (`exact`); null for any
 * other text. One written so is found before one that is not.
 */
export function templateNamed(text: string, templates: readonly SavedTemplate[] = useAppSettings.getState().templates): { template: SavedTemplate; exact: boolean } | null {
  const said = nameSaid(text);
  if (!said) return null;
  const written = templates.find((t) => nameSaid(t.name) === said);
  const template = written ?? templates.find((t) => nameSaid(t.name).toLowerCase() === said.toLowerCase());
  return template ? { template, exact: !!written } : null;
}

/**
 * Why a template cannot have this name, or null if it can: it must not mean
 * something already, as an abbreviation's label must not
 * (lib/chem/abbreviations `labelTaken`: a common compound's name it may be),
 * nor be a ring's size, an orbital's name or another template's. `except`, the id of the one being renamed,
 * may keep its own.
 */
export function templateNameProblem(name: string, except?: string): string | null {
  const n = nameKept(name);
  const said = nameSaid(name);
  if (!n) return "Give it a name.";
  if (n.length > TEMPLATE_NAME_MOST) return `A name is at most ${TEMPLATE_NAME_MOST} characters.`;
  if (ringSizeTyped(said) != null) return `${n} is a ring's size.`;
  if (orbitalNamed(said)) return `${n} is an orbital's name.`;
  const other = templateNamed(said, useAppSettings.getState().templates.filter((t) => t.id !== except));
  if (other) return `${other.template.name} is already one of your templates.`;
  return labelTaken(said);
}

/** Why a label cannot be an abbreviation's of the user's own for a template's sake: it is that template's name, as it is written. */
export function labelIsTemplate(label: string): string | null {
  const named = templateNamed(label);
  return named?.exact ? `${named.template.name} is already one of your templates.` : null;
}

/** A template's id: new, of Meno's own making. */
const newId = () => `t-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** Keeps a drawing (`templateTaken`) as a template by name, after those there are: its id. */
export function saveTemplate(name: string, drawn: Drawn, now = Date.now()): string {
  const s = useAppSettings.getState();
  const id = newId();
  s.setTemplates([...s.templates, { id, name: nameKept(name), saved: now, drawing: JSON.parse(recordText(drawn)) as Record<string, unknown> }]);
  return id;
}

/** Gives a template another name, where it can have it (`templateNameProblem`). */
export function renameTemplate(id: string, name: string): void {
  if (templateNameProblem(name, id)) return;
  const s = useAppSettings.getState();
  s.setTemplates(s.templates.map((t) => (t.id === id ? { ...t, name: nameKept(name) } : t)));
}

export function removeTemplate(id: string): void {
  const s = useAppSettings.getState();
  s.setTemplates(s.templates.filter((t) => t.id !== id));
}
