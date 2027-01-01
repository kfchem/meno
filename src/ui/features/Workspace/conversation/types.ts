import type { Scope } from "./scope";

/**
 * A conversation on the page, as the document keeps it (docs/CONVERSATIONS.md,
 * *The Conversation object*): its frame - what it sees - or the whole page,
 * where the person made it so; its rights; the plugin it talks through, by
 * id, never with a key; what was said; and what was sent where. Saved with
 * the workspace, by default (the maintainer, 2026-11-04).
 */

/** What a conversation may do (*Rights*): read what lies inside, and propose changes there. Running is no right it has. */
export type Rights = { read: boolean; propose: boolean };

/** A new conversation's: it may read, and proposes nothing until the person lets it. */
export const NEW_RIGHTS: Rights = { read: true, propose: false };

/** A call of one of Meno's tools, as a model makes it. */
export type ToolCall = { tool: string; args?: Record<string, unknown> };

/**
 * One thing said in a conversation, in turn:
 * - the person's words;
 * - the model's: its words - plain text, never drawn as a page - and the tools it called;
 * - Meno's: what each tool answered, as data;
 * - and Meno's own word on the turn: that it stopped at its limit, or why nothing was sent.
 * A call a session outside Meno made, and its answer, are kept as a model's call and Meno's answer, each marked `outside`: shown as
 * any call is, never sent to a model (turn `saidToSend`), and kept so in the file (conversation/outside).
 */
export type Said =
  | { by: "person"; text: string; at: number }
  /** `keep`: what the model's plugin keeps of its reply - its own record, opaque to Meno - sent back to it with what is said, and never saved (utils/workspace). */
  | { by: "model"; text: string; calls?: ToolCall[]; keep?: unknown; at: number; outside?: true }
  /**
   * A tool's answer, and the things of the page it gave, by their ids (`things`): not sent again once one lies outside the frame.
   * `picture`: what `look` drew, sent with the answer to a model that is given pictures - kept while the conversation is open, never
   * saved (utils/workspace): a picture of the page is made again by looking again.
   * `sent`: the models that this answer, whole, was handed over to in a request (conversation/turn, where the request is made), each
   * once - the one mark by which what a model has been given is told from what it has not. Kept in the file; a row without it was not sent.
   */
  | { by: "tool"; tool: string; answer: unknown; ok: boolean; things?: string[]; picture?: Picture; sent?: SentTo[]; at: number; outside?: true }
  | { by: "meno"; text: string; at: number };

/**
 * One that a tool's answer was handed over to: a conversation's connection, by its plugin's id and where it sends (turn `Connection`).
 * `had`: it has shown that it had the request - a word of its reply came, or a tool it called.
 */
export type SentTo = { id: string; to: string; had?: true };

/** A picture a tool gave (`look`): a PNG, as base64, and its size in pixels. */
export type Picture = { type: "image/png"; data: string; width: number; height: number };

/** A picture as the send log says it: its size in pixels and in bytes, and the things of the page it shows, by their ids. */
export type SentPicture = { width: number; height: number; bytes: number; of: string[] };

/**
 * What one turn sent, and where (*The send log*): each thing by its id and how many characters of it; each picture, by its size and
 * what it shows; the whole's characters, a picture's not among them; the connection, and its host where it has one. Never a key.
 */
export type Sent = { at: number; to: string; things: { id: string; chars: number }[]; pictures?: SentPicture[]; chars: number };

export type Conversation = {
  id: number;
  /** Its frame; or, `wholePage`, none - it sees all of the page, and its card says so. */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  wholePage?: true;
  /**
   * Where its card was left scrolled up, in page px from the top of its history: the view's, kept with the file and no step of the
   * page's history. None: it is at the latest, and follows what is said.
   */
  scroll?: number;
  rights: Rights;
  /** The plugin it talks through, by its id; none, and it sends nothing. */
  connection?: string;
  said: Said[];
  sent: Sent[];
};

/** What `look` answers (conversation/look): the picture's size, what it shows and what in the frame it does not, and how the names are drawn where they are. */
export type LookAnswer = { picture: string; shows: string[]; notShown?: { ids: string[]; why: string }; names?: string };

/** A picture of a scope made for a conversation, and what is said with it - the things it shows, by their ids; or why there is none. */
export type Looked = { ok: true; answer: LookAnswer; picture: Picture; things: string[] } | { ok: false; why: string };

/** What a look is asked for: each atom's name drawn beside it, or not; and one thing in the scope alone, by its name (`id`) - none, all of it. */
export type LookAsked = { names: boolean; id?: string };

/** A picture of a scope, or of one thing in it, for a conversation: what a turn calls `look` with (conversation/look `lookAt`). */
export type Look = (scope: Scope, asked: LookAsked) => Promise<Looked>;

/** The forms `read` gives a structure or a molecule in 3D in, by name: each a file's text, as Export writes that file (conversation/written). */
export const FORMS = ["molfile", "sdf", "xyz", "svg"] as const;
export type FileForm = (typeof FORMS)[number];

/** What `read` in a form answers: the thing, by its own name; the form; and the file's text, as Export writes it. */
export type WrittenAnswer = { ref: string; as: FileForm; text: string };

/** One thing written in a form for a conversation, and the things of the page the text holds, by their ids; or why there is none. */
export type Written = { ok: true; answer: WrittenAnswer; things: string[] } | { ok: false; why: string };

/** One thing in a scope written in a form, for a conversation: what a turn calls `read` in a form with (conversation/written `writtenAs`). */
export type Write = (scope: Scope, id: string, as: FileForm) => Promise<Written>;

/** How many bytes a picture is, from its base64. */
export const pictureBytes = (p: Pick<Picture, "data">) => Math.floor((p.data.length * 3) / 4) - (p.data.endsWith("==") ? 2 : p.data.endsWith("=") ? 1 : 0);
