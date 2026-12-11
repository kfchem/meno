/**
 * What a conversation's command takes (docs/CONVERSATIONS.md, *One table of commands*): the form of its arguments, written as a JSON
 * Schema of the few kinds a command needs - an object of named arguments, each text, a whole number, a number, true or false, one of
 * a few values, an object, or a list of one of these - and checked here, by Meno, whatever a plugin sent: a model's plugin may hand the form on to its
 * service, or not, and an argument is checked the same either way. A refusal is one sentence saying what is wrong, then the form that
 * works.
 */

/** The form of a command's arguments, or of one of them: a JSON Schema of the kinds a command takes. */
export type Form = {
  type: "object" | "string" | "integer" | "number" | "boolean" | "array";
  description?: string;
  /** The values it may be, where it is one of a few. */
  enum?: readonly (string | number | boolean)[];
  /** An object's arguments, by name; none given, an object of anything (a step's options, checked by the step). */
  properties?: Readonly<Record<string, Form>>;
  required?: readonly string[];
  additionalProperties?: false;
  minimum?: number;
  maximum?: number;
  maxLength?: number;
  /** A list's items, each of this form, and how many it holds at least and at most. */
  items?: Form;
  minItems?: number;
  maxItems?: number;
};

const quoted = (vs: readonly unknown[]) => vs.map((v) => JSON.stringify(v)).join(", ");

/** What one argument is, said: "one of "single", "double"", "a whole number from -15 to 15", "text of at most 40 characters". */
function kindSaid(f: Form): string {
  if (f.enum) return `one of ${quoted(f.enum)}`;
  switch (f.type) {
    case "string":
      return f.maxLength != null ? `text of at most ${f.maxLength} characters` : "text";
    case "integer":
      return f.minimum != null && f.maximum != null ? `a whole number from ${f.minimum} to ${f.maximum}` : "a whole number";
    case "number":
      return f.minimum != null && f.maximum != null ? `a number from ${f.minimum} to ${f.maximum}` : "a number";
    case "boolean":
      return "true or false";
    case "object":
      return "an object";
    case "array": {
      const most = f.maxItems != null ? ` of at most ${f.maxItems}` : "";
      return `a list${most}${f.items ? `, each ${kindSaid(f.items)}` : ""}`;
    }
  }
}

/** Whether `v` is of the form `f`, as one argument: its kind, its values, its bounds. */
function fits(f: Form, v: unknown): boolean {
  if (f.enum) return f.enum.some((x) => x === v);
  switch (f.type) {
    case "string":
      return typeof v === "string" && (f.maxLength == null || v.length <= f.maxLength);
    case "integer":
    case "number":
      return typeof v === "number" && Number.isFinite(v) && (f.type === "number" || Number.isInteger(v)) && (f.minimum == null || v >= f.minimum) && (f.maximum == null || v <= f.maximum);
    case "boolean":
      return typeof v === "boolean";
    case "object":
      return typeof v === "object" && v !== null && !Array.isArray(v);
    case "array":
      return Array.isArray(v) && v.length >= (f.minItems ?? 0) && (f.maxItems == null || v.length <= f.maxItems) && (!f.items || v.every((x) => fits(f.items!, x)));
  }
}

/**
 * Why `args` are not of the form `takes` - an argument it does not take, one it must have and has not, one of another kind or past
 * its bounds - followed by the form that works (`example`, or the one `examples` gives for the argument at fault); none, where they
 * are of it. Only the arguments a command names are checked here: what they mean on the page is the command's own to check.
 */
export function formRefusal(takes: Form, args: unknown, example: string, examples: Readonly<Record<string, string>> = {}): string | null {
  if (typeof args !== "object" || args === null || Array.isArray(args)) return `Give its arguments as an object: ${example}`;
  const props = takes.properties ?? {};
  const a = args as Record<string, unknown>;
  for (const k of Object.keys(a)) {
    if (!Object.prototype.hasOwnProperty.call(props, k) && takes.additionalProperties === false) {
      const names = Object.keys(props);
      return `It takes no ${JSON.stringify(k.slice(0, 40))}: ${names.length ? `only ${quoted(names)}` : "nothing"}, as ${example}`;
    }
  }
  for (const k of takes.required ?? []) if (a[k] === undefined) return `Give ${JSON.stringify(k)}: ${example}`;
  for (const [k, f] of Object.entries(props)) {
    if (a[k] === undefined) continue;
    // (its own words after, where it has some: why it is of that form)
    if (!fits(f, a[k])) return `${JSON.stringify(k)} is ${kindSaid(f)}${f.description ? ` - ${f.description}` : ""}: ${examples[k] ?? example}`;
  }
  return null;
}

/** Every argument a form names, as a model is told it: what a command's description must name, each one (the table's sweep). */
export const argumentsOf = (takes: Form): string[] => Object.keys(takes.properties ?? {});
