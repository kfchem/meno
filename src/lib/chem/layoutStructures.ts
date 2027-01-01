import { isName, nameBox } from "../layout/names";
import { buildTextLabels, groupSides, layoutMolecule, movedBy, type Atom, type Bond, type Circle, type LabelRows, type Layout, type LayoutOptions, type Motion, type TextItem, type Turning, type Vec2, type Whose } from "./layout2d";

/**
 * A drawing laid out a structure at a time: what `layoutMolecule` makes of
 * the whole, but each structure's share of it made again only when one of
 * its atoms or bonds is not the object it was. A drag, a stroke or a glide
 * over a drawing of a thousand structures lays out the one it moves, not
 * the thousand.
 *
 * The layout of a structure looks past it in a few places: a name (an
 * abbreviation's letters) is set the way it runs into fewer atoms, bonds
 * and H, and a note on a bond on the side farther from atoms and other
 * notes; a bond in perspective is broken where another passes in front of
 * it. So structures are laid out together where these can reach from one
 * to another - their boxes, each widened by what its names and notes reach,
 * meet - and alone elsewhere, where nothing of one can change the other.
 * A bracket or a note of a file's (an S-group) may take in several
 * structures, and the notes stand clear of one another across the drawing:
 * the structures with one are laid out together, wherever they stand.
 *
 * While a gesture is under way (`moving`), a structure only carried - each
 * of its atoms where one turn and one shift take it, nothing else of it
 * changed - is not worked out from the beginning. Shifted, its last layout
 * is shifted with it (`carriedLayout`). Turned, by a selection's handle, it
 * is laid out where it is then - its labels upright, their H on the side
 * they go there, the bonds ending at them - and all that a turn leaves as it
 * is is taken as noted at the first place of the turn (layout2d `Turning`).
 * A structure laid out while it lasts - an atom of it dragged - takes what
 * it reads of configuration as last read (layout2d `layoutMolecule`'s
 * `held`). Once the gesture ends, each is laid out again from the beginning,
 * once.
 *
 * Structures on different levels of the page (`levels`: lib/doc/level) are
 * laid out apart, whatever they near - one covers the other, and neither
 * makes room for it - and the layout says what of it is on each
 * (`byLevel`), for what draws the page a level at a time.
 */
export function layoutByStructure(...of: Parameters<typeof layingByStructure>): LaidOut {
  const steps = layingByStructure(...of);
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
  }
}

/** `layoutByStructure` in steps, one after each structure laid out from the beginning: for a drawing laid out ahead of being shown, a little at a time. */
export function* layingByStructure(
  atoms: Atom[],
  bonds: Bond[],
  opts: LayoutOptions,
  zoom: number,
  kept: StructureLayouts,
  /** What else the layout reads, as it changes: the typefaces' letters, the abbreviations known. */
  given: readonly unknown[] = [],
  moving = false,
  /** The level of each atom's structure, by the atom's id, where it is not 0. */
  levels: ReadonlyMap<number, number> = NO_LEVELS,
): Generator<void, LaidOut> {
  const now = [opts, zoom, ...given];
  if (now.length !== kept.given.length || now.some((v, i) => v !== kept.given[i])) {
    kept.given = now;
    kept.laid = new Map();
  }
  const levelAt = levelsAt(atoms, bonds, levels);
  const was = kept.laid;
  const laid = new Map<number, Laid>();
  const whole = assembly(bonds.length);
  // (what is on 0 always said, nothing there or not: what draws it stays as others come and go)
  const byLevel = levels.size ? new Map([[0, assembly(bonds.length)]]) : null;
  // (each atom's place in the structure being laid out)
  const local = new Int32Array(atoms.length);
  for (const part of clustersOf(atoms, bonds, levels.size ? levelAt : undefined).flatMap((whole) => apart(whole, atoms, bonds, levelAt))) {
    const key = atoms[part.atoms[0]].id;
    // (shown magnified: laid out in the style so many times over - a zoomed copy of it)
    const k = atoms[part.atoms[0]].magnified ?? 1;
    let it = was.get(key);
    // (carried while a gesture lasts, from the structure as it was last laid out)
    const motion = it && moving && it.atoms.length === part.atoms.length && sameBonds(it, part, bonds) ? rigidMotion(it.base?.atoms ?? it.atoms, part.atoms.map((i) => atoms[i])) : null;
    if (it && !moving && (it.base || it.held)) it = undefined;
    if (it && motion && !sameAs(it, part, atoms, bonds)) {
      const base = it.base ?? { atoms: it.atoms, layout: it.layout };
      const now = part.atoms.map((i) => atoms[i]);
      let layout: Layout;
      // (shifted alone, each line and shape in its place of the lists; turned, told anew)
      let whose = it.whose;
      if (!turns(motion)) layout = carriedLayout(base.layout, base.atoms, now, motion);
      else {
        // (the first time, all of it, and what the turn leaves as it is noted; from there after)
        const t = (base.turn ??= { atoms: now, motion, turning: {} });
        if (t.turning.kept) t.turning.motion = since(t, now, motion);
        const bondsHere = t.turning.kept ? [] : (part.atoms.forEach((i, k) => (local[i] = k)), part.bonds.map((k) => partBond(bonds[k], local)));
        layout = layoutMolecule(now, bondsHere, magnifiedOptions(opts, k), zoom, true, t.turning, (whose = noneSaid()));
      }
      it = { atoms: now, bonds: it.bonds, at: part.atoms, layout, whose, texts: placed(layout.texts, part.atoms), base };
    } else if (!it || !sameAs(it, part, atoms, bonds)) {
      part.atoms.forEach((i, k) => (local[i] = k));
      const whose = noneSaid();
      const layout = layoutMolecule(
        part.atoms.map((i) => atoms[i]),
        part.bonds.map((k) => partBond(bonds[k], local)),
        magnifiedOptions(opts, k),
        zoom,
        moving,
        undefined,
        whose,
      );
      it = { atoms: part.atoms.map((i) => atoms[i]), bonds: part.bonds.map((k) => bonds[k]), at: part.atoms, layout, whose, texts: placed(layout.texts, part.atoms), ...(moving ? { held: true as const } : {}) };
      yield;
    } else if (!sameNumbers(it.at, part.atoms)) {
      // (the same structure, its atoms at other places in the drawing: its labels say which by place)
      it = { ...it, at: part.atoms, texts: placed(it.layout.texts, part.atoms) };
    }
    laid.set(key, it);
    add(whole, part, it);
    if (byLevel) {
      const level = levelAt(part.atoms[0]);
      let own = byLevel.get(level);
      if (!own) byLevel.set(level, (own = assembly(bonds.length)));
      add(own, part, it);
    }
  }
  kept.laid = laid;
  // (nothing drawn: the bounds of nothing, as layoutMolecule gives them)
  if (!atoms.length) return layoutMolecule(atoms, bonds, opts, zoom);
  return { ...laidOut(whole, zoom), ...(byLevel ? { byLevel: levelsLaidOut(byLevel, zoom) } : {}) };
}

/** A drawing laid out: all of it, and - where its structures are on different levels - what of it is on each, its texts' atoms by their places in the whole. */
export type LaidOut = Layout & { byLevel?: ReadonlyMap<number, Layout> };
const NO_LEVELS: ReadonlyMap<number, number> = new Map();

/** A layout being put together from its structures'. */
type Assembly = Required<Pick<Layout, "lines" | "polys" | "texts" | "circles" | "fills" | "under" | "crowded" | "parts" | "reach" | "bounds">>;
const assembly = (bonds: number): Assembly => ({
  lines: [],
  polys: [],
  texts: [],
  circles: [],
  fills: [],
  under: [],
  crowded: [],
  parts: [],
  reach: new Array(bonds),
  bounds: { min: { x: Infinity, y: Infinity }, max: { x: -Infinity, y: -Infinity } },
});

/** A structure's layout put to what is there, its texts with their atoms by their places in the drawing. */
function add(to: Assembly, part: Part, { layout: l, texts, whose }: Laid): void {
  for (const x of l.lines) to.lines.push(x);
  for (const x of l.polys) to.polys.push(x);
  for (const x of texts) to.texts.push(x);
  for (const x of l.circles) to.circles.push(x);
  for (const x of l.fills) to.fills.push(x);
  for (const x of l.under ?? []) to.under.push(x);
  for (const x of l.crowded ?? []) to.crowded.push(x);
  // (where its own end: what draws the drawing tells by them which structure each line, shape and filled circle is of)
  to.parts.push({ atom: part.atoms[0], its: part, whose, lines: to.lines.length, polys: to.polys.length, fills: to.fills.length, under: to.under.length, circles: to.circles.length, texts: to.texts.length });
  part.bonds.forEach((k, j) => (to.reach[k] = l.reach[j]));
  const { min, max } = to.bounds;
  min.x = Math.min(min.x, l.bounds.min.x);
  min.y = Math.min(min.y, l.bounds.min.y);
  max.x = Math.max(max.x, l.bounds.max.x);
  max.y = Math.max(max.y, l.bounds.max.y);
}

function laidOut({ under, crowded, ...rest }: Assembly, zoom: number): Layout {
  return { ...(under.length ? { under } : {}), ...rest, zoom, ...(crowded.length ? { crowded } : {}) };
}

const levelsLaidOut = (byLevel: ReadonlyMap<number, Assembly>, zoom: number): ReadonlyMap<number, Layout> => new Map([...byLevel].map(([level, a]) => [level, laidOut(a, zoom)]));

/** The layout options kept for each magnification, so that each is the same object each time. */
const MAGNIFIED_OPTIONS = new WeakMap<LayoutOptions, Map<number, LayoutOptions>>();

/**
 * Layout options for a structure shown `k` times as large as it is
 * (docs/WORKSPACE.md, *Magnified display*): every length so many times as
 * long - its lines, their gaps, its letters, the room round them, and
 * the least width a line is drawn at on the screen - as a zoomed copy of it
 * is drawn. The same options at 1.
 */
export function magnifiedOptions(opts: LayoutOptions, k: number): LayoutOptions {
  if (k === 1) return opts;
  let byK = MAGNIFIED_OPTIONS.get(opts);
  if (!byK) MAGNIFIED_OPTIONS.set(opts, (byK = new Map()));
  const kept = byK.get(k);
  if (kept) return kept;
  // (a change of magnification goes over in steps of a hundredth: kept to a few of them)
  if (byK.size > 64) byK.clear();
  const out: Record<string, unknown> = { ...opts };
  for (const [key, v] of Object.entries(opts)) if (key.endsWith("Px") && typeof v === "number") out[key] = v * k;
  // (the least a line is drawn at on the screen too: zoomed out, it is as much thicker as the rest of it)
  out.minLinePx = (opts.minLinePx ?? 1) * k;
  byK.set(k, out as LayoutOptions);
  return out as LayoutOptions;
}

/** The level each atom's structure lies on, by the atom's place: the highest any of its atoms has - a bond being drawn out to a new atom is on its structure's. */
function levelsAt(atoms: readonly Atom[], bonds: readonly Bond[], levels: ReadonlyMap<number, number>): (i: number) => number {
  if (!levels.size) return () => 0;
  const top = joined(atoms, bonds);
  const of = new Map<number, number>();
  atoms.forEach((a, i) => {
    const level = levels.get(a.id) ?? 0;
    const r = top(i);
    const was = of.get(r);
    if (was === undefined || level > was) of.set(r, level);
  });
  return (i) => of.get(top(i))!;
}

/** What of an atom says which others its structure is laid out with: its magnification, and what it is set `apart` as. */
const shownAs = (a: Atom): string => `${a.magnified ?? 1}:${a.apart ?? 0}`;
/** Whether two atoms are of structures laid out as one: `shownAs` the same. */
const shownAlike = (a: Atom, b: Atom): boolean => (a.magnified ?? 1) === (b.magnified ?? 1) && (a.apart ?? 0) === (b.apart ?? 0);

/** A part to be laid out, split where its structures lie on different levels, are shown at different magnifications, or are set apart: each laid out at its own. */
function apart(part: Part, atoms: readonly Atom[], bonds: readonly Bond[], levelAt: (i: number) => number): Part[] {
  return [...grouped(part, bonds, levelAt).values()].flatMap((p) => [...grouped(p, bonds, (i) => shownAs(atoms[i])).values()]);
}

/** A part split by what `of` says of each of its atoms: itself where it says the same of all. */
function grouped<K>(part: Part, bonds: readonly Bond[], of: (i: number) => K): Map<K, Part> {
  const first = of(part.atoms[0]);
  if (part.atoms.every((i) => of(i) === first)) return new Map([[first, part]]);
  const groups = new Map<K, number[]>();
  for (const i of part.atoms) {
    const k = of(i);
    const g = groups.get(k);
    if (g) g.push(i);
    else groups.set(k, [i]);
  }
  return new Map(
    [...groups].map(([k, g]) => {
      const in_ = new Set(g);
      return [k, { atoms: g, bonds: part.bonds.filter((b) => in_.has(bonds[b].a1) && in_.has(bonds[b].a2)) }];
    }),
  );
}

/** Structures laid out before, for `layoutByStructure` to take again; see `structureLayouts`. */
export type StructureLayouts = { given: readonly unknown[]; laid: Map<number, Laid> };

/** A store of structures laid out, empty - or, for a drawing laid out ahead, with what `from` holds, which stays as it is. */
export function structureLayouts(from?: StructureLayouts): StructureLayouts {
  return from ? { given: from.given, laid: new Map(from.laid) } : { given: [], laid: new Map() };
}

/**
 * A structure as it was laid out: its atoms and bonds (the drawing's own
 * objects), its atoms' places in the drawing, its layout, and the layout's
 * texts with their atoms by those places.
 */
type Laid = {
  atoms: Atom[];
  bonds: Bond[];
  at: number[];
  layout: Layout;
  /** Whose each of its lines, shapes and filled circles is, by the places of its own atoms and bonds. */
  whose: Whose;
  texts: TextItem[];
  /**
   * Carried while a gesture lasts: the structure as it was last laid out, and that layout (`carriedLayout`); and, once the gesture has turned it,
   * its atoms where it was first laid out turned, how they stood to the first, and what of that layout a turn leaves as it is (layout2d `Turning`).
   */
  base?: { atoms: Atom[]; layout: Layout; turn?: { atoms: Atom[]; motion: Motion; turning: Turning } };
  /** Laid out while a gesture lasted, what it reads of configuration held as last read (layout2d `layoutMolecule`'s `held`): laid out again once it ends. */
  held?: true;
};

const noneSaid = (): Whose => ({ lines: [], polys: [], fills: [] });

/** Atoms and bonds, by their places in the drawing, laid out together. */
type Part = { atoms: number[]; bonds: number[] };

function sameBonds(it: Laid, part: Part, bonds: Bond[]): boolean {
  if (it.bonds.length !== part.bonds.length) return false;
  for (let k = 0; k < part.bonds.length; k++) if (it.bonds[k] !== bonds[part.bonds[k]]) return false;
  return true;
}

/** An atom as far as where it stands goes: the layout's, or the drawing's own. */
type Placed = { readonly x: number; readonly y: number };
const NOTHING_ASIDE: ReadonlySet<string> = new Set();

/**
 * How the labels of the atoms `only`, by index, are set where they stand: those of an atom written with what it carries between its bonds,
 * which may be set either way (./layout2d `groupSides`), and no other. Each is reckoned by its own bonds and those that go on from the
 * atoms they lead to, all it goes by: a label or two on their way asked for at each frame, the rest of the page not laid out.
 */
export function labelRows(atoms: readonly Atom[], bonds: readonly Bond[], opts: LayoutOptions, only: readonly number[]): Map<number, LabelRows> {
  return new Map([...labelsWhereTheyStand(atoms, bonds, opts, only)].map(([i, label]) => [i, label.stack ?? "row"]));
}

/** Of the atoms `only`, by index, those whose label is a row that lies on a bond beside it (./layout2d `TextItem.overBond`): a CHOH in the middle of a chain. */
export function rowsOverBonds(atoms: readonly Atom[], bonds: readonly Bond[], opts: LayoutOptions, only: readonly number[]): number[] {
  return [...labelsWhereTheyStand(atoms, bonds, opts, only)].flatMap(([i, label]) => (label.overBond ? [i] : []));
}

/** The labels `labelRows` tells of, each as it is set. */
function labelsWhereTheyStand(atoms: readonly Atom[], bonds: readonly Bond[], opts: LayoutOptions, only: readonly number[]): Map<number, TextItem> {
  const out = new Map<number, TextItem>();
  const either = [...groupSides(atoms, bonds, only)].filter(([, sides]) => sides.includes("above")).map(([i]) => i);
  if (!either.length) return out;
  const at = new Map<number, Bond[]>();
  for (const b of bonds) for (const i of [b.a1, b.a2]) if (atoms[b.a1] && atoms[b.a2]) (at.get(i) ?? at.set(i, []).get(i)!).push(b);
  for (const i of either) {
    const own = at.get(i)!;
    const near = [...new Set([...own, ...own.flatMap((b) => at.get(b.a1 === i ? b.a2 : b.a1)!)])];
    const part = [...new Set([i, ...near.flatMap((b) => [b.a1, b.a2])])];
    const here = new Map(part.map((j, k) => [j, k]));
    const label = buildTextLabels(
      part.map((j) => (j === i ? { ...atoms[j], rows: undefined } : atoms[j])),
      magnifiedOptions(opts, atoms[i].magnified ?? 1),
      near.map((b) => ({ ...b, a1: here.get(b.a1)!, a2: here.get(b.a2)!, endpoints: undefined })),
    ).find((t) => t.atom === 0);
    if (label) out.set(i, label);
  }
  return out;
}

/**
 * How atoms stand to how they stood, where they were only carried: each the
 * same but for its place, and each place where one turn and one shift take
 * it - to a millionth of the structure's size. None otherwise. `aside`: what
 * of an atom may differ all the same, besides its place.
 */
export function rigidMotion(was: readonly Placed[], now: readonly Placed[], aside: ReadonlySet<string> = NOTHING_ASIDE): Motion | null {
  if (!was.length || was.length !== now.length) return null;
  for (let k = 0; k < was.length; k++) {
    const a = was[k] as unknown as Record<string, unknown>;
    const b = now[k] as unknown as Record<string, unknown>;
    if (a === b) continue;
    for (const key in a) if (key !== "x" && key !== "y" && a[key] !== b[key] && !aside.has(key)) return null;
    for (const key in b) if (key !== "x" && key !== "y" && !(key in a) && !aside.has(key)) return null;
  }
  // (the turn from the atom farthest from the first: the surest line through them)
  let far = 0;
  let reach = 0;
  for (let k = 1; k < was.length; k++) {
    const d = Math.hypot(was[k].x - was[0].x, was[k].y - was[0].y);
    if (d > reach) [far, reach] = [k, d];
  }
  const angle =
    reach > 0 ? Math.atan2(now[far].y - now[0].y, now[far].x - now[0].x) - Math.atan2(was[far].y - was[0].y, was[far].x - was[0].x) : 0;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const dx = now[0].x - (was[0].x * cos - was[0].y * sin);
  const dy = now[0].y - (was[0].x * sin + was[0].y * cos);
  const tol = 1e-6 * Math.max(reach, 1);
  for (let k = 0; k < was.length; k++) {
    if (Math.abs(was[k].x * cos - was[k].y * sin + dx - now[k].x) > tol || Math.abs(was[k].x * sin + was[k].y * cos + dy - now[k].y) > tol) return null;
  }
  return { cos, sin, dx, dy };
}

/** Whether a motion turns at all, or only shifts: shifted, a label stands to its bonds as it did. */
const turns = (m: Motion) => m.cos < 0 || Math.abs(m.sin) > 1e-9;

/** How a structure stands to how it stood at an earlier place of the same turn, its atoms now where `motion` takes them from where the turn began. */
function since(earlier: { atoms: readonly Placed[]; motion: Motion }, now: readonly Placed[], motion: Motion): Motion {
  const cos = motion.cos * earlier.motion.cos + motion.sin * earlier.motion.sin;
  const sin = motion.sin * earlier.motion.cos - motion.cos * earlier.motion.sin;
  const p = earlier.atoms[0];
  return { cos, sin, dx: now[0].x - (p.x * cos - p.y * sin), dy: now[0].y - (p.x * sin + p.y * cos) };
}

/**
 * A structure's layout carried as its atoms were (`rigidMotion`): its
 * lines, shapes, rings and fills turned and shifted with it; each label,
 * and each charge set beside an atom, shifted with its atom and kept
 * upright, as the page's letters are. For a shift this is the layout there:
 * turned, a label may stand otherwise, on the other side of its atom.
 */
export function carriedLayout(layout: Layout, was: readonly Atom[], now: readonly Atom[], m: Motion): Layout {
  const pt = (p: Vec2): Vec2 => movedBy(m, p);
  const pts = (ps: Vec2[]) => ps.map(pt);
  const turn = Math.atan2(m.sin, m.cos);
  const circle = (c: Circle): Circle => ({ ...c, c: pt(c.c), ...(c.angle != null || turn !== 0 ? { angle: (c.angle ?? 0) + turn } : {}) });
  const texts = layout.texts.map((t) => {
    const i = t.beside ? t.markOf : t.atom;
    if (i == null || !was[i] || !now[i]) return { ...t, ...pt(t) };
    return { ...t, x: t.x + now[i].x - was[i].x, y: t.y + now[i].y - was[i].y };
  });
  const lines = layout.lines.map((l) => {
    const a = pt({ x: l.x1, y: l.y1 });
    const b = pt({ x: l.x2, y: l.y2 });
    return { ...l, x1: a.x, y1: a.y, x2: b.x, y2: b.y };
  });
  // (its bounds: those of its marks, carried, and of its labels, moved)
  const corners = [layout.bounds.min, layout.bounds.max, { x: layout.bounds.min.x, y: layout.bounds.max.y }, { x: layout.bounds.max.x, y: layout.bounds.min.y }].map(pt);
  const xs = corners.map((c) => c.x);
  const ys = corners.map((c) => c.y);
  return {
    ...layout,
    ...(layout.under ? { under: layout.under.map((u) => ({ ...u, points: pts(u.points) })) } : {}),
    ...(layout.curves ? { curves: layout.curves.map((c) => ({ ...c, points: pts(c.points) })) } : {}),
    lines,
    polys: layout.polys.map((p) => ({ ...p, points: pts(p.points) })),
    texts,
    circles: layout.circles.map(circle),
    fills: layout.fills.map(circle),
    bounds: { min: { x: Math.min(...xs), y: Math.min(...ys) }, max: { x: Math.max(...xs), y: Math.max(...ys) } },
  };
}

/**
 * A bond of the drawing as its structure is laid out alone: its atoms - and
 * the one a wedge is narrow at, `narrow`, which names one of them - by their
 * places in the structure (`local`, by place in the drawing). A `narrow` left
 * at its place in the drawing would name neither end there, and the wedge be
 * drawn narrow at its end with more bonds, whatever the drawing says.
 */
export function partBond(b: Bond, local: Int32Array): Bond {
  const out = { ...b, a1: local[b.a1], a2: local[b.a2] };
  if (b.narrow === b.a1) out.narrow = out.a1;
  else if (b.narrow === b.a2) out.narrow = out.a2;
  else delete out.narrow;
  return out;
}

function sameAs(it: Laid, part: Part, atoms: Atom[], bonds: Bond[]): boolean {
  if (it.atoms.length !== part.atoms.length || it.bonds.length !== part.bonds.length) return false;
  for (let k = 0; k < part.atoms.length; k++) if (it.atoms[k] !== atoms[part.atoms[k]]) return false;
  for (let k = 0; k < part.bonds.length; k++) if (it.bonds[k] !== bonds[part.bonds[k]]) return false;
  return true;
}

function sameNumbers(a: readonly number[], b: readonly number[]): boolean {
  if (a.length !== b.length) return false;
  for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) return false;
  return true;
}

/** A structure's texts with the atoms they belong to by their places in the drawing. */
function placed(texts: TextItem[], at: readonly number[]): TextItem[] {
  return texts.map((t) =>
    t.atom == null && t.markOf == null && t.by == null && t.about == null
      ? t
      : { ...t, ...(t.atom != null ? { atom: at[t.atom] } : {}), ...(t.markOf != null ? { markOf: at[t.markOf] } : {}), ...(t.by != null ? { by: { ...t.by, atom: at[t.by.atom] } } : {}), ...(t.about != null ? { about: { ...t.about, atom: at[t.about.atom], ...(t.about.to != null ? { to: at[t.about.to] } : {}) } } : {}) },
  );
}

/** The first atom of each atom's structure, by their places: atoms joined by bonds, a bond with more ends than two joining them all. */
function joined(atoms: readonly Atom[], bonds: readonly Bond[]): (i: number) => number {
  const n = atoms.length;
  // (in typed arrays by atom: this runs at every frame of a drag over a drawing of tens of thousands)
  const up = new Int32Array(n);
  for (let i = 0; i < n; i++) up[i] = i;
  // (without recursion: a long chain would overflow the stack)
  const top = (i: number): number => {
    let r = i;
    while (up[r] !== r) r = up[r];
    while (up[i] !== r) {
      const next = up[i];
      up[i] = r;
      i = next;
    }
    return r;
  };
  const join = (i: number, j: number) => {
    const a = top(i);
    const b = top(j);
    if (a !== b) up[Math.max(a, b)] = Math.min(a, b);
  };
  let byId: Map<number, number> | null = null;
  for (const b of bonds) {
    join(b.a1, b.a2);
    if (!b.endpoints?.length) continue;
    byId ??= new Map(atoms.map((a, i) => [a.id, i]));
    for (const id of b.endpoints) {
      const e = byId.get(id);
      if (e != null) join(b.a1, e);
    }
  }
  return top;
}

/**
 * The drawing's structures - atoms joined by bonds, a bond with more ends
 * than two (a ring bound face-on) joining them all - put together where what
 * one's layout looks at can reach the other (see `layoutByStructure`), each
 * by its atoms' and bonds' places in the drawing, in order, the parts in the
 * order of their first atoms. `levelAt`: the level each atom's structure
 * lies on, where not all lie on one.
 */
export function clustersOf(atoms: readonly Atom[], bonds: readonly Bond[], levelAt?: (i: number) => number): Part[] {
  const n = atoms.length;
  const top = joined(atoms, bonds);
  // each structure, by its first atom: its box, and how far past it its names and notes reach
  const root = new Int32Array(n);
  const x0 = new Float64Array(n);
  const y0 = new Float64Array(n);
  const x1 = new Float64Array(n);
  const y1 = new Float64Array(n);
  const longest = new Float64Array(n);
  const names = new Float64Array(n);
  const notes = new Uint8Array(n);
  const roots: number[] = [];
  // (the structures with a bracket or a note of a file's, laid out together)
  const bracketed = new Set<number>();
  for (let i = 0; i < n; i++) {
    const r = top(i);
    root[i] = r;
    const a = atoms[i];
    if (r === i) {
      roots.push(i);
      x0[i] = x1[i] = a.x;
      y0[i] = y1[i] = a.y;
    } else {
      if (a.x < x0[r]) x0[r] = a.x;
      if (a.x > x1[r]) x1[r] = a.x;
      if (a.y < y0[r]) y0[r] = a.y;
      if (a.y > y1[r]) y1[r] = a.y;
    }
    if (a.sgroups?.length) {
      bracketed.add(r);
      notes[r] = 1;
    }
    // (in bond lengths, a name's letters and the room kept round them: lib/layout/names)
    if (a.el !== "C" && isName(a.el)) names[r] = Math.max(names[r], Math.max(-nameBox(a.el, true).x0, nameBox(a.el, false).x1) + 0.45);
  }
  let longestOfAll = 0;
  for (const b of bonds) {
    const r = root[b.a1];
    const len = Math.hypot(atoms[b.a1].x - atoms[b.a2].x, atoms[b.a1].y - atoms[b.a2].y);
    if (len > longest[r]) longest[r] = len;
    if (len > longestOfAll) longestOfAll = len;
    if (b.query || b.reactingCentre != null || b.stereoGroup) notes[r] = 1;
  }
  // (how far past its atoms each looks at others: a name's letters, then
  // others' H set beside their labels a bond out; a note, three bonds)
  const reach = new Float64Array(n);
  for (const r of roots) {
    const L = longest[r] || longestOfAll || 1;
    reach[r] = Math.max(names[r] ? (names[r] + 1) * L : 0, notes[r] ? 3 * L : 0);
  }
  // structures whose boxes meet, swept from the left, put together
  const group = new Int32Array(n);
  for (const r of roots) group[r] = r;
  const groupTop = (r: number): number => {
    let g = r;
    while (group[g] !== g) g = group[g];
    group[r] = g;
    return g;
  };
  const order = [...roots].sort((p, q) => x0[p] - reach[p] - (x0[q] - reach[q]));
  let open: number[] = [];
  for (const r of order) {
    const left = x0[r] - reach[r];
    open = open.filter((o) => x1[o] + reach[o] >= left);
    for (const o of open) {
      // (structures on different levels, shown at different magnifications, or set apart, are laid out apart, whatever they near: `apart`)
      if (!shownAlike(atoms[o], atoms[r]) || (levelAt && levelAt(o) !== levelAt(r))) continue;
      if (y0[o] - reach[o] <= y1[r] + reach[r] && y0[r] - reach[r] <= y1[o] + reach[o]) {
        const a = groupTop(o);
        const b = groupTop(r);
        if (a !== b) group[Math.max(a, b)] = Math.min(a, b);
      }
    }
    open.push(r);
  }
  // (those bracketed, wherever they stand - but at the magnification each is shown at)
  let first = -1;
  for (const r of bracketed) {
    if (first < 0) first = r;
    const a = groupTop(first);
    const b = groupTop(r);
    if (a !== b) group[Math.max(a, b)] = Math.min(a, b);
  }
  const parts: Part[] = [];
  const partOf = new Int32Array(n).fill(-1);
  const at = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const g = groupTop(root[i]);
    if (partOf[g] < 0) {
      partOf[g] = parts.length;
      parts.push({ atoms: [], bonds: [] });
    }
    at[i] = partOf[g];
    parts[at[i]].atoms.push(i);
  }
  for (let k = 0; k < bonds.length; k++) parts[at[bonds[k].a1]].bonds.push(k);
  return parts;
}
