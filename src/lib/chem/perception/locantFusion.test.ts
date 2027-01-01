import { describe, expect, it } from "vitest";
import { factsOf } from "./facts";
import { LOCANT_PARENTS, skeletonOf } from "./locantParents";
import { laidOut } from "./locants";

/** What the rules by themselves say of a skeleton: its atoms, each with its locant, and its bonds between them. */
function byRule(els: string[], bonds: { a: number; b: number }[]) {
  const input = { atoms: els.map((el) => ({ el })), bonds: bonds.map((b) => ({ ...b, order: 1 })) };
  const { rings } = factsOf(input);
  const way = laidOut({ input, rings }, { atoms: els.map((_, i) => i), rings: rings.map((_, i) => i) })?.[0];
  if (!way) return null;
  const at = els.map((_, i) => { const l = way.locants[way.atoms.indexOf(i)]; return l.base + (l.sup ? `^${l.sup}` : ""); });
  return bonds.map((b) => [b.a, b.b].map((i) => els[i].replace("C", "") + at[i]).sort().join("-")).sort().join(" ");
}

// (the skeletons whose own numbers go against the rule, P-25.3.3: they keep them)
const THEIR_OWN = /anthracene|^phenanthrene|acridine|carbazole|xanthene|purine|cyclopenta/;

describe("a fused system laid out and numbered (P-25.3.2.3, P-25.3.3.1)", () => {
  const entries = LOCANT_PARENTS.filter((e) => !THEIR_OWN.test(e.name));
  it.each(entries.map((e) => [e.name, e] as const))("%s has the numbers of the table", (_, e) => {
    const { els, bonds } = skeletonOf(e);
    const own = e.atoms.map((l) => l.base + (l.sup ? `^${l.sup}` : ""));
    expect(byRule(els, bonds)).toBe(bonds.map((b) => [b.a, b.b].map((i) => els[i].replace("C", "") + own[i]).sort().join("-")).sort().join(" "));
  });
  it.each(LOCANT_PARENTS.filter((e) => /^(anthracene|phenanthrene|acridine|9H-carbazole|9H-xanthene|7H-purine|cyclopenta\[a\]phenanthrene)$/.test(e.name)).map((e) => [e.name, e] as const))("%s is no such system: its numbers are its own", (_, e) => {
    const { els, bonds } = skeletonOf(e);
    const own = e.atoms.map((l) => l.base);
    expect(byRule(els, bonds)).not.toBe(bonds.map((b) => [b.a, b.b].map((i) => els[i].replace("C", "") + own[i]).sort().join("-")).sort().join(" "));
  });
});
