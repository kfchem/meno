/** Meno's own kinds of file, and what a file is told to be among the kinds given: ./kinds, which gives these on, says how, and holds the kinds the plugins added bring. */
import { CUBE_MARK } from "../calc/cube";
import { recordName, RECORD_NAMES } from "../chem/pdb";
import { folded, markAt } from "../plugins/declared";
import type { GrammarDecl, Mark } from "../plugins/manifest";

/** How much of a file's start is looked at to tell what it is. */
export const MARK_REACH = 64 * 1024;

/** A kind of file: what it is called, the names its files go by, how one is told, and - a calculation's output - its program. */
export type Kind = {
  id: string;
  /** What it is called, in Settings and in messages: "MOL file". */
  name: string;
  /** The file names it goes by, lower case, with their dot. */
  extensions: readonly string[];
  /** A calculation's output, read by the readers (lib/calc): the program that writes it, as a molecule read from it names it, where it is one program's. Unset for a kind Meno reads on the page. */
  output?: { program?: string };
  /** A kind whose reader, a plugin's, gives a drawing (./drawingGiven): put on the page as a copy of one is. No calculation's output. */
  drawing?: true;
  /** A kind that is bytes, not a text: told by its marks in the file's first bytes, one letter each, and its reader given the bytes. */
  bytes?: true;
  /** What the start of such a file says - a program's banner - one of them at least. */
  marks?: readonly Mark[];
  /** How such a file is laid out: Meno's own kinds only, a pattern being Meno's to trust. */
  layout?: RegExp;
  /** Told by a plugin that reads it, asked, where nothing else tells it. */
  probe?: true;
  /** How a text of it is coloured: the first of its plugins' grammars, and whose it is (lib/text/colouring). */
  grammar?: PluginGrammar;
  /** A kind only plugins not added read: those plugins, by id, to suggest for it - the one its program's own first (`offeredKinds`). */
  suggest?: readonly string[];
};

/** A plugin's grammar, and the plugin whose folder holds it. */
export type PluginGrammar = { plugin: string; decl: GrammarDecl };

/**
 * The kinds Meno knows: its own. Each but the cube and the WFX file read on
 * the page; those two, which programs of every kind write, by Meno under the
 * readers' contract; and the Molden file, which programs of every kind write
 * too, told by Meno and read by a plugin that reads it, Meno not reading it
 * yet. A WFX file is told by its required section of its primitives' count
 * (the WFX specification, 1.0.4c), a Molden file by its first line (the
 * Molden format's page): each at a line's start, in any case.
 */
export const MENO_KINDS = {
  workspace: { id: "meno-workspace", name: "Meno workspace", extensions: [".meno"] },
  record: { id: "meno-record", name: "Meno structure", extensions: [] },
  rxn: { id: "rxn", name: "RXN file", extensions: [".rxn"] },
  mol: { id: "mol", name: "MOL file", extensions: [".mol"] },
  sdf: { id: "sdf", name: "SD file", extensions: [".sdf"] },
  xyz: { id: "xyz", name: "XYZ file", extensions: [".xyz"] },
  pdb: { id: "pdb", name: "PDB file", extensions: [".pdb"] },
  cube: { id: "cube", name: "Cube file", extensions: [".cube", ".cub"], output: {}, layout: CUBE_MARK },
  wfx: { id: "wfx", name: "WFX file", extensions: [".wfx"], output: {}, marks: [{ text: "<Number of Primitives>", at: "line-start", anyCase: true }] },
  molden: { id: "molden", name: "Molden file", extensions: [".molden", ".mld"], output: {}, marks: [{ text: "[Molden Format]", at: "line-start", anyCase: true }] },
} as const satisfies Record<string, Kind>;

/** A file's start as marks are tried on it: its first `MARK_REACH` characters, line ends "\n", runs of spaces one. */
export function headOf(text: string): string {
  return folded(text.slice(0, MARK_REACH).replace(/\r\n?/g, "\n"));
}

/** What a file is, from what it holds and then its name, among the kinds `among` (./kinds `kindOf`). `letters` are its first bytes, one letter each, as marks are tried on them (`headOf`): a kind that is bytes is told by them alone. */
export function kindAmong(name: string, text: string, among: readonly Kind[], letters: string | null = null): Kind | null {
  const raw = text.slice(0, MARK_REACH).replace(/\r\n?/g, "\n");
  const head = folded(raw);
  const ext = extensionOf(name);
  // 1. Meno's own records, which are JSON, and say what they are
  if (/^\s*\{/.test(raw)) {
    const said = /"format"\s*:\s*"(meno-workspace|meno-structure)"/.exec(raw)?.[1];
    if (said === "meno-workspace") return MENO_KINDS.workspace;
    if (said === "meno-structure") return MENO_KINDS.record;
  }
  // 2. a program's banner: the first in the file
  let banner: { kind: Kind; at: number } | null = null;
  for (const kind of among) {
    const start = kind.bytes ? letters : head;
    if (start == null) continue;
    for (const mark of kind.marks ?? []) {
      const at = markAt(start, mark);
      if (at >= 0 && (!banner || at < banner.at)) banner = { kind, at };
    }
  }
  if (banner) return banner.kind;
  // 3. an RXN file's or a molfile's markers
  if (/^\s*\$RXN\b/m.test(raw)) return MENO_KINDS.rxn;
  if (/\b(V2000|V3000)\b/.test(raw) || /^\s*M {2}END\s*$/m.test(raw)) return ext === ".sdf" ? MENO_KINDS.sdf : MENO_KINDS.mol;
  // 4. a PDB file's records
  if (looksLikePdb(raw)) return MENO_KINDS.pdb;
  // 5. a cube's layout
  const layout = among.find((k) => k.layout?.test(raw));
  if (layout) return layout;
  // 6. an XYZ file's layout
  if (looksLikeXyz(raw)) return MENO_KINDS.xyz;
  // its name, where what it holds says nothing - of Meno's own kinds, whose names their files keep
  return Object.values(MENO_KINDS).find((k) => (k.extensions as readonly string[]).includes(ext)) ?? null;
}

/** A file name's extension, lower case, with its dot; "" where it has none. */
export function extensionOf(name: string): string {
  const m = /\.[^./\\]+$/.exec(name);
  return m ? m[0].toLowerCase() : "";
}

const XYZ_NUM = String.raw`[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?`;

// line 3, the first atom: "<symbol or atomic number> <x> <y> <z>"
const XYZ_ATOM_LINE = new RegExp(String.raw`^\s*(?:[A-Za-z]{1,3}|\d{1,3})\s+${XYZ_NUM}\s+${XYZ_NUM}\s+${XYZ_NUM}\b`);

/** Whether text is laid out as an XYZ file: an atom count alone on its first line, and its first atom on its third. */
function looksLikeXyz(text: string): boolean {
  const lines = text.replace(/^\s*\n/, "").split("\n");
  const first = lines[0] ?? "";
  if (!/^\s*\d+\s*$/.test(first)) return false;
  if (Number.parseInt(first, 10) === 0) return true;
  return XYZ_ATOM_LINE.test(lines[2] ?? "");
}

/**
 * Whether text is laid out as a PDB file: its first line begins with one of
 * the format's record names, and an atom's record - ATOM or HETATM - has
 * its coordinates where the format puts them, columns 31 to 54.
 */
function looksLikePdb(text: string): boolean {
  const lines = text.split("\n");
  const first = lines.find((l) => l.trim());
  if (!first || !RECORD_NAMES.has(recordName(first))) return false;
  const real = (s: string) => /^\s*[-+]?(\d+\.?\d*|\.\d+)\s*$/.test(s);
  return lines.some((l) => {
    const name = recordName(l);
    return (name === "ATOM" || name === "HETATM") && real(l.substring(30, 38)) && real(l.substring(38, 46)) && real(l.substring(46, 54));
  });
}
