import type { Files, FilesPart, Kind, Picked, Target } from "../types";

/** A file the browser lets a page write, as its own picker gives it. */
type Handle = { name: string; createWritable(): Promise<{ write(data: Uint8Array): Promise<void>; close(): Promise<void>; abort?(): Promise<void> }>; getFile(): Promise<File> };
type SavePicker = (what: { suggestedName: string; types?: { description: string; accept: Record<string, string[]> }[] }) => Promise<Handle>;

/** What a target of this page stands for: a file chosen to be read, one the picker lets be written, or a name to download under. */
type Held = { name: string; file?: File; handle?: Handle };

/** `name` with no folder, and with the first of its kind's endings where it has none of them. */
function asKind(name: string, kinds: Kind[] | undefined): string {
  const last = name.split(/[\\/]/).pop() || "file";
  const endings = kinds?.flatMap((k) => k.extensions) ?? [];
  return !endings.length || endings.some((e) => last.toLowerCase().endsWith(`.${e}`)) ? last : `${last}.${endings[0]}`;
}

const isCalledOff = (e: unknown) => e instanceof Error && e.name === "AbortError";

/**
 * Files as a browser gives them: one chosen in its own picker, read; one
 * saved through its picker where it has one for that, or else downloaded.
 * There is no path, no telling whether a file is there, nothing kept beside
 * one, and no folder: those are not there to be asked. Null where there is
 * no document to ask in.
 */
export function files(): FilesPart {
  if (typeof document === "undefined") return null;
  const held = new Map<string, Held>();
  // (the fields whose choosers stand open: in no page, so held here, or the browser may let go of one, and of the answer with it)
  const asking = new Set<HTMLInputElement>();
  // (each a key of its own, its name last)
  const give = (one: Held): Picked => {
    const key = `${held.size + 1}/${one.name}`;
    held.set(key, one);
    return { target: key as unknown as Target, name: one.name };
  };
  const of = (target: Target): Held => {
    const one = held.get(target as unknown as string);
    if (!one) throw new Error("The file is not held by this page any more.");
    return one;
  };
  const part: Files = {
    takesWhole: true,
    async askSave({ name, kinds }) {
      const suggestedName = asKind(name, kinds);
      const pick = (globalThis as { showSaveFilePicker?: SavePicker }).showSaveFilePicker;
      if (!pick) return give({ name: suggestedName });
      try {
        const types = kinds?.map((k) => ({ description: k.name, accept: { "application/octet-stream": k.extensions.map((e) => `.${e}`) } }));
        const handle = await pick.call(globalThis, { suggestedName, ...(types ? { types } : {}) });
        return give({ name: handle.name, handle });
      } catch (e) {
        if (isCalledOff(e)) return null;
        // (refused outright - a page in a frame: downloaded instead)
        return give({ name: suggestedName });
      }
    },
    askOpen: async ({ many, kinds }) => {
      // (its chooser would not come, and nothing would say so)
      if (navigator.userActivation?.isActive === false) throw new Error("A browser asks for a file only when a person presses something: call this from a button's click.");
      return new Promise((done) => {
        const input = document.createElement("input");
        input.type = "file";
        input.multiple = many;
        input.accept = (kinds ?? []).flatMap((k) => k.extensions.map((e) => `.${e}`)).join(",");
        const told = (chosen: Parameters<typeof done>[0]) => {
          asking.delete(input);
          done(chosen);
        };
        input.addEventListener("change", () => told(input.files?.length ? [...input.files].map((file) => give({ name: file.name, file })) : null));
        input.addEventListener("cancel", () => told(null));
        asking.add(input);
        input.click();
      });
    },
    async write(to, bytes, { appended } = {}) {
      const { name, handle } = of(to);
      if (appended?.length) throw new Error("The files of its calculations cannot be written from here.");
      if (handle) {
        const out = await handle.createWritable();
        try {
          await out.write(bytes);
        } catch (e) {
          await out.abort?.().catch(() => undefined);
          throw e;
        }
        await out.close();
      } else download(name, bytes);
      return { kept: null, now: null };
    },
    async read(from) {
      const { file, handle } = of(from);
      const now = file ?? (await handle?.getFile());
      if (!now) throw new Error("A file downloaded cannot be read back.");
      return new Uint8Array(await now.arrayBuffer());
    },
  };
  return part;
}

function download(name: string, bytes: Uint8Array): void {
  const url = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>]));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  // (the browser has taken it by then)
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
