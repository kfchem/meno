/**
 * Who does a step (docs/WORKFLOWS.md, *Who does a step*): a step is one
 * plugin's - or Meno's, which stands among the plugins for the steps it
 * does itself - and of one of the kinds of step it fills (its manifest's
 * `steps`), which can be changed in the step to another it fills. Only
 * the plugins added are offered. Who does a step says what options it
 * takes.
 */
import { looksOffered, renderOptions } from "../render/renderOptions";
import { chosenFrom, presetOffer } from "../render/presets";
import { absentName, anyPluginById, pluginById, PLUGINS, PLUGINS_ADDED_WHERE, presetsFor, UNNAMED_PLUGIN } from "../../../../lib/calc/catalog";
import { addedNow, useReaders } from "../../../../lib/plugins/added";
import { defaultsFrom, rememberable, valuesOf, type Option, type OptionValues } from "../../../../lib/options";
import { RING_CONFORMERS, roundsChosen, soughtOptions, WITHIN_3D } from "../../../../lib/chem/conformersSought";
import { isRole, roleOptionsRole } from "../../../../lib/plugins/roles";
import { useAppSettings } from "../../../../lib/settings/appSettings";
import { platform } from "../../../../lib/platform";
import type { InstalledDecl } from "../../../../lib/plugins/manifest";
import { tooOld, whereIs } from "../../../../lib/plugins/whereInstalled";
import { systemHere } from "../../../../lib/plugins/here";
import { offersOf } from "../../../../lib/plugins/offers";
import { useOnline } from "../../../../lib/plugins/listed";
import type { WorkflowSet, WorkflowStep } from "../store/types";
import { exitOf, exitsOf, inputsOf, KINDS, kindInfo, madeName, MENO_DOES, optionsOf, takenBy, takes, type StepKind, type StepPort, type ValueKind } from "./kinds";

export type Doer = { id: string; name: string };

export const MENO: Doer = { id: "meno", name: "Meno" };

/**
 * The kinds of step one does, in Meno's order: Meno's own; a plugin's,
 * those of Meno's its manifest says it fills - but not one that runs a
 * program installed separately that is not made for this system (Gaussian's
 * on Windows, where Meno does not run it).
 */
export function kindsOf(by: string): StepKind[] {
  // (Meno's, but those made otherwise than chosen - a Repeat, round steps: kinds `apart`)
  if (by === MENO.id) return MENO_DOES.filter((k) => !kindInfo(k).apart);
  const p = pluginById(by);
  if (!p) return [];
  const here = systemHere();
  const runsHere = (programs: readonly string[]) => here == null || p.installed.every((d) => !programs.includes(d.name) || !!d.files[here]);
  return KINDS.filter((k) => p.steps.some((d) => d.kind === k.kind && runsHere(d.programs))).map((k) => k.kind);
}

/**
 * Whether a step of `kind` done by `by` takes a set that holds `holds`:
 * the kind takes it, and - done by a plugin - its manifest does not leave
 * it out (`takes`: a step that starts from molecules in 3D, not from
 * structures drawn).
 */
export function takesBy(kind: StepKind, by: string, holds: ValueKind): boolean {
  // (a kind that takes nothing in, made from seeds by this one: the seeds' input's own)
  if (!inputsOf(kind).length) return inputsFor(kind, by).some((p) => takenBy(p.takes, holds));
  if (!takes(kind, holds)) return false;
  if (!by || by === MENO.id) return true;
  const decl = pluginById(by)?.steps.find((d) => d.kind === kind);
  return !decl?.takes || takenBy(decl.takes, holds);
}

/** The input a kind that takes nothing in takes where its plugin makes from seeds (a manifest's `seeds`): structures drawn, each a seed. */
export const SEEDS_INPUT: StepPort = { id: "seeds", name: "Seeds", takes: ["structures"] };

/**
 * The inputs a step of `kind` done by `by` takes: the kind's own - and, of
 * a kind that takes nothing in (*Generate*), *Seeds* where its plugin's
 * manifest says it makes its structures from seeds (`seeds`), none where
 * it does not.
 */
export function inputsFor(kind: StepKind, by: string): readonly StepPort[] {
  const own = inputsOf(kind);
  if (own.length || !pluginById(by)?.steps.find((d) => d.kind === kind)?.seeds) return own;
  return [SEEDS_INPUT];
}

/** Whether a step of `kind` done by `by` takes nothing in: no input, nothing wired to it (*Generate* from a model alone). */
export const takesNothingBy = (kind: StepKind, by: string): boolean => inputsFor(kind, by).length === 0;

/**
 * What a plugin is called where its steps are - a card, Quick Add,
 * Settings' defaults: the program installed separately it runs, where it
 * runs one (ORCA - its plugin, in Settings' list, the ORCA interface);
 * else its name.
 */
export const doerName = (p: { name: string; installed: readonly { label: string }[] }) => p.installed[0]?.label ?? p.name;

/** Those that do steps, as they are offered: the plugins added that fill any, in Meno's order - those that run a program first - then Meno. */
export function doersAdded(): Doer[] {
  const added = useReaders.getState().state;
  const plugins = PLUGINS.filter((p) => added[p.id] === "added" && kindsOf(p.id).length);
  const programs = (id: string) => kindsOf(id).some((k) => kindInfo(k).runs === "program");
  return [...[...plugins.filter((p) => programs(p.id)), ...plugins.filter((p) => !programs(p.id))].map((p) => ({ id: p.id, name: doerName(p) })), MENO];
}

/** Whether one is added, and so can run a step: Meno always. */
export const isAdded = (by: string) => by === MENO.id || useReaders.getState().state[by] === "added";

/** Who does a step, by id: as it says - or, a step saved before steps said, Meno where Meno does its kind. */
export const byOf = (step: Pick<WorkflowStep, "kind" | "by">): string => step.by ?? (MENO_DOES.includes(step.kind) ? MENO.id : "");

/** Who does a step, by name: Meno, or a plugin Meno knows of - one not here by its name as Settings, Plugins shows it (`absentName`). */
export function doerOf(step: Pick<WorkflowStep, "kind" | "by">): Doer | undefined {
  const by = byOf(step);
  if (!by) return undefined;
  const p = pluginById(by);
  return by === MENO.id ? MENO : { id: by, name: p ? doerName(p) : absentName(by) };
}

export { absentName };

/** What a step says where the plugin `by` that does it is not here to: the plugin by its name as Settings, Plugins shows it (`absentName`), and what to do - or, where Meno knows no name of it, so, and where plugins are added. `name`: what the runs kept call it (doerKept `nameKept`). */
export function absentSaid(by: string, name = absentName(by)): string {
  return name !== UNNAMED_PLUGIN ? `${name} is not added: add it in Settings, Plugins` : `The plugin that does this step is not added, and Meno does not know its name: ${PLUGINS_ADDED_WHERE}`;
}

/**
 * What a step says where the plugin that does it answered as one that does not know what was asked: made before steps gave that, most
 * likely, so that it is to be updated - to the version on offer, where the plugins online are listed. Null where the list has none newer
 * for this computer and this Meno: its age is not why.
 */
export function olderSaid(plugin: { id: string; name: string; version: string }): string | null {
  const { catalogue } = useOnline.getState();
  const newer = catalogue && offersOf(catalogue, new Map([[plugin.id, plugin.version]]), systemHere()).find((o) => o.entry.id === plugin.id && o.offer === "update");
  if (catalogue && !newer) return null;
  return `${plugin.name} ${plugin.version} does not give what this step asks for: ${newer ? `update it to ${newer.entry.version}` : "look for a newer version"} in Settings, Plugins`;
}

/**
 * What of the one doing a step its results hang on, beyond the step's
 * options: a plugin's version, and the files it was set up with - a model's
 * weights, by hash. What a step that takes nothing in (*Generate*) is keyed
 * by, so that another prior is another run, never one taken up again.
 */
export function doerStamp(by: string): string {
  const p = pluginById(by);
  return p ? [p.version, ...p.downloads.map((d) => d.sha256)].join("|") : "";
}

/**
 * The options a kind of step takes, done by `by`: Meno's own, or those the
 * plugin declares for the kind - whether it is added now or not, so that a
 * step keeps saying how it was set.
 */
export function optionsFor(kind: StepKind, by: string): readonly Option[] {
  if (by === MENO.id) return kindInfo(kind).options ?? [];
  const plugin = pluginById(by);
  const decl = plugin?.steps.find((d) => d.kind === kind);
  const own = decl?.options ?? [];
  // (a step that says no options of its own takes its role's - lib/plugins/manifest - and starts, as that
  // role does wherever it is asked, from those chosen in Settings: a conformer search as 3D structures makes one)
  const role = decl?.roleOptions && isRole(kind) ? kind : undefined;
  const chosen: Record<string, unknown> = role ? valuesOf(own, useAppSettings.getState().options[roleOptionsRole(role)]) : {};
  // (Meno's own choices for the kind, whoever does it - Render's - then the plugin's)
  // (Render's: its looks are the plugin's, declared in its manifest, and those the plugins added bring it, with their studios)
  const brought = kind === "render" && plugin ? renderPresets(plugin.id).offer : undefined;
  // (Conformers': how many are sought, where the plugin's search takes a number of tries - starting from Settings' choice for the page)
  const settled = useAppSettings.getState().chemistry;
  const meno = brought
    ? renderOptions("picture", [], true, [...(plugin!.roleLooks.render ?? []), ...brought.looks], undefined, undefined, brought.studios)
    : kind === "conformers" && plugin?.roleTries.includes("conformers")
      ? soughtOptions(settled.sought3d ?? "needed", settled.count3d ?? RING_CONFORMERS, plugin.roleDraws.includes("conformers") ? roundsChosen(settled) : undefined)
      : (kindInfo(kind).own ?? []);
  return [...meno, ...own.map((o) => (o.id in chosen ? ({ ...o, default: chosen[o.id] } as Option) : o))];
}

/** What the plugins added bring the renderer `by` through its interface (render/presets): who brings what, and what is offered of it. */
export function renderPresets(by: string) {
  const plugin = pluginById(by);
  const offered = plugin ? presetsFor(plugin, addedNow()) : [];
  return { offered, offer: presetOffer(offered, looksOffered(plugin?.roleLooks.render).map((l) => l.id)) };
}

/**
 * Of a Render step's choices (`values`), what of the plugins added its look and studio hang on: each plugin they are of, by id
 * and version - another version is another run. Of any other kind, nothing.
 */
export function presetsStamp(kind: StepKind, by: string, values: OptionValues): string {
  if (kind !== "render") return "";
  const { offer } = renderPresets(by);
  const from = Object.values(chosenFrom(offer, { look: String(values.look), studio: String(values.studio) })).map((x) => x.from);
  return [...new Set(from)].map((id) => `|${id}@${anyPluginById(id)?.version ?? ""}`).join("");
}

/** Where Settings, Calculations, keeps the default options of a kind of step done by `by` (decided: 17, docs/WORKFLOWS.md). */
export const stepRole = (kind: StepKind, by: string) => `step:${by}:${kind}`;

/**
 * The options a step takes, as who does it declares them (`optionsFor`) -
 * `by`, unless another is named - each one's default the one Settings,
 * Calculations, keeps for its kind done by them (`stepRole`), where it keeps
 * one: what a step that holds no value of its own for an option runs with,
 * shows and is judged ready by - one put down otherwise than on the canvas,
 * a template's, a file's - as a step put down there starts with it. A
 * step's own values stay its own (decided: 17).
 */
export const stepOptions = (step: Pick<WorkflowStep, "kind" | "by">, by = byOf(step)) => defaultsFrom(optionsFor(step.kind, by), useAppSettings.getState().options[stepRole(step.kind, by)]);

/** Whether Settings gives a *Conformers* step done by `by` its window for new conformers: the page's (Chemistry), or its kind's own (Calculations). */
function windowSettled(by: string): boolean {
  const { chemistry, options } = useAppSettings.getState();
  const own = options[stepRole("conformers", by)]?.within;
  return chemistry.within3d != null || (typeof own === "number" && own >= 0);
}

/**
 * Whether the window for new conformers among a *Conformers* step's
 * `values` is only the one Meno starts from (lib/chem/conformersSought
 * `WITHIN_3D`), which neither the step nor Settings gives: its key (flow
 * `inputKey`) then says none, as it did when Meno had none to start from.
 * A run of then - of a number of the chemist's own, or of molecules in 3D,
 * each asked once: the window plays no part in either - is so still one of
 * the same, and a saved step that is done stays done. What it costs: should
 * Meno's number ever be another, a step that holds none of its own and ran
 * in rounds with the one before does not say that it has changed.
 */
export const windowMenos = (step: Pick<WorkflowStep, "kind" | "options">, by: string, values: OptionValues): boolean =>
  // (Meno's own options of rounds, never a plugin's that goes by the same name: with their first round)
  step.kind === "conformers" && "first" in values && values.within === WITHIN_3D && step.options?.within == null && !windowSettled(by);

/**
 * What Settings, Calculations, keeps of `values`, the defaults of `kind` as
 * the chemist set them, `was` those it kept: all but what is never
 * remembered (options `rememberable`), and Meno's window for new conformers
 * where a step starts from it anyway, which is none of the chemist's own -
 * so that another default set beside it changes no step that ran with none
 * (`windowMenos`).
 */
export function defaultsKept(kind: StepKind, options: readonly Option[], values: OptionValues, was: Readonly<Record<string, unknown>> | undefined): OptionValues {
  const { within, ...rest } = rememberable(options, values);
  const menos = kind === "conformers" && "first" in rest && within === WITHIN_3D && options.find((o) => o.id === "within")?.default === within;
  return within === undefined || (menos && was?.within !== within) ? rest : { ...rest, within };
}

/** Whether step `s` is done by a plugin that cannot be had here: one Meno knows nothing of, in a shell that has no plugins (a page in a browser). */
export const beyondReach = (by: string): boolean => !!by && by !== MENO.id && platform().plugins === null && !pluginById(by);

/** A step's option values: its own, else Settings' for its kind (`stepOptions`), else each option's default. */
export const stepValues = (step: Pick<WorkflowStep, "kind" | "by" | "options">, by = byOf(step)) => optionsOf(stepOptions(step, by), step.options);

/**
 * A set's name, as its frame says it: a step's first exit's, as the kind
 * names what it makes, as it was set; another exit's, by its own name - a
 * program's *Failed* by what stands there: *Set aside*, where the chemist's
 * answers put all of it there -; a chemist's, theirs, or "Input".
 */
export function setName(set: Pick<WorkflowSet, "made" | "name">, steps: readonly WorkflowStep[]): string {
  const made = set.made ? steps.find((s) => s.id === set.made!.step) : undefined;
  const exit = made && set.made ? exitOf(made.kind, set.made.exit) : undefined;
  if (made?.ran?.aside && exit?.of === "failed") return made.ran.aside === "all" ? "Set aside" : `${exit.name} and set aside`;
  // (any exit but the first by its own name: an Atom map's Bond changes, as much as what a step set aside)
  return made && exit ? (exit.id !== exitsOf(made.kind)[0].id ? exit.name : madeName(made.kind, stepOptions(made), made.options)) : (set.name ?? "Input");
}

/** The programs a plugin runs for a kind of step; none, where it does the step in its worker - or Meno does it. */
export function programsFor(kind: StepKind, by: string): readonly string[] {
  return pluginById(by)?.steps.find((d) => d.kind === kind)?.programs ?? [];
}

/** The programs installed separately a plugin runs for a kind of step (lib/plugins/installed): ORCA's, Gaussian's. */
export function installedFor(kind: StepKind, by: string): readonly InstalledDecl[] {
  const programs = programsFor(kind, by);
  return pluginById(by)?.installed.filter((d) => programs.includes(d.name)) ?? [];
}

/** What a step cannot run without, said: the first program installed separately it runs that Meno looked for and found nowhere ("ORCA not found"), or only too old ("Blender too old"). */
export function missingFor(step: Pick<WorkflowStep, "kind" | "by">): string | undefined {
  const by = byOf(step);
  const d = installedFor(step.kind, by).find((d) => whereIs(by, d.name) === null);
  return d && `${d.label} ${tooOld(by, d.name) ? "too old" : "not found"}`;
}
