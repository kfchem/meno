import { memo, useEffect, useRef } from "react";
import clsx from "clsx";
import { ExclamationTriangleIcon } from "@heroicons/react/24/outline";
import Switch from "../../../controls/Switch";
import { useEditor, useEditorStore } from "../store";
import { discardedSaid, runsAgainSaid } from "./changesSaid";
import { runsAgainOf, waitingSaid } from "./waiting";
import { CHANGED_SAID, runningSaid, spansOf } from "../pageGl/conversationCard";
import { connectionFor } from "./connections";
import { LIMITS, NO_CONNECTION } from "./turn";
import { writeClipboard } from "../../../../lib/clipboard";
import Fold from "./Fold";
import OutsideRow, { Eased, WholePageSwitch } from "./OutsideRow";
import { outsidePlugin, sentHead, TO_BEGIN, useOutsideOf } from "./outside";
import { ASK_SAID } from "../pageGl/askField";
import { replyStretches } from "./replyStretches";
import { callJson, callLine, exchangeRows, foundRows, heardParagraphs, pictureSentLine, type ExchangeRow } from "./said";
import type { Conversation } from "./types";
import { useUnsent } from "./unsent";

/** A paragraph of a reply, its words in code in their face, as the card writes them (pageGl/conversationCard `spansOf`). */
const Prose = memo(function Prose({ text }: { text: string }) {
  return (
    <span>
      {spansOf(text).map((s, k) =>
        s.code ? (
          <span key={k} className="font-mono text-xs">
            {s.text}
          </span>
        ) : (
          s.text
        ),
      )}
    </span>
  );
});

/**
 * A model's words as they came: its prose by paragraph, and the lines whose columns matter (conversation/replyStretches) each on one
 * line, however long, in the face whose letters are all as wide, turned sideways where they do not fit. Each part is kept as it was
 * drawn: as more comes, only the last is drawn anew - a long reply never redrawn whole.
 */
export function Reply({ text, coming }: { text: string; coming?: boolean }) {
  return (
    <div className="max-w-[92%] text-sm text-gh-black whitespace-pre-wrap break-words" aria-busy={coming}>
      {replyStretches(text, coming).map((s, k) =>
        s.columns ? (
          <div key={k} className="overflow-x-auto whitespace-pre font-mono text-xs leading-5">
            {s.text}
          </div>
        ) : (
          heardParagraphs(s.text).map((p, n) => <Prose key={`${k}:${n}`} text={p} />)
        ),
      )}
    </div>
  );
}

/** One row of the exchange: words as words, never drawn as a page; a call with what came of it on its line, what it found folded below in Meno's words - the call as it went, copied as JSON on asking. `page`, of a conversation of the whole page. */
function Row({ r, page }: { r: ExchangeRow; page?: boolean }) {
  if (r.kind === "call") {
    const line = (
      <span className={clsx(r.answer && !r.answer.ok && "text-accel-accent")}>{callLine(r.call, r.answer, page)}</span>
    );
    const rows = foundRows(r.answer, page);
    return (
      <Fold className="text-xs text-gh-gray" head={line}>
        <div className="mt-1 ml-3.5 flex flex-col gap-0.5">
          {rows.map((row, k) => (
            <span key={k} className="text-gh-black break-words">
              {row}
            </span>
          ))}
          {/* (what a look saw: the picture it was given, as it was given it) */}
          {r.answer?.picture && (
            <img
              src={`data:${r.answer.picture.type};base64,${r.answer.picture.data}`}
              alt="The picture it was given"
              width={r.answer.picture.width}
              height={r.answer.picture.height}
              className="mt-1 max-w-full h-auto rounded border border-gh-line bg-white"
            />
          )}
          <button type="button" onClick={() => void writeClipboard([{ flavor: "text", text: callJson(r.call, r.answer) }]).catch(() => {})} className="self-start mt-0.5 text-gh-gray hover:text-gh-black transition-colors duration-150 ease-meno">
            Copy as JSON
          </button>
        </div>
      </Fold>
    );
  }
  const s = r.said;
  if (s.by === "person")
    return <div className="self-end max-w-[85%] rounded-lg bg-gh-base px-3 py-2 text-sm text-gh-black whitespace-pre-wrap break-words">{s.text}</div>;
  if (s.by === "model") return <Reply text={s.text} />;
  return <div className="text-xs text-gh-gray">{"text" in s ? s.text : ""}</div>;
}

/**
 * A conversation read in the column (docs/CONVERSATIONS.md): what it talks
 * through - or that it sends nothing - its rights and whether it sees the
 * whole page; what was said, in turn; the changes a turn made, to keep or
 * discard, and the steps they make run again; a field to write in, and
 * Send or Stop; what was sent where; and Clear.
 */
export default function ConversationBody({ conversation: c }: { conversation: Conversation }) {
  const talking = useEditor((s) => s.talking[c.id]);
  const steps = useEditor((s) => s.steps);
  const update = useEditor((s) => s.updateConversation);
  const send = useEditor((s) => s.sendToConversation);
  const stop = useEditor((s) => s.stopConversation);
  const keep = useEditor((s) => s.keepConversationChanges);
  const discard = useEditor((s) => s.discardConversationChanges);
  const clear = useEditor((s) => s.clearConversation);
  // (kept as the column is closed, or reads something else)
  const [words, setWords] = useUnsent(useEditorStore(), c.id, "column");
  const connection = connectionFor(c);
  const running = !!talking?.running;
  // (a session outside Meno joined here: no field, the session's calls being what is answered here - its tab on the page says it is joined)
  const outside = useOutsideOf(useEditorStore(), c.id).kind;
  const joined = outside === "joined";
  // (no model plugin said only where a model is in play: never while a code waits or a session is joined, nothing going to a model then)
  const noModelSaid = !connection && outside !== "joined" && outside !== "waiting";
  // (where a session outside Meno can be joined, nothing is missing: the two ways to begin are said instead)
  const mayJoin = !!outsidePlugin();
  const end = useRef<HTMLDivElement>(null);
  // (the last thing said kept in view as more is said - and as the bar for its changes comes or goes, which takes room from the exchange: eased there)
  const changed = !!talking?.changed;
  // (in a block: a scroll may give back a promise, never a clean-up to run)
  // (and the words of a reply as they come, kept in view as they grow)
  const heard = running ? talking?.heard : undefined;
  useEffect(() => {
    void end.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [c.said.length, changed, running, heard?.length]);
  const go = () => {
    if (!words.trim() || running || joined) return;
    void send(c.id, words);
    setWords("");
  };
  const runsAgain = runsAgainSaid(runsAgainOf(talking), steps);
  const discardSaid = discardedSaid(talking?.refused);
  return (
    <div className="absolute inset-0 flex flex-col bg-white">
      <div className="px-4 py-3 border-b border-gh-line flex flex-col gap-2 text-xs">
        {connection ? (
          <div className="text-gh-gray flex items-start gap-1.5">
            <span>{`Talks through ${connection.id}, ${connection.to === "this computer" ? "on this computer" : `sending to ${connection.to}`}.`}</span>
          </div>
        ) : (
          // (its own room below it, taken back from the column's gap: none left where it is shut)
          <div className="-mb-2">
            <Eased open={noModelSaid}>
              {mayJoin ? (
                <div className="text-gh-gray pb-2">{TO_BEGIN}</div>
              ) : (
                <div className="text-accel-accent flex items-start gap-1.5 pb-2">
                  <ExclamationTriangleIcon className="h-4 w-4 shrink-0" aria-hidden />
                  <span>{NO_CONNECTION}</span>
                </div>
              )}
            </Eased>
          </div>
        )}
        <label className="flex items-center gap-3">
          <span className="flex-1 text-gh-black">{c.wholePage ? "May read what lies on the page" : "May read what lies inside its frame"}</span>
          <Switch on={c.rights.read} label="May read" onChange={(on) => update(c.id, { rights: { read: on } })} />
        </label>
        <label className="flex items-center gap-3">
          <span className="flex-1 text-gh-black">May propose changes there</span>
          <Switch on={c.rights.propose} label="May propose changes" onChange={(on) => update(c.id, { rights: { propose: on } })} />
        </label>
        <WholePageSwitch c={c} />
        <OutsideRow c={c} />
        <div className="text-gh-gray">
          At most {LIMITS.replies} replies and {LIMITS.calls} tool calls for each message. It never runs a step: a step it adds runs when you run it.
        </div>
      </div>
      <div className="flex-1 min-h-0 overflow-auto px-4 py-3 flex flex-col gap-3" aria-live="polite">
        {c.said.length === 0 && <div className="text-xs text-gh-gray">{c.wholePage ? "Nothing said yet. What it sees is all that lies on the page." : "Nothing said yet. What it sees is what lies inside its frame on the page."}</div>}
        {exchangeRows(c.said).map((r, k) => (
          <Row key={k} r={r} page={c.wholePage} />
        ))}
        {heard && <Reply text={heard} coming />}
        {running && (
          <div key={talking?.working ?? ""} className="text-xs text-gh-gray meno-fade-in">
            {runningSaid(talking?.working)}
          </div>
        )}
        <div ref={end} />
      </div>
      {talking?.changed && (
        <div className="px-4 py-2 border-t border-gh-line flex flex-col gap-1.5 text-xs meno-fade-in">
          <div className="flex items-center gap-2">
            <span className="flex-1 text-gh-black">{waitingSaid(talking) ?? CHANGED_SAID}</span>
            <button onClick={() => keep(c.id)} className="h-7 px-2.5 rounded-md border border-gh-line text-xs hover:bg-gh-base">
              Keep
            </button>
            <button
              onClick={() => discard(c.id)}
              className="h-7 px-2.5 rounded-md border border-gh-line text-xs hover:bg-gh-base"
            >
              Discard
            </button>
          </div>
          {runsAgain && <div className="text-accel-accent">{runsAgain}</div>}
          {discardSaid && <div className="text-accel-accent">{discardSaid}</div>}
        </div>
      )}
      {/* (eased away while a session is joined, nothing typed here being asked then; back as it ends) */}
      <Eased open={!joined}>
        <div className="px-3 py-2 border-t border-gh-line flex items-end gap-2">
          <textarea
            aria-label="Message"
            data-native-undo=""
            value={words}
            onChange={(e) => setWords(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                go();
              }
            }}
            rows={2}
            placeholder={connection ? (c.wholePage ? "Ask about what lies on the page" : "Ask about what lies inside the frame") : mayJoin ? ASK_SAID.begin : ASK_SAID.noModel}
            className="flex-1 min-w-0 resize-none rounded-md border border-gh-line bg-white px-2 py-1 text-sm text-gh-black outline-none focus:border-accel-base"
          />
          {running ? (
            <button onClick={() => stop(c.id)} className="h-8 px-3 rounded-md border border-gh-line text-xs hover:bg-gh-base">
              Stop
            </button>
          ) : (
            <button onClick={go} disabled={!connection || !words.trim()} className="h-8 px-3 rounded-md bg-accel-base text-xs text-white hover:opacity-90 disabled:opacity-50">
              Send
            </button>
          )}
        </div>
      </Eased>
      <Fold className="px-4 py-2 border-t border-gh-line text-xs text-gh-gray" head={sentHead(c.sent)}>
        <div className="mt-1 flex flex-col gap-1">
          <span>What is sent cannot be recalled. A thing {c.wholePage ? "taken off the page" : "moved out of the frame"} is not sent again, but what went is gone.</span>
          {c.sent.map((s, k) => (
            <span key={k} className="tabular-nums flex flex-col">
              <span>
                {new Date(s.at).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })} · {s.chars} characters to {s.to}
                {s.things.length ? ` · ${s.things.map((t) => t.id).join(", ")}` : ""}
              </span>
              {/* (and each picture it carried, a line of its own) */}
              {(s.pictures ?? []).map((p, j) => (
                <span key={j} className="pl-3">
                  {pictureSentLine(p)}
                </span>
              ))}
            </span>
          ))}
          <button onClick={() => clear(c.id)} disabled={running} className="self-start mt-1 h-7 px-2.5 rounded-md border border-gh-line text-xs text-gh-black hover:bg-gh-base disabled:opacity-50">
            Clear what was said and sent
          </button>
        </div>
      </Fold>
    </div>
  );
}
