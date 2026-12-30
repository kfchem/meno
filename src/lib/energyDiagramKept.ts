/** An energy diagram as a workspace keeps it, read back: what a file holds of one, or null where it is none. How one is worked out and said is `energyDiagram`'s. */
import { axisIn, leftIn } from "./chart";
import type { DiagramLevel, DiagramOther, DiagramValue } from "./energyDiagram";

/** How many bondings a compound is drawn in, as a workspace's file keeps it: two at least, else none. */
const bondingsIn = (v: unknown) => (Number.isInteger(v) && (v as number) >= 2 ? { bondings: v as number } : {});

/** A level's compounds as a workspace's file keeps them, read back: each a formula, a count of one at least and its lowest's row, and its bondings where several; none where any does not read, or there are fewer than two. */
function sumsIn(v: unknown): DiagramLevel["sums"] | undefined {
  if (!Array.isArray(v) || v.length < 2) return undefined;
  const out: NonNullable<DiagramLevel["sums"]> = [];
  for (const p of v as Partial<NonNullable<DiagramLevel["sums"]>[number]>[]) {
    const low = p?.lowest as Partial<DiagramLevel["lowest"]> | undefined;
    if (typeof p?.formula !== "string" || !Number.isInteger(p.lowestOf) || p.lowestOf! < 1 || !low || !Number.isInteger(low.row)) return undefined;
    out.push({ formula: p.formula, lowestOf: p.lowestOf!, lowest: { row: low.row!, ...(typeof low.entry === "string" ? { entry: low.entry } : {}), ...(Number.isFinite(low.number) ? { number: low.number } : {}) }, ...bondingsIn(p.bondings) });
  }
  return out;
}

/** A level's other entries as a workspace's file keeps them, read back: each a finite value and its row; none where there are none or any does not read. */
function othersIn(v: unknown): DiagramOther[] | undefined {
  if (!Array.isArray(v) || !v.length) return undefined;
  const out: DiagramOther[] = [];
  for (const o of v as Partial<DiagramOther>[]) {
    if (!Number.isFinite(o?.value) || !Number.isInteger(o?.row)) return undefined;
    out.push({
      value: o.value!,
      row: o.row!,
      ...(typeof o.entry === "string" ? { entry: o.entry } : {}),
      ...(Number.isFinite(o.number) ? { number: o.number } : {}),
      ...(o.imaginary === "not computed" || (Array.isArray(o.imaginary) && o.imaginary.every(Number.isFinite)) ? { imaginary: o.imaginary } : {}),
    });
  }
  return out;
}

/** An energy diagram as a workspace's file keeps it, read back: its axis, levels - each a finite value, a count of one at least - lines between levels it has, and what was left; none where any of that does not read. */
export function diagramIn(v: unknown): DiagramValue | undefined {
  const d = v as { kind?: unknown; axis?: unknown; reference?: unknown; levels?: unknown; links?: unknown; left?: unknown; unlisted?: unknown } | null;
  const axis = axisIn(d?.axis);
  if (!d || d.kind !== "diagram" || !axis || typeof d.reference !== "string" || !Array.isArray(d.levels) || !Array.isArray(d.links)) return undefined;
  const levels: DiagramLevel[] = [];
  for (const l of d.levels as Partial<DiagramLevel>[]) {
    const low = l?.lowest as Partial<DiagramLevel["lowest"]> | undefined;
    if (typeof l?.name !== "string" || !Number.isFinite(l.value) || !Number.isInteger(l.lowestOf) || l.lowestOf! < 1 || !low || !Number.isInteger(low.row)) return undefined;
    levels.push({
      name: l.name,
      ...(typeof l.of === "string" && l.of ? { of: l.of } : {}),
      value: l.value!,
      lowestOf: l.lowestOf!,
      lowest: {
        row: low.row!,
        ...(typeof low.entry === "string" ? { entry: low.entry } : {}),
        ...(Number.isFinite(low.number) ? { number: low.number } : {}),
        ...(low.imaginary === "not computed" || (Array.isArray(low.imaginary) && low.imaginary.every(Number.isFinite)) ? { imaginary: low.imaginary } : {}),
      },
      ...(sumsIn(l.sums) ? { sums: sumsIn(l.sums) } : {}),
      ...bondingsIn(l.bondings),
      ...(Number.isInteger(l.column) && l.column! >= 0 ? { column: l.column } : {}),
      ...(othersIn(l.others) ? { others: othersIn(l.others) } : {}),
      ...(typeof l.named === "string" && l.named ? { named: l.named } : {}),
    });
  }
  const links: [number, number][] = [];
  for (const k of d.links as unknown[]) {
    if (!Array.isArray(k) || k.length !== 2 || !k.every((i) => Number.isInteger(i) && i >= 0 && i < levels.length)) return undefined;
    links.push([k[0], k[1]]);
  }
  const unlisted = Array.isArray(d.unlisted) && d.unlisted.length && d.unlisted.every((n: unknown) => typeof n === "string") ? { unlisted: d.unlisted as string[] } : {};
  return { kind: "diagram", axis, reference: d.reference, levels, links, left: leftIn(d.left), ...unlisted };
}
