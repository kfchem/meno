/** What a plugin prepared to be run, read: the command, its files and what it may take of the computer (docs/PLUGINS.md); asked by a step's run and by a render. */
import { isId } from "../../../../lib/plugins/manifest";
import { readRefused } from "./programsKept";
import type { Prepared, Then } from "./programs";

/** The most memory a job may say it takes, in MiB: 64 TiB. */
const MEMORY_MOST = 64 * 1024 * 1024;
const PROGRAM = /^[A-Za-z0-9][A-Za-z0-9._+-]{0,39}$/;
/** A file's name in a job's folder: inside it, never above it. */
export const inside = (name: string) => !!name && name.length <= 200 && !name.startsWith("/") && !/^[A-Za-z]:/.test(name) && name.split(/[\\/]/).every((p) => p && p !== "." && p !== "..");
const texts = (v: unknown, most: number) => (Array.isArray(v) && v.length <= most && v.every((t) => typeof t === "string") ? (v as string[]) : null);
/**
 * The jobs a plugin prepared for `count` entries, checked: each its entries
 * among those, every entry in one - or refused (`readRefused`), and then in
 * none; its program a name; its files inside its folder. Why not, where
 * they are not.
 */
export function readPrepared(raw: unknown, count: number): Prepared[] | string {
  const jobs = (raw as { jobs?: unknown } | null)?.jobs;
  if (!Array.isArray(jobs) || !jobs.length) return "It prepared no job";
  const out: Prepared[] = [];
  const refused = new Set(readRefused(raw, count).map((r) => r.entry));
  const covered = new Set<number>(refused);
  for (const j of jobs) {
    const r = j as Record<string, unknown> | null;
    const entries = Array.isArray(r?.entries) && r.entries.every((i) => Number.isInteger(i) && i >= 0 && i < count) ? (r.entries as number[]) : null;
    const program = typeof r?.program === "string" && PROGRAM.test(r.program) ? r.program : null;
    const args = texts(r?.args, 200);
    const reads = texts(r?.reads ?? [], 50);
    const then =
      r?.then === undefined
        ? []
        : Array.isArray(r.then) && r.then.length <= 4
          ? r.then.map((t: unknown) => {
              const g = t as { program?: unknown; args?: unknown } | null;
              const a = texts(g?.args ?? [], 50);
              return typeof g?.program === "string" && PROGRAM.test(g.program) && a ? { program: g.program, args: [...a] } : null;
            })
          : [null];
    const files = Array.isArray(r?.files)
      ? r.files.flatMap((f: unknown) => {
          const g = f as { name?: unknown; text?: unknown } | null;
          return typeof g?.name === "string" && inside(g.name) && typeof g.text === "string" ? [{ name: g.name, text: g.text }] : [];
        })
      : [];
    const stdin = r?.stdin;
    const given = stdin === undefined || (typeof stdin === "string" && files.some((f) => f.name === stdin));
    // (other plugins' programs it needs, by their ids: a few, each once)
    const needs = r?.needs === undefined ? [] : Array.isArray(r.needs) && r.needs.length <= 4 && r.needs.every(isId) && new Set(r.needs).size === r.needs.length ? (r.needs as string[]) : null;
    if (!entries?.length || !program || !args || !reads || reads.some((n) => !inside(n)) || files.length !== (r?.files as unknown[]).length || !given || then.some((t) => !t) || !needs)
      return "It prepared a job Meno cannot run";
    if (entries.some((i) => refused.has(i))) return "It prepared a job for what it refused";
    entries.forEach((i) => covered.add(i));
    out.push({
      entries: [...entries],
      program,
      args: [...args],
      files,
      ...(typeof stdin === "string" ? { stdin } : {}),
      ...(then.length ? { then: then as Then[] } : {}),
      reads: [...reads],
      // (a whole number of MiB, within reason; any other, none said)
      ...(Number.isInteger(r?.memory) && (r!.memory as number) > 0 && (r!.memory as number) <= MEMORY_MOST ? { memory: r!.memory as number } : {}),
      // (fewer cores than it was given, where its plugin says so: a whole number, at least one - never more, the step sees to that)
      ...(Number.isInteger(r?.cores) && (r!.cores as number) >= 1 ? { cores: r!.cores as number } : {}),
      ...(needs.length ? { needs: [...needs] } : {}),
    });
  }
  if (covered.size !== count) return "It prepared no job for some of what came in";
  return out;
}
