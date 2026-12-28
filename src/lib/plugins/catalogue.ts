/**
 * The plugins on offer online (docs/PLUGINS.md, *Plugins online*): a
 * catalogue, signed, of every plugin Meno may get - each one's name,
 * version, licence, terms and what to cite, the systems it is made for,
 * what it does, and where its files are, with their fingerprint and size.
 * Meno's backend fetches it and checks its signature before anything of it
 * is read; what comes here is read again as data, strictly, and anything
 * that is not as this says is refused, never guessed at. Meno names none
 * of its plugins: the catalogue does.
 */
import { compareVersions, versionParts } from "./depends";
import { CONTRACTS, EXTENSION, markOf, PROGRAM, QUOTED_TABLES_MOST, quotedTableOf, SYSTEMS, type Mark, type QuotedTableDecl, type System } from "./manifest";
import { SYSTEM_NAMES } from "./here";
import { isRole, isRoleOrWas, type RoleId } from "./roles";

/** The form of catalogue Meno reads. */
export const CATALOGUE_SCHEMA = 1;


/** What the catalogue is fetched under, asked once as any first use of the network is (lib/net/network). */
export const CATALOGUE_PURPOSE = "plugin-catalogue";

/**
 * Where the catalogue and the plugins' files come from: their releases, and
 * where those send their files. Each host exactly, as the address reads it -
 * letters made small, nothing more: a host only like one of them, or one with
 * a dot at its end, is none of them.
 */
export const CATALOGUE_HOSTS: readonly string[] = ["github.com", "objects.githubusercontent.com", "release-assets.githubusercontent.com"];

/** A plugin on offer: what Settings says of it before it is got, and where its files are. */
export type CatalogueEntry = {
  id: string;
  version: string;
  name: string;
  description?: string;
  homepage?: string;
  /** "BSD-3-Clause (RDKit) / Apache-2.0 (plugin)". */
  licence: string;
  /** Terms its program asks to be agreed to, where it has any. */
  terms?: string;
  /** What to cite, where its program asks to be. */
  cite?: string;
  /** The plugin contract it is made for: one Meno speaks (lib/plugins/manifest `CONTRACTS`), or it is listed as not for this Meno, and never got. */
  contract: number;
  /** The systems it is made for; none said, all. */
  systems: System[];
  /** The roles it fills, the kinds of step it adds and the kinds of file it reads: what an offer of it is made for. */
  roles: RoleId[];
  kinds: string[];
  reads: string[];
  /** The kinds of file it reads that their marks tell, as its manifest says them: how a file only it would read is told, before it is got. */
  fileKinds: FileKind[];
  /** The tables of atoms its program prints, as papers quote them, as its manifest declares them: so that one is said to be its to read, before it is got. */
  quotedTables: QuotedTableDecl[];
  /** Its files: one archive, its fingerprint and its size. */
  source: { url: string; sha256: string; bytes: number };
  /** Its manifest's fingerprint, checked once its files are unpacked. */
  manifestSha256: string;
  /**
   * Where it says what this Meno does not know - a role, a kind, a system, a
   * kind of file, a table, or the plugin it brings presets for, as a newer
   * Meno writes them - what, in words: it is listed as for a newer Meno,
   * never got, and nothing of what it says is taken (its roles, kinds and
   * files left empty, no presets offered). The list is not refused for it: a
   * newer plugin on offer never takes the list from an older Meno.
   */
  newer?: string;
  /** The plugin it brings presets for, by id, as its manifest's `presets.for` says (lib/plugins/manifest `PresetsDecl`): offered with that one where it is got again (./usedBefore). */
  presetsFor?: string;
};

/** A plugin no longer offered online, by its id and name, and why, in words: "Meno reads these files itself now". Said where one set up before is not got again (./usedBefore). */
export type Retired = { id: string; name: string; why: string };

/**
 * A kind of file a plugin on offer reads, as its manifest says it: what it
 * is called, the names its files go by, the marks that tell one, and - where
 * the plugin's own program writes it - that program, so that the plugin is
 * named first for it.
 */
export type FileKind = { id: string; name: string; extensions: string[]; marks: Mark[]; writtenBy?: string; gives?: "drawing"; bytes?: true };

/**
 * A catalogue, as it was signed: when it was issued - UTC, to the second
 * (`issuedOk`), which only grows: Meno's backend takes none issued before
 * the one taken, nor another issued the same second - and its plugins.
 */
export type Catalogue = { schema: number; issued: string; plugins: CatalogueEntry[]; retired?: Retired[] };

/** When a catalogue was issued, as Meno takes it: `2026-11-05T13:04:09Z` - UTC, to the second, nothing else - and a real time. */
const ISSUED = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})Z$/;

/** Whether `v` says when a catalogue was issued as Meno takes it (`ISSUED`): a real date and time, never one a calendar rolls over. */
export function issuedOk(v: unknown): v is string {
  const m = typeof v === "string" ? ISSUED.exec(v) : null;
  if (!m) return false;
  const [y, mo, d, h, mi, s] = m.slice(1).map(Number);
  // (set as given - Date.UTC takes a year under 100 as 19xx - so that it reads as Meno's backend reads it)
  const t = new Date(0);
  t.setUTCFullYear(y, mo - 1, d);
  t.setUTCHours(h, mi, s);
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d && t.getUTCHours() === h && t.getUTCMinutes() === mi && t.getUTCSeconds() === s;
}

const ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
const HEX64 = /^[0-9a-f]{64}$/;
const KIND = /^[a-z][a-z0-9-]{0,39}$/;

const text = (v: unknown, most: number): string | null => (typeof v === "string" && v.trim() && v.length <= most ? v.trim() : null);

/** A mark, as a manifest says it, and nothing else: no key of it but its text unless it says something. */
function markIn(v: unknown): Mark | null {
  const m = v as Record<string, unknown> | null;
  if (!m || typeof m !== "object" || Object.keys(m).some((k) => !["text", "at", "anyCase"].includes(k))) return null;
  if (("at" in m && m.at !== "line-start") || ("anyCase" in m && m.anyCase !== true)) return null;
  return markOf(m);
}

/** An entry's tables of atoms, read strictly: each exactly as a manifest's is kept - nothing of it dropped or trimmed - or null. */
function quotedTablesOf(v: unknown): QuotedTableDecl[] | null {
  if (v == null) return [];
  if (!Array.isArray(v) || v.length > QUOTED_TABLES_MOST) return null;
  const out: QuotedTableDecl[] = [];
  for (const raw of v) {
    const t = quotedTableOf(raw);
    const r = raw as Record<string, unknown>;
    const same = (a: readonly string[], b: unknown) => Array.isArray(b) && b.length === a.length && a.every((x, k) => x === b[k]);
    if (!t || out.some((o) => o.id === t.id) || Object.keys(r).some((k) => !["id", "headings", "heads", "columns"].includes(k))) return null;
    if (!same(t.headings, r.headings) || !same(t.heads, r.heads ?? [])) return null;
    out.push(t);
  }
  return out;
}

/** The kinds of file an entry reads that marks tell, read strictly; null, where one is not as Meno takes it. */
function fileKindsOf(v: unknown, contract: number): FileKind[] | null {
  if (v == null) return [];
  if (!Array.isArray(v)) return null;
  const out: FileKind[] = [];
  for (const raw of v) {
    const k = raw as Record<string, unknown> | null;
    const id = typeof k?.id === "string" && KIND.test(k.id) ? k.id : null;
    const name = text(k?.name, 80);
    const extensions = k?.extensions ?? [];
    const marks = Array.isArray(k?.marks) ? k.marks.map(markIn) : null;
    const writtenBy = k?.writtenBy;
    if (!id || !name || out.some((o) => o.id === id)) return null;
    if (!Array.isArray(extensions) || !extensions.every((e) => typeof e === "string" && EXTENSION.test(e))) return null;
    if (!marks?.length || marks.some((m) => m == null)) return null;
    if (writtenBy !== undefined && !(typeof writtenBy === "string" && PROGRAM.test(writtenBy))) return null;
    out.push({ id, name, extensions: [...new Set(extensions as string[])], marks: marks as Mark[], ...(writtenBy ? { writtenBy } : {}), ...(contract >= 2 && k?.gives === "drawing" ? { gives: "drawing" as const, ...(k.bytes === true ? { bytes: true as const } : {}) } : {}) });
  }
  return out;
}

/** A plugin's files' place: on https, at a host the catalogue's files come from, and nothing else. */
function sourceUrl(v: unknown): string | null {
  if (typeof v !== "string" || v.length > 500) return null;
  let u: URL;
  try {
    u = new URL(v);
  } catch {
    return null;
  }
  return u.protocol === "https:" && !u.username && !u.password && !u.port && CATALOGUE_HOSTS.includes(u.hostname) ? u.href : null;
}

/** Things in words: "a", "a and b", "a, b and c". */
const listSaid = (names: readonly string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);

/** One plugin on offer, read strictly; why not, where it is not as a catalogue's entry is. */
function entryOf(raw: unknown): CatalogueEntry | string {
  const e = raw as Record<string, unknown> | null;
  if (!e || typeof e !== "object") return "an entry that is not one";
  const id = typeof e.id === "string" && ID.test(e.id) ? e.id : null;
  if (!id) return "an entry with no id Meno takes";
  const version = typeof e.version === "string" && versionParts(e.version)?.length === 3 ? e.version : null;
  const name = text(e.name, 60);
  const licence = text(e.licence, 200);
  const contract = typeof e.contract === "number" && Number.isInteger(e.contract) && e.contract > 0 ? e.contract : null;
  if (!version || !name || !licence || contract == null) return `${id}: its version, name, licence or contract missing`;
  // (what it does - its systems, roles, kinds and files: one this Meno does not know is a newer Meno's, listed as such, never refusing the list)
  const unknown: string[] = [];
  const systemsRaw = e.systems ?? [];
  const systems = Array.isArray(systemsRaw) && systemsRaw.every((s) => SYSTEMS.includes(s as System)) ? (systemsRaw as System[]) : null;
  if (!systems) unknown.push("a system");
  const list = (v: unknown, ok: (s: string) => boolean): string[] | null => (v == null ? [] : Array.isArray(v) && v.every((s) => typeof s === "string" && ok(s)) ? [...new Set(v as string[])] : null);
  // (a role Meno does itself now, passed over: its plugin offered for the rest)
  const roles = list(e.roles, isRoleOrWas)?.filter(isRole);
  const kinds = list(e.kinds, (k) => KIND.test(k));
  const reads = list(e.reads, (k) => KIND.test(k));
  if (!roles) unknown.push("a role");
  if (!kinds || !reads) unknown.push("a kind");
  const fileKinds = fileKindsOf(e.fileKinds, contract);
  if (!fileKinds) unknown.push("a kind of file");
  const quotedTables = quotedTablesOf(e.quotedTables);
  if (!quotedTables) unknown.push("a table of atoms");
  const s = e.source as Record<string, unknown> | null;
  const url = sourceUrl(s?.url);
  const sha256 = typeof s?.sha256 === "string" && HEX64.test(s.sha256) ? s.sha256 : null;
  const bytes = typeof s?.bytes === "number" && Number.isSafeInteger(s.bytes) && s.bytes > 0 ? s.bytes : null;
  if (!url || !sha256 || bytes == null) return `${id}: where its files are, their fingerprint or their size not as Meno takes them`;
  const manifestSha256 = typeof e.manifestSha256 === "string" && HEX64.test(e.manifestSha256) ? e.manifestSha256 : null;
  if (!manifestSha256) return `${id}: its manifest's fingerprint missing`;
  const said = (k: string, most: number) => (e[k] == null ? undefined : (text(e[k], most) ?? null));
  const description = said("description", 400);
  const terms = said("terms", 2000);
  const cite = said("cite", 2000);
  const homepage = e.homepage == null ? undefined : typeof e.homepage === "string" && /^https:\/\/[^\s]{1,300}$/.test(e.homepage) ? e.homepage : null;
  if (description === null || terms === null || cite === null || homepage === null) return `${id}: a description, terms, cite or home page not as Meno takes them`;
  // (the plugin it brings presets for: another's id - one not as this Meno takes it, a newer Meno's)
  const presetsFor = e.presetsFor == null ? undefined : typeof e.presetsFor === "string" && ID.test(e.presetsFor) && e.presetsFor !== id ? e.presetsFor : null;
  if (presetsFor === null) unknown.push("the plugin it brings presets for");
  const newer = unknown.length ? `It says ${listSaid(unknown)} this Meno does not know` : undefined;
  return {
    id,
    version,
    name,
    licence,
    contract,
    systems: systems ?? [],
    roles: newer ? [] : roles!,
    kinds: newer ? [] : kinds!,
    reads: newer ? [] : reads!,
    fileKinds: newer ? [] : fileKinds!,
    quotedTables: newer ? [] : quotedTables!,
    ...(newer ? { newer } : {}),
    source: { url, sha256, bytes },
    manifestSha256,
    ...(description ? { description } : {}),
    ...(homepage ? { homepage } : {}),
    ...(terms ? { terms } : {}),
    ...(cite ? { cite } : {}),
    ...(presetsFor && !newer ? { presetsFor } : {}),
  };
}

/** The plugins no longer offered, as a catalogue lists them: each by its id, name and why - all as Meno takes them, each once, or the list is not one. */
function retiredOf(v: unknown): Retired[] | null {
  if (v == null) return [];
  if (!Array.isArray(v)) return null;
  const out: Retired[] = [];
  for (const raw of v) {
    const r = raw as Record<string, unknown> | null;
    const id = typeof r?.id === "string" && ID.test(r.id) ? r.id : null;
    const name = text(r?.name, 60);
    const why = text(r?.why, 160);
    if (!id || !name || !why || out.some((o) => o.id === id)) return null;
    out.push({ id, name, why });
  }
  return out;
}

/**
 * A catalogue, read: every entry as it should be, or none of it - one
 * entry Meno cannot read refuses the whole, as a catalogue is signed whole.
 * A plugin offered twice is refused too.
 */
export function acceptCatalogue(raw: unknown): { catalogue: Catalogue } | { why: string } {
  const c = raw as Record<string, unknown> | null;
  if (!c || typeof c !== "object") return { why: "It is not a catalogue" };
  if (c.schema !== CATALOGUE_SCHEMA) return { why: "It is of a form this Meno does not read: a newer Meno may" };
  if ("serial" in c) return { why: "It carries a serial, which this Meno does not read" };
  if (!issuedOk(c.issued) || !Array.isArray(c.plugins)) return { why: "When it was issued, or its plugins, are not as Meno takes them" };
  const issued = c.issued;
  const plugins: CatalogueEntry[] = [];
  for (const raw of c.plugins) {
    const e = entryOf(raw);
    if (typeof e === "string") return { why: `It holds ${e}` };
    if (plugins.some((p) => p.id === e.id)) return { why: `It offers ${e.id} twice` };
    plugins.push(e);
  }
  const retired = retiredOf(c.retired);
  if (!retired) return { why: "Its plugins no longer offered are not as Meno takes them" };
  if (retired.some((r) => plugins.some((p) => p.id === r.id))) return { why: "It offers a plugin it says is no longer offered" };
  return { catalogue: { schema: CATALOGUE_SCHEMA, issued, plugins, ...(retired.length ? { retired } : {}) } };
}

/**
 * What Settings offers of a plugin on offer, beside the version of it
 * that is here, if any:
 * - `add`: none of it is here;
 * - `update`: an older version is here;
 * - `here`: this version, or a newer one, is;
 * - `not-here`: it is not made for this system, or for this Meno; `why` says which.
 */
export type Offer = { entry: CatalogueEntry; offer: "add" | "update" | "here" } | { entry: CatalogueEntry; offer: "not-here"; why: string };

/** What each plugin on offer is, beside what is here (`here`, each plugin's version by its id), on this system, for this Meno. */
export function offersOf(catalogue: Catalogue, here: ReadonlyMap<string, string>, system: System | null, contracts: readonly number[] = CONTRACTS): Offer[] {
  return catalogue.plugins.map((entry): Offer => {
    const mine = here.get(entry.id);
    // (one that says what this Meno does not know: a newer Meno's)
    if (entry.newer) return { entry, offer: "not-here", why: mine ? "Its newer versions are for a newer Meno" : "It is for a newer Meno" };
    if (!contracts.includes(entry.contract)) return { entry, offer: "not-here", why: mine ? "Its newer versions are for a newer Meno" : "It is for a newer Meno" };
    if (system && entry.systems.length && !entry.systems.includes(system)) return { entry, offer: "not-here", why: `For ${entry.systems.map((s) => SYSTEM_NAMES[s]).join(" and ")} only` };
    if (mine == null) return { entry, offer: "add" };
    return { entry, offer: compareVersions(mine, entry.version) < 0 ? "update" : "here" };
  });
}

/** The plugins on offer that fill a role, for this system and this Meno, not here yet: what Meno offers where a role is asked of and no plugin here fills it. */
export function offeredFor(role: RoleId, offers: readonly Offer[]): CatalogueEntry[] {
  return offers.filter((o) => o.offer === "add" && o.entry.roles.includes(role)).map((o) => o.entry);
}
