import type { SavedData } from "./index";

/**
 * Which groups are across from each other round a centre, where the Meno that saved a file did not read it from the drawing and this one
 * does: at a main-group atom of six bonds, and at a square-planar metal with a hydrogen drawn on it unless its bonds lay as an X. What
 * such a file leaves unsaid is said here, and settled as the file is read (ui/features/Workspace/utils/arrangementsSettled), where the
 * chemistry is at hand:
 *
 * - an atom whose drawing, read now, may state an arrangement nobody is known to have given carries `arrangementUntold`:
 *   - a metal of four bonds, one of them to a hydrogen, and an atom of six bonds of one of the main-group metals, which that Meno drew
 *     unmarked where none was given;
 *   - any other main-group atom of six bonds in a file saved before Meno marked those it drew (`savedUnmarked`);
 *   - a sulfur or selenium of six bonds, five to halogens and one to a group of two atoms or more: typed with no arrangement given, it was
 *     drawn from its formula (SF4Cl) and left unmarked;
 *   - any main-group atom of six bonds with a mark "not given" in a structure a step gave, whose mark did not follow the numbers a step
 *     gives its atoms;
 * - a main-group atom of six bonds in a group shown as its label, which left such a mark out, carries this form's own `arrangementOpen`;
 * - a record of a structure a step gave that holds a main-group atom of six bonds, a metal, or a label for either or for a group it holds,
 *   carries `ofUntold`: its key of what the structure is (`of`) was made without that atom's arrangement, with the two donors of a
 *   delocalised ligand - an acetylacetonate's oxygens - told apart by how their bonds were drawn, with an arrangement read of a label
 *   that says none (PtCl2(NH3)2), with a group held read as it lay before its label's bond was turned, all its bonds at one atom, and with
 *   a cyclopentadienyl typed on a metal of group 1 or 2 (CpLi, Cp2Mg) bound there by one carbon;
 * - any other record of a structure a step gave carries `ofUntold: "cut"`: that Meno's search for what the structure is may have run out
 *   of steps - it did for ten valines in a row, and for a metal between two tri-tert-butylphosphines - and then its key was made of the
 *   drawing too, where this one's is not.
 *
 * Any other main-group atom of six bonds with no mark is as the chemist drew it. The data says that it holds one of these
 * (`arrangementsUntold`); data that holds none is given back as it is.
 *
 * The elements are written out here for this form alone (this folder imports nothing).
 */
export function arrangementsUntold(saved: SavedData): SavedData {
  const { arrangementsUnmarked: unmarked, ...kept } = saved;
  const data: SavedData = unmarked === undefined ? saved : kept;
  let any = false;
  const holdsOne = (atoms: readonly unknown[]) =>
    atoms.some((a) => isObject(a) && typeof a.el === "string" && (METALS.has(a.el) || SIX.has(a.el) || SIX_UNMARKED.has(a.el) || RING_NAMED.has(a.el) || isObject(a.abbrev) || METAL_IN_LABEL.test(a.el)));
  /** A drawing's atoms, those untold said so, and the ids of those a key was made otherwise with (`ofUntold`); `gave`, by an atom's id, whether a step gave its structure. */
  const drawing = (atoms: unknown, bonds: unknown, gave: (id: unknown) => boolean): { atoms: unknown; keyed: ReadonlySet<unknown> } => {
    const keyed = new Set<unknown>();
    if (!Array.isArray(atoms) || !Array.isArray(bonds) || !holdsOne(atoms)) return { atoms, keyed };
    const elements = new Map(atoms.flatMap((a) => (isObject(a) ? [[a.id, a.el] as const] : [])));
    const around = new Map<unknown, unknown[]>();
    for (const b of bonds) {
      if (!isObject(b) || b.hydrogen === true) continue;
      around.set(b.a, [...(around.get(b.a) ?? []), b.b]);
      around.set(b.b, [...(around.get(b.b) ?? []), b.a]);
    }
    const el = (id: unknown) => elements.get(id) as string;
    /** Whether atom `a` is one drawn from its formula: five halogens round it, and a group of two atoms or more, none of them a CF3's or its like. */
    const byFormula = (a: Saved, near: readonly unknown[]) => {
      const others = near.filter((id) => !HALOGENS.has(el(id)));
      if (a.el !== "S" && a.el !== "Se") return false;
      const beyond = others.length === 1 ? (around.get(others[0]) ?? []).filter((id) => id !== a.id && el(id) !== "H") : [];
      return beyond.some((id) => !HALOGENS.has(el(id)));
    };
    const said = atoms.map((a: unknown) => {
      if (!isObject(a) || typeof a.el !== "string") return a;
      if (isObject(a.abbrev) ? heldRead(a.abbrev) : !METALS.has(a.el) && METAL_IN_LABEL.test(a.el)) keyed.add(a.id);
      if (isObject(a.abbrev)) {
        const abbrev = heldUntold(a.abbrev);
        if (abbrev === a.abbrev) return a;
        any = true;
        return { ...a, abbrev };
      }
      const near = around.get(a.id) ?? [];
      const marked = isObject(a.unsure) && typeof a.unsure.as === "string" && a.unsure.as.startsWith("arrangement|");
      if ((near.length === 6 && (SIX.has(a.el) || SIX_UNMARKED.has(a.el))) || (near.length && METALS.has(a.el)) || (RING_NAMED.has(a.el) && near.some((id) => S_BLOCK.has(el(id))))) keyed.add(a.id);
      const untold =
        near.length === 6
          ? SIX_UNMARKED.has(a.el) || (SIX.has(a.el) && (marked ? gave(a.id) : unmarked === true || byFormula(a, near)))
          : near.length === 4 && SQUARE.has(a.el) && !marked && near.some((id) => el(id) === "H");
      if (!untold) return a;
      any = true;
      return { ...a, arrangementUntold: true };
    });
    return { atoms: said, keyed };
  };
  const record = (r: unknown, keyed: boolean): unknown => {
    if (!isObject(r) || typeof r.of !== "string") return r;
    any = true;
    return { ...r, ofUntold: keyed || "cut" };
  };
  /** A structure a step gave, drawn off the page, with its record. */
  const model = (m: unknown): unknown => {
    if (!isObject(m)) return m;
    const { atoms, keyed } = drawing(m.atoms, m.bonds, () => true);
    return { ...m, atoms, ...("record" in m ? { record: record(m.record, keyed.size > 0) } : {}) };
  };
  // (a structure of the page a step gave is a set's member with a record that says what it is of; a copy's sets are under `flow`)
  const sets = [data.sets, isObject(data.flow) ? data.flow.sets : undefined].flatMap((s) => (Array.isArray(s) ? s.filter(isObject) : []));
  const members = sets.flatMap((s) => [s.members, s.carried].flatMap((list) => (Array.isArray(list) ? list.filter(isObject) : [])));
  const given = new Set(members.flatMap((m) => (isObject(m.record) && typeof m.record.of === "string" && Array.isArray(m.structure) ? (m.structure as unknown[]) : [])));
  const page = drawing(data.atoms, data.bonds, (id) => given.has(id));
  const member = (m: unknown): unknown => (isObject(m) && "record" in m && Array.isArray(m.structure) ? { ...m, record: record(m.record, m.structure.some((id) => page.keyed.has(id))) } : m);
  const out = drawnWith({ ...data, ...("atoms" in data ? { atoms: page.atoms } : {}) }, { member, model });
  return any ? { ...out, arrangementsUntold: true } : data;
}

/** A group shown as its label (`abbrev`), each main-group atom of six bonds in it said to be arranged no way given; the same where there is none. */
function heldUntold(held: Saved): Saved {
  if (!Array.isArray(held.atoms) || !Array.isArray(held.bonds)) return held;
  const ends = [...held.bonds.flatMap((b: unknown) => (isObject(b) ? [b.a1, b.a2] : [])), ...(Array.isArray(held.attach) ? (held.attach as unknown[]) : [])];
  const open = (a: unknown, k: number): a is Saved =>
    isObject(a) && typeof a.el === "string" && (SIX.has(a.el) || SIX_UNMARKED.has(a.el)) && ends.filter((e) => e === k).length === 6;
  return held.atoms.some(open) ? { ...held, atoms: held.atoms.map((a: unknown, k) => (open(a, k) ? { ...a, arrangementOpen: true } : a)) } : held;
}

/** Whether what a group shown as its label is depends on where its atoms lie - a metal in it, or a wedge - or on which of its atoms each of its bonds leaves, that Meno's keys having them all at one. */
function heldRead(held: Saved): boolean {
  const some = (list: unknown, test: (v: Saved) => boolean) => Array.isArray(list) && list.some((v: unknown) => isObject(v) && test(v));
  return new Set(Array.isArray(held.attach) ? held.attach : []).size > 1 || some(held.atoms, (a) => typeof a.el === "string" && METALS.has(a.el)) || some(held.bonds, (b) => b.stereo !== undefined && b.stereo !== "none");
}

/** Data saved before Meno marked an arrangement it drew at a main-group atom of six bonds with none given, said so (`arrangementsUntold` reads it). */
export function savedUnmarked(data: SavedData): SavedData {
  return { ...data, arrangementsUnmarked: true };
}

/** Saved data with `member` asked of each of its sets' members, and `model` of each structure it holds off the page: those a set does not show, and those of a step's earlier runs. */
export function drawnWith(data: SavedData, { member, model }: { member: (m: unknown) => unknown; model: (m: unknown) => unknown }): Saved {
  const each = (list: unknown, change: (v: unknown) => unknown): unknown => (Array.isArray(list) ? list.map(change) : list);
  const within = (o: unknown, changes: Record<string, (v: unknown) => unknown>): unknown => (isObject(o) ? { ...o, ...Object.fromEntries(Object.entries(changes).flatMap(([k, f]) => (k in o ? [[k, f(o[k])]] : []))) } : o);
  const set = (s: unknown) => within(s, { members: (l) => each(l, member), carried: (l) => each(l, member), drawnCollection: (l) => each(l, model) });
  const run = (r: unknown) => within(r, { results: (x) => within(x, { drawn: (d) => within(d, { made: (l) => each(l, model), rest: (l) => each(l, model) }) }) });
  const step = (s: unknown) => within(s, { runs: (l) => each(l, run) });
  const workflow = (w: unknown) => within(w, { sets: (l) => each(l, set), steps: (l) => each(l, step) });
  return within(workflow(data), { flow: workflow }) as Saved;
}

type Saved = Record<string, unknown>;

const isObject = (v: unknown): v is Saved => typeof v === "object" && v !== null && !Array.isArray(v);

const HALOGENS: ReadonlySet<string> = new Set(["F", "Cl", "Br", "I"]);
/** The metals ligands are drawn round. */
const METALS: ReadonlySet<string> = new Set(
  (
    "Sc Ti V Cr Mn Fe Co Ni Cu Zn Y Zr Nb Mo Tc Ru Rh Pd Ag Cd La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg " +
    "Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr"
  ).split(" "),
);
/** Cyclopentadienyl's names, and the metals of groups 1 and 2 it is bound to by its ring where one is typed on them. */
const RING_NAMED: ReadonlySet<string> = new Set(["Cp", "C5H5"]);
const S_BLOCK: ReadonlySet<string> = new Set(["Li", "Na", "K", "Rb", "Cs", "Mg", "Ca", "Sr", "Ba"]);
/** A metal's symbol in a label (PtCl2(NH3)2) - but for the three that name a group in one: Pr, Ac and Fm. */
const METAL_IN_LABEL = new RegExp(`(?:${[...METALS].filter((el) => !["Pr", "Ac", "Fm"].includes(el)).join("|")})(?![a-z])`);
/** The metals surely square planar in one of their states. */
const SQUARE: ReadonlySet<string> = new Set(["Pt", "Pd", "Au", "Rh", "Ir"]);
/** The main-group atoms of six bonds whose drawing, with no arrangement given, that form's Meno marked so. */
const SIX: ReadonlySet<string> = new Set(["Si", "P", "S", "Cl", "Ge", "As", "Se", "Br", "Sb", "Te", "I", "Xe"]);
/** The others that take six bonds, which it did not mark. */
const SIX_UNMARKED: ReadonlySet<string> = new Set(["Al", "Ga", "In", "Sn", "Tl", "Pb", "Bi"]);
