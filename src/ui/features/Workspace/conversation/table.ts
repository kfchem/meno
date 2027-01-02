/**
 * The one table of a conversation's commands (docs/CONVERSATIONS.md, *One table of commands*). Seven tools - `list`, `read`, `search`,
 * `look`, `ask`, `put` and `change` - few verbs, the name given (`atom:12`, `bond:7`, `structure:12`) saying what a verb acts on;
 * `put` by what it puts (`what`), `change` by how (`command`). Each command is one entry:
 * - its name, and the right it needs: *may read*, or *may propose changes*;
 * - what it takes: the form of its arguments, a JSON Schema (conversation/takes), checked by Meno whatever a plugin sent;
 * - what it does, when to use it, and when to use another instead: what a model is told of it;
 * - its plan: its arguments checked against the page and the scope as they are now, giving a plan or a refusal in words - it may
 *   wait, and changes nothing; a reading command's plan is its answer;
 * - its making: the plan made through the page's own call, at once, inside the turn's change set - refused where the page changed
 *   since the plan; what it changed of a drawing is lit (`lit`) till kept or discarded;
 * - its line in the exchange (`said`, conversation/said).
 *
 * The tools a model is given are written from these entries (`toolsFor`), so that what it is told and what Meno checks cannot drift
 * apart. A command never holds chemistry or drawing rules of its own: it ends in the call a person's own menu or key ends in.
 */
import type { WorkspaceDocument } from "../document";
import type { EditorState } from "../store/types";
import { questionOf, pickAnswered, type AskCalls } from "./ask";
import { CHARGE_MOST, DRAWN_KINDS, ORDERS, makeStructure, makeText, planArrow, planPlus, planStep, planStructure, planText, planWire, type Changed, type PageCalls, type Planned } from "./change";
import {
  ARROW_KINDS,
  ARROW_LENGTHS,
  HEAD_WORDS,
  HEADS_WORDS,
  LINE_WORDS,
  SET_EXAMPLES,
  NUMBER_FROM_MOST,
  WORDS_MOST,
  makeAnySet,
  makeNumber,
  makeOrbital,
  makeRelation,
  makeWords,
  planAnySet,
  planLink,
  planNumber,
  planOrbital,
  planPush,
  planWords,
  type AnySetPlan,
  type NumberPlan,
  type OrbitalPlan,
  type RelationPlan,
  type WordsPlan,
} from "./marks";
import { ATOM_ORBITALS, BOND_ORBITALS, ORBITAL_LEAST, ORBITAL_MOST } from "../../../../lib/chem/orbitals";
import { makeDelete, makeMove, makeTurn, NAMES_MOST, OVER, planDelete, planMove, planTurn, type DeletePlan, type MovePlan, type TurnPlan } from "./deleteMoveTurn";
import { LAYER_EXAMPLE, LAYERS, makeLayer, planLayer, type LayerPlan } from "./layer";
import { makeRewrite, planRewriteOffThread, REWRITE_EXAMPLE, type RewritePlan } from "./rewrite";
import { GROUP_KINDS, GROW_EXAMPLE, makeGrow, planGrow, type GrowPlan } from "./grow";
import { CLEAN_UP_EXAMPLE, CLEAN_UP_FIELDS, CLEAN_UP_OPTIONS_SAID, makeCleanUp, planCleanUp, type CleanUpPlan } from "./cleanUp";
import { make3dPut, MADE3D_EXAMPLE, MAKING_3D, ONE_EXAMPLE, plan3d, type Made3DPlan } from "./made3d";
import { FIGURE_EXAMPLE, figureWorking, makeFigure, planFigure, REGION_EXAMPLE, type FigurePlan } from "./figure";
import { COMPOUNDS_EXAMPLE, makeCompounds, planCompounds, readAwhile, type CompoundsPlan } from "./compounds";
import { makeRows, planRows, rowLooked, rowsRead } from "./rowsQuestions";
import { ANSWER_EXAMPLE, makeAnswer, planAnswer, QUESTIONS_MOST, questionsRead, questionsReady, questionsThing, type AnswerPlan } from "./questions";
import { CHECKED } from "../workflow/answers";
import { WHY_MOST } from "../workflow/asked";
import { makeProcedure, planProcedure, PROCEDURE_EXAMPLE, type ProcedurePlan } from "./procedure";
import { withStepsGone } from "./changesSaid";
import { SAID, SELECTOR } from "./said";
import { inScope, SEEN_KINDS, seenId, type Scope, type Selected } from "./scope";
import { search, searchAsked, searchMatching, type Found } from "./search";
import { argumentsOf, formRefusal, type Form } from "./takes";
import { thingsTold } from "./thingsTold";
import { callTool, COMPOUNDS_MOST, type View3D } from "./tools";
import { FORMS, type Conversation, type FileForm, type Look, type Picture, type ToolCall, type Write } from "./types";

/** The seven tools, in the order a model is given them. */
export const TOOL_NAMES = ["list", "read", "search", "look", "ask", "put", "change"] as const;
export type ToolName = (typeof TOOL_NAMES)[number];

/** A command's arguments, as a model gives them. */
export type Args = Record<string, unknown>;

/** A thing of the page an answer gave, by its id and how many characters of it (the send log). */
export type Gave = { id: string; chars: number };

/** What a command is called with: the page as it is at each moment, the conversation's scope then, the page's own calls, and a look. */
export type Context = {
  page: () => WorkspaceDocument;
  scope: () => Scope;
  conversation: number;
  calls: PageCalls & Partial<AskCalls>;
  /** A picture of the scope, or of one thing in it, as Export draws it: given where the conversation's model is given pictures. */
  look?: Look;
  /** One thing in the scope as a file's text, as Export writes it: what `read` in a form calls. */
  write?: Write;
  /** What the person has selected now, as the page holds it: what `list` gives of it inside the frame - never outside. */
  selected?: () => Selected;
  /** Whether the person has stopped the conversation: then no call is made, and one that waited gives and makes nothing (conversation/turn `answer`). */
  stopped?: () => boolean;
  /** The turn's end - the person's Stop: what a command that waits on a program lets it go by, as the person's Stop lets theirs go. */
  signal?: AbortSignal;
  /** What lies on the page, each by its box as the page measures it (utils/freePlace `pageBoxes`): what a thing put down keeps clear of. */
  boxes?: () => { x0: number; y0: number; x1: number; y1: number }[];
  /** How the page shows its molecules in 3D now - each one's turn and the frame it shows (conversation/tools `View3D`): what `read` gives of them, and `set` turns and shows from. */
  view?: () => View3D;
  /** The passes its Repeats are going through now: one goes round, and the steps it holds run, between two of their runs too (workflow/leaves `runningSteps`). */
  passes?: () => EditorState["repeatPasses"];
};

/**
 * A reading command's answer: what it found - the things of the page it gave, a picture it made - or why not. `none`: the person was
 * asked and answered none, and nothing of the page is in it - the one answer still given where they stopped the conversation meanwhile.
 */
export type Answered = { ok: true; answer: unknown; gave?: Gave[]; things?: string[]; picture?: Picture; none?: true } | { ok: false; why: string };

type Common = {
  tool: ToolName;
  /** Its command, for `put` and `change`: the value of the tool's `what` or `command`. */
  command?: string;
  takes: Form;
  does: string;
  /** Its form, as a call that works: what a refusal ends with. */
  example: string;
  /** A call that works with one argument, by the argument: what a refusal about that argument ends with, where it is not `example`'s. */
  examples?: Readonly<Record<string, string>>;
  said: (args: Args) => string;
  /** What the card says while its plan waits on a program - "Making the 3D structure…" - in the words the person's own action says it with. */
  working?: (args: Args) => string;
};

/** A command that reads: its plan is its answer, and it changes nothing. `offered`: whether it is given to a conversation whose model is given pictures or not. */
export type ReadEntry = Common & { right: "read"; offered?: (o: { looks: boolean }) => boolean; plan: (c: Context, args: Args) => Answered | Promise<Answered> };

/** A command that changes the page: a plan, then its making. */
export type ChangeEntry<P = never> = Common & { right: "propose"; plan: (c: Context, args: Args) => Planned<P> | Promise<Planned<P>>; make: (c: Context, plan: P) => Changed };

export type Entry = ReadEntry | ChangeEntry<never>;

/** An entry by its name, as the exchange and the tests name it: "read", "put structure", "change set". */
export const entryNameOf = (e: Pick<Common, "tool" | "command">) => (e.command ? `${e.tool} ${e.command}` : e.tool);

const object = (properties: Record<string, Form>, required: readonly string[] = []): Form => ({ type: "object", properties, required, additionalProperties: false });
const text = (maxLength?: number, description?: string): Form => ({ type: "string", ...(maxLength ? { maxLength } : {}), ...(description ? { description } : {}) });
// (its sorts of name after a sentence of its own: the card says the first, never a name - said `refusalSaid`)
const NAME = text(200, "A name as list and read give it. A kind and a number: structure:12, atom:12, bond:7, step:3");
// ("from", as each command of put that takes it reads it: the model is given one "from" for them all, so each is said)
const FROM = text(200, 'A name as list and read give it. For "wire", a set: set:3; for "arrow between atoms", an atom or the H\'s written in its label: atom:3, atom:12/h; for "electron arrow", an atom or a bond: atom:3, bond:7; for "structure from a figure", a picture, picture:2, or a region of a PDF\'s page as read gives a compound\'s figure, pdf:<SHA-256>/<page>/<left>,<top>,<right>,<bottom>');
// ("of", as each command of put that takes it reads it: the model is given one "of" for them all, so each is said)
const OF = text(200, 'A name as list and read give it. For "words" and "3D structure", a structure or any of its atoms: structure:12, atom:4; for "compounds as a set", a PDF: pdf:2');
// ("to", as each command of put that takes it reads it: the model is given one "to" for them all, so each is said)
const TO = text(200, 'A name as list and read give it. For "wire", a step: step:7; for "arrow between atoms", an atom or the H\'s written in its label: atom:11, atom:12/h; for "electron arrow", an atom, a bond, or the gap between two atoms where a bond forms: atom:7, bond:7, gap:3-9');
// ("options", as each command of change that takes it reads it: the model is given one "options" for both, so each is said)
const OPTIONS: Form = { type: "object", description: `Options by name. For "set", a step's, checked as its card checks them; for "clean_up", one Clean-up's, ${CLEAN_UP_FIELDS}, each as clean_up says` };
const AT: Form = { type: "object", description: 'A place on the page, as read gives places: {"x": 12.5, "y": 8}' };
const one = (v: string): Form => ({ type: "string", enum: [v] });
const NAMES: Form = { type: "array", items: text(200), minItems: 1, maxItems: NAMES_MOST, description: "Names as list and read give them. Each a kind and a number: structure:12, atom:12, bond:7, arrow:2, step:3, wire:14" };

/** A change entry, its plan's type kept between its plan and its making. */
const changing = <P>(e: ChangeEntry<P>): ChangeEntry<never> => e as unknown as ChangeEntry<never>;

const offeredNow = (e: Entry, looks: boolean) => e.right !== "read" || !e.offered || e.offered({ looks });

/** `read` in a form: the thing's text, as Export writes its file, and that thing given - by its own name, and what the text holds. */
async function writtenRead(c: Context, id: string, as: FileForm): Promise<Answered> {
  if (!c.write) return { ok: false, why: "Nothing is written as a file here: read it as it is" };
  const w = await c.write(c.scope(), id, as);
  return w.ok ? { ok: true, answer: w.answer, gave: [{ id: w.answer.ref, chars: JSON.stringify(w.answer).length }], things: w.things } : { ok: false, why: w.why };
}

/** The rows of the table, in the order a model is told them. */
export const TABLE: readonly Entry[] = [
  {
    tool: "list",
    right: "read",
    takes: object({}),
    does: "What lies in the conversation's scope: each thing's name (structure:12, molecule:3), its kind, and a line of what it is - and what of it the person has selected, by name (selected), where they have selected any. Use it first, to see what is there. Takes nothing.",
    example: "{}",
    plan: (c) => {
      const a = callTool(c.page(), c.scope(), { tool: "list" }, c.selected?.());
      if (!a.ok) return { ok: false, why: a.why };
      // (what it gives, no more: its first things, where more lie there - and what is selected of the rest, by name)
      const { things, selected } = a.value as { things: { id: string; line: string }[]; selected?: string[] };
      const given = new Set(things.map((t) => t.id));
      const besides = thingsTold(c.page(), c.scope(), selected).filter((id) => !given.has(id));
      return { ok: true, answer: a.value, gave: [...things.map((t) => ({ id: t.id, chars: t.line.length })), ...besides.map((id) => ({ id, chars: id.length }))] };
    },
    said: SAID.list,
  },
  {
    tool: "read",
    right: "read",
    takes: object({ id: NAME, as: { type: "string", enum: [...FORMS] } }, ["id"]),
    does: [
      `One thing in full, by its name as list gives it ({"id": "molecule:3"}); a structure by any of its atoms. Kinds: ${SEEN_KINDS.join(", ")}. Use it before changing a thing.`,
      "A structure gives each atom and bond by its lasting name (atom:12, bond:7; the H's in an atom's label atom:12/h),",
      "what is drawn (each label, each wedge and its narrow end), Meno's R or S and E or Z, how the groups at an atom of five or six stand (arrangement),",
      "its SMILES with its atoms in the order written (smilesOrder), and what the SMILES does not write (notInSmiles);",
      "and its mapped SMILES (mappedSmiles), each atom mapped by its name - [CH3:12] is atom:12, a drawn H [H:15], a label standing for a group [*:9] - ready to edit for rewrite.",
      "A set gives its rows by name; a PDF its compounds' numbers with regions of its pages (pdf:<SHA-256>/<page>/<left>,<top>,<right>,<bottom>).",
      "A molecule in 3D gives its atoms in their order, numbered from 1 as measure names them, how it is turned (turn, a quaternion [x, y, z, w]), the frame it shows of how many (frame, frames), its measures with their values in that frame, and the pairs of atoms marked as joined by a forming bond (forming).",
      'A step whose questions the person handed to you gives them (questions): each by its name, the row it is about, what is open in it and its choices, for "answer" - a stereoisomer by its SMILES, with the R or S, E or Z it gives (stereo), each by the place of its atoms in that SMILES, counted from 1; an entry that matches by its name in its set, a map by the bonds it changes (is); "every" one, or "aside", the row set aside. With more than read gives at once (moreQuestions), answer those, then read again. Those answered already (answered) are given with the answer each has and whose it is ("person", or "conversation", proposed by one and kept): the person\'s, to go by, never yours to change.',
      `A set of a PDF's compounds whose rows to check the person handed to you gives them so too (questions): what the row is called in the PDF, why it is in doubt (open), its structure and the atoms in doubt, and the region of the PDF that is its figure, where that PDF lies in the frame. "${CHECKED}": it is as the figure has it. A number the PDF sets under several structures has each of them as a choice, with its own figure, or "every" one. Rows you do not see are only counted (unseen).`,
      "An arrow between atoms or an electron arrow (relation:5) gives its ends and where its middle lies; a reaction arrow its form, its words, and the structures at its tail and past its point;",
      "words what they say, where they lie, and the arrow or structure they go with. Colours as #rrggbb. An electron arrow shows electrons moving; an arrow between atoms holds no meaning",
      "of its own: what it says is in the chemist's words, if anywhere. An orbital (relation:6), lobes drawn on an atom or a bond, or on none, gives what it is on or where it lies (at), which orbital it is and the way its first lobe points: a drawing, nothing of the molecule.",
      'With "as", a structure or a molecule in 3D as a file\'s text, as Meno\'s Export writes that file: "molfile", "sdf", "xyz" or "svg", {"id": "structure:12", "as": "molfile"} -',
      "a drawing as a molfile, an SD file or an SVG picture; a molecule in 3D as an SD file, in 3D, an XYZ file or an SVG picture. Use it to hand a structure to another program.",
    ].join(" "),
    example: '{"id": "structure:12"}',
    examples: { as: '{"id": "structure:12", "as": "molfile"}' },
    plan: async (c, args) => {
      if (args.as !== undefined) return writtenRead(c, args.id as string, args.as as FileForm);
      await questionsReady(c.page(), c.scope(), c.conversation, args.id);
      let a = callTool(c.page(), c.scope(), { tool: "read", args }, undefined, c.view?.());
      if (!a.ok) return { ok: false, why: a.why };
      // (a PDF in scope: its pages read for their numbers first, as the person's Compounds as a set reads them - for a while - and
      //  read again)
      const ref = (a.value as { ref?: unknown }).ref;
      const pdf = typeof ref === "string" ? c.page().pdfs?.find((p) => seenId("pdf", p.id) === ref) : undefined;
      if (pdf) {
        await readAwhile(pdf);
        a = callTool(c.page(), c.scope(), { tool: "read", args }, undefined, c.view?.());
        if (!a.ok) return { ok: false, why: a.why };
      }
      // (a thing read by its own name, as its answer gives it: a structure named by any of its atoms is its lowest atom's)
      const name = String((a.value as { ref?: unknown }).ref ?? args.id);
      // (a step whose questions the person handed to this conversation: them too - held back once they are taken back)
      const questions = questionsRead(c.page(), c.scope(), c.conversation, name);
      const rows = questions ? null : rowsRead(c.page(), c.scope(), c.conversation, name);
      const value = questions || rows ? { ...(a.value as object), ...(questions ?? rows!.read) } : a.value;
      return { ok: true, answer: value, gave: [{ id: name, chars: JSON.stringify(value ?? null).length }], ...(questions ? { things: [name, questionsThing(Number(name.slice("step:".length)))] } : rows ? { things: [name, ...rows.things] } : {}) };
    },
    said: SAID.read,
  },
  {
    tool: "search",
    right: "read",
    takes: object({ smiles: text(2000), smarts: text(2000), how: { type: "string", enum: ["same", "holds", "matches"] } }, ["how"]),
    does: 'The structures in scope that are the compound a SMILES names, or hold it: {"smiles", "how": "same" | "holds"}; or that a SMARTS pattern is found in: {"smarts", "how": "matches"}, as {"smarts": "[NX3;H1]C=O", "how": "matches"} for an N-H beside a carbonyl. Use it to find a compound, a part or a pattern among the structures drawn.',
    example: '{"smiles": "c1ccccc1", "how": "holds"}',
    plan: async (c, args) => {
      const { smiles, smarts } = args as { smiles?: string; smarts?: string };
      const how = args.how as "same" | "holds" | "matches";
      const given = (f: Found | { why: string }) => ("why" in f ? { ok: false as const, why: f.why } : { ok: true as const, answer: f, gave: f.found.map((id) => ({ id, chars: id.length })) });
      if (how === "matches") {
        if (smarts === undefined || smiles !== undefined) return { ok: false, why: 'a search "matches" takes "smarts", a pattern, and no "smiles"' };
        return given(await searchMatching(c.page(), inScope(c.page(), c.scope()), smarts));
      }
      if (smiles === undefined || smarts !== undefined) return { ok: false, why: `a search "${how}" takes "smiles", and no "smarts": a pattern is asked with "how": "matches"` };
      // (its identities asked of the worker first: answering it then works none out on the drawing thread)
      await searchAsked(c.page(), inScope(c.page(), c.scope()), smiles, how);
      // (a search that stopped at its limit: it could not tell - never "no")
      return given(search(c.page(), inScope(c.page(), c.scope()), smiles, how));
    },
    said: SAID.search,
  },
  {
    tool: "look",
    right: "read",
    offered: ({ looks }) => looks,
    takes: object({ names: { type: "boolean" }, id: NAME, question: text(40), choice: text(200) }),
    does: [
      'A picture of what lies in the frame, as Export draws it: {"names": true} draws each atom\'s name beside it, as its number (12 for atom:12);',
      '"id" draws one thing in the frame alone - a structure, a molecule in 3D, an arrow with its words, a set\'s rows - with what of its own lies in the frame, {"id": "structure:12", "names": true}: where the frame is crowded.',
      '"question" gives instead the figure one of a set\'s questions is about, as its PDF prints it, {"id": "set:4", "question": "1k2j3-9x8y7"} - with a "choice" too where a number is under several structures: compare it with the structure read.',
      "Use it to see what the person sees - crowding, where things lie; not for chemistry: read gives that exactly.",
    ].join(" "),
    example: '{"names": true}',
    examples: { id: '{"id": "structure:12", "names": true}', question: '{"id": "set:4", "question": "1k2j3-9x8y7"}', choice: '{"id": "set:4", "question": "1k2j3-9x8y7", "choice": "row-2"}' },
    plan: async (c, args) => {
      if (!c.look) return { ok: false, why: 'There is no tool called "look"' };
      if (args.choice !== undefined && args.question === undefined) return { ok: false, why: '"choice" goes with a "question" of a set' };
      const seen = args.question !== undefined ? await rowLooked(c.page(), c.scope(), c.conversation, args) : await c.look(c.scope(), { names: args.names === true, ...(typeof args.id === "string" ? { id: args.id } : {}) });
      return seen.ok ? { ok: true, answer: seen.answer, things: seen.things, picture: seen.picture } : { ok: false, why: seen.why };
    },
    said: SAID.look,
  },
  {
    tool: "ask",
    right: "read",
    takes: object({ id: NAME, question: text(300) }, ["id", "question"]),
    does: [
      'A question put to the person by one structure in scope, answered by the atom they pick in it: {"id": "structure:12", "question": "..."}.',
      'Gives {"atom": "atom:14", "el": "O"} - the atom by the name read and put give it - or {"atom": null} where the person picks none.',
      "Only the person picks: ask where you cannot tell which atom they mean, or where the choice is theirs.",
    ].join(" "),
    example: '{"id": "structure:12", "question": "Which oxygen?"}',
    plan: async (c, args) => {
      const q = questionOf(c.page(), c.scope(), c.conversation, args);
      if ("why" in q) return { ok: false, why: q.why };
      // (the turn waits on the person's pick - Escape, or Stop, answers none - and reads it on the page as it is then)
      const picked = await c.calls.askPerson?.(q.asked);
      const got = pickAnswered(c.page(), c.scope(), q.asked, picked);
      return got.ok ? { ok: true, answer: got.answer, gave: got.gave, ...(got.none ? { none: true as const } : {}) } : { ok: false, why: String(got.answer) };
    },
    said: SAID.ask,
  },
  changing<Parameters<typeof makeStructure>[2]>({
    tool: "put",
    command: "structure",
    right: "propose",
    takes: object({ what: one("structure"), smiles: text(2000) }, ["what", "smiles"]),
    does: '"structure": a structure drawn from a SMILES by Meno, {"what": "structure", "smiles": "CCO"} - after the scheme\'s last piece, on its line, where there is room. Gives its name and its atoms\' names, in the order the SMILES writes them, and what its SMILES marks that the drawing does not show (notShown): a trigonal bipyramid\'s arrangement, an octahedron\'s hand. A racemate, or one hand of two not known which, is a SMILES with its centres named after it, counted from 0: "C[C@H](O)CC |&1:1|" is both hands, "|o1:1|" one or the other. A reaction SMILES, "CCO>>CC=O", is put down as a scheme on a line of its own, and gives its arrow and its structures too (reaction). A SMILES Meno does not read is refused with why, and where: (character 2).',
    example: '{"what": "structure", "smiles": "CCO"}',
    plan: (c, args) => planStructure(c.page(), c.scope(), args.smiles as string),
    make: (c, placed) => makeStructure(c.page, c.calls, placed),
    said: SAID["put structure"],
  }),
  changing<{ x: number; y: number; length: number }>({
    tool: "put",
    command: "arrow",
    right: "propose",
    takes: object({ what: one("arrow") }, ["what"]),
    does: '"arrow": a reaction arrow, after the scheme\'s last piece, {"what": "arrow"}.',
    example: '{"what": "arrow"}',
    plan: (c) => planArrow(c.page(), c.scope()),
    // (kept by its middle)
    make: (c, p) => ({ ok: true, value: { id: seenId("arrow", c.calls.addArrow(p.x, p.y, 0, p.length)) } }),
    said: SAID["put arrow"],
  }),
  changing<{ x: number; y: number }>({
    tool: "put",
    command: "plus",
    right: "propose",
    takes: object({ what: one("plus") }, ["what"]),
    does: '"plus": a "+", likewise, {"what": "plus"}.',
    example: '{"what": "plus"}',
    plan: (c) => planPlus(c.page(), c.scope()),
    make: (c, p) => ({ ok: true, value: { id: seenId("plus", c.calls.addPlus(p.x, p.y)) } }),
    said: SAID["put plus"],
  }),
  changing<{ name: string; text: string; at: { x: number; y: number } }>({
    tool: "put",
    command: "text",
    right: "propose",
    takes: object({ what: one("text"), name: text(200), text: text(100_000) }, ["what", "text"]),
    does: '"text": a text sheet, {"what": "text", "name": "Notes", "text": "..."} - Markdown where its "name" ends in .md.',
    example: '{"what": "text", "name": "Notes", "text": "..."}',
    plan: (c, args) => planText(c.page(), c.scope(), args),
    make: (c, p) => makeText(c.page, c.calls, p),
    said: SAID["put text"],
  }),
  changing<{ kind: Parameters<PageCalls["addStep"]>[0]; by: string; at: { x: number; y: number } }>({
    tool: "put",
    command: "step",
    right: "propose",
    takes: object({ what: one("step"), kind: text(60), by: text(60) }, ["what", "kind", "by"]),
    does: '"step": a workflow step, with Settings\' defaults, {"what": "step", "kind": "Energy window", "by": "meno"} - a kind of step, and who does it. It runs only when the person runs it.',
    example: '{"what": "step", "kind": "Energy window", "by": "meno"}',
    plan: (c, args) => planStep(c.page(), c.scope(), args),
    make: (c, p) => ({ ok: true, value: { id: seenId("step", c.calls.addStep(p.kind, p.by, p.at.x, p.at.y)) } }),
    said: SAID["put step"],
  }),
  changing<{ set: number; step: number; port?: string }>({
    tool: "put",
    command: "wire",
    right: "propose",
    takes: object({ what: one("wire"), from: FROM, to: TO, port: text(40) }, ["what", "from", "to"]),
    does: '"wire": a wire from a set to a step, {"what": "wire", "from": "set:3", "to": "step:7"}, and "port" where the step takes more than one.',
    example: '{"what": "wire", "from": "set:3", "to": "step:7"}',
    plan: (c, args) => planWire(c.page(), c.scope(), args),
    make: (c, p) => (c.calls.connect({ set: p.set }, p.step, p.port) ? { ok: true, value: { wired: true } } : { ok: false, why: "That set cannot be wired to that step" }),
    said: SAID["put wire"],
  }),
  changing<ProcedurePlan>({
    tool: "put",
    command: "procedure",
    right: "propose",
    takes: object({ what: one("procedure"), name: text(80) }, ["what", "name"]),
    does: [
      '"procedure": a procedure the person saved, by its "name" as they name it, put down whole where there is room - its steps as they were set, the wires among them',
      `and the empty sets they take their input from - ${PROCEDURE_EXAMPLE}. What a step leaves to the person is at its default, for them to set. It runs only when the`,
      "person runs it. Gives its steps' and sets' names.",
    ].join(" "),
    example: PROCEDURE_EXAMPLE,
    plan: (c, args) => planProcedure(c.page(), c.scope(), args),
    make: (c, p) => makeProcedure(c.calls, p),
    said: SAID["put procedure"],
  }),
  changing<RelationPlan>({
    tool: "put",
    command: "arrow between atoms",
    right: "propose",
    takes: object({ what: one("arrow between atoms"), from: FROM, to: TO }, ["what", "from", "to"]),
    does: [
      '"arrow between atoms": an arrow that ties two atoms the person wants related, {"what": "arrow between atoms", "from": "atom:3", "to": "atom:11"} - "from" and',
      '"to" each an atom, or the H\'s written in its label where read gives them (hInLabel, atom:12/h); an H written nowhere is drawn first. It carries no meaning of its own:',
      "the person gives it one, in their words. Never for electrons moving: that is an electron arrow. Gives its name (relation:5) and where its middle lies.",
    ].join(" "),
    example: '{"what": "arrow between atoms", "from": "atom:3", "to": "atom:11"}',
    plan: (c, args) => planLink(c.page(), c.scope(), args),
    make: (c, p) => makeRelation(c.page, c.calls, p),
    said: SAID["put arrow between atoms"],
  }),
  changing<RelationPlan>({
    tool: "put",
    command: "electron arrow",
    right: "propose",
    takes: object({ what: one("electron arrow"), from: FROM, to: TO, head: { type: "string", enum: ["full", "fishhook"] } }, ["what", "from", "to"]),
    does: [
      '"electron arrow": electrons moving in a mechanism step, {"what": "electron arrow", "from": "atom:3", "to": "atom:7"} - "from" an atom (its lone pair or',
      'charge) or a bond, "to" an atom, a bond or the gap between two atoms where a bond forms (gap:3-9); "head" "full" for a pair, as one is first drawn, or',
      '"fishhook" for one electron. When asked to draw an attack, a push or electrons moving, use this. Gives its name and where its middle lies.',
    ].join(" "),
    example: '{"what": "electron arrow", "from": "atom:3", "to": "atom:7"}',
    plan: (c, args) => planPush(c.page(), c.scope(), args),
    make: (c, p) => makeRelation(c.page, c.calls, p),
    said: SAID["put electron arrow"],
  }),
  changing<OrbitalPlan>({
    tool: "put",
    command: "orbital",
    right: "propose",
    takes: object(
      {
        what: one("orbital"),
        orbital: { type: "string", enum: [...ATOM_ORBITALS, ...BOND_ORBITALS] },
        on: text(200, "An atom or a bond, by the name read gives it: atom:3, bond:7"),
        at: AT,
        way: { type: "number", minimum: -360, maximum: 360, description: "Degrees, anticlockwise from rightward" },
        size: { type: "number", minimum: ORBITAL_LEAST, maximum: ORBITAL_MOST },
        swapped: { type: "boolean" },
      },
      ["what", "orbital"],
    ),
    does: [
      '"orbital": an orbital\'s lobes, as a chemist sketches them, one phase filled and the other open, {"what": "orbital", "orbital": "p", "on": "atom:3"} - "orbital" "s", "p", "sp", "sp2" or "sp3" "on" an atom,',
      '"sigma" or "pi" on a bond, turned as Meno lays it and going with it from then on; or "at" a place, as read gives places, on no atom or bond; neither, where there is room.',
      `"way" is where its first lobe points, "size" ${ORBITAL_LEAST} to ${ORBITAL_MOST} (1 the regular one), "swapped" true fills the other phase. A drawing: nothing of the molecule changes. Gives its name (relation:6).`,
    ].join(" "),
    example: '{"what": "orbital", "orbital": "p", "on": "atom:3"}',
    examples: {
      orbital: '{"what": "orbital", "orbital": "pi", "on": "bond:7"}',
      at: '{"what": "orbital", "orbital": "p", "at": {"x": 12, "y": 8}}',
      way: '{"what": "orbital", "orbital": "p", "on": "atom:3", "way": 90}',
      size: '{"what": "orbital", "orbital": "p", "on": "atom:3", "size": 0.65}',
      swapped: '{"what": "orbital", "orbital": "p", "on": "atom:3", "swapped": true}',
    },
    plan: (c, args) => planOrbital(c.page(), c.scope(), args),
    make: (c, p) => makeOrbital(c.page, c.calls, p),
    said: SAID["put orbital"],
  }),
  changing<WordsPlan>({
    tool: "put",
    command: "words",
    right: "propose",
    takes: object(
      {
        what: one("words"),
        text: text(WORDS_MOST),
        at: AT,
        over: NAME,
        under: NAME,
        of: OF,
      },
      ["what", "text"],
    ),
    does: [
      '"words": words on the page, {"what": "words", "text": "attack", "at": {"x": 12, "y": 8}} - "at" a place, as read gives places: they go at the nearest point there clear of what is drawn;',
      'or "over" or "under" a reaction arrow (arrow:2), as its reagents and conditions go; or "of" a structure, under it as its own (structure:12); none of these, where there is room.',
      "Words stay apart from an arrow they stand by: deleted or moved alone, it leaves them.",
    ].join(" "),
    example: '{"what": "words", "text": "attack", "at": {"x": 12, "y": 8}}',
    examples: { over: '{"what": "words", "text": "NaH, THF", "over": "arrow:2"}', under: '{"what": "words", "text": "0 C, 2 h", "under": "arrow:2"}', of: '{"what": "words", "text": "crude", "of": "structure:12"}' },
    plan: (c, args) => planWords(c.page(), c.scope(), args),
    make: (c, p) => makeWords(c.page, c.calls, p),
    said: SAID["put words"],
  }),
  changing<Made3DPlan>({
    tool: "put",
    command: "3D structure",
    right: "propose",
    takes: object({ what: one("3D structure"), of: OF, stereoisomers: { type: "string", enum: ["one", "all"] } }, ["what", "of"]),
    does: [
      '"3D structure": a structure in scope made in 3D, as the person\'s 3D structure makes one, {"what": "3D structure", "of": "structure:12"} - its conformers as Settings has them,',
      'put down beside it. It takes a while: a large one minutes. Where the drawing leaves its stereo open, say which to make: "stereoisomers" "one", or "all", each its own molecule.',
      "Gives each molecule's name (molecule:3) and how many conformers it holds.",
    ].join(" "),
    example: MADE3D_EXAMPLE,
    examples: { stereoisomers: ONE_EXAMPLE },
    working: () => MAKING_3D,
    plan: (c, args) => plan3d(c.page(), c.scope(), args, c.signal ?? new AbortController().signal, c.boxes),
    make: (c, p) => make3dPut(c.calls, p),
    said: SAID["put 3D structure"],
  }),
  changing<FigurePlan>({
    tool: "put",
    command: "structure from a figure",
    right: "propose",
    takes: object(
      {
        what: one("structure from a figure"),
        from: FROM,
        by: one("plugin"),
      },
      ["what", "from"],
    ),
    does: [
      '"structure from a figure": a structure read out of a figure in scope, as the person\'s Read as structure reads one, {"what": "structure from a figure", "from": "picture:2"} -',
      '"from" a picture, or a region of a PDF\'s page where read gives a compound\'s figure. Put down beside it, with the arrows, "+" signs and words of a scheme where it has them.',
      'Where Meno reads none and a plugin reads pictures, it says so: "by" "plugin" reads it with that plugin. Gives the names of the structures read.',
    ].join(" "),
    example: FIGURE_EXAMPLE,
    examples: { by: '{"what": "structure from a figure", "from": "picture:2", "by": "plugin"}', from: REGION_EXAMPLE },
    working: figureWorking,
    plan: (c, args) => planFigure(c.page(), c.scope(), args, c.boxes),
    make: (c, p) => makeFigure(c.page, c.calls, p),
    said: SAID["put structure from a figure"],
  }),
  changing<CompoundsPlan>({
    tool: "put",
    command: "compounds as a set",
    right: "propose",
    takes: object(
      {
        what: one("compounds as a set"),
        of: OF,
        numbers: { type: "array", items: text(40), minItems: 1, maxItems: COMPOUNDS_MOST, description: "Compound numbers as read gives a PDF's compounds: 1, 4a, 12b" },
      },
      ["what", "of", "numbers"],
    ),
    does: [
      '"compounds as a set": a PDF\'s compounds put in a set, as the person\'s Compounds as a set puts them, {"what": "compounds as a set", "of": "pdf:2", "numbers": ["1", "4a"]} -',
      'the PDF in scope "of", and the "numbers" of its compounds as read gives them: each structure drawn as its figure was read, with where it was read. Put in the set of that PDF\'s compounds where there is one, else in one made beside the PDF.',
      "Gives the set's name and the structures put, with their numbers.",
    ].join(" "),
    example: COMPOUNDS_EXAMPLE,
    examples: { numbers: COMPOUNDS_EXAMPLE },
    plan: (c, args) => planCompounds(c.page(), c.scope(), args, c.boxes),
    make: (c, p) => makeCompounds(c.page, c.calls, p),
    said: SAID["put compounds as a set"],
  }),
  changing<AnySetPlan>({
    tool: "change",
    command: "set",
    right: "propose",
    takes: object(
      {
        command: one("set"),
        id: NAME,
        drawn: { type: "string", enum: Object.keys(DRAWN_KINDS) },
        narrow: text(40),
        order: { type: "string", enum: Object.keys(ORDERS), description: "Meno draws no aromatic bond of its own: an aromatic ring is drawn in single and double bonds, each made so" },
        label: text(40),
        charge: { type: "integer", minimum: -CHARGE_MOST, maximum: CHARGE_MOST },
        radical: { type: "boolean" },
        options: OPTIONS,
        colour: text(20, 'A colour as #rrggbb, or "none"'),
        highlight: text(20, 'A colour as #rrggbb, or "none"'),
        kind: { type: "string", enum: Object.keys(ARROW_KINDS) },
        heads: { type: "string", enum: HEADS_WORDS },
        head: { type: "string", enum: HEAD_WORDS },
        bold: { type: "boolean" },
        line: { type: "string", enum: LINE_WORDS },
        lengths: { type: "string", enum: Object.keys(ARROW_LENGTHS) },
        dash: { type: "boolean" },
        text: text(WORDS_MOST),
        turn: { type: "object", description: 'Degrees about the page\'s axes - x to the right, y up, z toward the person - from how it is turned now: {"y": 90}; or as first seen, {"first": true}' },
        show: { type: "integer", minimum: 1, description: "The frame to show, counted from 1 as its chip counts them, of the frames read gives" },
        measure: { type: "array", items: { type: "integer", minimum: 1 }, minItems: 2, maxItems: 4, description: "Its atoms by number from 1, in the order read lists them" },
        value: { type: "number", description: "With measure: a distance in angstroms, an angle or a torsion angle in degrees" },
        forming: { type: "array", items: { type: "integer", minimum: 1 }, minItems: 2, maxItems: 2, description: "Its two atoms by number from 1, in the order read lists them" },
        marked: { type: "boolean", description: "With forming: false takes the mark off" },
      },
      ["command", "id"],
    ),
    does: [
      '"set": one thing of one atom, bond, step, arrow, words or molecule in 3D you can name, set where it is: {"command": "set", "id": "bond:7", "order": "double"}.',
      "The cheapest change: nothing else moves, and every name stays. One of:",
      `"drawn" - a single bond drawn anew, ${Object.keys(DRAWN_KINDS).map((k) => `"${k}"`).join(" | ")}, a wedge narrow at the atom "narrow" names;`,
      `"order" - a bond's order, ${Object.keys(ORDERS).map((k) => `"${k}"`).join(" | ")}, the H's of its atoms following;`,
      '"label" - an atom\'s label, as the person types one: "OH", "NH2", "OMe", "N+";',
      `"charge" - an atom's charge, a whole number from -${CHARGE_MOST} to ${CHARGE_MOST};`,
      '"radical" - true gives an atom an unpaired electron, false takes it away;',
      '"options" - a step\'s options, checked as its card checks them; some are left to the person;',
      '"colour" - "#rrggbb" or "none", of an atom, a bond, a structure, an arrow of any kind or words; "highlight" likewise, of an atom, a bond or a structure;',
      `"kind" - a reaction arrow's, ${Object.keys(ARROW_KINDS).map((k) => `"${k}"`).join(" | ")}; "line" - a reaction arrow's, ${LINE_WORDS.map((k) => `"${k}"`).join(" | ")};`,
      '"bold" - true sets an atom\'s label, or a structure\'s labels, bold, false regular: for emphasis, nothing of chemistry;',
      '"heads" - a reaction arrow\'s "at the end" | "at both ends", an equilibrium\'s "half" | "full"; an arrow between atoms\' "at both ends" | "at the first end" | "at the second end" | "none";',
      `"lengths" - an equilibrium's two lines, ${Object.keys(ARROW_LENGTHS).map((k) => `"${k}"`).join(" | ")};`,
      '"head" - an arrow between atoms\' "open" | "filled", an electron arrow\'s "full" | "fishhook"; "dash" - true dashes a reaction arrow\'s or an arrow between atoms\' line, false makes it whole;',
      '"text" - words written anew, as the person types them.',
      'Of a molecule in 3D, as the person\'s handle, frames chip and Measure do: "turn" - turned by degrees about the page\'s axes (x to the right, y up, z toward the person; a positive turn anticlockwise as seen from the axis\'s positive end), x then y then z, from how it is turned now, or from as first seen with "first": true;',
      '"show" - which of its frames is shown, counted from 1; "measure" - a distance, an angle or a torsion angle of its atoms, numbered from 1 as read lists them, measured in the frame shown;',
      'with "value", set to it as the person types one: the side of the last atom named moves, and a result - a conformer set, a calculation\'s - is never changed: the answer names the copy made beside it.',
      '"forming" - two of its atoms marked as joined by a forming or breaking bond, drawn as a dashed stick; with "marked": false, no longer: a mark of the picture, its bonds as they were.',
      'Read gives back its "turn" (a quaternion [x, y, z, w]), the "frame" it shows, its "measures" and its "forming" bonds.',
      "The answer says what Meno now reads where it differs.",
    ].join(" "),
    example: '{"command": "set", "id": "bond:7", "order": "double"}',
    examples: {
      ...SET_EXAMPLES,
      narrow: SET_EXAMPLES.drawn,
      value: '{"command": "set", "id": "molecule:3", "measure": [1, 2], "value": 1.5}',
      marked: '{"command": "set", "id": "molecule:3", "forming": [1, 5], "marked": false}',
    },
    plan: (c, args) => planAnySet(c.page(), c.scope(), args, c.view?.()),
    make: (c, p) => makeAnySet(c.page, c.calls, c.scope(), p),
    said: SAID["change set"],
  }),
  changing<DeletePlan>({
    tool: "change",
    command: "delete",
    right: "propose",
    takes: object({ command: one("delete"), ids: NAMES }, ["command", "ids"]),
    does: [
      '"delete": things taken away, by name: atoms, bonds or whole structures of a drawing, reaction arrows, "+" signs, words, and arrows between atoms, electron arrows or orbitals (relation:5, as read gives them) - {"command": "delete", "ids": ["atom:3", "bond:7"]};',
      "a workflow's steps, sets and wires (wire:14, as read gives a step's or a set's) - a wire taken away is the set unwired from the step.",
      "As the person's Delete key: a carbon left with no bond goes too; an arrow between atoms or an electron arrow whose end goes, goes with it; a structure's words and number go with it, or stay with what is left of it, on another of its atoms;",
      "a reaction arrow deleted leaves its words standing; a step's wires go with it, and the sets of its exits that hold nothing; a set's wires go with it, what it holds staying. A deleted name is never given again.",
      "A step that is running or has a run the person keeps, or a set that holds its molecules itself, is deleted only by the person.",
      "Refused, nothing changed, where any of that lies outside the frame: words tied to it there, an arrow to an atom there, a wire from a set there.",
      'The answer lists what went beyond what was named ("alsoDeleted", "removed"), words now on another atom ("retied"), what is left of each structure by its name now ("left"), a set that holds nothing now, with the steps that take it ("emptied"), and what reads otherwise.',
    ].join(" "),
    example: '{"command": "delete", "ids": ["atom:3", "arrow:2"]}',
    plan: (c, args) => planDelete(c.page(), c.scope(), args, c.passes?.()),
    make: (c, p) => makeDelete(c.page, c.calls, c.scope(), p),
    said: SAID["change delete"],
  }),
  changing<MovePlan>({
    tool: "change",
    command: "move",
    right: "propose",
    takes: object(
      {
        command: one("move"),
        ids: NAMES,
        by: { type: "object", description: 'How far, along the page and up it, in its units (a bond is drawn 1.8 long): {"x": 4, "y": 0}' },
        places: { type: "object", description: 'Each atom\'s place by its name, as read gives places: {"atom:3": {"x": 12.5, "y": 8}}' },
      },
      ["command"],
    ),
    does: [
      '"move": structures, atoms or bonds of a drawing, an orbital on no atom or bond, and a workflow\'s steps and sets, moved together "by" how far, as a drag moves them - {"command": "move", "ids": ["structure:12"], "by": {"x": 4, "y": 0}} -',
      'or atoms each put at its own place, "places" - {"command": "move", "places": {"atom:3": {"x": 12.5, "y": 8}}}. To place things, never to tidy a structure: use clean_up.',
      "Never out of the frame, nor under its card - nor anything that goes with it. Arrows between atoms are laid again; a structure's words and number go with it;",
      "a set takes what it holds along, a Repeat the steps it holds; a step's wires follow its card.",
      "Refused, nothing changed, where anything that would go with it lies outside the frame: words tied to it, an arrow to an atom, an arrow or \"+\" beside it.",
      "A set's frame follows what it holds; a structure moved clear out of its set's frame leaves the set (name the set to move both), and one moved into a set's frame joins it:",
      "a step runs on what its set holds then, so the answer names each (\"leftSet\", \"joinedSet\"), and a set that holds nothing now, with the steps that take it (\"emptied\"): tell the person.",
      "As after a drag, what no set holds is eased off a set's frame or a card it lies over, and a set that a frame grows over is moved clear: the answer names each, and how far (\"movedAside\").",
      "It says too what reads otherwise now: a centre a substituent was moved across, which H a drawn H is; and what could not be moved and stayed (\"notMoved\").",
    ].join(" "),
    example: '{"command": "move", "ids": ["structure:12"], "by": {"x": 4, "y": 0}}',
    examples: { places: '{"command": "move", "places": {"atom:3": {"x": 12.5, "y": 8}}}' },
    plan: (c, args) => planMove(c.page(), c.scope(), args),
    make: (c, p) => makeMove(c.page, c.calls, c.scope(), p),
    said: SAID["change move"],
  }),
  changing<TurnPlan>({
    tool: "change",
    command: "turn",
    right: "propose",
    takes: object(
      {
        command: one("turn"),
        id: NAME,
        angle: { type: "number", minimum: -360, maximum: 360, description: "Degrees, anticlockwise as the page is seen" },
        over: { type: "string", enum: Object.keys(OVER) },
      },
      ["command", "id"],
    ),
    does: [
      '"turn": one structure turned about its middle by an "angle" in degrees, anticlockwise - {"command": "turn", "id": "structure:12", "angle": 90} -',
      'or turned over, "over" "left to right" | "top to bottom" - {"command": "turn", "id": "structure:12", "over": "left to right"}.',
      "Every configuration is kept, R and S, E and Z, which H a drawn H is; its words, number and arrows go along. Never out of the frame, nor under its card - nor anything that goes along.",
      "Refused, nothing changed, where anything that would go along lies outside the frame.",
    ].join(" "),
    example: '{"command": "turn", "id": "structure:12", "angle": 90}',
    examples: { over: '{"command": "turn", "id": "structure:12", "over": "left to right"}' },
    plan: (c, args) => planTurn(c.page(), c.scope(), args),
    make: (c, p) => makeTurn(c.page, c.calls, c.scope(), p),
    said: SAID["change turn"],
  }),
  changing<LayerPlan>({
    tool: "change",
    command: "layer",
    right: "propose",
    takes: object({ command: one("layer"), ids: NAMES, to: { type: "string", enum: [...LAYERS] } }, ["command", "ids", "to"]),
    does: [
      `"layer": things brought over everything else on the page, or sent under it, "to" "front" | "back" - ${LAYER_EXAMPLE}:`,
      'words over a filled box or a picture, a structure over a highlight. A structure (its marks, highlights and electron arrows with it), words, an arrow, a "+", a picture, a PDF, a text, a molecule in 3D.',
      "Several keep their order among themselves, and nothing moves. A filled thing in front hides what is under it: look after.",
    ].join(" "),
    example: LAYER_EXAMPLE,
    plan: (c, args) => planLayer(c.page(), c.scope(), args),
    make: (c, p) => makeLayer(c.page, c.calls, p),
    said: SAID["change layer"],
  }),
  changing<RewritePlan>({
    tool: "change",
    command: "rewrite",
    right: "propose",
    takes: object(
      {
        command: one("rewrite"),
        id: NAME,
        smiles: text(4000, "The structure's mapped SMILES as read gives it (mappedSmiles), edited: each atom kept by its map, a new one with none"),
      },
      ["command", "id", "smiles"],
    ),
    does: [
      '"rewrite": one structure made as it should be, in one step - a group swapped, a ring added, a centre inverted:',
      `${REWRITE_EXAMPLE}.`,
      '"smiles" is the structure\'s "mappedSmiles" from read, edited: an atom mapped ([CH3:7] is atom:7) keeps its name and its place; one with no map is new, placed beside the atoms it is bonded to; one left out is deleted.',
      "No atom kept moves. A centre or double bond as it was keeps its marks; one changed or new is drawn anew. A drawn H left out stays where its atom still has that many H's.",
      'What read lists in "notInSmiles", and an arrangement at a metal, is kept where untouched: a rewrite that would touch it is refused. One atom or bond is cheaper with "set".',
      'The answer gives the structure by its name now with its mapped SMILES, the atoms "added" and "deleted", the centres whose marks were drawn anew ("marked"), what went with it ("removed"), and what reads otherwise.',
    ].join(" "),
    example: REWRITE_EXAMPLE,
    plan: (c, args) => planRewriteOffThread(c.page(), c.scope(), args, c.signal),
    make: (c, p) => makeRewrite(c.page, c.calls, c.scope(), p),
    said: SAID["change rewrite"],
  }),
  changing<CleanUpPlan>({
    tool: "change",
    command: "clean_up",
    right: "propose",
    takes: object({ command: one("clean_up"), ids: NAMES, options: OPTIONS }, ["command", "ids"]),
    does: [
      `"clean_up": structures drawn anew by Meno's rules, as the person's Clean-up draws them - ${CLEAN_UP_EXAMPLE} -`,
      '"ids" a structure whole, or atoms and bonds of one: two or more of a structure, less than all of it, clean up that part alone, between the rest of it kept where it is, its ring systems whole, as Clean up this part does; one atom or bond, the structure whole.',
      `"options" as Clean up with options takes them, for whole structures, each only where it changes anything: ${CLEAN_UP_OPTIONS_SAID}`,
      "Every name stays, R and S, E and Z, which H a drawn H is; a group written by its name takes the atoms it stands for, a label drawn out adds them. A structure Clean-up cannot lay out is left as drawn, and said. To place a structure, use move.",
      'The answer names the structures cleaned up by their names now ("cleaned"), those cleaned up by a part ("parts"), those drawn so already and not moved ("unchanged"), the atoms "added" and "deleted", the labels asked to be drawn out that could not be and stay written ("labelsLeft": tell the person), what was "left" as drawn, and what reads otherwise.',
    ].join(" "),
    example: CLEAN_UP_EXAMPLE,
    plan: (c, args) => planCleanUp(c.page(), c.scope(), args, () => c.calls.justExpanded(), c.calls.relayoutAhead),
    make: (c, p) => makeCleanUp(c.page, c.calls, c.scope(), p),
    said: SAID["change clean_up"],
  }),
  changing<NumberPlan>({
    tool: "change",
    command: "number",
    right: "propose",
    takes: object({ command: one("number"), id: NAME, from: { type: "integer", minimum: 1, maximum: NUMBER_FROM_MOST }, tie: { type: "boolean", description: "Tie the numbers in words that read as these compounds" } }, ["command", "id"]),
    does: [
      '"number": a scheme\'s compounds numbered in reading order, as Number compounds numbers them, by any reaction arrow of it - {"command": "number", "id": "arrow:2"} -',
      '"from" the number to start at, else the one it was numbered from, else 1. Each number is words under its structure that belong to it; numbers there already are written anew.',
      'Numbers in other words that read as these compounds\' - 5a, 4a-d in a title, a footnote, a table - come back as "read" and stay as they are; "tie": true ties them, as Tie them does, and from then on they follow. Tie only where all of those read are the compounds meant.',
    ].join(" "),
    example: '{"command": "number", "id": "arrow:2"}',
    plan: (c, args) => planNumber(c.page(), c.scope(), args),
    make: (c, p) => makeNumber(c.page, c.calls, c.scope(), p),
    said: SAID["change number"],
  }),
  changing<GrowPlan>({
    tool: "change",
    command: "grow",
    right: "propose",
    takes: object({ command: one("grow"), id: NAME, group: text(200, `What grows, as the person types it in the Space-twice field: ${GROUP_KINDS}`) }, ["command", "id", "group"]),
    does: [
      '"grow": a group or a ring added at one place, as the person\'s Space-twice field adds what is typed in it there, {"command": "grow", "id": "atom:12", "group": "Ph"} -',
      'on an atom, joined to it by a new single bond where there is room, drawn out as its atoms and bonds, a ring\'s size a cycloalkyl; "spiro 5" is the ring of 5 the atom itself is in, two new bonds of its own;',
      'on a bond, only a ring, fused on it - the bond one of its sides - on the side the bonds at its ends crowd less. Benzene on an atom is "Ph".',
      "Gives the structure as it is now, its mapped SMILES, and the new atoms' names.",
    ].join(" "),
    example: GROW_EXAMPLE,
    plan: (c, args) => planGrow(c.page(), c.scope(), args),
    make: (c, p) => makeGrow(c.page, c.calls, c.scope(), p),
    said: SAID["change grow"],
  }),
  changing<AnswerPlan>({
    tool: "change",
    command: "answer",
    right: "propose",
    takes: object(
      { command: one("answer"), id: NAME, answers: { type: "array", items: { type: "object" }, minItems: 1, maxItems: QUESTIONS_MOST, description: 'Each a "question" as read gives it, a "choice" of its choices as written there, and "why", in a line' } },
      ["command", "id", "answers"],
    ),
    does: [
      `"answer": the questions of a step, or of a set of a PDF's compounds, the person handed to you, as read of it gives them - ${ANSWER_EXAMPLE}.`,
      `"answers" holds each "question" with one of its "choices" exactly as read writes it, and "why" in at most ${WHY_MOST} characters. Answer only what the page or the person tells you, never a guess.`,
      'Its "why" says where that is told, never an R or S that is not written there: the person is shown none unless they ask.',
      `A set's row is "${CHECKED}" only where its figure shows what was read, atom by atom; where it shows something else, leave it open and say in "why" what it shows.`,
      'One you cannot tell stays open - leave it out, or give its "why" with no "choice", or ask the person.',
      "Each is proposed: the person keeps or discards it, and nothing runs on it before. One the person has answered is theirs. Refused, nothing put down, where any of them is not asked now, or its choice is none of its own.",
      'Gives how many are "proposed", "leftOpen" with a reason, and "notAnswered".',
    ].join(" "),
    example: ANSWER_EXAMPLE,
    plan: (c, args) => (String(args.id).startsWith("set:") ? planRows : planAnswer)(c.page(), c.scope(), c.conversation, args),
    make: (c, { step, set, ...p }) => (set != null ? makeRows(c.page, c.calls, c.scope(), { ...p, set }) : makeAnswer(c.page, c.calls, { ...p, step: step! })),
    said: SAID["change answer"],
  }),
];

/** What each tool is for, said before its commands: when to use it, and when another instead. */
const TOOL_GIST: Partial<Record<ToolName, string>> = {
  put: 'To add a thing that is not there, inside the frame and clear of what lies there - never to alter one: use change. "what" says what is put:',
  change: 'To alter a thing that is there, where it is - never to add one: use put. "command" says how:',
};

/** The right each tool needs. */
const RIGHT: Record<ToolName, "read" | "propose"> = { list: "read", read: "read", search: "read", look: "read", ask: "read", put: "propose", change: "propose" };

/** A tool as a model is given it: its name, what it does - with each of its commands - and the form of what it takes. */
export type Offered = { name: ToolName; does: string; takes: Form };

/** A tool's form, from its commands': one object of every argument any of them takes, its `what` or `command` one of theirs. */
function toolForm(tool: ToolName, entries: readonly Entry[]): Form {
  if (entries.length === 1 && !entries[0].command) return entries[0].takes;
  const sel = SELECTOR[tool];
  const properties: Record<string, Form> = {};
  for (const e of entries) for (const [k, f] of Object.entries(e.takes.properties ?? {})) if (k !== sel) properties[k] ??= f;
  return { type: "object", properties: { [sel]: { type: "string", enum: entries.map((e) => e.command!) }, ...properties }, required: [sel], additionalProperties: false };
}

/**
 * The tools a conversation is given, by its rights - to read, search, look and ask where it may read (to look, where its model is
 * given pictures: `looks`), to put and change where it may propose - each written from its entries.
 */
export function toolsFor(c: Pick<Conversation, "rights">, looks = false): Offered[] {
  return TOOL_NAMES.flatMap((tool) => {
    if (!c.rights[RIGHT[tool]]) return [];
    const entries = TABLE.filter((e) => e.tool === tool && offeredNow(e, looks));
    if (!entries.length) return [];
    const does = [...(TOOL_GIST[tool] ? [TOOL_GIST[tool]!] : []), ...entries.map((e) => e.does)].join(" ");
    return [{ name: tool, does, takes: toolForm(tool, entries) }];
  });
}

/**
 * What only the person does, refused as that - never as no such tool, where the model could ask the person instead: a step is run,
 * and a calculation started, by the person's own click.
 */
export const PERSONS_OWN: Readonly<Record<string, string>> = { run: "Running is the person's click: ask them to run it" };

/** What a call of a tool Meno does not have is answered. */
export const noTool = (tool: unknown) =>
  typeof tool === "string" && Object.prototype.hasOwnProperty.call(PERSONS_OWN, tool) ? PERSONS_OWN[tool] : `There is no tool called ${JSON.stringify(String(tool).slice(0, 40))}`;

/** Whether a call's tool is one of the seven: by its own name alone - never one an object has of itself, as "toString". */
export const isTool = (tool: string): tool is ToolName => (TOOL_NAMES as readonly string[]).includes(tool);

/** The right a tool needs, where it is one. */
export const rightOf = (tool: string): "read" | "propose" | null => (isTool(tool) ? RIGHT[tool] : null);

/** The entry a call is of - by its tool and, for `put` and `change`, its `what` or `command` - or why there is none, in words. */
export function entryOf(call: ToolCall, looks = true): { entry: Entry } | { why: string } {
  if (!isTool(call.tool)) return { why: noTool(call.tool) };
  const entries = TABLE.filter((e) => e.tool === call.tool && offeredNow(e, looks));
  if (!entries.length) return { why: noTool(call.tool) };
  const sel = Object.prototype.hasOwnProperty.call(SELECTOR, call.tool) ? SELECTOR[call.tool] : undefined;
  if (!sel) return { entry: entries[0] };
  const v = call.args?.[sel];
  const found = entries.find((e) => e.command === v);
  if (found) return { entry: found };
  const choices = entries.map((e) => `"${e.command}"`).join(", ");
  return { why: v === undefined ? `Say what to ${call.tool}: "${sel}" is one of ${choices}` : `${JSON.stringify(sel)} is one of ${choices}: ${entries[0].example}` };
}

/** Why a call's arguments are not of its entry's form, in words, the form that works after; none, where they are. */
export const argsRefusal = (e: Entry, args: unknown) => formRefusal(e.takes, args ?? {}, e.example, e.examples);

/** Every argument an entry's form names: what its description must name, each (the sweep). */
export const entryArguments = (e: Entry) => argumentsOf(e.takes);

/**
 * Whether the page is other now than when a plan was made on it: anything of it but the conversations - what was said is no
 * change of the page - or the conversation's own frame, its scope.
 */
export function pageMoved(was: WorkspaceDocument, now: WorkspaceDocument, conversation: number): boolean {
  if (was === now) return false;
  const frame = (d: WorkspaceDocument) => {
    const c = d.conversations?.find((x) => x.id === conversation);
    return c ? [c.x0, c.y0, c.x1, c.y1, !!c.wholePage].join() : "";
  };
  if (frame(was) !== frame(now)) return true;
  const a = was as unknown as Record<string, unknown>;
  const b = now as unknown as Record<string, unknown>;
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].some((k) => k !== "conversations" && a[k] !== b[k]);
}

/**
 * A change called now, plan and making at once (a plan that waits is no plan here): for a test, and for anything that calls a
 * command on the page as it is, within `scope`, through the page's own calls. Refused as the turn refuses: a tool Meno does not
 * have, arguments not of the form, the plan's own refusal. Not tried first on a copy of the page, as a turn tries each change
 * (conversation/turn `Trial`): what would reach past the frame is the turn's to refuse.
 */
export function changeTool(d: () => WorkspaceDocument, calls: PageCalls, scope: Scope, tool: string, args: Args = {}): Changed {
  const found = entryOf({ tool, args });
  if ("why" in found) return { ok: false, why: found.why };
  const e = found.entry;
  if (e.right !== "propose") return { ok: false, why: `${tool} changes nothing` };
  const bad = argsRefusal(e, args);
  if (bad) return { ok: false, why: bad };
  const c: Context = { page: d, scope: () => scope, conversation: 0, calls };
  const planned = e.plan(c, args);
  if (planned instanceof Promise) throw new Error("A plan that waits is made through a turn");
  if (!planned.ok) return planned;
  const before = d();
  const made = e.make(c, planned.plan);
  return made.ok ? { ...made, value: withStepsGone(before, d(), made.value) } : made;
}
