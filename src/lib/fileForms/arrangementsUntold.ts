import type { SavedData } from "./index";

/**
 * Which groups are across from each other round a centre, where the Meno that saved a file did not read it from the drawing and this one
 * does: at a main-group atom of six bonds, and at a square-planar metal with a hydrogen drawn on it unless its bonds lay as an X. What
 * such a file leaves unsaid is said here, and settled as the file is read (ui/features/Workspace/utils/arrangementsSettled), where the
 * chemistry is at hand:
 *
 * - an atom whose drawing, read now, may state an arrangement nobody gave carries `arrangementUntold`: a metal of four bonds, one of
 *   them to a hydrogen, and an atom of six bonds of one of the main-group metals, which that Meno drew unmarked where none was given;
 *   and any main-group atom of six bonds with a mark "not given" in a structure a step gave, whose mark did not follow the numbers a
 *   step gives its atoms;
 * - a record of a structure a step gave that holds a main-group atom of six bonds carries `ofUntold`: its key of what the structure is
 *   (`of`) was made without that atom's arrangement.
 *
 * A main-group atom of six bonds with no mark is as the chemist drew it: Meno marked those it drew with no arrangement given. The data
 * says that it holds one of these (`arrangementsUntold`); data that holds none is given back as it is.
 *
 * The elements are written out here for this form alone (this folder imports nothing).
 */
export function arrangementsUntold(data: SavedData): SavedData {
  let any = false;
  const holdsOne = (atoms: readonly unknown[]) => atoms.some((a) => isObject(a) && typeof a.el === "string" && (SQUARE.has(a.el) || SIX.has(a.el) || SIX_UNMARKED.has(a.el)));
  /** A drawing's atoms, those untold said so, and the ids of its main-group atoms of six bonds; `gave`, by an atom's id, whether a step gave its structure. */
  const drawing = (atoms: unknown, bonds: unknown, gave: (id: unknown) => boolean): { atoms: unknown; six: ReadonlySet<unknown> } => {
    const six = new Set<unknown>();
    if (!Array.isArray(atoms) || !Array.isArray(bonds) || !holdsOne(atoms)) return { atoms, six };
    const elements = new Map(atoms.flatMap((a) => (isObject(a) ? [[a.id, a.el] as const] : [])));
    const around = new Map<unknown, unknown[]>();
    for (const b of bonds) {
      if (!isObject(b) || b.hydrogen === true) continue;
      around.set(b.a, [...(around.get(b.a) ?? []), b.b]);
      around.set(b.b, [...(around.get(b.b) ?? []), b.a]);
    }
    const said = atoms.map((a: unknown) => {
      if (!isObject(a) || typeof a.el !== "string") return a;
      const near = around.get(a.id) ?? [];
      const marked = isObject(a.unsure) && typeof a.unsure.as === "string" && a.unsure.as.startsWith("arrangement|");
      if (near.length === 6 && SIX.has(a.el)) six.add(a.id);
      const untold =
        near.length === 6 ? SIX_UNMARKED.has(a.el) || (SIX.has(a.el) && marked && gave(a.id)) : near.length === 4 && SQUARE.has(a.el) && !marked && near.some((id) => elements.get(id) === "H");
      if (!untold) return a;
      any = true;
      return { ...a, arrangementUntold: true };
    });
    return { atoms: said, six };
  };
  const record = (r: unknown, six: boolean): unknown => {
    if (!six || !isObject(r) || typeof r.of !== "string") return r;
    any = true;
    return { ...r, ofUntold: true };
  };
  /** A structure a step gave, drawn off the page, with its record. */
  const model = (m: unknown): unknown => {
    if (!isObject(m)) return m;
    const { atoms, six } = drawing(m.atoms, m.bonds, () => true);
    return { ...m, atoms, ...("record" in m ? { record: record(m.record, six.size > 0) } : {}) };
  };
  // (a structure of the page a step gave is a set's member with a record that says what it is of; a copy's sets are under `flow`)
  const sets = [data.sets, isObject(data.flow) ? data.flow.sets : undefined].flatMap((s) => (Array.isArray(s) ? s.filter(isObject) : []));
  const members = sets.flatMap((s) => [s.members, s.carried].flatMap((list) => (Array.isArray(list) ? list.filter(isObject) : [])));
  const given = new Set(members.flatMap((m) => (isObject(m.record) && typeof m.record.of === "string" && Array.isArray(m.structure) ? (m.structure as unknown[]) : [])));
  const page = drawing(data.atoms, data.bonds, (id) => given.has(id));
  const member = (m: unknown): unknown => (isObject(m) && "record" in m && Array.isArray(m.structure) ? { ...m, record: record(m.record, m.structure.some((id) => page.six.has(id))) } : m);
  const out = drawnWith({ ...data, ...("atoms" in data ? { atoms: page.atoms } : {}) }, { member, model });
  return any ? { ...out, arrangementsUntold: true } : data;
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

/** The metals surely square planar in one of their states. */
const SQUARE: ReadonlySet<string> = new Set(["Pt", "Pd", "Au", "Rh", "Ir"]);
/** The main-group atoms of six bonds whose drawing, with no arrangement given, that form's Meno marked so. */
const SIX: ReadonlySet<string> = new Set(["Si", "P", "S", "Cl", "Ge", "As", "Se", "Br", "Sb", "Te", "I", "Xe"]);
/** The others that take six bonds, which it did not mark. */
const SIX_UNMARKED: ReadonlySet<string> = new Set(["Al", "Ga", "In", "Sn", "Tl", "Pb", "Bi"]);
