import type { SavedData } from "./index";
import { drawingsRead } from "./groupsBoundAsDrawn";

/**
 * The unpaired electron version 0.1.37 marked on the odd carbon of a ligand bound to a metal face-on, taken off. A complex or a ligand put
 * down by its name and drawn out (dppf, [Pd(allyl)Cl]2, a Cp* on iron) had a radical's mark on a ring's fifth carbon or an allyl's end,
 * drawn nowhere: that carbon gives its electron to the bond, as one drawn there by hand does (lib/chem/abbreviationPlace `drawnAsSaid`).
 *
 * Taken off only in the whole of the pattern that Meno made: every odd carbon - no charge, no double bond of its own - of every ligand its
 * metal holds by a bond to a middle has the mark. One marked where another is not was marked by a person, and stays.
 *
 * Each such atom says so (`electronOfMetal`), and the data that it holds one (`electronsOfMetals`): for the opening to know what was
 * worked out of the structure as it was (utils/arrangementsSettled, workflow/flow `keysOfEarlierForm`). Neither is ever saved.
 */
export function electronsOfMetals(data: SavedData): SavedData {
  let any = false;
  const out = drawingsRead(data, (d) => {
    const taken = oddOnMetals(d.atoms as readonly unknown[], d.bonds as readonly unknown[]);
    if (!taken.size) return d;
    any = true;
    return { ...d, atoms: (d.atoms as readonly unknown[]).map((a) => (isObject(a) && taken.has(a.id) ? (({ radical: _r, ...rest }) => ({ ...rest, electronOfMetal: true }))(a) : a)) };
  });
  return any ? { ...out, electronsOfMetals: true } : data;
}

/** The atoms of one drawing with such a mark, by their ids. */
function oddOnMetals(atoms: readonly unknown[], bonds: readonly unknown[]): ReadonlySet<unknown> {
  const taken = new Set<unknown>();
  const byId = new Map(atoms.flatMap((a) => (isObject(a) ? [[a.id, a] as const] : [])));
  if (![...byId.values()].some((a) => a.radical === "doublet")) return taken;
  const ends = bonds.filter(isObject);
  const doubled = new Set(ends.flatMap((b) => (typeof b.order === "number" && b.order > 1 ? [b.a, b.b] : [])));
  const odd = (id: unknown) => ((a) => a?.el === "C" && !a.charge && !doubled.has(id))(byId.get(id));
  /** The odd carbons of what each metal holds face-on, by the metal. */
  const held = new Map<unknown, unknown[]>();
  for (const b of ends) {
    if (!Array.isArray(b.endpoints) || b.attach !== "all") continue;
    for (const end of [b.a, b.b]) if (METALS.has(byId.get(end)?.el as string)) held.set(end, [...(held.get(end) ?? []), ...(b.endpoints as unknown[]).filter(odd)]);
  }
  const lists = [...held.values()];
  const whole = (list: readonly unknown[]) => list.every((id) => byId.get(id)!.radical === "doublet");
  for (const id of lists.flat()) taken.add(id);
  // (one that two metals hold: by both)
  for (const list of lists.filter((l) => !whole(l))) for (const id of list) taken.delete(id);
  return taken;
}

/** `atoms`, a drawing's as `electronsOfMetals` left them, with each mark it took off, as the file had them. */
export const electronsAsFiled = (atoms: readonly unknown[]): unknown[] =>
  atoms.map((a) => (isObject(a) && a.electronOfMetal === true ? (({ electronOfMetal: _e, ...rest }) => ({ ...rest, radical: "doublet" }))(a) : a));

/** Such data with nothing more said of it, and the ids of the page's own atoms a mark was taken off. */
export function electronsSaid(data: SavedData): { data: SavedData; taken: number[] } {
  if (data.electronsOfMetals !== true) return { data, taken: [] };
  const { electronsOfMetals: _said, ...rest } = data;
  const said = (a: unknown): a is Saved => isObject(a) && a.electronOfMetal === true;
  const taken = Array.isArray(rest.atoms) ? rest.atoms.filter(said).map((a) => a.id as number) : [];
  return { data: drawingsRead(rest, (d) => ({ ...d, atoms: (d.atoms as readonly unknown[]).map((a) => (said(a) ? (({ electronOfMetal: _e, ...own }) => own)(a) : a)) })), taken };
}

type Saved = Record<string, unknown>;
const isObject = (v: unknown): v is Saved => typeof v === "object" && v !== null && !Array.isArray(v);

/** The metals, written out here for this form alone (this folder imports nothing). */
const METALS: ReadonlySet<string> = new Set(
  (
    "Sc Ti V Cr Mn Fe Co Ni Cu Zn Y Zr Nb Mo Tc Ru Rh Pd Ag Cd La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg " +
    "Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Li Na K Rb Cs Fr Be Mg Ca Sr Ba Ra Al Ga In Tl Sn Pb Bi Po"
  ).split(" "),
);
