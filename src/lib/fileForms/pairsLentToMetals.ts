import type { SavedData } from "./index";
import { drawingsRead } from "./groupsBoundAsDrawn";

/**
 * A pair lent to a metal that version 0.1.37 kept as a plain bond, made the coordination bond it is. A complex put down from a SMILES with
 * its arrows (`->`, `<-`) lost what they say, and was copied with a phosphorus of four plain bonds and a nitrogen of four with no charge:
 * another compound. A coordination bond is drawn as the same plain line, so the drawing stays as it was saved.
 *
 * Only where nothing else can be meant: the donor is of an uncharged ligand and has its whole valence without its bond to the metal
 * (`wholeWithout`) - Ph3P, a pyridine's N, ammonia with its three H said, an ether's O, the C=O oxygen of an acetylacetonate, a sulfoxide's
 * S, the C of CO or of CN-R, a carbene's carbon. A donor that may have a bond of its own to the metal keeps it: an amide's N, a phosphide's
 * P, an alkoxide's O, an acyl's C. So does one with a charge or a mark a person put there, one between two metals where it has one pair to
 * give, and one whose neighbour the same metal holds as well (an imine or an O2 bound by its side).
 *
 * The valence such a donor was given, which said its hydrogens beside a plain bond, goes with the bond - its element's own count says them
 * now -, and with it the unpaired electron that version marked itself on a typed carbene's carbon. How the file had each goes along
 * (`lentAsFiled`) for what was worked out of the structure as it was (`pairsAsFiled`), and the data says that it holds one (`pairsLent`).
 * None of it is ever saved.
 *
 * The rule is written out here for this form alone, on the saved data (this folder imports nothing).
 */
export function pairsLentToMetals(data: SavedData): SavedData {
  let any = false;
  const out = drawingsRead(data, (d) => {
    const { lines, donors } = lentIn(d.atoms as readonly unknown[], d.bonds as readonly unknown[]);
    if (!lines.size) return d;
    any = true;
    return {
      ...d,
      atoms: (d.atoms as readonly unknown[]).map((a) => (isObject(a) && donors.has(a.id) ? donorNow(a) : a)),
      bonds: (d.bonds as readonly unknown[]).map((b) => (isObject(b) && lines.has(b) ? { ...b, coordination: true, lentAsFiled: true } : b)),
    };
  });
  return any ? { ...out, pairsLent: true } : data;
}

/** A donor with no valence of its own said, nor the electron marked with it: how the file had them beside it, where it had. */
function donorNow({ valence, radical, ...rest }: Saved): Saved {
  return valence === undefined && radical === undefined ? rest : { ...rest, lentAsFiled: { ...(valence === undefined ? {} : { valence }), ...(radical === undefined ? {} : { radical }) } };
}

/** What a file had of a donor besides its atom: its valence, and its unpaired electron. */
export type DonorFiled = { valence?: number; radical?: "doublet" };
/** What was made a coordination bond on the page as a file was read: the bonds, by id, and how the file had their donors, by the donor's. */
export type PairsTaken = { bonds: number[]; donors: [number, DonorFiled][] };

/** A drawing's atoms and bonds as `pairsLentToMetals` left them, as the file had them. */
export const pairsAsFiled = (atoms: readonly unknown[], bonds: readonly unknown[]): { atoms: unknown[]; bonds: unknown[] } => ({
  atoms: atoms.map((a) => (isObject(a) && isObject(a.lentAsFiled) ? (({ lentAsFiled, ...rest }) => ({ ...rest, ...(lentAsFiled as Saved) }))(a) : a)),
  bonds: bonds.map((b) => (isObject(b) && b.lentAsFiled === true ? (({ lentAsFiled: _l, coordination: _c, ...rest }) => rest)(b) : b)),
});

/** Such data with nothing more said of it, and what of the page's own was made so. */
export function pairsSaid(data: SavedData): { data: SavedData; lent?: PairsTaken } {
  if (data.pairsLent !== true) return { data };
  const { pairsLent: _said, ...rest } = data;
  const own = (v: unknown) => (isObject(v) && "lentAsFiled" in v ? (({ lentAsFiled: _l, ...kept }) => kept)(v) : v);
  const of = (list: unknown) => (Array.isArray(list) ? list.filter((v): v is Saved => isObject(v) && "lentAsFiled" in v) : []);
  const lent = { bonds: of(rest.bonds).map((b) => b.id as number), donors: of(rest.atoms).map((a): [number, DonorFiled] => [a.id as number, a.lentAsFiled as DonorFiled]) };
  return {
    data: drawingsRead(rest, (d) => ({ ...d, atoms: (d.atoms as readonly unknown[]).map(own), bonds: (d.bonds as readonly unknown[]).map(own) })),
    ...(lent.bonds.length ? { lent } : {}),
  };
}

/** The plain bonds of one drawing that hold a donor's pair, and those donors, by their ids. */
function lentIn(atoms: readonly unknown[], bonds: readonly unknown[]): { lines: ReadonlySet<unknown>; donors: ReadonlySet<unknown> } {
  const [lines, donors] = [new Set<unknown>(), new Set<unknown>()];
  const byId = new Map(atoms.flatMap((a) => (isObject(a) ? [[a.id, a] as const] : [])));
  if (![...byId.values()].some((a) => TAKES.has(a.el as string))) return { lines, donors };
  const at = new Map<unknown, Saved[]>([...byId.keys()].map((id) => [id, []]));
  for (const b of bonds) if (isObject(b) && b.a !== b.b && b.hydrogen !== true) for (const end of [b.a, b.b]) at.get(end)?.push(b);
  const near = (id: unknown) => (at.get(id) ?? []).map((b) => (b.a === id ? b.b : b.a));
  const el = (id: unknown) => byId.get(id)?.el as string;
  const drawing: Drawing = { atom: (id) => byId.get(id), bonds: (id) => at.get(id) ?? [], near };
  for (const [id, a] of byId) {
    // (a label - PPh3, OH2 - is no element here: it says what it lends by itself)
    if (!DONORS.has(a.el as string)) continue;
    const toMetals = at.get(id)!.filter((b) => METALS.has(el(b.a === id ? b.b : b.a)));
    if (!toMetals.length || !toMetals.every((b) => plain(b) && TAKES.has(el(b.a === id ? b.b : b.a)))) continue;
    // (a ligand bound by its side, two atoms side by side on one metal: which of them lends what is not said)
    if (near(id).some((n) => METALS.has(el(n)) && near(n).some((m) => m !== id && near(id).includes(m)))) continue;
    const others = at.get(id)!.filter((b) => !toMetals.includes(b));
    if (!others.every(shared) || toMetals.length > wholeWithout(a, toMetals, others, drawing)) continue;
    donors.add(id);
    for (const b of toMetals) lines.add(b);
  }
  return { lines, donors };
}

type Drawing = { atom: (id: unknown) => Saved | undefined; bonds: (id: unknown) => readonly Saved[]; near: (id: unknown) => unknown[] };

/**
 * How many pairs an atom has to lend where its bonds but those to metals are its whole valence - none where they are not: an uncharged N, P
 * or As of three, one; an O or an S of two, two; an S of four, a sulfoxide's, one; a carbon's (`carbon`), one. Its hydrogens are those the
 * file says (`valence`, all its bonds with them) and no other: unsaid, each bond it lacks may be its own to the metal.
 */
function wholeWithout(a: Saved, toMetals: readonly Saved[], others: readonly Saved[], d: Drawing): number {
  const sum = others.reduce((n, b) => n + (b.order as number), 0);
  const hydrogens = typeof a.valence === "number" ? Math.max(0, a.valence - sum - toMetals.length) : undefined;
  if (a.el === "C") return carbon(a, others, sum, hydrogens, d) ? 1 : 0;
  if (a.charge || a.radical) return 0;
  const taken = sum + (hydrogens ?? 0);
  if (a.el === "O" || a.el === "S") return taken === 2 ? 2 : a.el === "S" && taken === 4 ? 1 : 0;
  return taken === 3 ? 1 : 0;
}

/**
 * Whether a carbon bonded to a metal has its whole valence without that bond, and a pair besides:
 *
 * - C-minus joined by a triple bond to O-plus, or to an N-plus with one more bond: CO and an isocyanide, as they are written with charges;
 * - a carbon with two bonds besides, one of them to an N, an O or an S, said to have no hydrogen: a carbene's, or CO's written C=O. The
 *   unpaired electron that version marked where a SMILES typed says so (`[C]`) is a part of it;
 * - with nothing said of its hydrogens, a ring's carbon between two N, or an N and an O or an S, on a transition metal: a ring carbene drawn
 *   by hand, read so on the page as well (lib/chem/perception/plainPair).
 */
function carbon(a: Saved, others: readonly Saved[], sum: number, hydrogens: number | undefined, d: Drawing): boolean {
  const beside = others.map((b) => d.atom(b.a === a.id ? b.b : b.a));
  const els = beside.map((x) => x?.el as string);
  if (a.charge) {
    const [x] = beside;
    if (a.charge !== -1 || a.radical || hydrogens || others.length !== 1 || others[0].order !== 3 || x?.charge !== 1) return false;
    return (x.el === "O" && d.bonds(x.id).length === 1) || (x.el === "N" && d.bonds(x.id).length === 2);
  }
  if (sum !== 2 || (a.radical && !(a.radical === "doublet" && hydrogens === 0))) return false;
  if (hydrogens === 0) return els.some((x) => x === "N" || x === "O" || x === "S");
  const metal = d.near(a.id).find((n) => METALS.has(d.atom(n)?.el as string));
  return hydrogens === undefined && others.length === 2 && els.includes("N") && els.every((x) => x === "N" || x === "O" || x === "S") && !MAIN_GROUP.has(d.atom(metal)?.el as string) && inOneRing(a.id, beside.map((x) => x!.id), d);
}

/** Whether `p` and `q`, beside atom `of`, are joined without passing it or a metal. */
function inOneRing(of: unknown, [p, q]: readonly unknown[], d: Drawing): boolean {
  const seen = new Set([p]);
  for (const id of seen) for (const n of d.near(id)) if (n !== of && !METALS.has(d.atom(n)?.el as string)) seen.add(n);
  return seen.has(q);
}

type Saved = Record<string, unknown>;
const isObject = (v: unknown): v is Saved => typeof v === "object" && v !== null && !Array.isArray(v);

/** Whether a bond is one of shared pairs, by its order: no pair lent already, no bond half made. */
const shared = (b: Saved): boolean => typeof b.order === "number" && !b.dative && !b.coordination && !b.quadruple && !b.endpoints && b.display !== "dashed";
/** Whether a bond is one single line that says no more. */
const plain = (b: Saved): boolean => b.order === 1 && shared(b);

const DONORS: ReadonlySet<string> = new Set(["N", "P", "As", "O", "S", "C"]);

/** The metals donors coordinate, written out here for this form alone: groups 1, 2 and 13, and the transition metals with the f block. */
const MAIN_GROUP: ReadonlySet<string> = new Set("Li Na K Rb Cs Fr Be Mg Ca Sr Ba Ra Al Ga In Tl".split(" "));
const TAKES: ReadonlySet<string> = new Set([
  ...MAIN_GROUP,
  ...(
    "Sc Ti V Cr Mn Fe Co Ni Cu Zn Y Zr Nb Mo Tc Ru Rh Pd Ag Cd La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg " +
    "Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr"
  ).split(" "),
]);
/** Every metal: those, and tin, lead, bismuth and polonium, whose bonds to N and O are drawn covalent. */
const METALS: ReadonlySet<string> = new Set([...TAKES, "Sn", "Pb", "Bi", "Po"]);
