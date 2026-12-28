/** The outputs opened this session, kept for what is asked of them later (./asks): apart from who is asked, so that a file is kept in any shell. */
import type { CalcSource } from "./output";

/** The outputs held this session, by SHA-256: each its name and text - or, held in a workspace file opened, how to read its text. */
export const outputs = new Map<string, { name: string; text?: string; kind?: string; read?: () => string | null }>();

/** A text's SHA-256, of its UTF-8, in hex: what an output - or a workspace's text - is known by. */
export async function sha256Of(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Keeps an opened output for the session: what its promises are asked for from - its name, its kind, its SHA-256, and where it is, where Open said. */
export async function rememberOutput(name: string, text: string, kind: string, path?: string): Promise<CalcSource> {
  const hash = await sha256Of(text);
  outputs.set(hash, { name, text, kind });
  return { name, sha256: hash, kind, ...(path ? { path } : {}) };
}
