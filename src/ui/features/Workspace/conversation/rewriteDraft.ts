/**
 * A conversation's `rewrite` (docs/CONVERSATIONS.md, *To rewrite a structure*): one structure in its frame made as it should be, in one
 * step - a group swapped, a ring added, a centre inverted. It is given as the mapped SMILES `read` gives (conversation/mapped), edited:
 * an atom mapped keeps its id and its place ([CH3:7] is atom:7); one not mapped is new, placed beside the atoms it is bonded to by Meno's
 * own rules - the layout engine lays out the new part, and a double-click's room at the atom it hangs on turns it there (utils/geometry
 * `newBondFrom`) - never moving an atom kept; an atom of the structure left out is taken away. Bonds take the form's orders, an aromatic
 * ring the Kekule form it is drawn in where that is one of its own; atoms their elements, charges and isotopes, their H's following as
 * on any drawing. A drawn H the form leaves out stays, with its id and its arrows, where its atom still carries that many H's.
 *
 * A centre or a double bond whose configuration is as it was keeps its marks exactly; one inverted has its own wedges turned the other
 * way where that says it, else - and one new - is drawn with Meno's own marks (lib/layout/stereo `placeStereo`), and a new part is
 * turned over across its double bond where that alone says the form's cis or trans. What a SMILES does not write (read's
 * `notInSmiles`: AND and OR groups, an axis, wedges that do not read) is kept where it and its neighbours are untouched, as a metal's
 * arrangement is, which the mapped SMILES leaves out; a rewrite that touches it is refused.
 *
 * Planned on the page as it is, nothing changed: what would be drawn is read back by Meno's own identity and must be the compound the
 * form names. Then made in one page edit (store `rewriteStructure`, document `structureRewritten`), inside the turn's change set, the
 * configuration it states kept on its atoms and bonds in the same step (configuration/kept). What the page's rules take with it - an
 * arrow between atoms whose end went - goes as it goes for the person, and the answer says it.
 *
 * A refusal's first sentence is the person's, on the card: no name, no form. What follows it is the model's.
 *
 * Drafted off the drawing's thread (conversation/rewriteWorker), and only read here: it changes nothing, and takes the drawing as data.
 */
import { readSmiles, SmilesError, type Smiles, type SmilesRead } from "../../../../lib/chem/smiles";
import { smilesInput } from "../../../../lib/layout/smilesInput";
import { layout2D } from "../../../../lib/layout/engine";
import { key, perceive, type LayoutInput } from "../../../../lib/layout/perceive";
import { isQuadruple, orderSaid } from "../../../../lib/chem/perception/graph";
import { placeStereo, type Wedge } from "../../../../lib/layout/stereo";
import { readStereo, sameConfiguration } from "../../../../lib/layout/drawn";
import { identity, unitsOf, type IdentityInput } from "../../../../lib/chem/identity";
import type { Tetrahedral } from "../../../../lib/chem/perception/stereo/types";
import { plainHydrogenAtoms } from "../../../../lib/chem/perception/fold";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import { refText } from "../../../../lib/chem/reference";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import type { StructureEdit } from "../document";
import { degrees, drawingOf, narrowEnd, readAs, undrawnHydrogens } from "../chem/drawing";
import { identityInputOf, labelsDrawnOut } from "../chem/identityOf";
import { drawnWritten } from "../chem/drawnSmiles";
import { facesShown } from "../chem/facesDrawn";
import { keepsAny, keptFrom, marksOnly, withKept } from "../configuration/kept";
import { readingOf } from "../configuration/changes";
import { newBondFrom } from "../utils/geometry";
import type { Atom, Bond, Model } from "../store/types";
import type { Lit } from "./change";
import { asElements, elementsOf } from "./mapped";
import * as ownMath from "../../../../lib/ownMath";

type Pt = { x: number; y: number };
type Box = { x0: number; y0: number; x1: number; y1: number };

const SET_EXAMPLE = '{"command": "set", "id": "bond:7", "order": "double"}';
const PUT_EXAMPLE = '{"what": "structure", "smiles": "CC(=O)O"}';

/**
 * A rewrite drafted against a drawing - or why not: the person's words, then the model's, and the form that works where it is not
 * `rewrite`'s; `notThere`, where a map names an atom of no structure in scope - answered as what is not there.
 */
export type Drafted =
  | { ok: true; edit: StructureEdit; lit: Lit; added: number[]; removed: number[]; marked: number[] }
  | { ok: false; said: string; more: string; example?: string; notThere?: true };

/**
 * Where a rewrite is drafted: the room in the frame its new atoms are to lie in, where there is one, and that room as the model is told
 * it; the atoms in the conversation's scope (`inFrame`) - a map naming any other is answered as what is not there.
 */
export type DraftAt = { room: Box | null; roomSaid: string; inFrame: readonly number[] };

/** What a draft is asked with, as the worker takes it (conversation/rewriteWorker): `rewritten`'s arguments. */
export type DraftAsked = { model: Model; nextId: number; ids: number[]; name: string; text: string; where: DraftAt };

/** Whether `p` lies in `b`, its edges in it. */
const within = (b: Box, p: Pt) => p.x >= b.x0 && p.x <= b.x1 && p.y >= b.y0 && p.y <= b.y1;

const refused = (said: string, more = "", example?: string): Drafted => ({ ok: false, said, more, ...(example ? { example } : {}) });

const median = (xs: number[]) => {
  const s = xs.filter((v) => Number.isFinite(v) && v > 0).sort((p, q) => p - q);
  return s.length ? s[s.length >> 1] : 0;
};

/** Fields an atom made another element or charge no longer carries: what it was drawn as (setAtomChemistry's, document). */
const CHEMISTRY_DROPPED = ["charge", "radical", "isotope", "rgroups", "list", "valence", "hCount", "abbrev", "shown", "typed", "map", "config"] as const;
/** Fields a bond made another order no longer carries: its wedge, its line and its query - as the bond's menu makes it (utils/bondKinds). */
const ORDER_DROPPED = ["display", "narrow", "query", "stereoAt", "config", "dative", "hydrogen", "coordination", "quadruple"] as const;

function without<T extends object>(o: T, keys: readonly string[]): T {
  const out = { ...o } as Record<string, unknown>;
  for (const k of keys) delete out[k];
  return out as T;
}

/** `p` turned by `t` (and mirrored first across the x-axis, where `mirror`), about the origin. */
const turned = (p: Pt, t: number, mirror: boolean): Pt => {
  const y = mirror ? -p.y : p.y;
  return { x: p.x * ownMath.cos(t) - y * ownMath.sin(t), y: p.x * ownMath.sin(t) + y * ownMath.cos(t) };
};

/** `p` mirrored across the line through `u` and `v`. */
function mirroredAcross(p: Pt, u: Pt, v: Pt): Pt {
  const dx = v.x - u.x;
  const dy = v.y - u.y;
  const len2 = dx * dx + dy * dy || 1;
  const t = ((p.x - u.x) * dx + (p.y - u.y) * dy) / len2;
  const f = { x: u.x + t * dx, y: u.y + t * dy };
  return { x: 2 * f.x - p.x, y: 2 * f.y - p.y };
}

/** Which atoms of `part` are drawn plain H's, as the core tells one (perception/fold `plainHydrogenAtoms`): an H with nothing more, on one single bond. */
function plainHydrogensDrawn(part: Model): Set<number> {
  const index = new Map(part.atoms.map((a, i) => [a.id, i]));
  const plain = plainHydrogenAtoms({
    atoms: part.atoms.map((a) => ({ el: readAs(a), ...(a.charge ? { charge: a.charge } : {}), ...(a.isotope ? { isotope: a.isotope } : {}), ...(a.radical ? { radical: a.radical } : {}) })),
    bonds: part.bonds.flatMap((b) => (index.has(b.a) && index.has(b.b) ? [{ a: index.get(b.a)!, b: index.get(b.b)!, order: b.order }] : [])),
  });
  return new Set(part.atoms.filter((_, i) => plain[i]).map((a) => a.id));
}

/**
 * `text` - the structure `name` (atoms `ids`) as it should be - drafted against the page's drawing `model` (the structure and what lies
 * round it, at least), new ids from `nextId`, every new atom inside the room `where` says, where there is one. Nothing on the page is
 * changed here.
 */
export function rewritten(model: Model, nextId: number, ids: readonly number[], name: string, text: string, where: DraftAt): Drafted {
  const { room } = where;
  const scoped = new Set(where.inFrame);
  const inFrame = (atom: number) => scoped.has(atom);
  const inPart = new Set(ids);
  // (the structure as the page keeps it - and as its marks alone say it, which a rewrite reads and redraws: configuration/kept)
  const kept: Model = { atoms: model.atoms.filter((a) => inPart.has(a.id)), bonds: model.bonds.filter((b) => inPart.has(b.a) || inPart.has(b.b)) };
  const part = marksOnly(kept);
  const stepwise = 'Change it a bond or an atom at a time with "set"';
  if (part.bonds.some((b) => !inPart.has(b.a) || !inPart.has(b.b) || b.dative || b.hydrogen || b.coordination || b.endpoints?.length))
    return refused("A structure with a dative, coordination or hydrogen bond, or a bond to a ring as a whole, is not rewritten in place", `${name} has one - ${stepwise}`, SET_EXAMPLE);
  // (in depth, or by the edge in front of a ring bound to a metal face-on, which says which face the metal is on: chem/facesDrawn)
  if (part.atoms.some((a) => a.z != null) || facesShown(part).length) return refused("A structure drawn in perspective is not rewritten in place", `${name} is - ${stepwise}`, SET_EXAMPLE);

  // the form, read by Meno's own reader - its bonds Kekule (lib/layout/smilesInput)
  let s: SmilesRead;
  let input: LayoutInput;
  try {
    s = readSmiles(text);
    input = smilesInput(text);
  } catch (e) {
    // (why, and where: "... joins no atom (character 2)")
    const why = (e instanceof Error ? e.message : String(e)).replace(/\. /g, "; ");
    return refused("Meno does not read that as a SMILES", `${JSON.stringify(text.slice(0, 80))}: ${why}${e instanceof SmilesError && e.code !== "empty" ? ` (character ${e.at + 1})` : ""}`);
  }
  if (!s.atoms.length) return refused("That SMILES holds no atom");
  if (s.bonds.some((b) => b.coordination)) return refused("A rewrite writes no dative or coordination bond", stepwise, SET_EXAMPLE);
  // (a metal's arrangement - square planar, octahedral, trigonal bipyramidal - is not redrawn by a rewrite: refused, never dropped unsaid)
  if (s.marks.some((m) => m.class === "SP" || m.class === "OH" || m.class === "TB")) return refused("A rewrite writes no arrangement at a metal (@SP, @OH or @TB)", stepwise, SET_EXAMPLE);

  // each atom of the form: one of the structure's by its map, else new
  const { el: elementOf, groups } = elementsOf(part);
  const pageAtom = new Map(part.atoms.map((a) => [a.id, a]));
  const idOf: number[] = [];
  const mapped = new Set<number>();
  let next = nextId;
  for (const [i, a] of s.atoms.entries()) {
    const c = a.cls;
    if (c == null) {
      if (a.el === "*") return refused('A "*" stands for nothing Meno knows', `An atom that stands for a group is kept as [*:n], n its id as read gives it`);
      continue;
    }
    const atom = refText({ atom: c });
    if (!pageAtom.has(c)) {
      // (an atom of another structure in the frame named as that; one outside it, or none, as what is not there)
      if (model.atoms.some((x) => x.id === c) && inFrame(c)) return refused("A rewrite changes its own structure alone", `:${c} names ${atom}, of another structure: rewrite that one on its own`);
      return { ok: false, said: "", more: `:${c} names no atom of ${name}: a map names an atom of the structure as read names it`, notThere: true };
    }
    if (mapped.has(c)) return refused("An atom is mapped twice", `${atom} is`);
    mapped.add(c);
    idOf[i] = c;
    if (groups.has(c) && a.el !== "*") return refused("An atom that stands for a group is kept as it is, or left out", `${atom} stands for ${pageAtom.get(c)!.el}: keep it as [*:${c}], or leave it out and write its atoms`);
    if (!groups.has(c) && a.el === "*") return refused('Only an atom that stands for a group is written "*"', `${atom} is ${elementOf.get(c)}: write its element`);
  }
  for (const i of s.atoms.keys()) if (idOf[i] == null) idOf[i] = next++;
  const formOf = new Map(idOf.map((id, i) => [id, i]));

  // a drawn H the form leaves out: kept where its atom still carries that many H's, gone where it carries none - and where it carries
  // fewer, which stay must be said (Meno never guesses which of two H's was replaced)
  const plainH = plainHydrogensDrawn(part);
  const parentOf = (h: number) => {
    const b = part.bonds.find((x) => x.a === h || x.b === h);
    return b ? (b.a === h ? b.b : b.a) : undefined;
  };
  const leftOut = new Map<number, number[]>();
  for (const h of plainH) {
    if (mapped.has(h)) continue;
    const p = parentOf(h);
    if (p == null || !mapped.has(p)) continue;
    leftOut.set(p, [...(leftOut.get(p) ?? []), h]);
  }
  const keptH = new Map<number, number>();
  for (const [p, hs] of leftOut) {
    const n = s.atoms[formOf.get(p)!].hs ?? 0;
    if (n >= hs.length) for (const h of hs) keptH.set(h, p);
    else if (n > 0)
      return refused("Say which drawn H stays", `${refText({ atom: p })} has drawn H's ${hs.map((h) => refText({ atom: h })).join(", ")} and the form leaves it ${n}: map each that stays, as [H:${hs[0]}]`);
  }
  const keptHCount = (p: number) => [...keptH.values()].filter((x) => x === p).length;

  // its bonds' orders: an aromatic ring in the Kekule form the page draws it in, where that is one of the ring's own
  const orders = input.bonds.map((b) => b.order);
  const pageBond = new Map(part.bonds.map((b) => [key(b.a, b.b), b]));
  const aromatic = s.bonds.flatMap((b, k) => (b.order === 4 ? [k] : []));
  const done = new Set<number>();
  for (const start of aromatic) {
    if (done.has(start)) continue;
    // (one system of aromatic bonds, joined through their atoms)
    const system = [start];
    done.add(start);
    for (let q = 0; q < system.length; q++) {
      const b = s.bonds[system[q]];
      for (const k of aromatic) {
        const o = s.bonds[k];
        if (!done.has(k) && (o.a1 === b.a1 || o.a1 === b.a2 || o.a2 === b.a1 || o.a2 === b.a2)) {
          done.add(k);
          system.push(k);
        }
      }
    }
    const drawnAs = system.map((k) => pageBond.get(key(idOf[s.bonds[k].a1], idOf[s.bonds[k].a2]))?.order);
    if (drawnAs.some((o) => o !== 1 && o !== 2)) continue;
    // (the same double bonds at each atom: another Kekule form of the same ring)
    const doubles = (pick: (k: number, n: number) => number) => {
      const at = new Map<number, number>();
      system.forEach((k, n) => {
        const d = pick(k, n) === 2 ? 1 : 0;
        for (const end of [s.bonds[k].a1, s.bonds[k].a2]) at.set(end, (at.get(end) ?? 0) + d);
      });
      return at;
    };
    const page = doubles((_, n) => drawnAs[n]!);
    const kekule = doubles((k) => orders[k]);
    if ([...kekule].every(([a, d]) => page.get(a) === d)) system.forEach((k, n) => (orders[k] = drawnAs[n]!));
  }

  // the structure as it is to be: kept atoms and bonds as they were where nothing of them changes, the drawn H's kept with theirs
  const hBonds = part.bonds.filter((b) => keptH.has(b.a) || keptH.has(b.b));
  const bondsOfAt = (bonds: readonly { a: number; b: number; order: number; quadruple?: true }[], id: number) =>
    bonds
      .filter((b) => b.a === id || b.b === id)
      .map((b) => `${b.a === id ? b.b : b.a}:${orderSaid(b)}`)
      .sort()
      .join(",");
  const formBonds = [...s.bonds.map((b, k) => ({ a: idOf[b.a1], b: idOf[b.a2], order: orders[k], ...(b.quadruple ? { quadruple: true as const } : {}) })), ...hBonds];
  const atoms: Atom[] = [
    ...s.atoms.map((a, i) => {
      const id = idOf[i];
      const was = pageAtom.get(id);
      const chem = { el: a.el, ...(a.charge ? { charge: a.charge } : {}), ...(a.isotope ? { isotope: a.isotope } : {}) };
      if (!was) return { id, x: NaN, y: NaN, r: 0.9, ...chem } as Atom;
      if (groups.has(id)) return was;
      const same = elementOf.get(id) === a.el && (was.charge ?? 0) === (a.charge ?? 0) && (was.isotope ?? 0) === (a.isotope ?? 0);
      // (a label written for its H's - OH, NH2 - kept while its bonds leave it those H's: else drawn as its element, its H's then following)
      if (same && (isElementSymbol(was.el) || bondsOfAt(part.bonds, id) === bondsOfAt(formBonds, id))) return was;
      const marked = (a.charge ?? 0) !== 0 && was.chargeAt;
      return { ...without(was, CHEMISTRY_DROPPED), ...chem, ...(marked ? { chargeAt: was.chargeAt } : {}) } as Atom;
    }),
    ...part.atoms.filter((a) => keptH.has(a.id)),
  ];
  const bondIdOf: number[] = [];
  const bonds: Bond[] = [
    ...s.bonds.map((b, k) => {
      const p = idOf[b.a1];
      const q = idOf[b.a2];
      const was = pageBond.get(key(p, q));
      const order = orders[k] as Bond["order"];
      bondIdOf[k] = was ? was.id : next;
      const four = b.quadruple ? { quadruple: true as const } : {};
      if (!was) return { id: next++, a: p, b: q, order, stereo: "none", ...four } as Bond;
      if (was.order === order && isQuadruple(was) === !!b.quadruple) return was;
      return { ...without(was, ORDER_DROPPED), order, stereo: "none", ...four } as Bond;
    }),
    ...hBonds,
  ];
  const newIds = new Set(atoms.filter((a) => !pageAtom.has(a.id)).map((a) => a.id));

  // each atom's H's as the page counts them: where the form writes them in a bracket, they must be those (a drawn H kept among them)
  const counted = undrawnHydrogens({ atoms: atoms.map((a) => ({ ...a, x: 0, y: 0 })), bonds });
  for (const [i, a] of s.atoms.entries()) {
    const id = idOf[i];
    if (a.hs == null || groups.has(id) || a.el === "H") continue;
    const n = (counted.get(id) ?? 0) + keptHCount(id);
    if (n === a.hs) continue;
    const who = pageAtom.has(id) ? refText({ atom: id }) : `The new ${a.el}`;
    const hs = n ? `H${n > 1 ? n : ""}` : "";
    const charge = a.charge ? `${a.charge > 0 ? "+" : "-"}${Math.abs(a.charge) > 1 ? Math.abs(a.charge) : ""}` : "";
    return refused("An atom is written with more or fewer H's than its bonds leave it", `${who} is written with ${a.hs} H, where its bonds leave it ${n} as Meno counts them: write it [${a.el}${hs}${charge}${pageAtom.has(id) ? `:${id}` : ""}]`);
  }

  // what the chemistry touches: atoms made another element or charge, taken away or new, and the ends of each bond made, gone or reordered
  const touched = new Set<number>();
  const nowAtom = new Map(atoms.map((a) => [a.id, a]));
  for (const a of part.atoms) if (nowAtom.get(a.id) !== a) touched.add(a.id);
  for (const id of newIds) touched.add(id);
  const nowBond = new Map(bonds.map((b) => [b.id, b]));
  const wasBond = new Map(part.bonds.map((b) => [b.id, b]));
  for (const b of bonds) if (wasBond.get(b.id) !== b) [b.a, b.b].forEach((x) => touched.add(x));
  for (const b of part.bonds) if (nowBond.get(b.id) !== b) [b.a, b.b].forEach((x) => touched.add(x));

  // the configuration the form gives, unit by unit - only where it sets something (lib/chem/identity `unitsOf`); a drawn H kept stands
  // for the H the form leaves its centre; its isotopes and its quadruple bonds, which the engine's own input leaves out, with it
  const formInput = {
    ...input,
    atoms: input.atoms.map((a, i) => (s.atoms[i].isotope ? { ...a, isotope: s.atoms[i].isotope } : a)),
    bonds: input.bonds.map((b, k) => (s.bonds[k].quadruple ? { ...b, quadruple: true } : b)),
  } as unknown as IdentityInput;
  const sets = unitsOf(formInput);
  const hKeptOn = new Map([...keptH].map(([h, p]) => [p, h]));
  const wanted = new Map<number, Tetrahedral>();
  input.atoms.forEach((a, i) => {
    if (!a.tetra || !sets({ kind: "centre", at: i })) return;
    const c = idOf[i];
    wanted.set(c, { neighbours: a.tetra.neighbours.map((n) => (n < 0 ? (hKeptOn.get(c) ?? -1) : idOf[n])), volume: a.tetra.volume });
  });

  // the new atoms placed, each part of them beside the atoms it is bonded to, clear of what is drawn round it
  const at = new Map<number, Pt>(part.atoms.filter((a) => nowAtom.has(a.id)).map((a) => [a.id, { x: a.x, y: a.y }]));
  const length = median(part.bonds.map((b) => ownMath.hypot(pageAtom.get(b.a)!.x - pageAtom.get(b.b)!.x, pageAtom.get(b.a)!.y - pageAtom.get(b.b)!.y))) || NOMINAL_BOND_LENGTH;
  const xs = part.atoms.map((a) => a.x);
  const ys = part.atoms.map((a) => a.y);
  const near = { x0: Math.min(...xs) - 6 * length, x1: Math.max(...xs) + 6 * length, y0: Math.min(...ys) - 6 * length, y1: Math.max(...ys) + 6 * length };
  const others = model.atoms.filter((a) => !inPart.has(a.id) && within(near, a)).map((a) => ({ x: a.x, y: a.y }));
  const neighbours = (id: number) => bonds.flatMap((b) => (b.a === id ? [b.b] : b.b === id ? [b.a] : []));
  const left = [...newIds];
  while (left.some((id) => !at.has(id))) {
    // (one part: the new atoms joined to the first not yet placed through new atoms alone)
    const first = left.find((id) => !at.has(id))!;
    const piece = [first];
    for (let q = 0; q < piece.length; q++) for (const n of neighbours(piece[q])) if (newIds.has(n) && !piece.includes(n)) piece.push(n);
    const anchors = [...new Set(piece.flatMap((id) => neighbours(id).filter((n) => at.has(n))))];
    if (!anchors.length) return refused("New atoms must hang on an atom kept: a structure of their own is put down instead", 'Put it down with "put"', PUT_EXAMPLE);
    const placed = placePiece(piece, anchors, atoms, bonds, at, others, length, s, input, formOf);
    if (!placed)
      return refused("The new atoms could not be placed clear of what is drawn without moving atoms: nothing was changed", `Beside ${anchors.map((id) => refText({ atom: id })).join(" and ")} - ${stepwise}`, SET_EXAMPLE);
    for (const [id, p] of placed) at.set(id, p);
  }
  const outOfRoom = (ps: readonly Pt[]) =>
    room && ps.some((p) => !within(room, p)) ? refused("It would reach outside the frame, or under its card: nothing was changed", `Room in the frame: ${where.roomSaid}`) : null;
  const outside = outOfRoom([...newIds].map((id) => at.get(id)!));
  if (outside) return outside;
  let drawn: Model = { atoms: atoms.map((a) => (newIds.has(a.id) ? { ...a, ...at.get(a.id)! } : a)), bonds };

  const read = (m: Model) => {
    const drawing = drawingOf(m);
    const idAt = new Map([...drawing.index].map(([id, i]) => [i, id]));
    const idIn = (n: number) => (n < 0 ? -1 : idAt.get(n)!);
    const st = readStereo(drawing.atoms, drawing.bonds);
    const tetra = new Map([...st.tetra].map(([i, t]) => [idIn(i), { neighbours: t.neighbours.map(idIn), volume: t.volume } as Tetrahedral]));
    const cisTrans = new Map(
      [...st.cisTrans].map(([k, c]) => {
        const b = drawing.bonds[k];
        return [key(idIn(b.a), idIn(b.b)), { refs: [idIn(c.refs[0]), idIn(c.refs[1])] as const, cis: c.cis, ends: [idIn(b.a), idIn(b.b)] as const }];
      }),
    );
    return { drawing, tetra, cisTrans, idAt };
  };

  // a double bond the form sets cis or trans: as it lies, else a new part turned over across it
  /** Whether two readings of a double bond say the same: cis or trans of refs at each end, a ref on the other side counting once over. */
  const sameSide = (want: { refs: readonly number[]; cis: boolean; ends: readonly number[] }, now: { refs: readonly number[]; cis: boolean; ends: readonly number[] }) => {
    const refAt = (c: typeof want, end: number) => (neighbours(c.refs[0]).includes(end) && c.refs[0] !== end ? c.refs[0] : c.refs[1]);
    const flips = want.ends.filter((e) => refAt(want, e) !== refAt(now, e)).length;
    return (now.cis !== (flips % 2 === 1)) === want.cis;
  };
  for (const [k, b] of input.bonds.entries()) {
    if (!b.stereo || !sets({ kind: "bond", at: k })) continue;
    const ends = [idOf[b.a], idOf[b.b]] as const;
    const want = { refs: [idOf[b.stereo.refs[0]], idOf[b.stereo.refs[1]]], cis: b.stereo.cis, ends };
    const now = read(drawn).cisTrans.get(key(ends[0], ends[1]));
    if (now && sameSide(want, now)) continue;
    // (the side beyond one end, every atom of it new: turned over across the double bond's line)
    let turnedOver = false;
    for (const [end, other] of [ends, [ends[1], ends[0]] as const]) {
      const side: number[] = [];
      for (const n of neighbours(end)) if (n !== other) side.push(n);
      for (let q = 0; q < side.length; q++) for (const n of neighbours(side[q])) if (n !== end && !side.includes(n)) side.push(n);
      if (!side.length || side.includes(other) || side.some((id) => !newIds.has(id))) continue;
      const u = at.get(end)!;
      const v = at.get(other)!;
      const mirrored = new Map(side.map((id) => [id, mirroredAcross(at.get(id)!, u, v)]));
      const trial: Model = { ...drawn, atoms: drawn.atoms.map((a) => (mirrored.has(a.id) ? { ...a, ...mirrored.get(a.id)! } : a)) };
      const again = read(trial).cisTrans.get(key(ends[0], ends[1]));
      if (again && sameSide(want, again) && !outOfRoom([...mirrored.values()])) {
        for (const [id, p] of mirrored) at.set(id, p);
        drawn = trial;
        turnedOver = true;
        break;
      }
    }
    if (!turnedOver)
      return refused(
        "A double bond could not be drawn cis or trans as written without moving atoms kept: nothing was changed",
        `${refText({ bond: bondIdOf[k] })} lies ${now ? (now.cis ? "cis" : "trans") : "with neither cis nor trans"} as drawn, and the form has it ${want.cis ? "cis" : "trans"} - ${stepwise}`,
        SET_EXAMPLE,
      );
  }

  // what the mapped SMILES does not write (read's notInSmiles, a metal's arrangement): kept where it and its neighbours are untouched - by the chemistry, or by a
  // centre beside it drawn anew - refused where it is not
  const unwritten = drawnWritten(asElements(kept, true), "as drawn").unwritten;
  const before = read(drawn);
  const redraw = new Set<number>();
  for (const id of new Set([...wanted.keys(), ...before.tetra.keys()])) {
    const w = wanted.get(id);
    const t = before.tetra.get(id);
    if (!(w && t && sameConfiguration(w, t))) redraw.add(id);
  }
  const keptAround = new Set(unwritten.atoms.filter((id) => !wanted.has(id)));
  for (const id of keptAround) redraw.delete(id);
  const pageNeighbours = (id: number) => part.bonds.flatMap((b) => (b.a === id ? [b.b] : b.b === id ? [b.a] : []));
  const reached = (id: number) => touched.has(id) || redraw.has(id) || pageNeighbours(id).some((n) => touched.has(n) || redraw.has(n));
  const atomsHit = unwritten.atoms.filter((id) => wanted.has(id) || reached(id));
  const bondsHit = unwritten.bonds.filter((id) => {
    const b = wasBond.get(id);
    return !b || nowBond.get(id) !== b || reached(b.a) || reached(b.b);
  });
  if (atomsHit.length || bondsHit.length)
    return refused(
      "It would change stereo a SMILES does not write: nothing was changed",
      `${[...atomsHit.map((id) => refText({ atom: id })), ...bondsHit.map((id) => refText({ bond: id }))].join(", ")} - in read's "notInSmiles", or a metal's arrangement - ${stepwise}`,
      SET_EXAMPLE,
    );

  // each centre: its marks kept where it says what the form does; inverted, its own wedges turned the other way where that says it;
  // else taken off, and drawn anew with Meno's own marks where the form gives one
  const marked: number[] = [];
  const inverted = [...redraw].filter((id) => wanted.has(id) && before.tetra.has(id));
  if (inverted.length) {
    const degree = degrees(drawn.bonds);
    const flip = (m: Model, centres: ReadonlySet<number>): Model => ({
      ...m,
      bonds: m.bonds.map((b) => ((b.stereo === "up" || b.stereo === "down") && centres.has(narrowEnd(b, degree)) ? ({ ...b, stereo: b.stereo === "up" ? "down" : "up" } as Bond) : b)),
    });
    const tried = read(flip(drawn, new Set(inverted)));
    const turnedOver = inverted.filter((id) => {
      const t = tried.tetra.get(id);
      return !!t && sameConfiguration(wanted.get(id)!, t);
    });
    if (turnedOver.length) {
      drawn = flip(drawn, new Set(turnedOver));
      for (const id of turnedOver) redraw.delete(id);
      marked.push(...turnedOver);
    }
  }
  if (redraw.size) {
    const degree = degrees(drawn.bonds);
    drawn = {
      ...drawn,
      bonds: drawn.bonds.map((b) => ((b.stereo === "up" || b.stereo === "down") && redraw.has(narrowEnd(b, degree)) ? ({ ...without(b, ["narrow", "stereoAt"]), stereo: "none" } as Bond) : b)),
    };
    const place = [...redraw].filter((id) => wanted.has(id));
    if (place.length) {
      const { drawing, idAt } = read(drawn);
      const index = drawing.index;
      const mol = perceive({ atoms: drawing.atoms.map((a) => ({ el: a.el ?? "C", hs: a.hs })), bonds: drawing.bonds.map(({ a, b, order }) => ({ a, b, order })) });
      const k = median(drawing.bonds.map(({ a, b }) => ownMath.hypot(drawing.atoms[a].x - drawing.atoms[b].x, drawing.atoms[a].y - drawing.atoms[b].y))) || 1;
      const pos = new Map(drawing.atoms.map((a, i) => [i, { x: a.x / k, y: a.y / k }]));
      const idx = (id: number) => (id < 0 ? -1 : index.get(id)!);
      const given = new Map(
        place.map((id) => {
          const w = wanted.get(id)!;
          return [index.get(id)!, { neighbours: w.neighbours.map(idx), volume: w.volume } as Tetrahedral];
        }),
      );
      // (the wedges kept, each another centre's: not taken, and their centres still centres to those beside them)
      const deg = degrees(drawn.bonds);
      const kept: Wedge[] = drawn.bonds.flatMap((b) => {
        if (b.stereo !== "up" && b.stereo !== "down") return [];
        const from = narrowEnd(b, deg);
        return [{ from: index.get(from)!, to: index.get(from === b.a ? b.b : b.a)!, stereo: b.stereo }];
      });
      const taken = new Set(kept.map((w) => key(w.from, w.to)));
      const out = placeStereo(mol, pos, given, taken, { stereo: { wedges: kept, hydrogens: [] } });
      const extraAtoms: Atom[] = [];
      const extraBonds: Bond[] = [];
      const wedgeOn = new Map<string, { stereo: "up" | "down"; narrow: number }>();
      for (const w of out.wedges) {
        const from = idAt.get(w.from)!;
        if (w.to >= 0) {
          wedgeOn.set(key(from, idAt.get(w.to)!), { stereo: w.stereo, narrow: from });
          continue;
        }
        // (an H drawn to carry the wedge, where the centre has no other bond to put it on - as Clean-up draws one)
        const h = out.hydrogens.find((x) => x.on === w.from);
        if (!h) continue;
        const hId = next++;
        extraAtoms.push({ id: hId, el: "H", x: h.at.x * k, y: h.at.y * k, r: 0.9 } as Atom);
        extraBonds.push({ id: next++, a: from, b: hId, order: 1, stereo: w.stereo, narrow: from } as Bond);
      }
      const hOut = outOfRoom(extraAtoms);
      if (hOut) return hOut;
      drawn = {
        atoms: [...drawn.atoms, ...extraAtoms],
        bonds: [
          ...drawn.bonds.map((b) => {
            const w = wedgeOn.get(key(b.a, b.b));
            return w && b.order === 1 ? ({ ...without(b, ["display", "stereoAt"]), stereo: w.stereo, narrow: w.narrow } as Bond) : b;
          }),
          ...extraBonds,
        ],
      };
      for (const a of extraAtoms) newIds.add(a.id);
    }
    marked.push(...[...redraw].filter((id) => wanted.has(id) || before.tetra.has(id)));
  }
  marked.sort((p, q) => p - q);

  // read back: what would be drawn must read as the form - a double bond the form leaves open read as it lies, and what the SMILES does
  // not write, kept untouched, left out of both
  const final = read(drawn);
  for (const [id, w] of wanted) {
    const t = final.tetra.get(id);
    if (!t || !sameConfiguration(w, t)) return refused("A centre's configuration could not be drawn where it is: nothing was changed", `${refText({ atom: id })} - ${stepwise}`, SET_EXAMPLE);
  }
  const formIndex = (id: number, end: number, other: number): { at: number; flip: boolean } | null => {
    const i = formOf.get(id);
    if (i != null) return { at: i, flip: false };
    // (a drawn H kept as a ref: the end's other neighbour in the form instead, on the other side)
    const instead = neighbours(end).find((n) => n !== id && n !== other && formOf.has(n));
    return instead != null ? { at: formOf.get(instead)!, flip: true } : null;
  };
  const asRead = {
    ...formInput,
    bonds: formInput.bonds.map((b) => {
      if (b.order !== 2 || b.stereo) return b;
      const p = idOf[b.a];
      const q = idOf[b.b];
      const c = final.cisTrans.get(key(p, q));
      if (!c) return b;
      // (the ref on the bond's first end first, as identity takes it)
      const first = neighbours(p).includes(c.refs[0]) && c.refs[0] !== p ? 0 : 1;
      const r0 = formIndex(c.refs[first], p, q);
      const r1 = formIndex(c.refs[1 - first], q, p);
      if (!r0 || !r1) return b;
      return { ...b, stereo: { refs: [r0.at, r1.at] as [number, number], cis: c.cis !== (r0.flip !== r1.flip) } };
    }),
  } as IdentityInput;
  const drawnOut = labelsDrawnOut(asElements(drawn, false));
  const { input: drawnInput } = identityInputOf(drawnOut);
  const { axes: _x, cumulated: _c, arrangements: _a, ...plain } = drawnInput;
  const asDrawn = { ...plain, atoms: plain.atoms.map((a, i) => (a.tetra && keptAround.has(drawnOut.atoms[i].id) ? without(a, ["tetra"]) : a)) } as IdentityInput;
  if (identity(asRead).text !== identity(asDrawn).text)
    return refused("Drawn in place it would not be the compound written: nothing was changed", `Drawn here it would read ${drawnWritten(asElements(drawn, false), "as drawn").smiles} - ${stepwise}`, SET_EXAMPLE);

  // what changed: lit till it is kept or discarded
  const was = new Map(part.atoms.map((a) => [a.id, a]));
  const nowIds = new Set(drawn.atoms.map((a) => a.id));
  const nowBonds = new Set(drawn.bonds.map((b) => b.id));
  const removed = part.atoms.filter((a) => !nowIds.has(a.id)).map((a) => a.id);
  const litBonds = drawn.bonds.filter((b) => wasBond.get(b.id) !== b);
  const litAtoms = new Set(drawn.atoms.filter((a) => was.get(a.id) !== a).map((a) => a.id));
  for (const b of litBonds) for (const end of [b.a, b.b]) litAtoms.add(end);
  for (const b of part.bonds) if (!nowBonds.has(b.id)) for (const end of [b.a, b.b]) if (nowIds.has(end)) litAtoms.add(end);
  if (!litAtoms.size && !litBonds.length && !removed.length) return refused("It is drawn so already: nothing was changed");

  // the configuration it states, kept on its atoms and bonds in the same step - what the SMILES does not write as the page keeps it,
  // or, where the page keeps nothing of the structure yet, as its drawing reads, as for any edit (configuration/watch `keepNow`) - and
  // each atom and bond as the page has it where nothing of it changed
  const keptBefore = keepsAny(kept);
  const restated = withKept(drawn, keptBefore ? new Set([...nowIds].filter((id) => !keptAround.has(id))) : nowIds, keptFrom(drawn, readingOf(drawn)));
  const keptAtom = new Map(kept.atoms.map((a) => [a.id, a]));
  const keptBond = new Map(kept.bonds.map((b) => [b.id, b]));
  const same = (p: unknown, q: unknown) => p === q || JSON.stringify(p) === JSON.stringify(q);
  const asKept = <T extends { id: number }>(x: T, page: T | undefined, held: boolean): T => {
    if (!page) return x;
    if (held) return page;
    const { config: _k, ...bare } = page as T & { config?: unknown };
    const { config: _n, ...mine } = x as T & { config?: unknown };
    return same(bare, mine) && same((page as { config?: unknown }).config, (x as { config?: unknown }).config) ? page : x;
  };
  const drawnAtom = new Map(drawn.atoms.map((a) => [a.id, a]));
  const edit: StructureEdit = {
    was: [...ids],
    atoms: restated.atoms.map((a) => asKept(a, keptAtom.get(a.id), keptBefore && keptAround.has(a.id) && was.get(a.id) === drawnAtom.get(a.id))),
    bonds: restated.bonds.map((b) => asKept(b, keptBond.get(b.id), keptBefore && (keptAround.has(b.a) || keptAround.has(b.b)) && wasBond.get(b.id) === b)),
    nextId: next,
  };
  return {
    ok: true,
    edit,
    lit: { atoms: [...litAtoms].sort((p, q) => p - q), bonds: litBonds.map((b) => b.id).sort((p, q) => p - q) },
    added: [...newIds].sort((p, q) => p - q),
    removed,
    marked,
  };
}

/**
 * Where a part of new atoms (`piece`) goes, bonded to atoms already placed (`anchors`): laid out by Meno's engine with its anchors, then
 * set on them - one anchor, turned so that its bond out leaves the anchor where a double-click there draws one (utils/geometry
 * `newBondFrom`), mirrored or turned on where that is clearer of what is there; two or more, fitted onto them, where they lie as the
 * engine lays them out. Clear of the structure's atoms and of `others` drawn round it. Null where it cannot be set without moving an
 * atom placed.
 */
function placePiece(
  piece: readonly number[],
  anchors: readonly number[],
  atoms: readonly Atom[],
  bonds: readonly Bond[],
  at: ReadonlyMap<number, Pt>,
  others: readonly Pt[],
  length: number,
  s: Smiles,
  input: LayoutInput,
  formOf: ReadonlyMap<number, number>,
): Map<number, Pt> | null {
  const ids = [...piece, ...anchors];
  const index = new Map(ids.map((id, i) => [id, i]));
  const byId = new Map(atoms.map((a) => [a.id, a]));
  const inside = bonds.filter((b) => index.has(b.a) && index.has(b.b));
  // (the form's cis or trans for a double bond wholly inside, given to the engine)
  const fragBonds = inside.map((b) => {
    const k = s.bonds.findIndex((x) => (formOf.get(b.a) === x.a1 && formOf.get(b.b) === x.a2) || (formOf.get(b.a) === x.a2 && formOf.get(b.b) === x.a1));
    const st = k >= 0 ? input.bonds[k].stereo : undefined;
    const refs = st ? st.refs.map((r) => ids.findIndex((id) => formOf.get(id) === r)) : [];
    const ordered = st && refs.every((r) => r >= 0) ? { stereo: { refs: [refs[0], refs[1]] as [number, number], cis: st.cis } } : {};
    return { a: index.get(b.a)!, b: index.get(b.b)!, order: b.order, ...ordered };
  });
  const fragment: LayoutInput = {
    atoms: ids.map((id) => {
      const a = byId.get(id)!;
      const i = formOf.get(id);
      const hs = i != null ? input.atoms[i].hs : 0;
      // (an atom as a reader of elements reads it: a group held under a label - a typed Pr, propyl - laid as a carbon, never as the element)
      const el = readAs(a);
      return { el: isElementSymbol(el) ? el : "C", hs, ...(a.charge ? { charge: a.charge } : {}) };
    }),
    bonds: fragBonds,
  };
  let laid;
  try {
    laid = layout2D(fragment);
  } catch {
    return null;
  }
  const f = ids.map((_, i) => ({ x: laid.x[i], y: laid.y[i] }));
  const scale = length / (median(fragBonds.map((b) => ownMath.hypot(f[b.a].x - f[b.b].x, f[b.a].y - f[b.b].y))) || 1);
  // (with what each is: a new bond goes straight on from an atom drawn straight through)
  const placedAtoms = [...at].map(([id, p]) => ({ ...byId.get(id), id, ...p }));
  const placedBonds = bonds.filter((b) => at.has(b.a) && at.has(b.b));
  const bonded = (p: number, q: number) => bonds.some((b) => (b.a === p && b.b === q) || (b.b === p && b.a === q));
  const clearance = (out: Map<number, Pt>) => {
    let least = Infinity;
    for (const p of out.values()) {
      for (const q of placedAtoms) if (!anchors.includes(q.id)) least = Math.min(least, ownMath.hypot(p.x - q.x, p.y - q.y));
      for (const q of others) least = Math.min(least, ownMath.hypot(p.x - q.x, p.y - q.y));
    }
    for (const [id, p] of out) for (const a of anchors) if (!bonded(id, a)) least = Math.min(least, ownMath.hypot(p.x - at.get(a)!.x, p.y - at.get(a)!.y));
    return least;
  };
  const set = (t: number, mirror: boolean, from: Pt, to: Pt) => {
    const out = new Map<number, Pt>();
    for (const id of piece) {
      const i = index.get(id)!;
      const r = turned({ x: (f[i].x - from.x) * scale, y: (f[i].y - from.y) * scale }, t, mirror);
      out.set(id, { x: to.x + r.x, y: to.y + r.y });
    }
    return out;
  };
  if (anchors.length === 1) {
    const k = anchors[0];
    const kf = f[index.get(k)!];
    const kp = at.get(k)!;
    const out = piece.filter((id) => bonded(id, k));
    const mean = out.reduce((m, id) => ({ x: m.x + f[index.get(id)!].x - kf.x, y: m.y + f[index.get(id)!].y - kf.y }), { x: 0, y: 0 });
    // (away from the middle of what is drawn: where a double-click's new bond is drawn, round the atom's own room)
    const mid = placedAtoms.reduce((m, p) => ({ x: m.x + p.x / placedAtoms.length, y: m.y + p.y / placedAtoms.length }), { x: 0, y: 0 });
    const away = ownMath.hypot(kp.x - mid.x, kp.y - mid.y) > 1e-6 ? { x: kp.x + (kp.x - mid.x), y: kp.y + (kp.y - mid.y) } : { x: kp.x + 1, y: kp.y };
    const joined = out.length === 1 ? bonds.find((b) => (b.a === k && b.b === out[0]) || (b.b === k && b.a === out[0])) : undefined;
    const end = newBondFrom(placedAtoms, placedBonds, k, away, length, joined?.order);
    if (!end) return null;
    const want = ownMath.atan2(end.y - kp.y, end.x - kp.x);
    let best: { out: Map<number, Pt>; clear: number } | null = null;
    for (const turn of [0, Math.PI / 6, -Math.PI / 6, Math.PI / 3, -Math.PI / 3]) {
      for (const mirror of [false, true]) {
        const has = ownMath.atan2(mirror ? -mean.y : mean.y, mean.x);
        const placed = set(want + turn - has, mirror, kf, kp);
        const clear = clearance(placed);
        if (!best || clear > best.clear + 1e-9) best = { out: placed, clear };
      }
      // (on the double-click's own line where that is clear of what is there)
      if (turn === 0 && best && best.clear >= 0.6 * length) return best.out;
    }
    return best && best.clear >= 0.3 * length ? best.out : null;
  }
  // (two anchors or more: the engine's layout fitted onto where they are, turned and mirrored, never stretched)
  let best: { out: Map<number, Pt>; misfit: number } | null = null;
  for (const mirror of [false, true]) {
    const P = anchors.map((id) => {
      const p = f[index.get(id)!];
      return { x: p.x * scale, y: (mirror ? -p.y : p.y) * scale };
    });
    const Q = anchors.map((id) => at.get(id)!);
    const pc = P.reduce((m, p) => ({ x: m.x + p.x / P.length, y: m.y + p.y / P.length }), { x: 0, y: 0 });
    const qc = Q.reduce((m, p) => ({ x: m.x + p.x / Q.length, y: m.y + p.y / Q.length }), { x: 0, y: 0 });
    let sxx = 0;
    let sxy = 0;
    P.forEach((p, i) => {
      const a = { x: p.x - pc.x, y: p.y - pc.y };
      const b = { x: Q[i].x - qc.x, y: Q[i].y - qc.y };
      sxx += a.x * b.x + a.y * b.y;
      sxy += a.x * b.y - a.y * b.x;
    });
    const t = ownMath.atan2(sxy, sxx);
    const move = (p: Pt) => {
      const r = turned({ x: p.x - pc.x, y: p.y - pc.y }, t, false);
      return { x: qc.x + r.x, y: qc.y + r.y };
    };
    const misfit = Math.sqrt(
      P.reduce((m, p, i) => {
        const q = move(p);
        return m + ownMath.sq(q.x - Q[i].x) + ownMath.sq(q.y - Q[i].y);
      }, 0) / P.length,
    );
    const out = new Map(
      piece.map((id) => {
        const p = f[index.get(id)!];
        return [id, move({ x: p.x * scale, y: (mirror ? -p.y : p.y) * scale })] as const;
      }),
    );
    if (!best || misfit < best.misfit) best = { out, misfit };
  }
  if (!best || best.misfit > 0.35 * length) return null;
  // (every new bond to an anchor near a bond long)
  for (const [id, p] of best.out)
    for (const a of anchors)
      if (bonded(id, a)) {
        const d = ownMath.hypot(p.x - at.get(a)!.x, p.y - at.get(a)!.y);
        if (d < 0.6 * length || d > 1.5 * length) return null;
      }
  return clearance(best.out) >= 0.3 * length ? best.out : null;
}
