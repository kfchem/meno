/**
 * Arrows between atoms in a MOL or SD file (docs/REFERENCES.md, *Files*): each written as a data Sgroup over its two atoms - its field
 * named `LINK_FIELD`, its data saying, in words, its place among the page's arrows, which of the two atoms is its first end, which ends have heads and how they are drawn,
 * whether its line is dashed, which end is the H written in its atom's label, the side it was set on by hand and its colour - and read
 * back from one into an arrow again. A reader that knows nothing of them keeps the group as data on the two atoms.
 *
 * Pure: no DOM, no Tauri, no network.
 */
import type { SgroupMark } from "./molecule";
import { linkArrows, linkHeads, type Relation, type RelationShape } from "./relation";

/** The data field an arrow between atoms is written under. */
export const LINK_FIELD = "MENO_LINK";

type WithGroups = { id: number; sgroups?: SgroupMark[] };

const HEADS: Record<string, readonly [boolean, boolean]> = {
  both: [true, true],
  first: [true, false],
  second: [false, true],
  none: [false, false],
};

const headsWord = (h: readonly [boolean, boolean]) => (h[0] ? (h[1] ? "both" : "first") : h[1] ? "second" : "none");

/**
 * `model` with each arrow between atoms of `relations` on two of its atoms written on them as a data Sgroup (`LINK_FIELD`): its atoms
 * carry it in the order the file lists them, and its data says which is the arrow's first end. Groups are numbered after every id
 * the model has, so none is taken for another's.
 */
export function withLinkGroups<M extends { atoms: readonly WithGroups[]; bonds: readonly { id: number }[] }>(model: M, relations: readonly Relation[] | undefined): M {
  const links = linkArrows(relations ?? []);
  if (!links.length) return model;
  const index = new Map(model.atoms.map((a, i) => [a.id, i]));
  let next = 1;
  for (const a of model.atoms) {
    next = Math.max(next, a.id + 1);
    for (const g of a.sgroups ?? []) next = Math.max(next, g.id + 1);
  }
  for (const b of model.bonds) next = Math.max(next, b.id + 1);
  const added = new Map<number, SgroupMark[]>();
  for (const [n, link] of links.entries()) {
    const [p, q] = link.ends;
    if (!("atom" in p) || !("atom" in q)) continue;
    const i = index.get(p.atom);
    const j = index.get(q.atom);
    if (i == null || j == null || i === j) continue;
    // (the file lists its atoms in the model's order: the first of the two there, the arrow's first end or its second)
    const firstIsFrom = i < j;
    const hOf = (k: 0 | 1) => !!(link.ends[k] as { h?: true }).h;
    const hFirst = firstIsFrom ? hOf(0) : hOf(1);
    const hSecond = firstIsFrom ? hOf(1) : hOf(0);
    const s = link.shape;
    const words = [
      `order=${n + 1}`,
      `from=${firstIsFrom ? "first" : "second"}`,
      `heads=${headsWord(linkHeads(link))}`,
      `head=${s?.head === "filled" ? "filled" : "open"}`,
      `line=${s?.dash ? "dashed" : "solid"}`,
      `h=${hFirst ? (hSecond ? "both" : "first") : hSecond ? "second" : "none"}`,
      ...(s?.side ? [`side=${s.side === 1 ? "left" : "right"}`] : []),
      ...(link.color ? [`color=${link.color}`] : []),
    ];
    const mark: SgroupMark = { id: next++, type: "DAT", field: { name: LINK_FIELD, data: [words.join(" ")] } };
    for (const id of [p.atom, q.atom]) added.set(id, [...(added.get(id) ?? []), mark]);
  }
  if (!added.size) return model;
  return { ...model, atoms: model.atoms.map((a) => (added.has(a.id) ? { ...a, sgroups: [...(a.sgroups ?? []), ...added.get(a.id)!] } : a)) };
}

/** An arrow between atoms' data as `withLinkGroups` writes it, read: by its words, each `key=value`; null where it does not read. */
function linkOfWords(data: readonly string[], atoms: readonly [number, number]): (Omit<Relation, "id"> & { order: number }) | null {
  const said = new Map<string, string>();
  for (const w of data.join(" ").split(/\s+/)) {
    const k = w.indexOf("=");
    if (k > 0) said.set(w.slice(0, k).toLowerCase(), w.slice(k + 1));
  }
  const from = said.get("from") ?? "first";
  if (from !== "first" && from !== "second") return null;
  const hs = said.get("h") ?? "none";
  const hFirst = hs === "first" || hs === "both";
  const hSecond = hs === "second" || hs === "both";
  const ends = from === "first" ? [{ atom: atoms[0], ...(hFirst ? { h: true as const } : {}) }, { atom: atoms[1], ...(hSecond ? { h: true as const } : {}) }] : [{ atom: atoms[1], ...(hSecond ? { h: true as const } : {}) }, { atom: atoms[0], ...(hFirst ? { h: true as const } : {}) }];
  const heads = HEADS[said.get("heads") ?? "both"] ?? HEADS.both;
  const side = said.get("side");
  const color = said.get("color");
  const shape: RelationShape = {
    ...(heads[0] && heads[1] ? {} : { heads }),
    ...(said.get("head") === "filled" ? { head: "filled" as const } : {}),
    ...(said.get("line") === "dashed" ? { dash: true as const } : {}),
    ...(side === "left" ? { side: 1 as const } : side === "right" ? { side: -1 as const } : {}),
  };
  const order = Number(said.get("order"));
  return { order: Number.isFinite(order) ? order : Infinity, kind: "link", ends, ...(Object.keys(shape).length ? { shape } : {}), ...(color && /^#[0-9a-fA-F]{6}$/.test(color) ? { color: color.toLowerCase() } : {}) };
}

/**
 * The arrows between atoms a file's data Sgroups say (`LINK_FIELD`, over two atoms), taken off the atoms: the model without those
 * groups, and the arrows, numbered after `firstId` on. The same model, and none, where it has none.
 */
export function linksFromGroups<A extends WithGroups, M extends { atoms: readonly A[] }>(model: M, firstId = 1): { model: M; links: Relation[] } {
  if (!model.atoms.some((a) => a.sgroups?.some((g) => g.field?.name === LINK_FIELD))) return { model, links: [] };
  const groups = new Map<number, { atoms: number[]; data: string[] }>();
  for (const a of model.atoms)
    for (const g of a.sgroups ?? []) {
      if (g.field?.name !== LINK_FIELD) continue;
      const one = groups.get(g.id) ?? { atoms: [], data: g.field.data };
      one.atoms.push(a.id);
      groups.set(g.id, one);
    }
  // (in the order the page had them - the file lists them by their atoms - those that say none after, as the file lists them)
  const read = [...groups.values()].flatMap((g) => {
    const link = g.atoms.length === 2 ? linkOfWords(g.data, [g.atoms[0], g.atoms[1]]) : null;
    return link ? [link] : [];
  });
  const links: Relation[] = read
    .map((l, k) => ({ l, k }))
    .sort((a, b) => a.l.order - b.l.order || a.k - b.k)
    .map(({ l: { order: _o, ...l } }, i) => ({ id: firstId + i, ...l }));
  const atoms = model.atoms.map((a) => {
    if (!a.sgroups?.some((g) => g.field?.name === LINK_FIELD)) return a;
    const rest = a.sgroups.filter((g) => g.field?.name !== LINK_FIELD);
    const { sgroups: _was, ...plain } = a;
    return (rest.length ? { ...plain, sgroups: rest } : plain) as A;
  });
  return { model: { ...model, atoms }, links };
}
