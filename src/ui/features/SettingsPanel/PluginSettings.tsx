import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { FADE } from "../../theme/motion";
import ConfirmDiscard from "../../layouts/ConfirmDiscard";
import QuestionLayer from "../../layouts/QuestionLayer";
import { liveJobsOf, type Job } from "../../../lib/jobs";
import { ALL_PLUGINS, anyPluginById, kindsNotTaken, manifestOf, PLUGINS, pluginName, pluginsUsing, REFUSED, runs, stoppedOf, type Plugin as AnyPlugin } from "../../../lib/calc/catalog";
import { rangeSaid } from "../../../lib/plugins/depends";
import { presetsSaid } from "../../../lib/plugins/presets";
import { addedReaders, addedUsing, addPlugin, removePlugin, skipSetUp, useReaders, waitingSaid } from "../../../lib/calc/workers";
import { formatBytes } from "../../../lib/net/network";
import type { CatalogueEntry } from "../../../lib/plugins/catalogue";
import { offersOf, type Offer } from "../../../lib/plugins/offers";
import { getPlugin, listOnline, useOnline, type Online } from "../../../lib/plugins/online";
import { ROLES } from "../../../lib/plugins/roles";
import { forThisSystem, systemHere, SYSTEM_NAMES } from "../../../lib/plugins/here";
import { locate, lookAgainOnceDone, lookForAll, programKey, useInstalled } from "../../../lib/plugins/installed";
import { SYSTEMS, type InstalledDecl } from "../../../lib/plugins/manifest";
import { showSettingsSection } from "./section";
import { onPluginsChanged, usePluginsHere } from "../../../lib/plugins/known";
import { KINDS } from "../Workspace/workflow/kinds";
import { actOnFiles, filesCanGo, filesView, type FilesAsked } from "./pluginFiles";
import { kindById } from "../../../lib/io/kinds";
import { sizeOf, useCheckingFiles, useDownloads, useFetched } from "../../../lib/pyEnv";
import { updatable, updatedSaid, updateEach, updateOne as updateWith } from "./updateAll";

/** A list in words: "a", "a and b", "a, b and c". */
const listOf = (names: readonly string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);

/** The kinds of a workflow's step a plugin fills, by their names - those Meno defines. */
const stepNames = (p: { steps: readonly { kind: string }[] }) => KINDS.filter((k) => p.steps.some((d) => d.kind === k.kind)).map((k) => k.name);

/** A date, for people. */
const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "2-digit", day: "2-digit" });

/** A date and time, for people: its hour and minutes both of two digits. */
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });

/**
 * Plugins in Settings: every plugin here, added or not - what it
 * is, the kinds of file it reads, its version, licence and home - each added
 * or taken away here, and updated where the plugins online have a newer
 * version; then those online not here yet, each got and added here. Meno
 * itself is not among them: what it reads and writes is in Files.
 */
export default function PluginSettings() {
  // (drawn again each time the plugins in place are taken anew: one whose files were taken away leaves the list at once, offered online again)
  usePluginsHere((s) => s.taken);
  const states = useReaders((s) => s.state);
  const problems = useReaders((s) => s.problem);
  const online = useOnline();
  const here = new Map(ALL_PLUGINS.map((p) => [p.id, p.version]));
  const offers = online.catalogue ? offersOf(online.catalogue, here, systemHere()) : [];
  const elsewhere = offers.filter((o) => !here.has(o.entry.id));
  // (those with a newer version online, all updated one after another from the one button)
  const updates = updatable(offers, states);
  const [updating, setUpdating] = useState(false);
  const [updatedLine, setUpdatedLine] = useState<string | null>(null);
  const updateAll = () => {
    setUpdating(true);
    setUpdatedLine(null);
    // (each with the plugin it is of: one gone from the list since is passed over)
    const each = updates.flatMap((o) => {
      const was = ALL_PLUGINS.find((p) => p.id === o.entry.id);
      return was ? [{ entry: o.entry, was }] : [];
    });
    updateEach(each, (u) => updateOne(u.entry, states[u.entry.id], u.was))
      .then((out) => setUpdatedLine(updatedSaid(out)))
      .finally(() => setUpdating(false));
  };
  useEffect(() => {
    void listOnline();
    void addedReaders(ALL_PLUGINS);
    // (where the programs installed separately are, and their versions: looked for afresh as Plugins is shown - and as Meno is come back to, one installed or updated meanwhile)
    const look = () => void lookForAll(PLUGINS);
    look();
    window.addEventListener("focus", look);
    // (and again as a plugin's Add, update or Remove has finished: its row says what is there, at once)
    const stop = lookAgainOnceDone(useReaders, onPluginsChanged, () => PLUGINS);
    return () => {
      window.removeEventListener("focus", look);
      stop();
    };
  }, []);
  return (
    <div className="space-y-3">
      <OnlineList online={online} offered={offers.length} updates={updates.length} updating={updating} updated={updatedLine} onUpdateAll={updateAll} />
      {/* (those that run nothing, first) */}
      {[...ALL_PLUGINS.filter((p) => !runs(p)), ...ALL_PLUGINS.filter(runs)].map((p) => (
        <Plugin key={p.id} plugin={p} state={states[p.id]} problem={problems[p.id]} offer={offers.find((o) => o.entry.id === p.id)} locked={updating} />
      ))}
      {elsewhere.length > 0 && (
        <>
          <h3 className="pt-3 text-sm font-semibold text-gh-black">Online, not here yet</h3>
          {elsewhere.map((o) => (
            <OnlinePlugin key={o.entry.id} offer={o} />
          ))}
        </>
      )}
    </div>
  );
}

/** The list of plugins online: when it was fetched, or why it is not here, and the button that fetches it again - a line, not a card, as no plugin is. */
function OnlineList({ online, offered, updates, updating, updated, onUpdateAll }: { online: Online; offered: number; updates: number; updating: boolean; updated: string | null; onUpdateAll: () => void }) {
  const line =
    online.state === "listing"
      ? "Listing the plugins online…"
      : online.state === "failed"
        ? online.problem
        : online.state === "listed"
          ? online.kept
            ? `The list as it was${online.fetchedAt ? ` on ${when(online.fetchedAt)}` : ""}: a newer one could not be fetched (${online.kept}).`
            : `${offered === 1 ? "One plugin" : `${offered} plugins`} online${online.fetchedAt ? `, as listed on ${when(online.fetchedAt)}` : ""}${online.catalogue ? ` - the list of ${day(online.catalogue.issued)}` : ""}.`
          : "Plugins are got from a list online, which Meno checks is its own before reading it.";
  const said = updated ? `${line} ${updated}` : line;
  return (
    <div className="flex items-center gap-4">
      <p key={said} className={`flex-1 text-xs meno-fade-in ${online.state === "failed" ? "text-accel-accent" : "text-gh-gray"}`} aria-live="polite">
        {said}
      </p>
      {updates > 0 && (
        <button
          disabled={updating}
          onClick={onUpdateAll}
          className="h-7 shrink-0 rounded-md border border-gh-line bg-white px-3 text-xs text-gh-black hover:bg-gh-base disabled:opacity-50"
        >
          {updating ? "Updating…" : updates === 1 ? "Update all (1)" : `Update all (${updates})`}
        </button>
      )}
      <button
        disabled={online.state === "listing"}
        onClick={() => void listOnline(true)}
        className="h-7 shrink-0 rounded-md border border-gh-line bg-white px-3 text-xs text-gh-black hover:bg-gh-base disabled:opacity-50"
      >
        {online.state === "unlisted" ? "List them" : "Look again"}
      </button>
    </div>
  );
}

/** What a plugin's program asks, as the list online says: the terms agreed to in using it, and what to cite. */
function TermsAndCite({ entry }: { entry: CatalogueEntry }) {
  return (
    <>
      {entry.terms && <p className="text-xs text-gh-gray mt-1 max-w-2xl">Terms: {entry.terms}</p>}
      {entry.cite && <p className="text-xs text-gh-gray mt-1 max-w-2xl">Cite: {entry.cite}</p>}
    </>
  );
}

/** A plugin online, not here yet: what it is and does, as the list says, and the button that gets and adds it. */
function OnlinePlugin({ offer }: { offer: Offer }) {
  const e = offer.entry;
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const steps = KINDS.filter((k) => e.kinds.includes(k.kind)).map((k) => k.name);
  const get = () => {
    setBusy(true);
    setProblem(undefined);
    getPlugin(e)
      .then(() => {
        const p = anyPluginById(e.id);
        if (!p) throw new Error(`${e.name} was got, but Meno could not read it.`);
        return addPlugin(p);
      })
      .catch((err: unknown) => setProblem(err instanceof Error ? err.message : String(err)))
      .finally(() => setBusy(false));
  };
  // (one that cannot be added here, passed over: its name in grey, why on the right)
  const here = offer.offer !== "not-here";
  return (
    <div className="rounded-lg border border-gh-line bg-white px-4 py-3 flex items-start gap-4">
      <div className="flex-1 min-w-0">
        <div className={`text-sm ${here ? "text-gh-black" : "text-gh-gray"}`}>
          {e.name} <span className="text-gh-gray">{e.version}</span>
        </div>
        {e.description && <p className="text-xs text-gh-gray mt-0.5 max-w-2xl">{e.description}</p>}
        {e.roles.length > 0 && <p className="text-xs text-gh-gray mt-1 max-w-2xl">{e.roles.map((r) => ROLES[r].name).join("; ")}.</p>}
        {steps.length > 0 && <p className="text-xs text-gh-gray mt-1 max-w-2xl">In a workflow: {steps.join(", ")}.</p>}
        <p className="text-xs text-gh-gray mt-1 max-w-2xl">
          {e.licence}
          {e.homepage && ` · ${e.homepage.replace(/^https:\/\//, "")}`} · {formatBytes(e.source.bytes)} to download
        </p>
        <TermsAndCite entry={e} />
        {problem && <p className="text-xs text-accel-accent mt-1 meno-fade-in">{problem}</p>}
      </div>
      <div className="flex flex-col items-end gap-1.5">
        {offer.offer === "not-here" ? (
          <span className="max-w-[10rem] text-right text-xs text-gh-gray">{offer.why}</span>
        ) : (
          <>
            {/* (not added: the heading says so - only getting it is said) */}
            {busy && <span className="text-xs text-gh-gray meno-fade-in">Getting…</span>}
            <button
              disabled={busy}
              onClick={get}
              className="h-7 shrink-0 rounded-md border border-gh-line bg-white px-3 text-xs text-gh-black hover:bg-gh-base disabled:opacity-50"
            >
              Add
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/** A plugin's newer version got, then set up again only where it was added and its environment is no longer the one it needs. */
const updateOne = (entry: CatalogueEntry, state: string | undefined, was: AnyPlugin) =>
  updateWith(entry, state, was, { get: getPlugin, now: anyPluginById, setUp: addedReaders, add: addPlugin });

/** A plugin: what it is and does, whether it is added, the button that adds it or takes it away - and the one that updates it, where the list online has a newer version. */
function Plugin({ plugin: p, state, problem, offer, locked = false }: { plugin: AnyPlugin; state?: string; problem?: string; offer?: Offer; locked?: boolean }) {
  const [own, setBusy] = useState(false);
  // (and while all are being updated: its own buttons wait too)
  const busy = own || locked;
  // (whose set-up one waiting waits for: set-ups run one at a time, lib/calc/workers)
  const waiting = useReaders((s) => (state === "waiting" ? waitingSaid(s.state) : ""));
  // (its jobs that wait or run - and those of the plugins added that use it, taken away with it - as taking it away was asked:
  //  stopped only once the chemist says so)
  const [live, setLive] = useState<readonly Job[] | null>(null);
  // (the plugins added that use it, as taking it away was asked: taken away too, only once the chemist says so - never it alone)
  const [using, setUsing] = useState<readonly AnyPlugin[] | null>(null);
  // (its files, as taking them away was asked - here and not added: taken away only once the chemist says so - and why not, where they were not)
  const [filesAsked, setFilesAsked] = useState<FilesAsked>({ asking: false });
  // (why it is stopped, added: a plugin it uses not added, or not of a version it works with)
  const stopped = useReaders((s) => (s.state[p.id] === "added" ? stoppedOf(p, new Set(Object.keys(s.state).filter((id) => s.state[id] === "added"))) : null));
  // (a kind of file of another plugin's it uses, not taken now - that plugin of another version - each a line: as text, one value to compare)
  const notTaken = useReaders((s) => (s.state[p.id] === "added" ? kindsNotTaken(p, new Set(Object.keys(s.state).filter((id) => s.state[id] === "added"))).join("\n") : ""));
  const run = (job: (p: AnyPlugin) => Promise<void>) => {
    setBusy(true);
    job(p)
      .catch(() => {}) // (said by the plugin's problem)
      .finally(() => setBusy(false));
  };
  // (the newer version got, then set up again only where it was added and its environment is no longer the one it needs)
  const update = (entry: CatalogueEntry) => run((q) => updateOne(entry, state, q));
  const remove = (withUsing = false) => {
    const others = addedUsing(p.id);
    if (others.length && !withUsing) return setUsing(others);
    setBusy(true);
    Promise.all([...others, p].map((q) => liveJobsOf(q.id).catch((): Job[] => [])))
      .then((all) => all.flat())
      .then((jobs) => {
        if (jobs.length) {
          setBusy(false);
          setLive(jobs);
        } else run((q) => removePlugin(q, [], true));
      });
  };
  const files = filesView(
    filesAsked,
    (act) => {
      if (act.type === "remove") setBusy(true);
      void actOnFiles(act, p.id, setFilesAsked).finally(() => act.type === "remove" && setBusy(false));
    },
    p.name,
    busy,
  );

  // (its packages, then its files besides, as they come - all come, and put in place or unpacked: no share said - or how much has come, where no share is known)
  const share = useDownloads((s) => s[p.id]);
  const fetched = useFetched((s) => s[p.id]);
  // (its files read through for their fingerprints, where that takes more than a moment: a model's weights)
  const checking = useCheckingFiles((s) => !!s[p.id]);
  const status =
    checking && state !== "adding" && state !== "removing"
      ? "Checking its files…"
      : state === "added"
        ? stopped
          ? "Stopped"
          : "Added"
        : state === "waiting"
          ? waiting
          : state === "adding"
            ? share != null && share < 1
              ? `Adding… ${Math.floor(share * 100)}%`
              : fetched
                ? `Adding… ${sizeOf(fetched)}`
                : "Adding…"
            : state === "removing"
              ? "Removing…"
              : state === "absent"
                ? "Not added"
                : "";
  const refused = REFUSED.filter((r) => r.plugin === p.id);
  // (the kinds it reads by the names it gives them, or Meno's)
  const named = (id: string) => manifestOf(p.id)?.kinds.find((k) => k.id === id)?.name ?? kindById(id)?.name ?? id;
  return (
    <div className="rounded-lg border border-gh-line bg-white px-4 py-3 flex items-start gap-4">
      <div className="flex-1 min-w-0">
        <div className="text-sm text-gh-black">
          {p.name} <span className="text-gh-gray">{p.version}</span>
        </div>
        {p.uses.length > 0 && <p className="text-xs text-gh-gray mt-0.5 max-w-2xl">Uses {p.uses.map((u) => `${u.name} ${u.version}`).join(", ")}</p>}
        <p className="text-xs text-gh-gray mt-0.5 max-w-2xl">{p.description}</p>
        {runs(p) && (
          <>
            {p.reads.length > 0 && <p className="text-xs text-gh-gray mt-1 max-w-2xl">Reads {p.reads.map(named).join(", ")}.</p>}
            {p.writes.length > 0 && <p className="text-xs text-gh-gray mt-1 max-w-2xl">Writes {p.writes.map((w) => `${w.name} (${w.extensions.join(", ")})`).join(", ")}.</p>}
            {p.roles.length > 0 && <p className="text-xs text-gh-gray mt-1 max-w-2xl">{p.roles.map((r) => ROLES[r].name).join("; ")}.</p>}
            {/* (its options and its key are a conversation's: kept in Settings, Conversations) */}
            {p.roles.includes("language-model") && (
              <p className="text-xs text-gh-gray mt-1 max-w-2xl">
                Its options and its key are in{" "}
                <button type="button" className="underline hover:text-gh-black" onClick={() => showSettingsSection("conversations")}>
                  Conversations
                </button>
                .
              </p>
            )}
            {stepNames(p).length > 0 && <p className="text-xs text-gh-gray mt-1 max-w-2xl">In a workflow: {stepNames(p).join(", ")}.</p>}
            {p.installed.map((d) => (
              <Installed key={d.name} plugin={p.id} decl={d} />
            ))}
          </>
        )}
        {p.presets && <p className="text-xs text-gh-gray mt-1 max-w-2xl">{presetsSaid(p.presets, pluginName(p.presets.for))}</p>}
        {(p.depends ?? []).length > 0 && (
          <p className="text-xs text-gh-gray mt-1 max-w-2xl">
            Uses the plugin{p.depends!.length === 1 ? "" : "s"} {p.depends!.map((d) => `${pluginName(d.plugin)}, ${rangeSaid(d.range)}${(d.interfaces ?? []).map((i) => `, its ${i.id} interface ${rangeSaid(i.range)}`).join("")}${(d.kinds ?? []).map((k) => `, its kind ${manifestOf(d.plugin)?.kinds.find((x) => x.id === k)?.name ?? k}`).join("")}${d.optional ? ", for some steps, where it is added" : ""}`).join("; ")}.
          </p>
        )}
        {pluginsUsing(p.id).length > 0 && (
          <p className="text-xs text-gh-gray mt-1 max-w-2xl">
            Used by {pluginsUsing(p.id).map((q) => q.name).join(", ")}.
          </p>
        )}
        <p className="text-xs text-gh-gray mt-1 max-w-2xl">
          {p.licence} · {p.homepage.replace(/^https?:\/\//, "")}
          {!runs(p) && " · Nothing to set up: its files only."}
        </p>
        {offer && <TermsAndCite entry={offer.entry} />}
        {refused.length > 0 && (
          <p className="text-xs text-gh-gray mt-1 max-w-2xl">
            Not taken: {refused.map((r) => `“${r.mark}”`).join(", ")} - what a file of Meno's own holds too, so it cannot tell {p.name}'s kinds.
          </p>
        )}
        {stopped && <p className="text-xs text-accel-accent mt-1 meno-fade-in">Stopped: {stopped.charAt(0).toLowerCase() + stopped.slice(1)}.</p>}
        {notTaken
          .split("\n")
          .filter(Boolean)
          .map((line) => (
            <p key={line} className="text-xs text-gh-gray mt-1 meno-fade-in">
              {line}.
            </p>
          ))}
        {(problem ?? filesAsked.problem) && <p className="text-xs text-accel-accent mt-1 meno-fade-in">{problem ?? filesAsked.problem}</p>}
      </div>
      <div className="flex flex-col items-end gap-1.5">
        <span key={status} className="text-xs text-gh-gray meno-fade-in">
          {status}
        </span>
        {state === "waiting" && runs(p) && (
          // (taken out of the line, where the set-up before it holds it)
          <button
            onClick={() => skipSetUp(p)}
            className="h-7 shrink-0 rounded-md border border-gh-line bg-white px-3 text-xs text-gh-black hover:bg-gh-base"
          >
            Skip
          </button>
        )}
        {state === "absent" && !forThisSystem(p) ? (
          <span className="max-w-[10rem] text-right text-xs text-gh-gray">For {p.systems.map((s) => SYSTEM_NAMES[s]).join(" and ")} only</span>
        ) : (state === "added" || state === "absent") && (
          <div className="flex gap-1.5">
            {offer?.offer === "update" && (
              <button
                disabled={busy}
                onClick={() => update(offer.entry)}
                className="h-7 shrink-0 rounded-md border border-gh-line bg-white px-3 text-xs text-gh-black hover:bg-gh-base disabled:opacity-50"
              >
                Update to {offer.entry.version}
              </button>
            )}
            <button
              disabled={busy}
              onClick={() => (state === "added" ? remove() : run(addPlugin))}
              className="h-7 shrink-0 rounded-md border border-gh-line bg-white px-3 text-xs text-gh-black hover:bg-gh-base disabled:opacity-50"
            >
              {state === "added" ? "Remove" : "Add"}
            </button>
          </div>
        )}
        {filesCanGo(state, addedUsing(p.id)) && files.button}
      </div>
      <QuestionLayer>
      <AnimatePresence>
        {using && (
          // (over the whole window, as a question about the app is: in its own layer - layouts/QuestionLayer)
          <motion.div key="using" {...FADE} className="absolute inset-0">
            <ConfirmDiscard
              title={`Remove ${p.name}?`}
              message={`${listOf(using.map((q) => q.name))} ${using.length === 1 ? "uses" : "use"} it. Removing ${p.name} removes ${using.length === 1 ? "it" : "them"} too.`}
              discardLabel={using.length === 1 ? "Remove both" : `Remove all ${using.length + 1}`}
              onCancel={() => setUsing(null)}
              onDiscard={() => {
                setUsing(null);
                remove(true);
              }}
            />
          </motion.div>
        )}
        {files.question && (
          // (over the whole window, as a question about the app is: in its own layer - layouts/QuestionLayer)
          <motion.div key="files" {...FADE} className="absolute inset-0">
            {files.question}
          </motion.div>
        )}
        {live && (
          // (over the whole window, as a question about the app is: in its own layer - layouts/QuestionLayer)
          <motion.div key="remove" {...FADE} className="absolute inset-0">
            <ConfirmDiscard
              title={`Remove ${p.name}?`}
              message={`${live.length === 1 ? "One of its jobs is" : `${live.length} of its jobs are`} running or waiting. Removing it stops ${live.length === 1 ? "that job" : "them"}, and what ${live.length === 1 ? "it" : "they"} would have made is lost.`}
              discardLabel="Stop and remove"
              onCancel={() => setLive(null)}
              onDiscard={() => {
                const ids = live.map((j) => j.id);
                setLive(null);
                run((q) => removePlugin(q, ids, true));
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>
      </QuestionLayer>
    </div>
  );
}

/** The systems Meno runs a program installed separately on, by name: "macOS and Linux". */
const runsOn = (decl: InstalledDecl) =>
  SYSTEMS.filter((s) => decl.files[s])
    .map((s) => SYSTEM_NAMES[s])
    .join(" and ");

/**
 * A program installed separately that a plugin's steps run - ORCA,
 * Gaussian - never downloaded by Meno: where it is, found where the system
 * finds programs or located here, and its version where it says; or that it
 * is found nowhere, or only too old, and why.
 */
function Installed({ plugin, decl }: { plugin: string; decl: InstalledDecl }) {
  const where = useInstalled((s) => s.where[programKey(plugin, decl.name)]);
  const chosen = useInstalled((s) => s.chosen[programKey(plugin, decl.name)]);
  // (only too old: the copy found, said, and why it will not do)
  const old = where === null && chosen?.why ? chosen : undefined;
  const shown = where ?? old?.path;
  const [problem, setProblem] = useState<string>();
  const here = systemHere();
  const made = here == null || !!decl.files[here];
  const pick = () => {
    setProblem(undefined);
    locate(plugin, decl).catch((e: unknown) => setProblem(e instanceof Error ? e.message : String(e)));
  };
  return (
    <div className="mt-2 text-xs">
      <div className="flex items-center gap-2 min-w-0">
        <span className="shrink-0 text-gh-gray">{decl.label}, installed separately:</span>
        <span key={shown ?? String(where)} className={`meno-fade-in min-w-0 truncate ${where ? "font-mono text-gh-black" : old ? "font-mono text-gh-gray" : "text-gh-gray"}`} title={shown}>
          {!made ? `run on ${runsOn(decl)} only` : where === undefined ? "Looking…" : (shown ?? "Not found")}
        </span>
        {made && shown && chosen?.version && <span className="meno-fade-in shrink-0 tabular-nums text-gh-gray">{chosen.version}</span>}
        {made && (
          <button onClick={pick} className="h-6 shrink-0 rounded-md border border-gh-line bg-white px-2 text-xs text-gh-black hover:bg-gh-base">
            Locate…
          </button>
        )}
      </div>
      {(problem ?? old?.why) && <p className="mt-1 text-accel-accent meno-fade-in">{problem ?? `${old!.why}.`}</p>}
    </div>
  );
}
