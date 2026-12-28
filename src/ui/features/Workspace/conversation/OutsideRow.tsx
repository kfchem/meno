import { useEffect, useRef, useState, type ReactNode } from "react";
import clsx from "clsx";
import Switch from "../../../controls/Switch";
import { useOpening } from "../../../theme/opening";
import { writeClipboard } from "../../../../lib/clipboard";
import { useEditor, useEditorStore } from "../store";
import { cancelSession, cautionOf, copiedLine, endSession, GIVES, joinedLine, joinSession, LAST_SAID, outsidePlugin, SCOPE_LINE, useOutsideOf } from "./outside";
import type { Conversation } from "./types";

const BUTTON = "h-7 px-2.5 rounded-md border border-gh-line text-xs text-gh-black hover:bg-gh-base disabled:opacity-50";

/** *Copy* of a waiting code's line: it says *Copied* for a moment once the line is on the clipboard, as Settings' button does. */
function CopyLine({ line }: { line: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);
  const copy = () => {
    setCopied(false);
    void writeClipboard([{ flavor: "text", text: line }]).then(
      () => setCopied(true),
      () => {},
    );
  };
  return (
    <button type="button" className={`${BUTTON} min-w-[4.5rem]`} onClick={copy}>
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

/** What is below a row, growing in and then fading in as it opens - fading out and then shrinking as it shuts - what it held kept till it has shut. */
/** What opens and shuts eased in place, keeping what it showed while it shuts. */
export function Eased({ open, children }: { open: boolean; children: ReactNode }) {
  const { grown, shown } = useOpening(open);
  const held = useRef<ReactNode>(null);
  if (open) held.current = children;
  return (
    <div className="grid" style={{ gridTemplateRows: `${grown}fr`, opacity: shown }}>
      <div className="min-h-0 overflow-hidden">{open ? children : grown > 0 ? held.current : null}</div>
    </div>
  );
}

/**
 * *Sees the whole page*, and - where a session waits for its code or is joined - the caution that comes before it turns: what the
 * session would reach, and from when; *Change it* turns it, *Leave it* leaves it as it was. The pair, or the code, goes on either way.
 */
export function WholePageSwitch({ c }: { c: Conversation }) {
  const update = useEditor((s) => s.updateConversation);
  const s = useOutsideOf(useEditorStore(), c.id);
  const [asked, setAsked] = useState<boolean | null>(null);
  // (the caution, as asked; gone of itself where the session ended or the code was taken away meanwhile)
  const caution = asked == null ? null : cautionOf(s, asked);
  const said = useRef<string | null>(null);
  if (caution) said.current = caution;
  return (
    <div className="flex flex-col">
      <label className="flex items-center gap-3">
        <span className={clsx("flex-1", c.wholePage ? "text-accel-accent" : "text-gh-black")}>Sees the whole page</span>
        <Switch
          on={!!c.wholePage}
          tone="attention"
          label="Sees the whole page"
          onChange={(on) => {
            if (cautionOf(s, on)) setAsked(on);
            else update(c.id, { wholePage: on });
          }}
        />
      </label>
      <Eased open={!!caution}>
        <div role="alert" className="mt-2 flex flex-col gap-1.5 rounded-md border border-gh-line px-2.5 py-2">
          <span className="text-accel-accent">{caution ?? said.current}</span>
          <span className="flex gap-2">
            <button
              type="button"
              className={BUTTON}
              onClick={() => {
                if (asked != null) update(c.id, { wholePage: asked });
                setAsked(null);
              }}
            >
              Change it
            </button>
            <button type="button" className={BUTTON} onClick={() => setAsked(null)}>
              Leave it
            </button>
          </span>
        </div>
      </Eased>
    </div>
  );
}

/**
 * The row under *Sees the whole page* (docs/CONVERSATIONS.md, *A session outside Meno, on the page*): offered only where a plugin
 * fills the role. *Join a session*, off while a model's turn runs; a code waiting, what it gives, *Copy* and *Cancel*; a session
 * joined, which and since when, what it reaches and *End*; or why no code could be had.
 */
export default function OutsideRow({ c }: { c: Conversation }) {
  const store = useEditorStore();
  const running = useEditor((st) => !!st.talking[c.id]?.running);
  const s = useOutsideOf(store, c.id);
  if (!outsidePlugin() && s.kind !== "joined" && s.kind !== "waiting") return null;
  const open = s.kind === "waiting" || s.kind === "joined";
  return (
    <div className="flex flex-col">
      <div className="flex items-center gap-3">
        <span className="flex-1 text-gh-black">A session outside Meno</span>
        {(s.kind === "none" || s.kind === "failed") && (
          <button type="button" className={BUTTON} disabled={running} onClick={() => void joinSession(store, c.id)}>
            Join a session
          </button>
        )}
      </div>
      {s.kind === "none" && s.last && <div className="mt-1 text-gh-gray meno-fade-in">{LAST_SAID[s.last]}</div>}
      {s.kind === "failed" && <div className="mt-1 text-accel-accent meno-fade-in">Not waiting: {s.why}</div>}
      <Eased open={open}>
        {s.kind === "waiting" && (
          <div className="mt-2 flex flex-col gap-1.5 meno-fade-in">
            <span className="text-2xl tracking-wider tabular-nums text-gh-black select-all">{s.code}</span>
            <span className="text-gh-black">Give this to the session you want here. It works once, for 5 minutes.</span>
            <span className={s.scope === "page" ? "text-accel-accent" : "text-gh-black"}>{GIVES[s.scope]}</span>
            <span className="flex gap-2">
              <CopyLine line={copiedLine(s.scope, s.code)} />
              <button type="button" className={BUTTON} onClick={() => cancelSession(store, c.id)}>
                Cancel
              </button>
            </span>
            <span className="text-gh-gray">What a session reads here it may send on: Meno cannot see where.</span>
          </div>
        )}
        {s.kind === "joined" && (
          <div className="mt-2 flex flex-col gap-1 meno-fade-in">
            <span className="flex items-center gap-2">
              <span className="flex-1 min-w-0 truncate text-gh-black" title={s.folder || undefined}>
                {joinedLine(s)}
              </span>
              <button type="button" className={BUTTON} onClick={() => endSession(store, c.id)}>
                End
              </button>
            </span>
            <span className={s.scope === "page" ? "text-accel-accent" : "text-gh-gray"}>{SCOPE_LINE[s.scope]}</span>
          </div>
        )}
      </Eased>
    </div>
  );
}
