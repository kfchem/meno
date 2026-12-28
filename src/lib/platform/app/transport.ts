/**
 * The one way from here to the desktop shell: every command of the app's
 * parts goes through `call`, every event comes through `listen`, handed in
 * by who makes them (./index `app`) - so that what is asked of a shell is a
 * list of names with plain arguments, and can be recorded, or answered by a
 * stand-in, here (src/test/shellTrace).
 */
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

/** What may be sent and answered: text, numbers, lists, records and bytes. */
export type Plain = null | undefined | boolean | number | string | Uint8Array | ArrayBuffer | readonly Plain[] | { readonly [field: string]: Plain };

export type Transport = {
  /** The command `name`, with its arguments: a record, or bytes alone - what is said of those besides, in `headers`. */
  call<T extends Plain | void>(name: string, args?: { readonly [field: string]: Plain } | Uint8Array, headers?: Readonly<Record<string, string>>): Promise<T>;
  /** `heard` told of each event `name` from when this is answered, until what it gives is called. */
  listen<T extends Plain>(name: string, heard: (payload: T) => void): Promise<() => void>;
};

export const desktop: Transport = {
  call: (name, args, headers) => (headers ? invoke(name, args as never, { headers: { ...headers } }) : invoke(name, args as never)),
  listen: (name, heard) => listen<never>(name, (e) => heard(e.payload)),
};

/** Bytes answered: the shell gives them as they are, or, where its quicker way is shut, as a list of numbers. */
export const bytesOf = (answer: ArrayBuffer | readonly number[]): ArrayBuffer | Uint8Array => (answer instanceof ArrayBuffer ? answer : Uint8Array.from(answer));
