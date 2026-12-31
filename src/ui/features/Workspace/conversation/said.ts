/** What a conversation's tool calls did, as the exchange says it (ConversationBody): what it is on the page, never how Meno does it. */
import { asSentence } from "./sentence";
import type { Said, SentPicture, ToolCall } from "./types";

/** A command's arguments, as a model gives them. */
type Args = Readonly<Record<string, unknown>>;

/** The tools whose commands are entries of their own, by the argument that says which (conversation/table): `put` by what it puts, `change` by how. */
export const SELECTOR: Readonly<Record<string, string>> = { put: "what", change: "command" };

/** The table's entry a call is of, by name - "read", "put structure", "change set" - or none, where it names none. */
export function entryName(c: ToolCall): string | null {
  const sel = Object.prototype.hasOwnProperty.call(SELECTOR, c.tool) ? SELECTOR[c.tool] : undefined;
  if (!sel) return c.tool;
  const v = c.args?.[sel];
  return typeof v === "string" ? `${c.tool} ${v}` : null;
}

const textOf = (a: Args, k: string) => (typeof a[k] === "string" ? (a[k] as string).slice(0, 80) : "");

/** How a bond is drawn, as the exchange says it (`set`'s words, conversation/change). */
export const DRAWN_SAID: Readonly<Record<string, string>> = { plain: "a plain line", wedge: "a wedge", "hashed wedge": "a hashed wedge", wavy: "a wavy line", bold: "a bold line", hashed: "a hashed line", dashed: "a dashed line" };

/** A charge as it is written: +1, -2. */
export const chargeSaid = (n: number) => (n > 0 ? `+${n}` : `${n}`);

/** A thing a `set` is set on, by its name's kind, as the exchange says it. */
const THING_SAID: Record<string, string> = { atom: "an atom", bond: "a bond", structure: "a structure", arrow: "an arrow", relation: "an arrow", orbital: "an orbital", caption: "words" };

/** The names, of those a call names, that are orbitals': one is named as an arrow on atoms is, `relation:6`, and its answer tells which it is. */
type Orbitals = ReadonlySet<string>;
const NONE: Orbitals = new Set();

/** The kind of thing a name is of, by which it is worded. */
const nameKind = (name: string, orbitals: Orbitals) => (orbitals.has(name) ? "orbital" : name.split(":")[0]);

/** A measurement by how many atoms it is of, as the exchange says it. */
const MEASURE_SAID: Record<number, string> = { 2: "a distance", 3: "an angle", 4: "a torsion angle" };

/** A reaction arrow's kind, as the exchange says what one was made. */
const KIND_SAID: Record<string, string> = { "reaction arrow": "a reaction arrow", equilibrium: "an equilibrium arrow", retrosynthetic: "a retrosynthetic arrow", "no reaction": "a no-reaction arrow", dipole: "a dipole arrow" };

/** What a `set` did, said: what it is on the page, never its name. */
function setSaid(a: Args, orbitals: Orbitals = NONE): string {
  const own = (k: string) => a[k] !== undefined;
  if (own("label") && textOf(a, "label")) return `Labelled an atom ${textOf(a, "label")}`;
  if (own("order") && ["single", "double", "triple", "quadruple"].includes(textOf(a, "order"))) return `Made a bond ${textOf(a, "order")}`;
  if (own("drawn") && Object.prototype.hasOwnProperty.call(DRAWN_SAID, textOf(a, "drawn"))) return `Drew a bond as ${DRAWN_SAID[textOf(a, "drawn")]}`;
  if (typeof a.charge === "number" && Number.isInteger(a.charge)) return a.charge === 0 ? "Took an atom's charge away" : `Gave an atom a charge of ${chargeSaid(a.charge)}`;
  if (a.radical === true) return "Gave an atom an unpaired electron";
  if (a.radical === false) return "Took an atom's unpaired electron away";
  if (own("options")) return "Set a step's options";
  if (own("turn")) return "Turned a 3D structure";
  if (own("show")) return "Showed another frame of a 3D structure";
  if (Array.isArray(a.measure) && MEASURE_SAID[a.measure.length]) return own("value") ? `Set ${MEASURE_SAID[a.measure.length]} in a 3D structure` : `Measured ${MEASURE_SAID[a.measure.length]} in a 3D structure`;
  const thing = THING_SAID[nameKind(textOf(a, "id"), orbitals)] ?? "a thing";
  const its = thing === "words" ? "the words'" : `${thing.replace(/^an? /, "the ")}'s`;
  if (own("colour")) return textOf(a, "colour").toLowerCase() === "none" ? `Took ${its} colour away` : `Coloured ${thing}`;
  if (own("highlight")) return textOf(a, "highlight").toLowerCase() === "none" ? `Took ${its} highlight away` : `Highlighted ${thing}`;
  if (a.bold === true) return `Set ${its} label${thing === "a structure" ? "s" : ""} bold`;
  if (a.bold === false) return `Set ${its} label${thing === "a structure" ? "s" : ""} regular`;
  if (own("kind") && Object.prototype.hasOwnProperty.call(KIND_SAID, textOf(a, "kind"))) return `Made an arrow ${KIND_SAID[textOf(a, "kind")]}`;
  if (own("heads")) return "Changed an arrow's heads";
  if (own("lengths")) return "Changed the lengths of an equilibrium's lines";
  if (own("head")) return a.head === "fishhook" ? "Gave an arrow a fishhook" : "Changed an arrow's head";
  if (own("line") && textOf(a, "line")) return `Made an arrow's line ${textOf(a, "line")}`;
  if (a.dash === true) return "Dashed an arrow's line";
  if (a.dash === false) return "Made an arrow's line whole";
  if (own("text") && textOf(a, "text")) return `Wrote the words anew: ${textOf(a, "text")}`;
  return "Changed a thing where it is";
}

/** A kind of name, as the exchange counts it: "atom", "structure" - an arrow between atoms or an electron arrow an arrow, as a reaction arrow is. */
const NOUN: Record<string, readonly [string, string]> = {
  atom: ["atom", "atoms"],
  bond: ["bond", "bonds"],
  structure: ["structure", "structures"],
  arrow: ["arrow", "arrows"],
  relation: ["arrow", "arrows"],
  orbital: ["orbital", "orbitals"],
  plus: ['"+"', '"+" signs'],
  caption: ["set of words", "sets of words"],
  picture: ["picture", "pictures"],
  text: ["text", "texts"],
  pdf: ["PDF", "PDFs"],
  molecule: ["3D structure", "3D structures"],
  step: ["step", "steps"],
  set: ["set", "sets"],
  wire: ["wire", "wires"],
};

/** Names counted by kind, in words, joined as a sentence: "2 atoms and an arrow". None where it names none it counts. */
function namesCounted(v: unknown, orbitals: Orbitals = NONE): string {
  const names = Array.isArray(v) ? v : v && typeof v === "object" ? Object.keys(v) : [];
  const byKind = new Map<string, number>();
  for (const n of names) {
    if (typeof n !== "string") continue;
    const noun = NOUN[nameKind(n, orbitals)];
    if (noun) byKind.set(noun[0], (byKind.get(noun[0]) ?? 0) + 1);
  }
  const parts = [...byKind].map(([one, n]) => {
    const many = Object.values(NOUN).find((x) => x[0] === one)![1];
    return n === 1 ? `${/^[aeiou]/.test(one) ? "an" : "a"} ${one}` : `${n} ${many}`;
  });
  return parts.length <= 1 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

/** A group or a ring grown, as the exchange says it: what grew, and on what - a ring by its size, fused on a bond, joined to an atom, or with the atom in it. */
function growSaid(a: Args): string {
  const what = textOf(a, "group").normalize("NFKC").trim();
  const onBond = textOf(a, "id").startsWith("bond:");
  if (/^\d+$/.test(what)) return onBond ? `Fused a ring of ${what} on a bond` : `Joined a ring of ${what} to an atom`;
  const spiro = /^spiro\s*(\d+)$/i.exec(what);
  // (what it is asked for by - "spiro 5" - says not whether the atom was in a ring already: said so that it holds either way)
  if (spiro) return `Drew a ring of ${spiro[1]} through ${onBond ? "a bond" : "an atom"}`;
  return what ? `Joined ${what} to ${onBond ? "a bond" : "an atom"}` : "Grew a group";
}

/** What a `turn` did, said: by how far, or which way over. */
function turnSaid(a: Args): string {
  if (typeof a.over === "string" && ["left to right", "top to bottom"].includes(a.over)) return `Turned a structure over, ${a.over}`;
  if (typeof a.angle === "number" && Number.isFinite(a.angle)) return `Turned a structure by ${Math.round(a.angle * 10) / 10} degrees`;
  return "Turned a structure";
}

/** Where what a conversation sees lies, as its exchange says it: in its frame, or, where it sees the whole page (`page`), on that. */
const there = (page?: boolean) => (page ? "on the page" : "in the frame");

/**
 * What each entry of the table did, as the exchange says it (the table's `said`, conversation/table): what it is on the page - never
 * how Meno does it, nor a tool's or a thing's name. Its call itself is folded below. `page`, of a conversation of the whole page.
 */
export const SAID: Readonly<Record<string, (a: Args, orbitals?: Orbitals, page?: boolean) => string>> = {
  list: (_, __, page) => `Listed what lies ${there(page)}`,
  read: (a, orbitals = NONE, page) => `Read ${READ_KIND[nameKind(textOf(a, "id"), orbitals)] ?? "a thing"} ${there(page)}${Object.prototype.hasOwnProperty.call(FORM_SAID, textOf(a, "as")) ? ` as ${FORM_SAID[textOf(a, "as")]}` : ""}`,
  search: (a) => (a.how === "matches" ? `Looked for structures with the pattern ${textOf(a, "smarts")}` : a.how === "holds" ? `Looked for structures holding ${textOf(a, "smiles")}` : `Looked for ${textOf(a, "smiles")}`),
  // (of what is named as an arrow on atoms is, an orbital free on the page alone is looked at by itself)
  look: (a, _, page) => a.question !== undefined ? "Looked at a structure as its PDF prints it" : `Looked at ${a.id === undefined ? (page ? "the page" : "the frame") : `${READ_KIND[textOf(a, "id").replace(/^relation:.*/, "orbital").split(":")[0]] ?? "a thing"} ${there(page)}`}${a.names === true ? ", each atom named" : ""}`,
  ask: (a) => `Asked you to pick an atom: ${textOf(a, "question")}`,
  "put structure": (a) => `Put down ${textOf(a, "smiles")}`,
  "put arrow": () => "Put down an arrow",
  "put plus": () => 'Put down a "+"',
  "put text": (a) => `Put down a text${textOf(a, "name") ? `, ${textOf(a, "name")}` : ""}`,
  "put step": (a) => `Added a step${textOf(a, "kind") ? `: ${textOf(a, "kind")}` : ""}`,
  "put wire": () => "Wired a set to a step",
  "put procedure": (a) => `Put down a procedure${textOf(a, "name") ? `: ${textOf(a, "name")}` : ""}`,
  "put arrow between atoms": () => "Drew an arrow between atoms",
  "put electron arrow": (a) => (a.head === "fishhook" ? "Drew an electron arrow, a fishhook" : "Drew an electron arrow"),
  "put orbital": (a) => (textOf(a, "orbital") ? `Drew ${/^s(p\d?)?$/.test(textOf(a, "orbital")) ? "an" : "a"} ${textOf(a, "orbital")} orbital` : "Drew an orbital"),
  "put words": (a) => (textOf(a, "text") ? `Wrote words: ${textOf(a, "text")}` : "Wrote words"),
  "put 3D structure": (a) => (a.stereoisomers === "all" ? "Made each stereoisomer of a structure in 3D" : "Made a structure in 3D"),
  "put compounds as a set": (a) => (Array.isArray(a.numbers) && a.numbers.length === 1 ? "Put a compound of a PDF in a set" : "Put compounds of a PDF in a set"),
  "put structure from a figure": (a) => (textOf(a, "from").startsWith("picture:") ? "Read a structure from a picture" : "Read a structure from a figure in a PDF"),
  "change set": setSaid,
  "change delete": (a, orbitals = NONE, page) => `Deleted ${namesCounted(a.ids, orbitals) || `things ${there(page)}`}`,
  "change move": (a, _, page) => `Moved ${namesCounted(a.ids ?? a.places, relationsOf(a.ids)) || `things ${there(page)}`}`,
  "change turn": turnSaid,
  "change layer": (a) => `${a.to === "back" ? "Sent" : "Brought"} ${namesCounted(a.ids) || "things"} to the ${a.to === "back" ? "back" : "front"}`,
  "change rewrite": () => "Rewrote a structure",
  "change clean_up": (a) => {
    const names = Array.isArray(a.ids) ? a.ids.filter((n): n is string => typeof n === "string") : [];
    if (names.length && names.every((n) => n.startsWith("structure:"))) return names.length === 1 ? "Cleaned up a structure" : `Cleaned up ${names.length} structures`;
    return "Cleaned up part of the drawing";
  },
  "change number": () => "Numbered the compounds",
  "change grow": growSaid,
  // (how many of a step's questions, or a set's, it answered, of whichever kind they are: each question, answer and why stand on the step's own card)
  "change answer": (a) => {
    const all = Array.isArray(a.answers) ? (a.answers as ({ choice?: unknown } | null)[]) : [];
    const n = all.filter((x) => x?.choice != null).length;
    const open = all.length - n;
    const said = [...(n ? [`proposed ${n === 1 ? "an answer" : `answers to ${n} questions`}`] : []), ...(open ? [`left ${open === 1 ? "one" : open} open`] : [])];
    return `A ${textOf(a, "id").startsWith("set:") ? "set" : "step"} asked: ${said.length ? said.join(", ") : "not answered"}`;
  },
  // (asked by a session outside Meno alone, of its own place here: conversation/outside `joinedSaid`)
  joined: () => "Asked what it may do here",
};

/** The names a move names that only an orbital's can be: one free on the page alone is moved by its name. */
const relationsOf = (ids: unknown): Orbitals => new Set(Array.isArray(ids) ? ids.filter((n): n is string => typeof n === "string" && n.startsWith("relation:")) : []);

/** Which of the names a call names are orbitals', as its answer tells: the one read or set, or those deleted. */
function orbitalsOf(c: ToolCall, answer: unknown): Orbitals {
  const a = answer && typeof answer === "object" ? (answer as { kind?: unknown; orbitals?: unknown }) : null;
  if (a?.kind === "orbital" && typeof c.args?.id === "string") return new Set([c.args.id]);
  return Array.isArray(a?.orbitals) ? new Set(a.orbitals.filter((n): n is string => typeof n === "string")) : NONE;
}

/** What a tool call did, said as what it is on the page - never how Meno does it: its call itself folded below. */
export const callSaid = (c: ToolCall, answer?: unknown): string => callSaidOf(c, answer, false);

/** The same, of a conversation of the whole page (`page`) or of one in its frame. */
function callSaidOf(c: ToolCall, answer: unknown, page?: boolean): string {
  const name = entryName(c);
  return name && Object.prototype.hasOwnProperty.call(SAID, name) ? SAID[name](c.args ?? {}, orbitalsOf(c, answer), page) : "Asked for something Meno does not do";
}

/** A file's form, as the exchange says what a thing was read as (`read` in a form, conversation/written). */
export const FORM_SAID: Readonly<Record<string, string>> = { molfile: "a molfile", sdf: "an SD file", xyz: "an XYZ file", svg: "an SVG picture" };

/** A thing by its kind, as the exchange says it. */
export const READ_KIND: Readonly<Record<string, string>> = { structure: "a structure", molecule: "a molecule", picture: "a picture", text: "a text", pdf: "a PDF", arrow: "an arrow", relation: "an arrow", orbital: "an orbital", plus: 'a "+"', caption: "words", set: "a set", step: "a step" };

/** The thing a call named, by its kind, as a refusal says it to the person: "the structure", "the words" - never its name. */
export const theSaid = (kind: string): string => `the ${(READ_KIND[kind] ?? "a thing").replace(/^an? /, "")}`;

export { asSentence };

/** Why a change is refused where the conversation may not propose any, as the model is told it; and as the person reads it, whose switch it is. */
export const MAY_NOT_PROPOSE = "This conversation may not propose changes: \"May propose changes there\" is off. The person turns it on in the column, which a double-click on the conversation's card or tab opens";
const SWITCH_OFF = '"May propose changes there" is off. Double-click this conversation\'s card or tab to turn it on';

/**
 * A refusal as the person reads it: what was wrong, without the form that works after it - a call written out, which is the model's
 * alone (docs/CONVERSATIONS.md, *Seven tools, one table of commands*). Where the form ends a sentence of its own ("Write the label
 * anew: {...}"), that sentence goes with it.
 */
export function refusalSaid(why: string): string {
  if (why === MAY_NOT_PROPOSE) return SWITCH_OFF;
  // (what is quoted in it - a name, a label - is no part of its sentences: a "{" or a ". " in one is no form, nor a sentence's end)
  const bare = why.replace(/"(?:[^"\\]|\\.)*"/g, (q) => "-".repeat(q.length));
  const at = bare.indexOf("{");
  if (at < 0) return why;
  const end = bare.slice(0, at).lastIndexOf(". ");
  const kept = why.slice(0, end >= 0 ? end : at).replace(/(?:\s*(?:[:,]|\b(?:as|or)\b))+\s*$/, "").trim();
  return kept || "Refused";
}

/** What a refused call's line begins with, in the column and on the card: that it was not done - as *Not waiting* says a code refused. */
export const NOT_DONE = "Not done";

/** What is said of a call that failed once it had changed the page: neither done, nor not made - the change is there to keep or discard. */
export const PART_WAY = "Stopped part way: some of it may have been made";

/**
 * A call's line in the exchange, the card's and the column's alike: what it did, and what came of it - or, refused, that it was not
 * done and why, never what it would have done, which reads as done (`callSaid` says each in the past: "Gave an atom a charge of +1").
 * `page`, of a conversation of the whole page: here and in what follows, it is said to lie on the page, never in a frame.
 */
export function callLine(c: ToolCall, answer?: Extract<Said, { by: "tool" }>, page?: boolean): string {
  if (!answer) return callSaidOf(c, undefined, page);
  // (a move of which part stayed: what did move, and that the rest did not)
  const stayed = answer.ok && notMoved(answer);
  const did = stayed ? { ...c, args: { ...c.args, ids: (answer.answer as { moved?: unknown }).moved } } : c;
  return answer.ok ? `${callSaidOf(did, answer.answer, page)} · ${answerLine(answer, page)}` : answerLine(answer, page);
}

/** What of a move stayed where it was, counted in words: "an atom". None where all of it moved. */
const notMoved = (s: Extract<Said, { by: "tool" }>): string => (s.tool === "change" ? namesCounted((s.answer as { notMoved?: unknown } | null)?.notMoved) : "");

/** How a tool's answer is shown in the exchange: what came of it, in a line - its data folded below; refused, that it was not done and why. */
export function answerLine(s: Extract<Said, { by: "tool" }>, page?: boolean): string {
  if (!s.ok) {
    // (never "Not done" of what may be there)
    if (s.answer === PART_WAY) return PART_WAY;
    const why = typeof s.answer === "string" ? refusalSaid(s.answer) : "";
    return why && why !== "Refused" ? `${NOT_DONE}: ${why}` : NOT_DONE;
  }
  const a = s.answer as Record<string, unknown> | null;
  if (s.tool === "ask" && a) return typeof a.atom === "string" ? "You picked an atom" : "You picked none";
  if (s.tool === "list" && a && Array.isArray(a.things)) return `${a.things.length === 1 ? "One thing" : `${a.things.length} things`} ${there(page)}`;
  if (s.tool === "search" && a && Array.isArray(a.found)) return a.found.length === 1 ? "One found" : `${a.found.length} found`;
  if (notMoved(s)) return `Could not be moved: ${notMoved(s)}`;
  // (a look: its picture, by its size)
  if (s.tool === "look" && s.picture) return `A picture, ${s.picture.width} by ${s.picture.height} pixels`;
  // (a thing read in a form: the file it is, by its length - its text the model's, copied as JSON on asking)
  const form = written(s);
  if (form) return `${form.said[0].toUpperCase()}${form.said.slice(1)}, ${form.chars.toLocaleString("en-US")} characters`;
  return "Done";
}


/** A picture as the send log says it, on a line of its own: its size, in pixels and bytes, and the things it showed. */
export function pictureSentLine(p: SentPicture): string {
  const size = p.bytes < 1024 ? `${p.bytes} bytes` : `${Math.round(p.bytes / 1024)} KB`;
  return `and a picture, ${p.width} by ${p.height} pixels (${size})${p.of.length ? ` · ${p.of.join(", ")}` : ""}`;
}

/** A thing read in a form, as its answer gives it (conversation/written): the form, in words, and how long its text is - none where the answer is no such. */
function written(s: Extract<Said, { by: "tool" }>): { said: string; chars: number } | null {
  const a = s.answer as { as?: unknown; text?: unknown } | null;
  return s.tool === "read" && s.ok && a && typeof a.text === "string" && typeof a.as === "string" && Object.prototype.hasOwnProperty.call(FORM_SAID, a.as) ? { said: FORM_SAID[a.as], chars: a.text.length } : null;
}

/** A thing on the page by its id ("structure:3"), as the exchange says it: "a structure". */
const thingSaid = (id: unknown) => (typeof id === "string" ? (READ_KIND[id.split(":")[0]] ?? "a thing") : "a thing");

/** A count of things, in words: "one atom", "3 atoms". */
const counted = (n: number, one: string, many = `${one}s`) => (n === 1 ? `one ${one}` : `${n} ${many}`);

/** The fields of what is read that a reader is told, by what each is called in words: any other is the model's alone, never shown. */
const FIELD_WORDS: Record<string, string> = { formula: "Formula", name: "Name", kind: "Kind", by: "By", ran: "Ran" };

/** Things by name ("structure:3"), counted by kind in words: "2 structures, one molecule". */
const kindsCounted = (names: readonly unknown[]) => {
  const byKind = new Map<string, number>();
  for (const n of names) {
    const noun = thingSaid(n).replace(/^an? /, "");
    byKind.set(noun, (byKind.get(noun) ?? 0) + 1);
  }
  // (words counted as sets of words: "one set of words", never "one words")
  return [...byKind].map(([noun, n]) => (noun === "words" ? counted(n, "set of words", "sets of words") : counted(n, noun))).join(", ");
};

/** What went with a deletion, counted in words: "an arrow between atoms, 2 compound numbers". */
function goneCounted(xs: readonly unknown[]): string {
  const NOUNS: Record<string, readonly [string, string]> = {
    "arrow between atoms": ["an arrow between atoms", "arrows between atoms"],
    "electron arrow": ["an electron arrow", "electron arrows"],
    orbital: ["an orbital", "orbitals"],
    number: ["a compound number", "compound numbers"],
    words: ["words", "words"],
    "an arrow to an atom outside the frame went with it": ["an arrow to an atom outside the frame", "arrows to atoms outside the frame"],
    "words outside the frame went with it": ["words outside the frame", "words outside the frame"],
    set: ["a set", "sets"],
    wire: ["a wire", "wires"],
  };
  const byWhat = new Map<string, number>();
  for (const x of xs) {
    const o = x && typeof x === "object" ? (x as { kind?: unknown; number?: unknown }) : null;
    // (a workflow's set or wire, by its name: by its kind)
    const named = typeof x === "string" ? /^(set|wire):\d+$/.exec(x) : null;
    const what = named ? named[1] : typeof x === "string" ? x : o?.number ? "number" : typeof o?.kind === "string" ? o.kind : "words";
    if (NOUNS[what]) byWhat.set(what, (byWhat.get(what) ?? 0) + 1);
  }
  return [...byWhat].map(([what, n]) => (n === 1 || NOUNS[what][0] === NOUNS[what][1] ? NOUNS[what][0] : `${n} ${NOUNS[what][1]}`)).join(", ");
}

/** What reads otherwise now, in words - how many, and what they read - never which, by name. */
function readsSaid(key: string, v: unknown): string | null {
  if (!v || typeof v !== "object") return null;
  const now = Object.values(v as Record<string, unknown>).map(String);
  if (!now.length) return null;
  const [one, many] = ({ centres: ["A centre now reads", "centres now read"], doubles: ["A double bond now reads", "double bonds now read"], hydrogens: ["An H now reads", "H's now read"], labels: ["A label now reads", "labels now read"] } as Record<string, [string, string]>)[key];
  return now.length === 1 ? `${one} ${now[0]}` : `${now.length} ${many} ${now.join(", ")}`;
}

/** What one field of what was read says, in words: none where it says nothing a reader takes, or is not one a reader is told. */
function fieldSaid(key: string, v: unknown, page?: boolean): string | null {
  if (v == null || v === "") return null;
  switch (key) {
    case "atoms":
      return Array.isArray(v) ? counted(v.length, "atom") : typeof v === "string" ? v : null;
    case "bonds":
      return Array.isArray(v) ? counted(v.length, "bond") : null;
    case "smiles":
      return `SMILES ${String(v)}`;
    case "frames":
      return Number(v) > 1 ? counted(Number(v), "frame") : null;
    case "text":
      return String(v).length > 200 ? `${String(v).slice(0, 200)}…` : String(v);
    case "running":
      return v === true ? "Running" : null;
    case "energies": {
      const o = v as { values?: unknown; unit?: unknown };
      return Array.isArray(o.values) ? `${counted(o.values.length, "energy", "energies")}, in ${String(o.unit ?? "")}`.trim() : null;
    }
    case "rows":
      // (a set's rows it sees, by kind)
      return Array.isArray(v) ? (v.length ? `${page ? "On the page" : "In the frame"}: ${kindsCounted(v)}` : `None ${there(page)}`) : null;
    case "notShown":
      // (what a structure put down marks that its drawing does not show - a trigonal bipyramid, an octahedron's hand - said to the
      //  person as it is to the session that put it down)
      return Array.isArray(v) && v.length ? v.map((x) => String(x).charAt(0).toUpperCase() + String(x).slice(1)).join(". ") : null;
    case "notInSmiles":
      return Array.isArray(v) && v.length ? `Not written in the SMILES: the stereo at ${counted(v.length, "place")}` : null;
    case "compounds":
      return Array.isArray(v) ? counted(new Set(v.map((c) => (c as { number?: unknown } | null)?.number)).size, "compound") : null;
    case "compoundsFrom":
      return `From ${String(v)}`;
    case "alsoDeleted":
      return Array.isArray(v) && v.length ? `With it: ${namesCounted(v)} left with no bond` : null;
    case "removed":
      return Array.isArray(v) && v.length ? `Went with it: ${goneCounted(v)}` : null;
    case "retied":
      return Array.isArray(v) && v.length ? `${v.length === 1 ? "Words now stand" : `${v.length} sets of words now stand`} by another atom of their structure` : null;
    case "left":
      return Array.isArray(v) ? (v.length ? `Left: ${v.map((x) => `SMILES ${String((x as { smiles?: unknown } | null)?.smiles ?? "")}`).join("; ")}` : null) : null;
    case "pieces":
      return Array.isArray(v) && v.length ? `Now in ${v.length === 2 ? "two" : v.length}: ${v.map((x) => `SMILES ${String((x as { smiles?: unknown } | null)?.smiles ?? "")}`).join("; ")}` : null;
    case "centres":
    case "doubles":
    case "hydrogens":
    case "labels":
      return readsSaid(key, v);
    case "leftToPerson": {
      // (what of a procedure's steps it put down is the person's to set: each option's label, and the step's kind where it is said)
      const labels = Array.isArray(v) ? v.flatMap((x) => ((x as { options?: unknown } | null)?.options as unknown[] | undefined) ?? []).map(String) : [];
      return labels.length ? `Left for you to set: ${[...new Set(labels)].join(", ")}` : null;
    }
    case "options": {
      const parts = Object.entries(v as Record<string, unknown>).filter(([, x]) => x != null && typeof x !== "object").map(([k, x]) => `${k} ${String(x)}`);
      return parts.length ? `Options: ${parts.join(", ")}` : null;
    }
    default:
      return FIELD_WORDS[key] && typeof v !== "object" ? `${FIELD_WORDS[key]}: ${String(v)}` : null;
  }
}

/**
 * What a call found, as the exchange shows it unfolded: in Meno's words, a
 * row each - each thing listed by what it is, what was read field by field,
 * what was found by what it is - never the call as it went to the model
 * (that is copied, as JSON, on asking). None where there is nothing more
 * to say than its line.
 */
export function foundRows(s: Extract<Said, { by: "tool" }> | undefined, page?: boolean): string[] {
  if (!s?.ok) return [];
  const a = s.answer;
  if (typeof a === "string") return a ? [a] : [];
  if (!a || typeof a !== "object" || Array.isArray(a)) return [];
  // (a file's text: said on its line, by its length - never shown as rows, which would be its first lines cut)
  if (written(s)) return [];
  const o = a as Record<string, unknown>;
  if (Array.isArray(o.things)) {
    const rows = o.things.map((t) => (t && typeof (t as { line?: unknown }).line === "string" ? (t as { line: string }).line : thingSaid((t as { id?: unknown } | null)?.id)));
    return typeof o.more === "number" && o.more > 0 ? [...rows, `and ${o.more} more`] : rows;
  }
  if (s.tool === "look" && Array.isArray(o.shows)) {
    // (what the picture shows, by kind; what in the frame it does not; and the picture itself where it is kept)
    const notShown = (o.notShown as { ids?: unknown } | undefined)?.ids;
    return [
      // (an orbital free on the page, the one thing named as an arrow on atoms is that a picture shows by itself)
      `Shows ${kindsCounted(o.shows.map((n) => (typeof n === "string" ? n.replace(/^relation:/, "orbital:") : n)))}`,
      ...(Array.isArray(notShown) && notShown.length ? [`Not drawn in it: ${kindsCounted(notShown)}`] : []),
      ...(typeof o.names === "string" ? ["Each atom's name drawn beside it as its number"] : []),
      ...(s.picture ? [] : ["The picture is not kept with the file"]),
    ];
  }
  if (Array.isArray(o.found)) {
    // (what was found, by what it is, counted: "2 structures")
    const byKind = new Map<string, number>();
    for (const id of o.found) byKind.set(thingSaid(id).replace(/^an? /, ""), (byKind.get(thingSaid(id).replace(/^an? /, "")) ?? 0) + 1);
    const rows = [...byKind].map(([noun, n]) => `${n === 1 ? "One" : n} ${n === 1 ? noun : `${noun}s`} found`);
    if (Array.isArray(o.couldNotTell) && o.couldNotTell.length) rows.push(`Could not tell for ${counted(o.couldNotTell.length, "structure")}`);
    if (typeof o.notLookedAt === "number" && o.notLookedAt > 0) rows.push(`${counted(o.notLookedAt, "thing")} not looked at`);
    return rows;
  }
  return Object.entries(o).flatMap(([k, v]) => {
    const said = fieldSaid(k, v, page);
    return said ? [said] : [];
  });
}

/** A call and what came of it, as JSON - as it went to the model and came back: copied on asking, never shown. */
export function callJson(call: ToolCall, answer?: Extract<Said, { by: "tool" }>): string {
  return JSON.stringify({ call: { tool: call.tool, ...(call.args ? { args: call.args } : {}) }, ...(answer ? { answer: { ok: answer.ok, answer: answer.answer } } : {}) }, null, 2);
}

/** A row of the exchange: a thing said, or a call the model made with the answer it had - one line each. */
export type ExchangeRow = { kind: "said"; said: Said } | { kind: "call"; call: ToolCall; answer?: Extract<Said, { by: "tool" }> };

/**
 * What was said, as the exchange shows it: the model's words, then each
 * call it made paired with its answer - the answers come after its calls,
 * in their order - and the rest as it was said.
 */
export function exchangeRows(said: readonly Said[]): ExchangeRow[] {
  const rows: ExchangeRow[] = [];
  for (let k = 0; k < said.length; k++) {
    const s = said[k];
    if (s.by === "tool") {
      rows.push({ kind: "said", said: s });
      continue;
    }
    if (s.by !== "model") {
      rows.push({ kind: "said", said: s });
      continue;
    }
    if (s.text) rows.push({ kind: "said", said: s });
    for (const call of s.calls ?? []) {
      const next = said[k + 1];
      if (next?.by === "tool") {
        rows.push({ kind: "call", call, answer: next });
        k++;
      } else rows.push({ kind: "call", call });
    }
  }
  return rows;
}

/** A reply's words so far, by paragraph - each with the blank line that ends it - so that what is shown of them grows at its end alone. */
export const heardParagraphs = (text: string): string[] => text.split(/(?<=\n\n)/);
