/**
 * The row under *Sees the whole page*, the column's field and log, and Settings' list, as a session outside Meno waits or is joined
 * (conversation/OutsideRow; docs/CONVERSATIONS.md, *A session outside Meno, on the page*). Vitest runs in Node, with no page to
 * mount on: each as the server's renderer writes it.
 */
import { afterEach, describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { createWorkspaceDocument } from "../document";
import { documentOf, EditorProvider, useEditorStore } from "../store";
import OutsideRow, { WholePageSwitch } from "./OutsideRow";
import ConversationBody from "./ConversationBody";
import { OutsideRows } from "../../SettingsPanel/ConversationSettings";
import { scriptedBackend } from "./scriptedBackend";
import { NO_CONNECTION } from "./turn";
import { TO_BEGIN } from "./outside";
import { statusOf } from "./tabs";
import { GIVES, LAST_SAID, registerOutside, setOutsideBackend, useOutside, type Outside } from "./outside";
import { setTabsListed } from "../../../../lib/doc/savers";
import type { Conversation } from "./types";

const TAB = "row-tab";
const at = new Date(2030, 0, 1, 21, 3).getTime();
const c = (more: Partial<Conversation> = {}): Conversation => ({ id: 1, x0: 0, y0: 0, x1: 100, y1: 50, rights: { read: true, propose: false }, said: [], sent: [], ...more });
const joined = (more: Partial<Extract<Outside, { kind: "joined" }>> = {}): Outside => ({ kind: "joined", pair: 1, scope: "frame", client: "Example Client", folder: "/a/b/meno", code: "K7Q2-M9XD", at, ...more });

/** Registers the provider's store in its tab as it renders, as the canvas does. */
function Registered() {
  const store = useEditorStore();
  registerOutside(TAB, store, documentOf(store)!);
  return null;
}

async function html(s: Outside | null, node: (conversation: Conversation) => React.ReactNode, o: { plugin?: string | null; conversation?: Conversation } = {}) {
  await setOutsideBackend(scriptedBackend({ plugin: o.plugin }).backend);
  if (s) useOutside.setState({ tabs: { [TAB]: { 1: s } } });
  const conversation = o.conversation ?? c();
  return renderToString(
    <EditorProvider tabId={TAB} document={createWorkspaceDocument()}>
      <Registered />
      {node(conversation)}
    </EditorProvider>,
  );
}

afterEach(async () => {
  await setOutsideBackend(null);
});

describe("the row", () => {
  it("is not there where no plugin fills the role", async () => {
    expect(await html(null, (x) => <OutsideRow c={x} />, { plugin: null })).toBe("");
  });

  it("offers Join a session; where it came back by itself, says why, quiet", async () => {
    const none = await html(null, (x) => <OutsideRow c={x} />);
    expect(none).toContain("A session outside Meno");
    expect(none).toMatch(/<button[^>]*>Join a session<\/button>/);
    for (const last of ["left", "closed", "timed out"] as const) expect(await html({ kind: "none", last }, (x) => <OutsideRow c={x} />)).toContain(LAST_SAID[last].replace("'", "&#x27;"));
    expect(LAST_SAID).toEqual({ left: "The session left.", closed: "The session's program closed.", "timed out": "The code was not used in 5 minutes." });
  });

  it("shows a waiting code large, what it gives - the whole page in the attention colour - Copy, Cancel and the quiet line", async () => {
    const frame = await html({ kind: "waiting", code: "K7Q2-M9XD", until: 0, scope: "frame" }, (x) => <OutsideRow c={x} />);
    expect(frame).toMatch(/text-2xl[^>]*>K7Q2-M9XD</);
    expect(frame).toContain("Give this to the session you want here. It works once, for 5 minutes.");
    expect(frame).toContain(GIVES.frame.replace("'", "&#x27;"));
    expect(frame).toMatch(/>Copy<\/button>/);
    expect(frame).toMatch(/>Cancel<\/button>/);
    expect(frame).toContain("What a session reads here it may send on: Meno cannot see where.");
    const page = await html({ kind: "waiting", code: "K7Q2-M9XD", until: 0, scope: "page" }, (x) => <OutsideRow c={x} />);
    expect(page).toMatch(new RegExp(`text-accel-accent[^>]*>${GIVES.page}<`));
  });

  it("shows a session joined by its line, End, and what it reaches; a program's label as text, never markup", async () => {
    const frame = await html(joined(), (x) => <OutsideRow c={x} />);
    expect(frame).toContain("Example Client · meno · since 21:03 · K7Q2-M9XD");
    expect(frame).toMatch(/>End<\/button>/);
    expect(frame).toContain("Works inside this frame.");
    expect(frame).toMatch(/title="\/a\/b\/meno"/);
    expect(await html(joined({ scope: "page" }), (x) => <OutsideRow c={x} />)).toMatch(/text-accel-accent[^>]*>Works over the whole page.</);
    const marked = await html(joined({ client: "<b>x</b>" }), (x) => <OutsideRow c={x} />);
    expect(marked).toContain("&lt;b&gt;x&lt;/b&gt;");
    expect(marked).not.toContain("<b>x</b>");
    expect(await html(joined({ client: "" }), (x) => <OutsideRow c={x} />)).toContain("A session · meno · since 21:03 · K7Q2-M9XD");
  });

  it("says why no code could be had, in the attention colour, and offers the press again", async () => {
    const h = await html({ kind: "failed", why: "No room" }, (x) => <OutsideRow c={x} />);
    expect(h).toMatch(/text-accel-accent[^>]*>Not waiting: <!-- -->No room</);
    expect(h).toMatch(/>Join a session<\/button>/);
  });

  it("the whole-page switch stays a switch while waiting and joined, its caution shut till it is turned", async () => {
    for (const s of [joined(), { kind: "waiting", code: "K", until: 0, scope: "frame" } as Outside]) {
      const h = await html(s, (x) => <WholePageSwitch c={x} />);
      expect(h).toMatch(/role="switch"[^>]*aria-checked="false"/);
      expect(h).not.toContain("role=\"alert\"");
    }
  });
});

describe("the column while joined", () => {
  it("has no message field - its tab on the page says it is joined - and the log counts the session's calls", async () => {
    const sent = [
      { at: 1, to: "a session outside Meno, on this computer", things: [], chars: 3 },
      { at: 2, to: "a session outside Meno, on this computer", things: [], chars: 3 },
    ];
    const h = await html(joined(), (x) => <ConversationBody conversation={x} />, { conversation: c({ sent }) });
    expect(h).not.toContain("<textarea");
    expect(h).not.toContain(">Send</button>");
    expect(h).not.toMatch(/joined here/i);
    expect(h).toContain("2 calls from a session outside Meno");
    // (with none joined - a code waiting too - the field and Send, as ever)
    for (const s of [null, { kind: "waiting", code: "K7Q2-M9XD", until: 0, scope: "frame" } as Outside]) {
      const free = await html(s, (x) => <ConversationBody conversation={x} />);
      expect(free).toMatch(/<textarea[^>]*aria-label="Message"/);
      expect(free).toContain(">Send</button>");
    }
  });

  it("says no model plugin is added only where no code waits and no session is joined", async () => {
    const said = NO_CONNECTION.replace(/,/g, "");
    const text = (h: string) => h.replace(/<[^>]+>/g, "").replace(/,/g, "");
    const without = await html(null, (x) => <ConversationBody conversation={x} />, { plugin: null });
    expect(text(without)).toContain(said);
    expect(without).toContain('placeholder="Nothing is sent without a model plugin"');
    // (where a session can be joined, nothing is missing: the two ways to begin, no warning sign)
    const either = await html(null, (x) => <ConversationBody conversation={x} />);
    expect(text(either)).toContain(TO_BEGIN.replace(/,/g, ""));
    expect(text(either)).not.toContain(said);
    expect(either).toContain('placeholder="Join a session, or add a model plugin"');
    expect(statusOf(c(), false)).toBe("Sends nothing yet");
    expect(text(await html(joined(), (x) => <ConversationBody conversation={x} />))).not.toContain(said);
    expect(text(await html({ kind: "waiting", code: "K7Q2-M9XD", until: 0, scope: "frame" }, (x) => <ConversationBody conversation={x} />))).not.toContain(said);
  });
});

describe("Settings", () => {
  it("lists each session joined now, where, told apart by code, each with End", async () => {
    const off = setTabsListed(() => [{ id: TAB, label: "Synthesis plan" }]);
    await setOutsideBackend(scriptedBackend().backend);
    useOutside.setState({ tabs: { [TAB]: { 1: joined(), 2: joined({ pair: 2, code: "K7Q2-M9XE" }) } } });
    const h = renderToString(<OutsideRows plugin={{ id: "example-entrance", name: "Example", profile: "plugin-example-entrance" } as never} />);
    off();
    expect(h).toContain("A session is joined to one conversation, by a code you give it there.");
    expect(h).toMatch(/>Copy the command<\/button>/);
    expect(h).toContain("Paste the command once into the program&#x27;s settings, as the command for its tools.");
    expect(h).toContain("Sessions joined now");
    expect(h.match(/Synthesis plan/g)).toHaveLength(2);
    expect(h).toContain("Example Client · meno · since 21:03 · K7Q2-M9XD");
    expect(h).toContain("Example Client · meno · since 21:03 · K7Q2-M9XE");
    expect(h.match(/>End<\/button>/g)).toHaveLength(2);
    useOutside.setState({ tabs: {} });
    expect(renderToString(<OutsideRows plugin={{ id: "x", name: "X", profile: "plugin-x" } as never} />)).not.toContain("Sessions joined now");
  });
});
