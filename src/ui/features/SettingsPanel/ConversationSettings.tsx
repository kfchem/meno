import { useEffect, useRef, useState } from "react";
import RoleChoices from "./RoleChoices";
import { rolePlugin } from "../../../lib/roles/worker";
import { useReaders } from "../../../lib/calc/workers";
import { forgetKey, keepKey, keyHeld } from "../../../lib/roles/modelKey";
import type { PythonPlugin } from "../../../lib/calc/catalog";
import { writeClipboard } from "../../../lib/clipboard";
import { tabLabel } from "../../../lib/doc/savers";
import { commandToCopy, endPairIn, heldAlong, joinedLine, pairsNow, SCOPE_LINE, useOutside } from "../Workspace/conversation/outside";
import { Eased } from "../Workspace/conversation/OutsideRow";

const BUTTON = "h-7 shrink-0 rounded-md border border-gh-line bg-white px-3 text-xs text-gh-black hover:bg-gh-base disabled:opacity-50";

/**
 * Settings, Conversations (docs/CONVERSATIONS.md, *Connections*): who
 * talks with a model for a conversation - the plugin that fills the role -
 * its options, and the key for its service. The key is typed once and kept
 * by the system's keychain: never shown again, only whether one is kept.
 */
export default function ConversationSettings() {
  useReaders((s) => s.state);
  const p = rolePlugin("language-model");
  const outside = rolePlugin("outside-entrance");
  return (
    <>
      <RoleChoices where="conversations" />
      {p && <KeyRow plugin={p.id} name={p.name} />}
      {outside && <OutsideRows plugin={outside} />}
    </>
  );
}

/**
 * A session outside Meno (docs/CONVERSATIONS.md, *A session outside Meno, on the page*): the command its program is given once, in
 * its own settings - copied, never registered anywhere by Meno - and each session joined now in this window, where, and *End*.
 */
export function OutsideRows({ plugin }: { plugin: PythonPlugin }) {
  const tabs = useOutside((s) => s.tabs);
  const pairs = pairsNow(tabs);
  // (a session ended eases out of the list, and the list itself once none is left)
  const rows = heldAlong(useRef(new Map<string, (typeof pairs)[number]>()).current, pairs, (p) => `${p.tab}:${p.conversation}`);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // (the button says it was copied, for a moment)
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);
  const copy = async () => {
    setCopied(false);
    setBusy(true);
    setProblem(null);
    try {
      await writeClipboard([{ flavor: "text", text: await commandToCopy(plugin) }]);
      setCopied(true);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="mt-6">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-gh-gray">A session outside Meno</h3>
      <div className="mt-2 rounded-lg border border-gh-line bg-white px-3 py-2.5 text-sm flex flex-col gap-2">
        <p className="text-gh-gray">A session is joined to one conversation, by a code you give it there.</p>
        <div className="flex items-center gap-3">
          <span className="flex-1 text-gh-gray">Paste the command once into the program&apos;s settings, as the command for its tools.</span>
          <button type="button" className={`${BUTTON} min-w-[9.5rem]`} disabled={busy} onClick={() => void copy()}>
            {copied ? "Copied" : "Copy the command"}
          </button>
        </div>
        {problem && <p className="text-accel-accent">{problem}</p>}
        <Eased open={pairs.length > 0}>
          <div className="flex flex-col gap-1.5">
            <h4 className="text-xs text-gh-black">Sessions joined now</h4>
            {rows.map(({ key, item: { tab, conversation, s }, open }) => (
              <Eased key={key} open={open}>
                <div className="flex items-center gap-3 text-xs meno-fade-in">
                  <span className="flex-1 min-w-0 flex flex-col">
                    <span className="text-gh-black truncate">{tabLabel(tab) ?? "A workspace"}</span>
                    <span className="text-gh-black truncate" title={s.folder || undefined}>
                      {joinedLine(s)}
                    </span>
                    <span className={s.scope === "page" ? "text-accel-accent" : "text-gh-gray"}>{SCOPE_LINE[s.scope]}</span>
                  </span>
                  <button type="button" className={BUTTON} disabled={!open} onClick={() => endPairIn(tab, conversation)}>
                    End
                  </button>
                </div>
              </Eased>
            ))}
          </div>
        </Eased>
      </div>
    </section>
  );
}

/** The key for `plugin`'s service: whether one is kept, a field to give one, and Forget. */
function KeyRow({ plugin, name }: { plugin: string; name: string }) {
  const [held, setHeld] = useState<boolean | null>(null);
  const [nowhere, setNowhere] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    void keyHeld(plugin).then((r) => {
      if (!live) return;
      if ("why" in r) setNowhere(r.why);
      else setHeld(r.held);
    });
    return () => {
      live = false;
    };
  }, [plugin]);
  const act = async (doing: () => Promise<string | null>, after: boolean) => {
    setBusy(true);
    const why = await doing();
    setBusy(false);
    setProblem(why);
    if (!why) {
      setHeld(after);
      setTyped("");
    }
  };
  return (
    <section className="mt-6">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-gh-gray">Its key</h3>
      <div className="mt-2 rounded-lg border border-gh-line bg-white px-3 py-2.5 text-sm">
        {nowhere ? (
          <p className="text-accel-accent">{nowhere}</p>
        ) : (
          <>
            <p className="text-gh-gray">
              The key {name} uses with its service, kept in the system&apos;s keychain. It is never shown again, nor written to Meno&apos;s log.
            </p>
            <form
              className="mt-2 flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (typed.trim()) void act(() => keepKey(plugin, typed), true);
              }}
            >
              <span className="text-xs text-gh-black w-20 shrink-0">{held == null ? "" : held ? "Kept" : "None kept"}</span>
              <input
                type="password"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                aria-label={`The key for ${name}`}
                placeholder={held ? "A new key" : "The key"}
                autoComplete="off"
                spellCheck={false}
                className="h-7 min-w-0 flex-1 rounded-md border border-gh-line bg-white px-2 text-xs text-gh-black"
              />
              <button type="submit" className={BUTTON} disabled={busy || !typed.trim()}>
                Keep
              </button>
              {held && (
                <button type="button" className={BUTTON} disabled={busy} onClick={() => void act(() => forgetKey(plugin), false)}>
                  Forget
                </button>
              )}
            </form>
            {problem && <p className="mt-1 text-xs text-accel-accent">{problem}</p>}
          </>
        )}
      </div>
    </section>
  );
}
