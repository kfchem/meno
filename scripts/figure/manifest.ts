/**
 * What the three scripts' manifests have in common (docs/MANIFESTS.md): each
 * says its version, and each is held to a written form, the JSON Schema beside
 * its script (`manifest-v1.schema.json`). The schema is what a manifest is
 * checked by here, not a second account of it: a field is taken, and a
 * refusal worded, from what the schema says of it.
 */
import { readFileSync } from "node:fs";

/** The parts of JSON Schema the manifests' schemas are written in. `title` says in a few words what a field takes, as a refusal says it; `description`, what it does. */
export type Schema = {
  $schema?: string;
  title?: string;
  description?: string;
  $ref?: string;
  definitions?: Readonly<Record<string, Schema>>;
  type?: Kind | readonly Kind[];
  const?: unknown;
  enum?: readonly unknown[];
  pattern?: string;
  minLength?: number;
  minimum?: number;
  exclusiveMinimum?: number;
  properties?: Readonly<Record<string, Schema>>;
  required?: readonly string[];
  additionalProperties?: false;
  items?: Schema;
  minItems?: number;
  maxItems?: number;
  anyOf?: readonly Schema[];
};
type Kind = "object" | "array" | "string" | "number" | "integer" | "boolean";

/** Where in a manifest: its fields' names and its lists' places (from 0), from the top. */
export type Path = readonly (string | number)[];
/** One thing wrong: the field at `path` is `unknown` (the fields there are are `fields`), `missing`, or `wrong` - not what it takes (`takes`). */
export type Fault = { path: Path; what: "unknown"; fields: readonly string[] } | { path: Path; what: "missing"; takes: string } | { path: Path; what: "wrong"; takes: string; given: unknown };

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const own = (o: object, key: string) => Object.prototype.hasOwnProperty.call(o, key);

const isKind = (kind: Kind, v: unknown) => {
  if (kind === "object") return isObject(v);
  if (kind === "array") return Array.isArray(v);
  if (kind === "integer") return Number.isInteger(v);
  if (kind === "number") return typeof v === "number" && Number.isFinite(v);
  return typeof v === kind;
};
const kindsOf = (s: Schema): readonly Kind[] => (s.type == null ? [] : typeof s.type === "string" ? [s.type] : s.type);

const KIND_SAID: Record<Kind, string> = { object: "an object", array: "a list", string: "text", number: "a number", integer: "a whole number", boolean: "true or false" };
const orOf = (words: readonly string[]) => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} or ${words[words.length - 1]}`);

/** What a field of this schema takes, in a few words: its `title`, or what its kind and its values say. */
function takesOf(s: Schema): string {
  if (s.title) return s.title;
  if (s.enum) return orOf(s.enum.map((v) => JSON.stringify(v)));
  if (own(s, "const")) return JSON.stringify(s.const);
  return `${orOf(kindsOf(s).map((k) => KIND_SAID[k]))}${s.minimum != null ? ` from ${s.minimum}` : ""}`;
}

/** Everything wrong with `value` by `schema`, in the order it is written in. */
export function faultsOf(schema: Schema, value: unknown): Fault[] {
  const meant = (s: Schema): Schema => {
    const name = s.$ref?.replace(/^#\/definitions\//, "");
    return name == null ? s : meant(schema.definitions![name]);
  };
  const faults = (given: Schema, v: unknown, path: Path): Fault[] => {
    const s = meant(given);
    const wrong = (): Fault[] => [{ path, what: "wrong", takes: takesOf(s), given: v }];
    if (s.anyOf) {
      // (the form meant: the one of the value's kind and, among objects, the one whose needed fields it has - its own faults then are
      //  the ones to say; where none or several could be meant, what they all are)
      const meantForms = s.anyOf.map(meant).filter((f) => kindsOf(f).some((k) => isKind(k, v)) && (!isObject(v) || (f.required ?? []).every((key) => v[key] != null)));
      return meantForms.length === 1 ? faults(meantForms[0], v, path) : wrong();
    }
    if (own(s, "const") && v !== s.const) return wrong();
    if (s.enum && !s.enum.includes(v)) return wrong();
    const kinds = kindsOf(s);
    if (kinds.length && !kinds.some((k) => isKind(k, v))) return wrong();
    if (typeof v === "string" && ((s.pattern != null && !new RegExp(s.pattern, "u").test(v)) || (s.minLength != null && v.length < s.minLength))) return wrong();
    if (typeof v === "number" && ((s.minimum != null && v < s.minimum) || (s.exclusiveMinimum != null && v <= s.exclusiveMinimum))) return wrong();
    if (Array.isArray(v)) {
      if ((s.minItems != null && v.length < s.minItems) || (s.maxItems != null && v.length > s.maxItems)) return wrong();
      return s.items ? v.flatMap((x, i) => faults(s.items!, x, [...path, i])) : [];
    }
    if (isObject(v)) {
      const fields = s.properties ?? {};
      const missing = (s.required ?? []).filter((key) => v[key] == null).map((key): Fault => ({ path: [...path, key], what: "missing", takes: takesOf(meant(fields[key])) }));
      const there = Object.keys(v).flatMap((key): Fault[] => {
        if (!own(fields, key)) return s.additionalProperties === false ? [{ path: [...path, key], what: "unknown", fields: Object.keys(fields) }] : [];
        return v[key] === null ? [] : faults(fields[key], v[key], [...path, key]);
      });
      return [...missing, ...there];
    }
    return [];
  };
  return faults(schema, value, []);
}

/** What an entry of a list is called, by the list's name; else by its number alone. */
const ENTRY: Readonly<Record<string, string>> = { figures: "figure", items: "item", links: "arrow", electrons: "arrow", distances: "pair", noStick: "pair", highlight: "part", value: "line" };

/** A place within a manifest, in words, from the inside out: `"color" of arrow 2 of "links"`. */
const placeSaid = (path: Path) =>
  path
    .map((p, i) => (typeof p === "string" ? JSON.stringify(p) : `${ENTRY[path[i - 1]] ?? "number"} ${p + 1}`))
    .reverse()
    .join(" of ");

const shortened = (v: unknown) => {
  const s = JSON.stringify(v) ?? String(v);
  return s.length > 80 ? `${s.slice(0, 77)}...` : s;
};

/**
 * A fault in words. `where` names the part of the manifest a script speaks of
 * by a name of its own - a figure by its name, an item by its number - and says
 * how much of the path that is; the rest is said here.
 */
export function faultSaid(fault: Fault, where: (path: Path) => { said: string; length: number }): string {
  const at = where(fault.path);
  const rest = fault.path.slice(at.length);
  if (fault.what === "unknown") {
    const within = rest.slice(0, -1);
    return `${at.said}: ${JSON.stringify(fault.path[fault.path.length - 1])} is not a field${within.length ? ` of ${placeSaid(within)}` : " here"}; the fields are ${fault.fields.filter((f) => f !== "$schema").join(", ")}.`;
  }
  const place = placeSaid(rest);
  if (fault.what === "missing") return `${at.said}: ${place} is missing; it takes ${fault.takes}.`;
  return `${at.said}${place ? `: ${place} takes` : " is to be"} ${fault.takes}, not ${shortened(fault.given)}.`;
}

/** How many mistakes a refusal says; the rest it counts. */
const SAID = 10;

/** `value` with every field of null left out: null is read as a field not given. */
function withoutNulls(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutNulls);
  if (!isObject(value)) return value;
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== null).map(([k, v]) => [k, withoutNulls(v)]));
}

/**
 * `manifest` held to its script's schemas, one for each version there is: the
 * one of its `version`, or the first where it says none - for good, so that a
 * manifest written before there was a version is read as it was. What is wrong
 * is an error (`refused` makes it), every mistake on a line of its own.
 *
 * `passedOver` says of an unknown field that it is no mistake but passed over,
 * having been so for a manifest that says no version: it is handed the words.
 */
export function heldTo<T>(
  schemas: Readonly<Record<number, Schema>>,
  manifest: unknown,
  how: { where: (path: Path) => { said: string; length: number }; refused: (said: string) => Error; said?: (fault: Fault) => string | null; passedOver?: (fault: Fault, said: string) => boolean },
): T {
  const versions = Object.keys(schemas).map(Number);
  const version = isObject(manifest) && manifest.version != null ? manifest.version : versions[0];
  if (typeof version !== "number" || !own(schemas, String(version))) {
    const later = Number.isInteger(version) && (version as number) > versions[versions.length - 1];
    throw how.refused(`The manifest: "version" takes ${orOf(versions.map(String))}, not ${shortened(version)}.${later ? " A newer Meno may read it." : ""}`);
  }
  const mistakes = faultsOf(schemas[version], manifest)
    .map((fault) => ({ fault, said: how.said?.(fault) ?? faultSaid(fault, how.where) }))
    .filter(({ fault, said }) => !how.passedOver?.(fault, said));
  if (mistakes.length) {
    const lines = mistakes.slice(0, SAID).map((m) => m.said);
    if (mistakes.length > SAID) lines.push(`... and ${mistakes.length - SAID} more.`);
    throw how.refused(lines.join("\n"));
  }
  return withoutNulls(manifest) as T;
}

/** The manifest in the file at `path`: an error in words where it is not there or is not JSON. */
export function manifestIn(path: string): unknown {
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch {
    throw new Error(`The manifest ${path} cannot be read (is it missing?).`);
  }
  try {
    // (a mark some editors begin a file with is no part of it)
    return JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch (e) {
    throw new Error(`The manifest ${path} is not JSON: ${e instanceof Error ? e.message : String(e)}`);
  }
}
