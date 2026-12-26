/**
 * A group written as a condensed formula, read by rule (docs/CTFILE.md,
 * *Labels read by rule*; the maintainer, 2026-10-10): OCH3, CH2OH, CH2Ph,
 * COMe, CO2CH3, OCOMe, SO2Me, CONHMe, OCHF2, NO. A label is such a group
 * where H put before it makes a whole molecule - closed-shell, each atom
 * at a valence it has (HOCH3, HCOMe, HNO) - the group being that molecule
 * without the H, bound where the H was.
 *
 * Read left to right, as a condensed formula is written: the first atom is
 * the one bound; an element's H follow it; a group (Me, Ph, Ac...) or a
 * halogen hangs on the atom before it; an oxygen or a sulfur is either a
 * double-bonded oxygen on the atom before it (the C=O of COMe, the S=O of
 * SO2Me) or the next atom of the chain (the O of CH2OH) - whichever makes
 * every atom's valence one it has, an =O tried first, but never an O an H
 * is written right after, whose H it is (the OH of SO2H); any other element is
 * the chain's next atom; what parentheses hold, with its count, hangs on
 * the atom before it (CH(CH3)2) - an O or an S alone in them an =O, as
 * one unbracketed may be (C(O)NMe2, C(O)OMe), a group alone in them as
 * it would unbracketed (N(iPr)2). Charges, and readings with an atom at a
 * valence it does not have - CO, CH2 - are none.
 *
 * O to O and S to S are bonded only where the label says so. A label that
 * begins with a count of O or S - O2Me, O3H, S2Me - names no group by
 * itself: none, unless it is a sulfone's, a sulfonate's or a nitrate's
 * turned round (./abbreviations `turnedOxo`). "OO" and "SS" written out are
 * the peroxide and the disulfide (OOH, OOtBu, SSMe), an =S on an S only in
 * brackets; a count of them is one only behind a carbon (CO3H, a peracid;
 * CH2O2H). Two O written one after the other on an S are its =O and the
 * chain's next atom, as on a C: SOOMe is S(=O)OMe, COOMe C(=O)OMe.
 */
import { implicitHydrogens, LABEL_VALENCES as VALENCES } from "./perception/hydrogens";

/** What hangs on the atom before it by one bond, an atom of its own: the halogens, and deuterium - D, written [2H] - wherever an H could stand (CD3, OD). */
const HANGING = new Set(["F", "Cl", "Br", "I", "D"]);
const OXO = new Set(["O", "S"]);
/** The atoms an O or an S written after them, in no brackets, may be doubly bonded to: C=O, N=O, P=O, S=O - no Si=O, Sn=O or B=O is written so. */
const TAKES_OXO = new Set(["C", "N", "P", "As", "S", "Se"]);
/** Whether `el`, written right after `on` in no brackets, may be double-bonded to it: no =S on an S or an Se, SS being a disulfide. */
const oxoOn = (on: string, el: string): boolean => OXO.has(el) && TAKES_OXO.has(on) && !(el === "S" && (on === "S" || on === "Se"));

/** A group's label, found at `i` in a text, longest first; and its SMILES, "*" first. */
export type GroupsAt = { at: (text: string, i: number) => string | undefined; smiles: (label: string) => string | undefined };

/** An item of a label; an element's `of`, how many its count makes of it (1, written with none). */
type Item = { kind: "element"; el: string; of: number } | { kind: "group"; smiles: string } | { kind: "branch"; items: Item[] };

/** The label read into elements (each as often as its count), groups and what parentheses hold, or null. */
function itemsOf(text: string, groups: GroupsAt): Item[] | null {
  const out: Item[] = [];
  let i = 0;
  while (i < text.length) {
    let found: Item[];
    let next: number;
    if (text[i] === "(") {
      let depth = 0;
      let j = i;
      for (; j < text.length; j++) {
        if (text[j] === "(") depth++;
        if (text[j] === ")" && --depth === 0) break;
      }
      if (j >= text.length) return null;
      const inner = itemsOf(text.slice(i + 1, j), groups);
      if (!inner?.length) return null;
      // (a group alone in them, with its count, hangs on the atom before as it would unbracketed: the (iPr)2 of N(iPr)2)
      found = inner.length === 1 && inner[0].kind === "group" ? inner : [{ kind: "branch", items: inner }];
      next = j + 1;
    } else {
      const g = groups.at(text, i);
      const smiles = g && groups.smiles(g);
      if (g && smiles) {
        found = [{ kind: "group", smiles }];
        next = i + g.length;
      } else {
        const m = /^[A-Z][a-z]?/.exec(text.slice(i));
        // (an S and an isopropyl, or an isobutyl, at a label's end or a bracket's: COSiPr is a thioester, no Si with one propyl)
        const branched = /^Si(?:Pr|Bu)(?=\)|$)/.test(text.slice(i));
        const el = m && (VALENCES[m[0]] && !branched ? m[0] : VALENCES[m[0][0]] ? m[0][0] : null);
        if (!el) return null;
        found = [{ kind: "element", el, of: 1 }];
        next = i + el.length;
      }
    }
    // its count
    const count = /^\d+/.exec(text.slice(next));
    const n = count ? Number(count[0]) : 1;
    if (n < 1 || n > 12) return null;
    for (let k = 0; k < n; k++) out.push(...found.map((it) => (it.kind === "element" ? { ...it, of: n } : it)));
    i = next + (count ? count[0].length : 0);
  }
  return out;
}

/** An atom of the chain as it is read: its element, how many H it has, and how far its valence is taken. */
type Atom = { el: string; hs: number; used: number };
/** What is read so far: the atoms, the bonds between them (`order` 1 or 2; `counted`, to an O or an S a count makes), what hangs on each - a group's SMILES - and which atom the chain is at. */
type Read = { atoms: Atom[]; bonds: { a: number; b: number; order: number; counted?: boolean }[]; groups: { on: number; smiles: string }[]; at: number };

/** How a label is read: `open`, its last atom has a bond to come, as typed on a bond's left (PhSO2); `end`, whether a reading may stand. */
type Way = { open: boolean; end: (r: Read) => boolean };
const FROM_BOND: Way = { open: false, end: () => true };

const copy = (r: Read): Read => ({ atoms: r.atoms.map((a) => ({ ...a })), bonds: [...r.bonds], groups: [...r.groups], at: r.at });

/** Each way the items from `k` on read onto `r` - the first that leaves every atom at a valence it has, or null. */
function readOn(items: Item[], k: number, r: Read, way = FROM_BOND): Read | null {
  if (k === items.length) return way.end(r) ? r : null;
  const it = items[k];
  const cur = r.atoms[r.at];
  if (it.kind === "group") {
    const n = copy(r);
    n.atoms[n.at].used += 1;
    n.groups.push({ on: n.at, smiles: it.smiles });
    return readOn(items, k + 1, n, way);
  }
  if (it.kind === "branch") {
    // (what parentheses hold, bound to the atom before them by its first atom)
    const first = it.items[0];
    if (first.kind !== "element" || first.el === "H") return null;
    // (an O or an S alone in them is an =O on the atom before, tried first, as one unbracketed is: the C(O) of C(O)NMe2)
    if (it.items.length === 1 && OXO.has(first.el) && cur.used + 2 <= Math.max(...VALENCES[cur.el])) {
      const n = copy(r);
      n.atoms[n.at].used += 2;
      n.atoms.push({ el: first.el, hs: 0, used: 2 });
      n.bonds.push({ a: n.at, b: n.atoms.length - 1, order: 2 });
      const done = readOn(items, k + 1, n, way);
      if (done) return done;
    }
    const n = copy(r);
    n.atoms[n.at].used += 1;
    n.atoms.push({ el: first.el, hs: 0, used: 1 });
    n.bonds.push({ a: n.at, b: n.atoms.length - 1, order: 1, counted: first.of > 1 });
    const inner = readOn(it.items, 1, { ...n, at: n.atoms.length - 1 });
    if (!inner || !closed(inner, n.atoms.length - 1)) return null;
    return readOn(items, k + 1, { ...inner, at: r.at }, way);
  }
  const el = it.el;
  if (el === "H") {
    const n = copy(r);
    n.atoms[n.at].hs += 1;
    n.atoms[n.at].used += 1;
    return readOn(items, k + 1, n, way);
  }
  if (HANGING.has(el)) {
    const n = copy(r);
    n.atoms[n.at].used += 1;
    n.atoms.push({ el, hs: 0, used: 1 });
    n.bonds.push({ a: n.at, b: n.atoms.length - 1, order: 1 });
    return readOn(items, k + 1, n, way);
  }
  // an =O on the atom before - tried first - while it can take one; never one an H is written right after, which is
  // that O's own (the OH of SO2H, as of CO2H)
  const next = items[k + 1];
  const hAfter = next?.kind === "element" && next.el === "H";
  // (nor a second O written out after an =O, with more to come: the O of the OMe of SOOMe, as of COOMe)
  const last = items[k - 1];
  const written = el === "O" && it.of === 1 && (way.open || k + 1 < items.length) && last?.kind === "element" && last.el === "O" && last.of === 1 && cur.el !== "O";
  // (an =O of an S is written right after it, before the groups on it: SO2Me, no SMeO2)
  const late = (cur.el === "S" || cur.el === "Se") && !way.open && r.groups.some((g) => g.on === r.at);
  // (nor an =S on an N further on: ONS is no thionitrite)
  if (oxoOn(cur.el, el) && !(cur.el === "N" && el === "S" && r.at > 0) && !late && !hAfter && !written && cur.used + 2 <= Math.max(...VALENCES[cur.el])) {
    const n = copy(r);
    n.atoms[n.at].used += 2;
    n.atoms.push({ el, hs: 0, used: 2 });
    n.bonds.push({ a: n.at, b: n.atoms.length - 1, order: 2 });
    const done = readOn(items, k + 1, n, way);
    if (done) return done;
  }
  // the chain's next atom: the one before it done with
  if (!closed(r, r.at, 1)) return null;
  const n = copy(r);
  n.atoms[n.at].used += 1;
  n.atoms.push({ el, hs: 0, used: 1 });
  n.bonds.push({ a: n.at, b: n.atoms.length - 1, order: 1, counted: it.of > 1 });
  return readOn(items, k + 1, { ...n, at: n.atoms.length - 1 }, way);
}

/**
 * Whether each O bonded to an O, and each S to an S, is so because the label says it: written out (OOH, OOtBu, SSMe, SSSMe), or
 * counted behind a carbon, which takes no more of them otherwise (CO3H, CH2O2H, CH2S2Me). Never three O in a row, nor an O-O on an S or
 * an Se with no =O or a P with none: no such compound is meant (OOSPh, the letters of PhSOO the other way round).
 * And an S or an Se takes more bonds than two only by its =O, or all to halogens (SF5), or all but one (SF4CF3): S(Ns)Br2 is nothing's,
 * nor is S(=O)PhMe2.
 */
function linkedAsWritten(r: Read): boolean {
  const many = (i: number) => r.bonds.filter((b) => b.a === i || b.b === i);
  const single = (a: Atom, i: number) => a.used - 2 * many(i).filter((b) => b.order === 2).length;
  const halogens = (i: number) => many(i).filter((b) => HANGING.has(r.atoms[b.a === i ? b.b : b.a].el)).length;
  if (r.atoms.some((a, i) => (a.el === "S" || a.el === "Se") && single(a, i) > 2 && halogens(i) < (r.groups.some((g) => g.on === i) ? 4 : 3))) return false;
  // (three groups and a chlorine, a bromine or an iodine on a P or an As that has a bond out are a phosphonium's, its halide beside it -
  //  ./labelOnBonds `oniumWritten` -, no P with five bonds; five with a fluorine, or with two halogens or more, are)
  const heavy = (i: number) => many(i).filter((b) => /^(?:Cl|Br|I)$/.test(r.atoms[b.a === i ? b.b : b.a].el)).length;
  if (r.atoms.some((a, i) => (a.el === "P" || a.el === "As") && single(a, i) === 5 && a.used === 5 && heavy(i) === 1 && halogens(i) === 1)) return false;
  // (nor three groups or more and one anion of a salt's - a triflate or another sulfonate, an acetate, a triflimide: PPh3OTf is a salt too)
  const on = (i: number) => r.groups.filter((g) => g.on === i).map((g) => g.smiles);
  const across = (i: number, from: number) => many(i).map((b) => (b.a === i ? b.b : b.a)).filter((j) => j !== from);
  const sulfonyl = (i: number, from: number) => on(i).some((g) => /^\*S\(=O\)\(=O\)/.test(g)) || across(i, from).some((j) => r.atoms[j].el === "S" && many(j).filter((b) => b.order === 2).length === 2);
  const acetyl = (i: number, from: number) => on(i).includes("*C(C)=O") || across(i, from).some((j) => r.atoms[j].el === "C" && many(j).some((b) => b.order === 2) && on(j).some((g) => /^\*C(?:$|\(F\))/.test(g)));
  const anions = (i: number) => on(i).filter((g) => /^\*(?:OS\(=O\)\(=O\)|OC\(C\)=O$|\[?N\]?\(S\(=O\))/.test(g)).length + across(i, -1).filter((j) => (r.atoms[j].el === "O" && (sulfonyl(j, i) || acetyl(j, i))) || (r.atoms[j].el === "N" && on(j).filter((g) => /^\*S\(=O\)\(=O\)/.test(g)).length === 2)).length;
  if (r.atoms.some((a, i) => (a.el === "P" || a.el === "As") && single(a, i) === 5 && a.used === 5 && !halogens(i) && anions(i) === 1)) return false;
  const near = (i: number) => r.bonds.flatMap((b) => (b.a === i ? [{ to: b.b, b }] : b.b === i ? [{ to: b.a, b }] : []));
  return r.bonds.every((b) => {
    const el = r.atoms[b.a].el;
    if (!OXO.has(el) || r.atoms[b.b].el !== el || b.order !== 1) return true;
    const beside = [...near(b.a), ...near(b.b)].filter((x) => x.b !== b).map((x) => x.to);
    if (b.counted && !near(b.a).some((x) => r.atoms[x.to].el === "C" && x.to < b.a)) return false;
    if (el === "S") return true;
    return beside.every((i) => r.atoms[i].el !== "O" && (!["S", "Se", "P", "As"].includes(r.atoms[i].el) || near(i).some((x) => x.b.order === 2)));
  });
}

/**
 * Oxygens with hydrogens written after them, as an acid's are (CO2H, SO3H,
 * PO3H2): each H - or D - on an O of its own, the rest of them =O as before
 * (P(=O)(OH)2), never the H on the atom they hang on - but one of a P's
 * two behind two O (PO2H2). The first atom, the
 * one bound, is left as it is.
 */
function acids(items: Item[]): Item[] {
  const out: Item[] = [];
  const isEl = (x: Item | undefined, ...els: string[]): x is Extract<Item, { kind: "element" }> => x?.kind === "element" && els.includes(x.el);
  for (let k = 0; k < items.length; ) {
    let o = k;
    while (o > 0 && isEl(items[o], "O")) o++;
    let h = o;
    while (isEl(items[h], "H", "D")) h++;
    const os = o - k;
    const hs = h - o;
    // (a P's two O and two H - PO2H2, OPO2H2 - are the H on the P of a phosphinic acid or an H-phosphonate, P(=O)(H)OH, its =O and its
    //  OH: the P(OH)2 it is hardly ever is written so)
    const on = items[k - 1];
    if (os === 2 && hs === 2 && isEl(on, "P") && on.of === 1) {
      out.push(items[o + 1], items[k], { kind: "branch", items: [items[k + 1], items[o]] });
      k = h;
      continue;
    }
    if (os && hs && hs <= os) {
      for (let j = 0; j < os - hs; j++) out.push(items[k + j]);
      for (let j = 0; j < hs; j++) out.push({ kind: "branch", items: [items[o - hs + j], items[o + j]] });
      k = h;
      continue;
    }
    out.push(items[k]);
    k++;
  }
  return out;
}

/** Whether an atom's valence, with `more` yet to come, is one it has. */
function closed(r: Read, i: number, more = 0): boolean {
  const a = r.atoms[i];
  // (an S or an Se with an H on it is an SH: no more bonds than two)
  if (a.hs > 0 && (a.el === "S" || a.el === "Se") && a.used + more > 2) return false;
  return VALENCES[a.el].includes(a.used + more);
}

/**
 * A condensed formula as the group it is - its SMILES, "*" first, bonded
 * where the H put before it would be - or null where it reads as none.
 */
export function chainGroup(label: string, groups: GroupsAt): string | null {
  // (no charge, no hydrate's dot, no space - but a group's own hyphen, between a letter and the
  // rest of its name: the t-Bu of N(t-Bu)2, the i-Pr of N(i-Pr)2)
  if (!/^[A-Z]/.test(label) || /[+−·\s]/.test(label) || /(?<![A-Za-z])-|-(?![A-Za-z(])/.test(label)) return null;
  const items = itemsOf(label, groups);
  if (!items?.length || items[0].kind !== "element" || items[0].el === "H") return null;
  // (a count of O or of S names no group by itself: O2Me, O3H, S2Me)
  if (OXO.has(items[0].el) && items[0].of > 1) return null;
  // (at least two atoms or groups besides the H: a lone element is read as an element is - but one a drawing gives no H, with its H: SnH3)
  if (items.filter((x) => !(x.kind === "element" && x.el === "H")).length < 2 && (items.length < 2 || implicitHydrogens(items[0].el, 0))) return null;
  const start: Read = { atoms: [{ el: items[0].el, hs: 0, used: 1 }], bonds: [], groups: [], at: 0 };
  const read = readOn(acids(items), 1, start);
  if (!read || !read.atoms.every((_, i) => closed(read, i)) || !linkedAsWritten(read)) return null;
  return "*" + smilesOf(read, 0, -1);
}

/**
 * A condensed formula written as on a bond's left, its last atom at the bond - PhSO2, MeSO3, (EtO)2P, MeOCO -, as the groups it may
 * be, their SMILES, the likeliest first: what comes first, groups, H and halogens, hangs on the first atom after it (or it is that atom: CH3O) - and so does
 * `head`, a group's SMILES, where one stands before the text. An =O is tried before an O of the chain, so PhSO is a sulfoxide first
 * and a sulfenate after. None where it reads as none so: MeO2C, its O2 no peroxide, is written turned round, unit by unit.
 */
export function chainsInward(label: string, groups: GroupsAt, head?: string): string[] {
  if (/[+\u2212\u00b7\s]/.test(label) || /(?<![A-Za-z])-|-(?![A-Za-z(])/.test(label)) return [];
  const heads: string[] = head ? [head] : [];
  let at = 0;
  // (what parentheses hold before the first atom is written so too: the (EtO)2 of (EtO)2P)
  while (label[at] === "(") {
    const m = /^\(([^()]+)\)(\d?)/.exec(label.slice(at));
    const alone = m && (groups.at(m[1], 0) === m[1] ? groups.smiles(m[1]) : chainsInward(m[1], groups)[0]);
    if (!m || !alone) return [];
    for (let n = 0; n < Number(m[2] || 1); n++) heads.push(alone);
    at += m[0].length;
  }
  const items = itemsOf(label.slice(at), groups);
  if (!items) return [];
  // (one group and nothing else is that group: SCN on a bond's left, an isothiocyanate)
  if (items.length === 1 && items[0].kind === "group" && !heads.length) return [items[0].smiles];
  const r: Read = { atoms: [], bonds: [], groups: [], at: 0 };
  const hangs = (it: Item): it is Extract<Item, { kind: "element" }> => it.kind === "element" && (it.el === "H" || HANGING.has(it.el));
  const first = items.findIndex((it) => it.kind !== "group" && !hangs(it));
  const start = items[first];
  if (start?.kind !== "element") return [];
  // (a count of O or of S before anything else is on what follows it: O2N)
  if (OXO.has(start.el) && start.of > 1) return [];
  r.atoms.push({ el: start.el, hs: 0, used: heads.length });
  heads.forEach((smiles) => r.groups.push({ on: 0, smiles }));
  for (const it of items.slice(0, first)) {
    r.atoms[0].used += 1;
    if (it.kind === "group") r.groups.push({ on: 0, smiles: it.smiles });
    else if (hangs(it) && it.el === "H") r.atoms[0].hs += 1;
    else if (hangs(it)) r.bonds.push({ a: 0, b: r.atoms.push({ el: it.el, hs: 0, used: 1 }) - 1, order: 1 });
  }
  const out = new Set<string>();
  readOn(items, first + 1, r, {
    open: true,
    end: (read) => {
      if (read.atoms.every((_, i) => closed(read, i, i === read.at ? 1 : 0)) && linkedAsWritten(read)) out.add("*" + smilesOf(read, read.at, -1));
      return false;
    },
  });
  return [...out];
}

/** The SMILES of the chain from atom `i`, come to from `from`: bracket atoms with their H, groups as branches. */
function smilesOf(r: Read, i: number, from: number): string {
  const a = r.atoms[i];
  const me = a.el === "D" ? "[2H]" : `[${a.el}${a.hs ? `H${a.hs > 1 ? a.hs : ""}` : ""}]`;
  const out: string[] = [];
  for (const g of r.groups) if (g.on === i) out.push(g.smiles.slice(1));
  for (const b of r.bonds) {
    const to = b.a === i ? b.b : b.b === i ? b.a : -1;
    if (to < 0 || to === from) continue;
    out.push((b.order === 2 ? "=" : "") + smilesOf(r, to, i));
  }
  const last = out.pop();
  return me + out.map((s) => `(${s})`).join("") + (last ?? "");
}
