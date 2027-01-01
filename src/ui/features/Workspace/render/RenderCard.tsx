import { motion } from "motion/react";
import { DROP, FADE } from "../../../theme/motion";
import { useLeaving } from "../../../theme/leaving";
import { useEffect, useRef, useState } from "react";
import { shownOptions, valuesOf, type OptionValues } from "../../../../lib/options";
import { roleOptionsRole } from "../../../../lib/plugins/roles";
import { useAppSettings } from "../../../../lib/settings/appSettings";
import OptionsForm from "../../../options/OptionsForm";
import { presetsFor, type PythonPlugin } from "../../../../lib/calc/catalog";
import { useReaders } from "../../../../lib/calc/workers";
import type { Motion, RenderAsk } from "./renderScene";
import { asChosen, askOf, fixedChosen, bySection, filmLength, looksOffered, remembered, renderContext, renderOptions, withFixed, type Kind } from "./renderOptions";
import SeveralMotions from "./SeveralMotions";
import { firstList, SEVERAL, stepMotions, stepsAmiss, stepsOf, stepsOffered, type FilmList, type MoleculeName } from "./filmSteps";
import { ChoicesEasing } from "../MenuChoice";
import { asTaken, handOff, notOfferedSaid, presetOffer, presetOptionsKey, presetOptionsShown } from "./presets";
import { PLAIN_STUDIO } from "../../../../lib/plugins/declared";
import { OPTION_SECTIONS, type OptionSection } from "../../../../lib/options";
import { useInFront } from "../../../layouts/inFront";
import { escapeLeft } from "../../../controls/keys";
import { useHost } from "../../../../lib/page/host";

/** What a film of several motions is remembered under (lib/settings/appSettings `options`): how its molecules change, and what it opens and closes with. */
const LIST_KEPT = "render:several";

/** What each part of the card is called. */
const PART_NAMES: Record<OptionSection, string> = { look: "Look", render: "Render", scene: "Scene", motion: "Motion" };

/**
 * Render, asked before it begins (docs/RENDER.md): a picture or a film;
 * Meno's own choices for it - its size and shape, a film's motion, length
 * and rate, what its molecules and surfaces are made of - and the options
 * of the plugin that renders, as its manifest declares them, each the last
 * chosen. A card over the canvas, as Export's is, so that what is rendered
 * stays in view.
 */
export default function RenderCard({
  plugin,
  motions,
  surfaces,
  molecules = 1,
  names,
  onRender,
  onCancel,
}: {
  plugin: PythonPlugin;
  /** How what is rendered can move in a film: turning, always; through its frames, where one has them; in a vibration, where one shows it. */
  motions: readonly Motion[];
  /** Whether what is rendered shows a surface. */
  surfaces: boolean;
  /** How many molecules are rendered: a film that changes one into the next is as long as its changes need. */
  molecules?: number;
  /** What each of them is called, in the order the scene has them. */
  names?: readonly MoleculeName[];
  onRender: (ask: RenderAsk, options: OptionValues) => void;
  onCancel: () => void;
}) {
  const host = useHost();
  const saved = useAppSettings((s) => s.options);
  const rememberOptions = useAppSettings((s) => s.rememberOptions);
  const [kind, setKind] = useState<Kind>(saved.render?.kind === "film" ? "film" : "picture");
  // (what the plugins added bring it through its interface - looks, studios, motions - each offered once, after Meno's and its own)
  const readers = useReaders((s) => s.state);
  const added = new Set(Object.keys(readers).filter((id) => readers[id] === "added"));
  const offered = asTaken(presetsFor(plugin, added), plugin.interfaces);
  const ownMotions = plugin.roleMotions.render ?? [];
  const offer = presetOffer(
    offered,
    looksOffered(plugin.roleLooks.render).map((l) => l.id),
    [...motions, ...ownMotions.map((m) => m.id)],
  );
  const looks = [...(plugin.roleLooks.render ?? []), ...offer.looks];
  // (the motions this plugin declares, and those brought it, after Meno's)
  const declared = [...ownMotions, ...offer.motions];
  const plain = renderOptions(kind, motions, surfaces, looks, declared, undefined, offer.studios);
  // (the plugin's own options, each shown `when` it says - of the card's options, or a picture's or a film's, `kind`)
  const theirs = plugin.roleOptions.render ?? [];
  const [chosen, setChosen] = useState<Partial<Record<Kind, OptionValues>>>({});
  const [chosenTheirs, setChosenTheirs] = useState<OptionValues | null>(null);
  const [chosenPresets, setChosenPresets] = useState<Record<string, OptionValues>>({});
  const picked = chosen[kind] ?? valuesOf(plain, saved[remembered(kind)]);
  const theirValues = chosenTheirs ?? valuesOf(plugin.roleOptions.render ?? [], saved[roleOptionsRole("render")]);
  // (several motions, one after another: the list of them, and what the renderer is handed of it)
  const stepping = stepMotions(offer.motions);
  const steppers = stepsOffered(stepping);
  const [listed, setListed] = useState<FilmList | null>(null);
  const list = listed ?? firstList(molecules, steppers, saved[LIST_KEPT] as OptionValues | undefined);
  const several = kind === "film" && picked.motion === SEVERAL;
  const loop = picked.mode === "loop";
  const steps = several ? stepsOf(list, stepping, steppers, loop) : [];
  const moved = [...new Set(steps.map((s) => s.motion.id))];
  // (a film no shorter than its motion can be read in - for a change, its changes' - a length chosen before raised to it)
  const { length, values: lengthened } = filmLength(kind, picked, declared, molecules, steps);
  const amiss = several ? stepsAmiss(steps, Number(lengthened.seconds), Number(lengthened.fps)) : undefined;
  // (what the motion is always made with, and the background a studio is itself - shown so and said why, whatever was chosen)
  const fixed = fixedChosen(kind, lengthened, declared, offer.studios, moved);
  const mine = withFixed(renderOptions(kind, motions, surfaces, looks, declared, length, offer.studios), lengthened, fixed);
  const yours = withFixed(theirs, theirValues, fixed);
  const values = mine.values;
  const own = mine.options;
  const ours = bySection(own);
  const setMine = (v: OptionValues) => setChosen((c) => ({ ...c, [kind]: asChosen(v, picked, values) }));
  // (the renderer's options are told the card's choices and what is rendered, `kind`; a part with none of them shown has no heading)
  const theirContext = renderContext(values, kind);
  const its = bySection(shownOptions(yours.options, yours.values, theirContext));
  // (the options of the plugins whose looks, studio or motion are chosen, each its own values: in the parts each says)
  const picks = { look: String(values.look), studio: typeof values.studio === "string" ? values.studio : undefined, motion: kind === "film" ? String(values.motion) : undefined, ...(several ? { motions: moved } : {}) };
  const presetValues = Object.fromEntries(offered.map((o) => [o.from.id, chosenPresets[o.from.id] ?? valuesOf(o.presets.options, saved[presetOptionsKey(o.from.id)])]));
  const theirsShown = presetOptionsShown(offered, offer, picks, presetValues, theirContext).map((t) => ({ ...t, parts: bySection(t.options) }));
  // (a choice made last that nothing added brings now: said, in a line each, and the first used for this render)
  const last = saved[remembered(kind)] ?? {};
  const unoffered = [
    notOfferedSaid("look", typeof last.look === "string" ? last.look : undefined, new Set(looksOffered(looks).map((l) => l.id)), plugin.id, added),
    notOfferedSaid("studio", typeof last.studio === "string" ? last.studio : undefined, new Set([PLAIN_STUDIO, ...offer.studios.map((x) => x.id)]), plugin.id, added),
    kind === "film" ? notOfferedSaid("motion", typeof last.motion === "string" ? last.motion : undefined, new Set([...motions, ...declared.map((m) => m.id)]), plugin.id, added) : null,
  ].filter((x): x is string => !!x);

  const renderRef = useRef<HTMLButtonElement>(null);
  // (the keys given to Render as it opens, once: not again each time the
  // canvas round it is drawn, which took them from the option being set)
  useEffect(() => {
    renderRef.current?.focus();
  }, []);
  // (going, it is answered no more as it fades - theme/leaving)
  const { leaving, held } = useLeaving();
  // (Escape cancels while its tab is in front: in another tab it is that tab's, the card waiting)
  const inFront = useInFront();
  useEffect(() => {
    if (!inFront || leaving) return;
    // (not an Escape one of its lists has had, closing it)
    const onKey = (e: KeyboardEvent) => {
      if (!escapeLeft(e)) return;
      e.preventDefault();
      onCancel();
    };
    host.addEventListener("keydown", onKey);
    return () => host.removeEventListener("keydown", onKey);
  }, [onCancel, inFront, leaving, host]);

  const go = () => {
    rememberOptions("render", { kind });
    rememberOptions(remembered(kind), values);
    rememberOptions(roleOptionsRole("render"), theirValues);
    for (const o of offered) if (chosenPresets[o.from.id]) rememberOptions(presetOptionsKey(o.from.id), chosenPresets[o.from.id]);
    if (several) rememberOptions(LIST_KEPT, { change: list.change, opens: list.opens, closes: list.closes });
    const presets = handOff(offered, offer, picks, presetValues);
    onRender({ ...askOf(kind, values), ...(several ? { steps } : {}), ...(presets.length ? { presets } : {}) }, yours.values);
  };

  return (
    <motion.div
      role="dialog"
      aria-labelledby="render-title"
      layout
      layoutScroll
      {...DROP}
      {...held}
      className="absolute top-3 left-1/2 -translate-x-1/2 z-50 w-[380px] max-w-[90%] max-h-[calc(100%-1.5rem)] overflow-y-auto rounded-lg border border-gh-line bg-white/95 shadow-lg p-3 text-sm text-gh-black"
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <h2 id="render-title" className="font-semibold mb-2">
        Render
      </h2>
      <div role="radiogroup" aria-label="What is rendered" className="flex flex-wrap gap-1.5 mb-3">
        {(["picture", "film"] as const).map((k) => (
          <button
            key={k}
            role="radio"
            aria-checked={k === kind}
            onClick={() => setKind(k)}
            className={`rounded-md border px-2.5 py-1 text-xs transition-colors duration-150 ease-meno ${
              k === kind ? "border-accel-base bg-accel-lightbase text-gh-black" : "border-gh-line text-gh-gray hover:bg-gh-base"
            }`}
          >
            {k === "picture" ? "Picture" : "Film"}
          </button>
        ))}
      </div>
      {unoffered.map((line) => (
        <p key={line} className="mb-2 text-xs text-gh-gray">
          {line}
        </p>
      ))}
      <motion.div key={kind} {...FADE}>
        {/* (one card, in its parts - what the molecules look like, how it is rendered, the scene, a film's motion - Meno's own
            choices and the renderer's in each, where the renderer says they belong; those it does not place, last, under its name) */}
        {[...OPTION_SECTIONS.filter((p) => kind === "film" || p !== "motion"), "own" as const].map((part, i) => {
          const brought = part === "own" ? [] : theirsShown.filter((t) => t.parts[part].length);
          if (!ours[part].length && !its[part].length && !brought.length) return null;
          return (
            <section key={part} className={`mb-3 ${i > 0 ? "border-t border-gh-line pt-3" : ""}`}>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-gh-gray">{part === "own" ? plugin.name : PART_NAMES[part]}</h3>
              {/* (Meno's own first, then the renderer's - a look's own choices just under it - and what Meno folds, last) */}
              <div className="space-y-3">
                {/* (the motion, and under it the list of several, before the film's length and rate) */}
                {part === "motion" && ours.motion.some((o) => o.id === "motion") && <OptionsForm options={ours.motion.filter((o) => o.id === "motion")} values={values} onChange={setMine} context={yours.values} />}
                {part === "motion" && stepping.length > 0 && (
                  <ChoicesEasing open={several} name="The film's motions" className="-mx-3">
                    <SeveralMotions list={list} names={names ?? Array.from({ length: molecules }, (_, i) => ({ text: `Molecule ${i + 1}` }))} offered={steppers} loop={loop} onChange={setListed} />
                  </ChoicesEasing>
                )}
                {ours[part].some((o) => !o.group && o.id !== "motion") && <OptionsForm options={ours[part].filter((o) => !o.group && o.id !== "motion")} values={values} onChange={setMine} context={yours.values} />}
                {its[part].length > 0 && <OptionsForm options={its[part]} values={yours.values} onChange={setChosenTheirs} context={theirContext} />}
                {brought.map((t) => (
                  <OptionsForm key={t.from.id} options={t.parts[part as Exclude<typeof part, "own">]} values={presetValues[t.from.id]} onChange={(v) => setChosenPresets((c) => ({ ...c, [t.from.id]: v }))} context={theirContext} />
                ))}
                {ours[part].some((o) => o.group) && <OptionsForm options={ours[part].filter((o) => o.group)} values={values} onChange={setMine} context={yours.values} />}
              </div>
            </section>
          );
        })}
        {/* (the options of a plugin whose presets are chosen that say no part: under its name, last) */}
        {theirsShown
          .filter((t) => t.parts.own.length)
          .map((t) => (
            <section key={t.from.id} className="mb-3 border-t border-gh-line pt-3">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-gh-gray">{t.from.name}</h3>
              <OptionsForm options={t.parts.own} values={presetValues[t.from.id]} onChange={(v) => setChosenPresets((c) => ({ ...c, [t.from.id]: v }))} context={theirContext} />
            </section>
          ))}
      </motion.div>
      {/* (kept in view at the card's foot, however many options there are above: on its own ground, parted from them by a line, so that none shows through it) */}
      <div className="sticky -bottom-3 -mx-3 -mb-3 flex items-center justify-end gap-2 border-t border-gh-line bg-white px-3 pb-3 pt-3">
        {amiss && <span className="mr-auto text-xs text-gh-gray">{amiss}</span>}
        <button onClick={onCancel} className="rounded-md border border-gh-line px-3 py-1.5 outline-none hover:bg-gh-base focus-visible:border-accel-base focus-visible:ring-2 focus-visible:ring-accel-lightbase">
          Cancel
        </button>
        <button
          ref={renderRef}
          onClick={go}
          disabled={!!amiss}
          className="rounded-md border border-accel-base bg-accel-lightbase px-3 py-1.5 outline-none transition-opacity duration-150 ease-meno disabled:opacity-40 hover:brightness-95 focus-visible:ring-2 focus-visible:ring-accel-base/40"
        >
          Render
        </button>
      </div>
    </motion.div>
  );
}
