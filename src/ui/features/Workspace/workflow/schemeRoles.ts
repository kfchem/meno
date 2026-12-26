/**
 * What a set around a drawn reaction says of each structure in it
 * (docs/WORKFLOWS.md, *An input: a set from the selection*): its `role` -
 * reactant, product or reagent - and its `reaction`, the number of the arrow
 * it is of, from 1, in the order the set holds its arrows. Worked out from
 * the drawing as it stands, each time it is asked: never kept, so that moving
 * a structure across an arrow changes its role. Which structures are an
 * arrow's is the page's own Atom map rule (chem/atomMap `reactionOf`), only
 * of the structures in the set; what an arrow means, the one rule
 * (lib/chem/reactionScheme `reactionMeant`).
 */
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { arrowEnds, betweenStructures, reactionMeant, reactionRoles, wordsLine } from "../../../../lib/chem/reactionScheme";
import { headsOf } from "../../../../lib/chem/arrowBranches";
import type { Property } from "../../../../lib/entry";
import { boxFromLine, type HowTaken, NEARER_BONDS, REAGENT_BONDS, reactionsRead } from "../chem/atomMap";
import type { Arrow, DrawnRecord, Model, Plus, WorkflowSet } from "../store/types";
import { inside, readingOrder, setMembers, type Frame } from "./entries";

/** The role a structure has in a drawn reaction. */
export type SchemeRole = { role: "reactant" | "product" | "reagent"; reaction: number };

/** What a set's drawn reaction says: each structure's role - none where it has none - and what is said of the rest, in words, for the set's count line. */
export type SchemeRead = { roles: (SchemeRole | null)[]; said: string[] };

type SchemePage = { model: Model; arrows?: readonly Arrow[]; pluses?: readonly Plus[] };

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** How an arrow that means no reaction is said, by how many: "1 arrow crossed out: no reaction". */
function refusedSaid(arrow: Pick<Arrow, "kind" | "heads">, n: number): string {
  if (arrow.kind === "noReaction") return `${plural(n, "arrow", "arrows")} crossed out: no reaction`;
  if (arrow.kind === "retrosynthetic") return `${plural(n, "retrosynthetic arrow")}: draw the reaction forward`;
  if (arrow.heads === 0) return `${plural(n, "line")} with no head: no reaction`;
  return `${plural(n, "two-headed arrow")}: resonance forms, no reaction`;
}

/** What to draw where the arrow before made what the next one has (`HowTaken`): in words where all are drawn alike, else where they are said; nothing where no drawing says it. */
function madeBefore(how: readonly (HowTaken | null)[]): string {
  const it = how.length === 1 ? "it" : "each";
  if (how.every((h) => !h)) return "";
  if (how.some((h) => !h || h.instead || h.place !== how[0]!.place || h.gap !== how[0]!.gap)) return `: if so, that one's Atom map says how to draw ${it}`;
  return `: if so, draw ${it} ${how[0]!.place} that one's product with a plus${how[0]!.gap ? ", and close the gap it leaves" : ""}`;
}

/**
 * What a set's drawn reaction gives each of its `structures` (each its atoms'
 * ids, in the set's order), where `frame` holds an arrow between structures: none where it holds
 * none, or a dipole arrow alone - the set as it always was, nothing added, nothing said.
 * - an arrow that means a reaction (`reactionMeant`; an equilibrium as drawn)
 *   has its reactants and products as the page's Atom map takes them
 *   (`reactionOf`, only of the set's structures, beside the page's other
 *   arrows), and the reagents alongside its words (within `REAGENT_BONDS`)
 *   that are on no arrow's side and stand no nearer another arrow's words;
 * - a structure that could be one arrow's or another's, which neither has, is said; and one between two steps that the next has and the
 *   first may have made;
 * - a reaction whose products are read and no starting material, none standing near its arrow's tail, is said;
 * - arrows are numbered from 1 in the order they lie: top to bottom, left to
 *   right;
 * - an arrow with several heads is as many reactions, one to each head, each
 *   with its number, in the order the heads lie, and what stands at its tail
 *   in every one of them (chem/atomMap `reactionsRead`);
 * - a structure of two arrows has no role, nor one of none: said;
 * - a salt drawn as its ions is one molecule: each ion has its role, and the
 *   count line counts one.
 */
export function schemeRoles(page: SchemePage, frame: Frame, structures: readonly (readonly number[])[]): SchemeRead | null {
  const arrows = (page.arrows ?? []).filter((a) => betweenStructures(a) && inside(frame, a)).sort(readingOrder);
  if (!arrows.length) return null;
  const mine = new Set(structures.flat());
  // (the set's structures alone: a structure outside the frame is no part of its reaction)
  const model = { ...page.model, atoms: page.model.atoms.filter((a) => mine.has(a.id)), bonds: page.model.bonds.filter((b) => mine.has(b.a) && mine.has(b.b)) } as Model;
  const pluses = (page.pluses ?? []).filter((p) => inside(frame, p));
  // (each reaction of theirs, with its sides, in the drawing it is read in: an arrow's own, or one for each head of a branched one)
  const drawn = arrows.flatMap((a) => reactionsRead(model, a, pluses, page.arrows ?? []));
  type Claim = { arrow: number; role: SchemeRole["role"]; group: string };
  const claims = structures.map(() => [] as Claim[]);
  const fromWords = (model: Model, arrow: Arrow, ids: readonly number[]) => {
    const atoms = model.atoms.filter((a) => ids.includes(a.id));
    const box = { x0: Math.min(...atoms.map((a) => a.x)), x1: Math.max(...atoms.map((a) => a.x)), y0: Math.min(...atoms.map((a) => a.y)), y1: Math.max(...atoms.map((a) => a.y)) };
    const { from, to } = arrowEnds(wordsLine(arrow));
    return boxFromLine(box, from, to) / NOMINAL_BOND_LENGTH;
  };
  const onASide = new Set(drawn.flatMap((s) => [...s.reactants, ...s.products]).flat());
  // (what is written over or under each arrow; of two rows near each other, what stands between them is the nearer arrow's)
  const alongside = drawn.map(({ arrow, model, pluses }) =>
    reactionRoles(model, arrow, pluses, NOMINAL_BOND_LENGTH)
      .reagents.filter((ids) => !ids.some((id) => onASide.has(id)))
      .map((ids) => ({ ids, off: fromWords(model, arrow, ids) }))
      .filter((r) => r.off < REAGENT_BONDS),
  );
  const nearerElsewhere = (k: number, r: { ids: number[]; off: number }) => alongside.some((of, j) => j !== k && of.some((q) => q.off < r.off - NEARER_BONDS && q.ids.some((id) => r.ids.includes(id))));
  const refused = new Map<string, { arrow: Arrow; n: number }>();
  let equilibria = 0;
  let reactions = 0;
  // (a structure near an arrow that means no reaction has said so: it is not also "on no arrow")
  const onRefused = new Set<number>();
  const reactionOfArrow = new Map<number, number>();
  drawn.forEach(({ arrow, reactants, products }, k) => {
    const meant = reactionMeant(arrow);
    const group = (ids: readonly number[]) => structures.findIndex((s) => s.some((id) => ids.includes(id)));
    if (meant !== true) {
      for (const ids of [...reactants, ...products]) {
        const i = group(ids);
        if (i >= 0) onRefused.add(i);
      }
      const kind = arrow.kind === "noReaction" ? "noReaction" : arrow.kind === "retrosynthetic" ? "retrosynthetic" : arrow.heads === 0 ? "headless" : "twoHeaded";
      refused.set(kind, { arrow, n: (refused.get(kind)?.n ?? 0) + 1 });
      return;
    }
    const number = ++reactions;
    reactionOfArrow.set(k, number);
    if (arrow.kind === "equilibrium") equilibria++;
    const reagents = alongside[k].filter((r) => !nearerElsewhere(k, r)).map((r) => r.ids);
    const taken: [number[][], SchemeRole["role"]][] = [
      [reactants, "reactant"],
      [products, "product"],
      [reagents, "reagent"],
    ];
    for (const [groups, role] of taken)
      groups.forEach((ids, g) => {
        // (each structure of the molecule, an ion each)
        structures.forEach((s, i) => {
          if (s.some((id) => ids.includes(id))) claims[i].push({ arrow: k, role, group: `${k}|${role}|${g}` });
        });
      });
  });
  const said: string[] = [];
  const roles = claims.map((c): SchemeRole | null => {
    if (c.length !== 1) return null;
    return { role: c[0].role, reaction: reactionOfArrow.get(c[0].arrow)! };
  });
  // (of the heads of one branched arrow alone, or of two arrows: neither has one role in one reaction)
  const several = claims.filter((c) => new Set(c.map((x) => x.arrow)).size > 1);
  const forked = several.filter((c) => new Set(c.map((x) => drawn[x.arrow].arrow.id)).size === 1).length;
  const twice = several.length - forked;
  const branched = arrows.filter((a) => headsOf(a) > 1).length;
  const left = new Set(drawn.flatMap((s) => s.left).flat());
  const isLeft = structures.map((s) => s.some((id) => left.has(id)));
  const between = claims.filter((c, i) => !c.length && isLeft[i]).length;
  const none = claims.filter((c, i) => !c.length && !isLeft[i] && !onRefused.has(i)).length;
  // (the molecules by role: a salt's ions one)
  const molecules: Record<SchemeRole["role"], Set<string>> = { reactant: new Set(), product: new Set(), reagent: new Set() };
  const ions: Record<SchemeRole["role"], number> = { reactant: 0, product: 0, reagent: 0 };
  const seen = new Map<string, number>();
  claims.forEach((c, i) => {
    if (!roles[i]) return;
    molecules[c[0].role].add(c[0].group);
    seen.set(c[0].group, (seen.get(c[0].group) ?? 0) + 1);
  });
  for (const [group, n] of seen) if (n > 1) ions[group.split("|")[1] as SchemeRole["role"]] += n;
  const word = (role: SchemeRole["role"], many: string) => {
    const n = molecules[role].size;
    return n ? `${plural(n, role, many)}${ions[role] ? ` (${ions[role]} ions)` : ""}` : null;
  };
  const parts = [word("reactant", "reactants"), word("product", "products"), word("reagent", "reagents")].filter((p): p is string => !!p);
  if (reactions) said.push(`${plural(reactions, "reaction")}${parts.length ? `: ${parts.join(", ")}` : ""}`);
  if (equilibria) said.push(equilibria === 1 ? "an equilibrium, read as drawn" : `${equilibria} equilibria, read as drawn`);
  for (const { arrow, n } of refused.values()) said.push(refusedSaid(arrow, n));
  if (branched) said.push(`${plural(branched, "branched arrow")}: each head a reaction of its own`);
  if (forked) said.push(`${plural(forked, "structure")} before several heads: draw ${forked === 1 ? "it" : "each"} once for each, with an arrow of its own`);
  if (twice) said.push(`${plural(twice, "structure")} on two arrows: draw ${twice === 1 ? "it" : "each"} once for each`);
  const perhapsMade = drawn.flatMap((s) => (s.either.length ? s.how().map((how, k) => ({ ids: s.either[k], how })) : []));
  const doubted = structures.flatMap((s, i) => (claims[i].length ? perhapsMade.filter(({ ids }) => ids.some((id) => s.includes(id))).slice(0, 1) : []));
  if (doubted.length) said.push(`${plural(doubted.length, "structure")} read as the next arrow's that the one before may have made${madeBefore(doubted.map(({ how }) => how))}`);
  // (what it gives stands past its point, and nothing on the page near enough its tail: a reaction all the same, its starting material not read)
  const startsOnPage = (a: Arrow) => reactionsRead(page.model, a, page.pluses ?? [], page.arrows ?? []).some((s) => s.reactants.length > 0);
  const startless = drawn.filter((s) => reactionMeant(s.arrow) === true && !s.reactants.length && s.products.length && !startsOnPage(s.arrow)).length;
  if (startless) said.push(`${plural(startless, "reaction")} with no starting material near ${startless === 1 ? "its arrow's tail" : "their arrows' tails"}`);
  if (between) said.push(`${plural(between, "structure")} that could be one arrow's or another's: join ${between === 1 ? "it" : "each"} to its own with a plus`);
  if (none) said.push(`${plural(none, "structure")} on no arrow`);
  return { roles, said };
}

/** A role and a reaction as a record's properties (`numberedRecord`'s way): text and number, no unit, worked out. */
const propertiesOf = (r: SchemeRole): Record<string, Property> => ({
  role: { value: r.role, unit: "none", status: "computed" },
  reaction: { value: r.reaction, unit: "none", status: "computed" },
});

/** A set's structures' records, each with its role and reaction where it has them (`schemeRoles`): as they are, where the set holds no arrow. */
export function recordsWithRoles(page: SchemePage, frame: Frame, structures: readonly (readonly number[])[], records: readonly (DrawnRecord | undefined)[]): (DrawnRecord | undefined)[] {
  const read = schemeRoles(page, frame, structures);
  if (!read) return [...records];
  return records.map((r, i) => {
    const role = read.roles[i];
    return role ? { ...r, properties: { ...r?.properties, ...propertiesOf(role) } } : r;
  });
}

/** What a set's drawn reaction adds to its count line: none where it holds no arrow. */
export function schemeSaid(page: SchemePage, set: WorkflowSet): string[] {
  const { structures } = setMembers(page, set);
  return schemeRoles(page, set, structures)?.said ?? [];
}
