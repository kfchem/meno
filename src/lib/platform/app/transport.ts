/**
 * The one way from here to the desktop shell for Meno's own commands and
 * events: each command of the app's parts goes through `call`, each event
 * comes through `listen` (or `listenHere`), and what one of Meno's windows says to another goes
 * through `tell`, handed in by who makes them (./index `app`) - so
 * that what Meno asks of a shell is a list of names with plain arguments,
 * and can be recorded, or answered by a stand-in, here (src/test/shellTrace).
 * What a package of the shell's asks for itself (@tauri-apps/plugin-fs and
 * the like) is that package's business: its functions are called, in this
 * folder only, and its commands never sent by their names.
 */
import { invoke } from "@tauri-apps/api/core";
import { emitTo, listen } from "@tauri-apps/api/event";
import type { Window } from "@tauri-apps/api/window";

/** What may be sent and answered: text, numbers, lists, records and bytes. */
export type Plain = null | undefined | boolean | number | string | Uint8Array | ArrayBuffer | readonly Plain[] | { readonly [field: string]: Plain };

export type Transport = {
  /** The command `name`, with its arguments: a record, or bytes alone - what is said of those besides, in `headers`. */
  call<T extends Plain | void>(name: string, args?: { readonly [field: string]: Plain } | Uint8Array, headers?: Readonly<Record<string, string>>): Promise<T>;
  /** `heard` told of each event `name` from when this is answered, until what it gives is called. */
  listen<T extends Plain>(name: string, heard: (payload: T) => void): Promise<() => void>;
  /** The same, of the events told to this window alone. */
  listenHere<T extends Plain>(name: string, heard: (payload: T) => void): Promise<() => void>;
  /** The event `name` told to Meno's window `to`, by its label. */
  tell(to: string, name: string, payload: Plain): Promise<void>;
};

/** This window, its package loaded once it is asked for: the presenter's view asks for none. */
let own: Promise<Window> | undefined;
const thisWindow = () => (own ??= import("@tauri-apps/api/window").then((m) => m.getCurrentWindow()));

export const desktop: Transport = {
  call: (name, args, headers) => (headers ? invoke(name, args as never, { headers: { ...headers } }) : invoke(name, args as never)),
  listen: (name, heard) => listen<never>(name, (e) => heard(e.payload)),
  listenHere: async (name, heard) => (await thisWindow()).listen<never>(name, (e) => heard(e.payload)),
  tell: (to, name, payload) => emitTo(to, name, payload),
};
