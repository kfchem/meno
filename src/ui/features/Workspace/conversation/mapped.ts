/**
 * A structure's mapped SMILES (docs/CONVERSATIONS.md, *To rewrite a structure*): what `read` gives for `rewrite` to be given back,
 * changed - Meno's own SMILES of the drawing (chem/drawnSmiles), each atom mapped by its id. An element's atom is written with its map
 * in its bracket ([CH3:7] is atom:7), a drawn H as its own atom ([H:15]); an atom that stands for a group - a label drawn out into
 * atoms (OMe, Ph, Boc), or one that stands for none (R) - as [*:n], kept as it is where the form keeps it. Pure: no store.
 */
import { isElementSymbol } from "../../../../lib/roles/molblock";
import { readIn } from "../chem/drawing";
import { labelsDrawnOut } from "../chem/identityOf";
import { drawnWritten } from "../chem/drawnSmiles";
import type { Model } from "../store/types";

/**
 * Which atoms of a structure stand for a group of several atoms, or for none (an R) - written [*:n] - and the element each other atom is,
 * as Meno reads its label (chem/identityOf `labelsDrawnOut`: an OH typed is an O).
 */
export function elementsOf(part: Model): { el: Map<number, string>; groups: Set<number> } {
  const from = new Map<number, number>();
  const out = labelsDrawnOut(part, from);
  const expanded = new Set(from.values());
  const drawn = new Map(out.atoms.map((a) => [a.id, a]));
  const el = new Map<number, string>();
  const groups = new Set<number>();
  const read = readIn(part);
  for (const a of part.atoms) {
    const d = drawn.get(a.id);
    if (expanded.has(a.id) || !d || !isElementSymbol(read(d))) groups.add(a.id);
    else el.set(a.id, d.el);
  }
  return { el, groups };
}

/** A structure with each atom as `rewrite` reads it: an element by its symbol, a group as "*" - and each mapped by its id, where `mapped`. */
export function asElements(part: Model, mapped: boolean): Model {
  const { el, groups } = elementsOf(part);
  return {
    atoms: part.atoms.map((a) => {
      if (groups.has(a.id)) return { id: a.id, x: a.x, y: a.y, r: a.r, el: "*", ...(mapped ? { map: a.id } : {}) };
      const { map: _m, ...rest } = a;
      return { ...rest, el: el.get(a.id)!, ...(mapped ? { map: a.id } : {}) };
    }),
    bonds: part.bonds,
  };
}

/** The atom tokens of a SMILES, each by where it starts and ends: a bracket atom, Cl or Br, an organic-subset letter, or "*". */
function atomTokens(text: string): { at: number; end: number }[] {
  const out: { at: number; end: number }[] = [];
  for (let i = 0; i < text.length; ) {
    const ch = text[i];
    if (ch === "[") {
      const end = text.indexOf("]", i);
      if (end < 0) return out;
      out.push({ at: i, end: end + 1 });
      i = end + 1;
    } else if (text.startsWith("Cl", i) || text.startsWith("Br", i)) {
      out.push({ at: i, end: i + 2 });
      i += 2;
    } else if ("BCNOPSFIbcnops*".includes(ch)) {
      out.push({ at: i, end: i + 1 });
      i += 1;
    } else i += 1;
  }
  return out;
}

/**
 * A structure's SMILES as Meno writes it (chem/drawnSmiles), each atom mapped by its id - [CH3:7] for atom:7, a drawn H [H:15] - and an
 * atom that stands for a group as [*:n]: what `read` gives for `rewrite` to be given back, changed - with no arrangement at a metal,
 * which a rewrite does not draw. Empty for no atom.
 */
export function mappedSmiles(part: Model): string {
  if (!part.atoms.length) return "";
  const written = drawnWritten(asElements(part, true), "as drawn");
  // (the writer writes a group's atom as a bare "*": its map put in, by the atom's place in the order written)
  const tokens = atomTokens(written.smiles);
  if (tokens.length !== written.order.length) return written.smiles;
  let out = "";
  let from = 0;
  tokens.forEach((t, k) => {
    if (written.smiles.slice(t.at, t.end) !== "*") return;
    out += `${written.smiles.slice(from, t.at)}[*:${written.order[k]}]`;
    from = t.end;
  });
  return out + written.smiles.slice(from);
}
