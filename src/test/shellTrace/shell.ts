/**
 * A stand-in for the desktop shell that writes down each command that
 * reaches it, with its arguments, in order (./README.md). It stands where
 * every call of the shell's packages ends - the one door they share,
 * `window.__TAURI_INTERNALS__` - and so is the same whichever file of Meno's
 * a call is made from: a call moved from one file to another leaves the
 * trace as it was.
 */
import { createHash } from "node:crypto";
import { vi } from "vitest";
import type { Transport } from "../../lib/platform/app/transport";

/** What the shell answers a command: a value, or worked out from what it was sent. None: null. */
export type Answers = Record<string, unknown>;

export type StandIn = {
  /** What reached the shell so far, a line each. */
  lines: string[];
  /** A line of the run's own: what is done next. */
  step: (what: string) => void;
  /** The shell's event `name`, told to whoever listens for it. */
  tell: (name: string, payload: unknown) => void;
};

/** The longest bytes written out as the text they are; longer ones, and those that are no text, by their length and SHA-256. */
const WRITTEN_OUT = 4096;

function bytesSaid(b: Uint8Array): unknown {
  if (b.length <= WRITTEN_OUT) {
    try {
      const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(b);
      // (a text has no control characters but its line ends and tabs)
      if (![...text].some((c) => c < " " && c !== "\n" && c !== "\t" && c !== "\r")) return { bytes: b.length, text };
    } catch {
      // no text
    }
  }
  return { bytes: b.length, sha256: createHash("sha256").update(b).digest("hex") };
}

/** Anything sent to the shell, as one line of JSON. */
export function said(value: unknown): string {
  const plain = (v: unknown): unknown => {
    if (v instanceof ArrayBuffer) return bytesSaid(new Uint8Array(v));
    if (ArrayBuffer.isView(v)) return bytesSaid(new Uint8Array(v.buffer, v.byteOffset, v.byteLength));
    if (Array.isArray(v)) return v.map(plain);
    if (v && typeof v === "object" && typeof (v as { toJSON?: unknown }).toJSON !== "function") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)]));
    return v;
  };
  return JSON.stringify(plain(value)) ?? "undefined";
}

/**
 * The stand-in put in place, answering as `answers` has it, on a machine that
 * is always the same one: a Mac by name, at a fixed time, every chance
 * number the same, whatever runs the tests. `takenAway` takes it away.
 */
export function standInShell(answers: Answers = {}): StandIn {
  const lines: string[] = [];
  const heard = new Map<string, Set<number>>();
  const callbacks = new Map<number, (e: unknown) => void>();
  let ids = 0;
  const invoke = async (cmd: string, args: unknown, options?: unknown): Promise<unknown> => {
    lines.push([cmd, said(args), ...(options === undefined ? [] : [said(options)])].join(" "));
    if (cmd === "plugin:event|listen") {
      const { event, handler } = args as { event: string; handler: number };
      heard.set(event, (heard.get(event) ?? new Set()).add(handler));
      return handler;
    }
    const a = answers[cmd];
    return typeof a === "function" ? (a as (args: unknown, options: unknown) => unknown)(args, options) : (a ?? null);
  };
  const none = () => undefined;
  vi.stubGlobal("isTauri", true);
  vi.stubGlobal("navigator", { platform: "MacIntel", userAgent: "Meno's trace", language: "en-US", languages: ["en-US"], hardwareConcurrency: 4 });
  vi.stubGlobal("window", {
    addEventListener: none,
    removeEventListener: none,
    __TAURI_INTERNALS__: {
      invoke,
      transformCallback: (f: (e: unknown) => void) => (callbacks.set(++ids, f), ids),
      unregisterCallback: (id: number) => void callbacks.delete(id),
      metadata: { currentWindow: { label: "main" }, currentWebview: { windowLabel: "main", label: "main" } },
    },
    __TAURI_OS_PLUGIN_INTERNALS__: { platform: "macos", arch: "aarch64" },
    __TAURI_EVENT_PLUGIN_INTERNALS__: { unregisterListener: (event: string, id: number) => void heard.get(event)?.delete(id) },
  });
  vi.useFakeTimers({ toFake: ["Date"], now: Date.UTC(2020, 0, 1) });
  clockRead ??= readAsUtc(); // once, however often a test stands a shell in before it takes it away
  // (one number, whoever asks: a sequence would be shared out by the order the modules load in, which is no call to the shell)
  vi.spyOn(Math, "random").mockReturnValue(0.5);
  return {
    lines,
    step: (what) => void lines.push(`# ${what}`),
    tell: (name, payload) => [...(heard.get(name) ?? [])].forEach((id) => callbacks.get(id)?.({ event: name, id, payload })),
  };
}

/**
 * `to`, with each command, each event listened for and each told that goes through it
 * written into `lines`, as the stand-in writes a command: what the
 * platform's own parts ask of the shell (lib/platform/app/transport).
 */
export function recorded(to: Transport, lines: string[]): Transport {
  return {
    call: (name, args, headers) => {
      lines.push([name, said(args ?? {}), ...(headers ? [said({ headers })] : [])].join(" "));
      return to.call(name, args, headers);
    },
    listen: (name, heard) => {
      lines.push(`listen ${name}`);
      return to.listen(name, heard);
    },
    listenHere: (name, heard) => {
      lines.push(`listen here ${name}`);
      return to.listenHere(name, heard);
    },
    tell: (window, name, payload) => {
      lines.push(`tell ${window} ${name} ${said(payload)}`);
      return to.tell(window, name, payload);
    },
  };
}

const CLOCK_PARTS = ["FullYear", "Month", "Date", "Day", "Hours", "Minutes", "Seconds", "Milliseconds"] as const;
let clockRead: (() => void) | undefined;

/**
 * The fixed moment read the same in every time zone: a date's own parts (the year, the hour...) are the universal ones while a run
 * lasts. A file that holds the time it was written in the machine's own zone (each entry of a workspace's file does) would
 * otherwise have other bytes on a machine in another zone, and its line in a trace would differ there. Gives back what undoes it.
 */
function readAsUtc(): () => void {
  const undo: (() => void)[] = [];
  const shadow = (proto: object, name: string, fn: (this: Date) => number): void => {
    const had = Object.getOwnPropertyDescriptor(proto, name);
    Object.defineProperty(proto, name, { value: fn, configurable: true, writable: true });
    undo.push(() => (had ? Object.defineProperty(proto, name, had) : void Reflect.deleteProperty(proto, name)));
  };
  // the faked Date's own prototype, and the one beneath it where the faked one is a class of its own
  const beneath: unknown = Object.getPrototypeOf(Date.prototype);
  const protos = beneath && beneath !== Object.prototype ? [Date.prototype, beneath as object] : [Date.prototype];
  for (const proto of protos) {
    for (const part of CLOCK_PARTS) {
      const universal = (Date.prototype as unknown as Record<string, (this: Date) => number>)[`getUTC${part}`];
      shadow(proto, `get${part}`, function (this: Date) {
        return universal.call(this);
      });
    }
    shadow(proto, "getTimezoneOffset", () => 0);
  }
  return () => undo.reverse().forEach((u) => u());
}

/** The machine as it was before `standInShell`. */
export function takenAway(): void {
  clockRead?.();
  clockRead = undefined;
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
}
