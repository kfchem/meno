/**
 * Pages Meno draws, written as a PDF (docs/PRESENTING.md, *Slides as a
 * PDF*): each page given as the SVG Meno itself writes of it - a frame's
 * document (presenting/printPage `paperSvg`), the drawing in it as Export
 * draws it (lib/chem/layout2d `createSVG`) - and written with what the SVG
 * has: a line is a line, a letter a letter of its typeface, an image its
 * pixels. No other program, no print dialog, is between.
 *
 * It reads Meno's own SVG and nothing else: an element, an attribute or a
 * value it does not know is refused, never passed over, so that nothing on a
 * page is left out unsaid.
 */
import { DEFAULT_LABEL_FAMILY, isHeavy, labelFont, weightName, type Cut } from "../chem/labelFonts";
import { EMBED_FALLBACK_FAMILY } from "../chem/svgFonts";
import { fontInFile, type FontFile, type FontInFile, type Inked } from "./drawnFonts";
import { num, PdfWriter, ref, textString } from "./write";

/** An image as a PDF holds it: a JPEG as it is, or its pixels. */
export type PageImage =
  | { width: number; height: number; jpeg: Uint8Array; components: 1 | 3; profile?: Uint8Array }
  | { width: number; height: number; /** Red, green, blue and how solid, a byte each, from the top left. */ rgba: Uint8Array | Uint8ClampedArray };

/** What writing the pages needs of the window. */
export type PagesDeps = {
  /**
   * The file a typeface's letters are drawn from: its upright ones, or - asked for `as` bold, italic or both - its own of those.
   * Null where there is none to be had: a typeface is then set in Meno's own, and one with no bold or italic of its own in its
   * upright letters, thickened or leaned.
   */
  font: (family: string, as?: Cut) => Promise<FontFile | null>;
  /** The image an address in the SVG holds. */
  image: (href: string) => Promise<PageImage>;
  /** How the page draws upright letters that stand in for bold and italic ones: a line round them, in ems; how far they lean. */
  bold: number;
  slant: number;
};

type Paint = { fill: string | null; opacity: number; stroke: string | null; width: number; cap: number; join: number; miter: number };
type Matrix = readonly [number, number, number, number, number, number];
type TextMark = { is: "text"; family: string; size: number; bold: boolean; weight?: number; italic: boolean; paint: Paint; y: number; pieces: { x: number; text: string }[] };
/** One thing on a page, y down, in the units of the view it is in. */
type Mark =
  | { is: "path"; d: string; paint: Paint }
  | TextMark
  | { is: "image"; href: string; at: Matrix; opacity: number }
  | { is: "in"; at: Matrix }
  | { is: "out" };
export type ReadPage = { width: number; height: number; marks: Mark[] };

const fail = (why: string): never => {
  throw new Error(`the page's picture holds ${why}`);
};

const NAMED: Readonly<Record<string, string>> = { black: "#000000", white: "#ffffff" };

/** A colour as a PDF takes it: red, green and blue, from 0 to 1; null for none. */
function colour(css: string): string | null {
  if (css === "none") return null;
  const hex = NAMED[css] ?? css;
  if (/^#[0-9a-f]{3}$/i.test(hex)) return colour(`#${[...hex.slice(1)].map((c) => c + c).join("")}`);
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return fail(`a colour that is not known (${css})`);
  return [1, 3, 5].map((i) => num(parseInt(hex.slice(i, i + 2), 16) / 255)).join(" ");
}

const ENTITIES: Readonly<Record<string, string>> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const unescaped = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (all, e: string) => {
    if (e[0] === "#") return String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1)));
    return ENTITIES[e] ?? fail(`a character that is not known (${all})`);
  });

const PAINT = ["fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "stroke-miterlimit", "fill-opacity"];
/** Every element Meno's SVG is made of, and all each of them says. */
const KNOWN: Readonly<Record<string, readonly string[]>> = {
  svg: ["xmlns", "class", "x", "y", "width", "height", "viewBox", "preserveAspectRatio", "overflow", "fill"],
  path: ["d", ...PAINT],
  circle: ["cx", "cy", "r", ...PAINT],
  ellipse: ["cx", "cy", "rx", "ry", "transform", ...PAINT],
  line: ["x1", "y1", "x2", "y2", ...PAINT],
  rect: ["x", "y", "width", "height", "rx", ...PAINT],
  image: ["href", "x", "y", "width", "height", "preserveAspectRatio", "transform"],
  text: ["x", "y", "xml:space", "style", "font-family", "font-size", "font-style", "font-weight", "text-anchor", ...PAINT],
  tspan: ["x"],
};
/** The values of attributes that say how a thing is drawn, where Meno writes only these. */
const ONLY: Readonly<Record<string, readonly string[]>> = {
  "xml:space": ["preserve"],
  style: ["font-kerning:none"],
  "font-style": ["italic"],
  // (a weight between by its number: lib/chem/layout2d `fontWeight`)
  "font-weight": ["bold", "100", "200", "300", "400", "500", "600", "800", "900"],
  "text-anchor": ["start"],
  overflow: ["hidden", "visible"],
};
/** What a `font-weight` says of words: a weight between regular and bold by its number, and whether they are bold letters - thickened, where there is no face of their own. */
const weightRead = (said: string | undefined): { bold: boolean; weight?: number } =>
  said === undefined || said === "bold" ? { bold: said === "bold" } : { bold: isHeavy({ weight: Number(said) }), weight: Number(said) };
const CAPS = ["butt", "round", "square"];
const JOINS = ["miter", "round", "bevel"];

type Attributes = Record<string, string>;

const number = (a: Attributes, name: string, otherwise?: number): number => {
  const v = a[name] === undefined ? otherwise : Number(a[name]);
  return v !== undefined && Number.isFinite(v) && a[name] !== "" ? v : fail(`a ${name} that is no number (${a[name]})`);
};

function paintOf(a: Attributes): Paint {
  const cap = CAPS.indexOf(a["stroke-linecap"] ?? "butt");
  const join = JOINS.indexOf(a["stroke-linejoin"] ?? "miter");
  if (cap < 0 || join < 0) fail("a line's end or corner that is not known");
  return {
    fill: colour(a.fill ?? "none"),
    opacity: number(a, "fill-opacity", 1),
    stroke: colour(a.stroke ?? "none"),
    width: number(a, "stroke-width", 1),
    cap,
    join,
    miter: number(a, "stroke-miterlimit", 4),
  };
}

/** A path's `d` as a PDF writes it: M, L, C and Z, each with its places. */
function pathOf(d: string): string {
  const out: string[] = [];
  let left = d.trim();
  while (left) {
    const m = /^([MLCZ])\s*((?:[\s,]*[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)*)\s*/i.exec(left);
    if (!m || m[1] !== m[1].toUpperCase()) return fail(`a line that is not known (${left.slice(0, 20)})`);
    const at = (m[2].match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? []).map(Number);
    const each = { M: 2, L: 2, C: 6, Z: 0 }[m[1]]!;
    if (each ? !at.length || at.length % each !== 0 || (m[1] === "M" && at.length !== 2) : at.length) fail("a line whose places do not add up");
    if (!each) out.push("h");
    for (let i = 0; i < at.length; i += each) out.push(`${at.slice(i, i + each).map(num).join(" ")} ${m[1].toLowerCase()}`);
    left = left.slice(m[0].length);
  }
  return out.join("\n");
}

/** How far a quarter circle's control points stand from its ends, of its radius: the curve that touches the circle at the ends and the middle. */
const ROUND = (4 / 3) * (Math.SQRT2 - 1);

/** A box with round corners, `rx` by `ry` - a whole ellipse, where they are half its sides. */
function roundBox(x: number, y: number, w: number, h: number, rx: number, ry: number): string {
  const [a, b] = [rx * (1 - ROUND), ry * (1 - ROUND)];
  const [x1, y1] = [x + w, y + h];
  const p = (...at: number[]) => at.map(num).join(" ");
  return [
    `${p(x + rx, y)} m`,
    `${p(x1 - rx, y)} l`,
    `${p(x1 - a, y, x1, y + b, x1, y + ry)} c`,
    `${p(x1, y1 - ry)} l`,
    `${p(x1, y1 - b, x1 - a, y1, x1 - rx, y1)} c`,
    `${p(x + rx, y1)} l`,
    `${p(x + a, y1, x, y1 - b, x, y1 - ry)} c`,
    `${p(x, y + ry)} l`,
    `${p(x, y + b, x + a, y, x + rx, y)} c`,
    "h",
  ].join("\n");
}

const SAME: Matrix = [1, 0, 0, 1, 0, 0];

/** `rotate(a cx cy)`, a in degrees, clockwise as the page is seen (y down). */
function turned(transform: string | undefined): Matrix {
  if (transform === undefined) return SAME;
  const m = /^rotate\((\S+) (\S+) (\S+)\)$/.exec(transform);
  const [a, x, y] = m ? m.slice(1).map(Number) : [NaN, 0, 0];
  if (![a, x, y].every(Number.isFinite)) return fail(`a turn that is not known (${transform})`);
  const [c, s] = [Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180)];
  return [c, s, -s, c, x - c * x + s * y, y - s * x - c * y];
}

/** `b` first, then `a`. */
const after = (a: Matrix, b: Matrix): Matrix => [
  a[0] * b[0] + a[2] * b[1],
  a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3],
  a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4],
  a[1] * b[4] + a[3] * b[5] + a[5],
];

/** The view of an `<svg>` laid in its place, `w` by `h` at (x, y), whole and in its middle. */
function viewIn(a: Attributes, x: number, y: number, w: number, h: number): Matrix {
  const v = (a.viewBox ?? "").trim().split(/\s+/).map(Number);
  if (v.length !== 4 || !v.every(Number.isFinite) || !(v[2] > 0) || !(v[3] > 0)) return fail("a view that is not known");
  if (a.preserveAspectRatio !== undefined && a.preserveAspectRatio !== "xMidYMid meet") return fail("a view fitted in a way that is not known");
  const k = Math.min(w / v[2], h / v[3]);
  return [k, 0, 0, k, x + (w - k * v[2]) / 2 - k * v[0], y + (h - k * v[3]) / 2 - k * v[1]];
}

/** The first family of a `font-family`. */
function firstFamily(stack: string): string {
  const m = /^\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|([^,]+))/.exec(stack);
  return m ? (m[1] ?? m[2] ?? m[3]).replace(/\\(.)/g, "$1").trim() : DEFAULT_LABEL_FAMILY;
}

/** Meno's SVG of a page, read: its size in points, and what is on it, from the back. */
export function readPage(svg: string): ReadPage {
  const marks: Mark[] = [];
  const open: string[] = [];
  let page: ReadPage | null = null;
  let text: TextMark | null = null;
  let at = 0;
  const tag = /<(\/?)([\w:]+)((?:\s+[\w:-]+="[^"]*")*)\s*(\/?)>/y;
  while (at < svg.length) {
    if (svg[at] !== "<") {
      const end = svg.indexOf("<", at);
      const words = svg.slice(at, end < 0 ? svg.length : end);
      if (text) text.pieces[text.pieces.length - 1].text += unescaped(words);
      else if (words.trim()) fail("words where none belong");
      at += words.length;
      continue;
    }
    tag.lastIndex = at;
    const m = tag.exec(svg);
    if (!m) return fail(`something that is not known (${svg.slice(at, at + 20)})`);
    at = tag.lastIndex;
    const [, closing, name, said, alone] = m;
    if (closing) {
      if (open.pop() !== name) fail("an end that has no beginning");
      if (name === "text") text = null;
      if (name === "svg" && open.length) marks.push({ is: "out" });
      continue;
    }
    const known = KNOWN[name] ?? fail(`something that is not known (${name})`);
    const a: Attributes = {};
    for (const [, k, v] of said.matchAll(/([\w:-]+)="([^"]*)"/g)) {
      if (!known.includes(k)) fail(`a ${name}'s ${k}, which is not known`);
      a[k] = unescaped(v);
      if (ONLY[k] && !ONLY[k].includes(a[k])) fail(`a ${name}'s ${k} that is not known (${a[k]})`);
    }
    if (!alone) open.push(name);
    if (!page && name !== "svg") return fail("no page");
    if (text && name !== "tspan") fail("a thing among words");
    if (name === "svg") {
      if (!page) {
        const [w, h] = [a.width, a.height].map((s) => Number(/^([\d.]+)(?:pt)?$/.exec(s ?? "")?.[1]));
        if (!(w > 0) || !(h > 0)) return fail("no size of its own");
        page = { width: w, height: h, marks };
        marks.push({ is: "in", at: viewIn(a, 0, 0, w, h) });
        continue;
      }
      marks.push({ is: "in", at: viewIn(a, number(a, "x", 0), number(a, "y", 0), number(a, "width"), number(a, "height")) });
      if (alone) marks.push({ is: "out" });
    } else if (name === "path") marks.push({ is: "path", d: pathOf(a.d ?? ""), paint: paintOf(a) });
    else if (name === "line") marks.push({ is: "path", d: `${num(number(a, "x1"))} ${num(number(a, "y1"))} m\n${num(number(a, "x2"))} ${num(number(a, "y2"))} l`, paint: paintOf(a) });
    else if (name === "circle" || name === "ellipse") {
      const [cx, cy] = [number(a, "cx"), number(a, "cy")];
      const [rx, ry] = name === "circle" ? [number(a, "r"), number(a, "r")] : [number(a, "rx"), number(a, "ry")];
      const turn = turned(a.transform);
      if (turn !== SAME) marks.push({ is: "in", at: turn });
      marks.push({ is: "path", d: roundBox(cx - rx, cy - ry, 2 * rx, 2 * ry, rx, ry), paint: paintOf(a) });
      if (turn !== SAME) marks.push({ is: "out" });
    } else if (name === "rect") {
      const [w, h] = [number(a, "width"), number(a, "height")];
      const r = Math.min(number(a, "rx", 0), w / 2);
      marks.push({ is: "path", d: roundBox(number(a, "x"), number(a, "y"), w, h, r, Math.min(number(a, "rx", 0), h / 2)), paint: paintOf(a) });
    } else if (name === "image") {
      if (a.preserveAspectRatio !== "none") fail("an image fitted in a way that is not known");
      const [x, y, w, h] = [number(a, "x"), number(a, "y"), number(a, "width"), number(a, "height")];
      // (a PDF's image is one unit across and up, from its lower left corner)
      marks.push({ is: "image", href: a.href ?? "", at: after(turned(a.transform), [w, 0, 0, -h, x, y + h]), opacity: 1 });
    } else if (name === "text") {
      text = { is: "text", family: firstFamily(a["font-family"] ?? ""), size: number(a, "font-size"), ...weightRead(a["font-weight"]), italic: a["font-style"] === "italic", paint: paintOf(a), y: number(a, "y"), pieces: [{ x: number(a, "x"), text: "" }] };
      marks.push(text);
    } else if (name === "tspan") {
      if (!text) return fail("a part of words outside them");
      text.pieces.push({ x: number(a, "x"), text: "" });
    }
  }
  if (!page || open.length) return fail("no end");
  marks.push({ is: "out" });
  return page;
}

/** The pages written, and the typefaces their words are not set in, as those may not be put in a document. */
export type WrittenPages = { bytes: Uint8Array; notCarried: string[] };

/** `pages`, each Meno's own SVG of it, as one PDF, in their order, each page its own size; `title` the document's. */
export async function pdfOfPages(pages: readonly string[], deps: PagesDeps, title?: string): Promise<WrittenPages> {
  const read = pages.map(readPage);
  if (!read.length) throw new Error("there are no pages");
  const w = new PdfWriter();

  // ---- the typefaces: each family's own, its own bold and italic, the one that stands in for it, and the one a letter it lacks comes from ----
  const fonts = new Map<string, FontInFile | "none" | "kept">();
  const notCarried: string[] = [];
  let n = 0;
  /** A family's letters, upright or `as` asked for, in the file: "none" where there are none to be had, "kept" where they may not be put in a document. */
  const fontFor = async (family: string, as: Cut = {}): Promise<FontInFile | "none" | "kept"> => {
    const name = faceName(family, as);
    let font = fonts.get(name);
    if (!font) {
      const file = await deps.font(family, as);
      font = file ? ((await fontInFile(name, file, ++n)) ?? "kept") : "none";
      if (font === "kept") notCarried.push(name);
      fonts.set(name, font);
    }
    return font;
  };
  const carried = (font: FontInFile | "none" | "kept") => (typeof font === "string" ? null : font);
  const faces = new Map<TextMark, Faces>();
  for (const p of read)
    for (const m of p.marks) {
      if (m.is !== "text") continue;
      const own = await fontFor(m.family);
      const upright = carried(own) ?? carried(await fontFor(DEFAULT_LABEL_FAMILY));
      if (!m.bold && !m.italic && !m.weight) {
        faces.set(m, { upright, cut: null });
        continue;
      }
      const cut = own === "none" ? own : await fontFor(m.family, m);
      // (Meno's own bold and italic, as its upright letters, for a typeface set in Meno's own; none, where the page itself thickens or leans)
      const standsIn = cut === "kept" || (cut === "none" && upright !== own);
      faces.set(m, { upright, cut: carried(standsIn ? await fontFor(DEFAULT_LABEL_FAMILY, m) : cut) });
    }
  const lacks = (m: TextMark) => {
    const { upright, cut } = faces.get(m)!;
    const set = labelFont(m.family).cut(m);
    return m.pieces.some((x) => [...set.shown(x.text)].some((ch) => !cut?.has(ch.codePointAt(0)!) && !upright?.has(ch.codePointAt(0)!)));
  };
  const lacking = [...faces.keys()].some(lacks) ? carried(await fontFor(EMBED_FALLBACK_FAMILY)) : null;

  // ---- the images, each once ----
  const images = new Map<string, number>();
  const imageOf = async (href: string): Promise<number> => {
    const had = images.get(href);
    if (had) return had;
    const id = await written(w, await deps.image(href));
    images.set(href, id);
    return id;
  };

  // ---- the pages ----
  const tree = w.reserve();
  const kids: number[] = [];
  const contents: { stream: number; fonts: Set<string>; images: Set<number>; solid: Set<number>; width: number; height: number }[] = [];
  for (const p of read) {
    const used = { fonts: new Set<string>(), images: new Set<number>(), solid: new Set<number>() };
    // (a PDF's page has its corner at the lower left: y down from here on)
    const ops: string[] = [`1 0 0 -1 0 ${num(p.height)} cm`];
    for (const m of p.marks) {
      if (m.is === "in") ops.push("q", `${m.at.map(num6).join(" ")} cm`);
      else if (m.is === "out") ops.push("Q");
      else if (m.is === "image") {
        const id = await imageOf(m.href);
        used.images.add(id);
        ops.push("q", `${m.at.map(num6).join(" ")} cm`, `/I${id} Do`, "Q");
      } else if (m.is === "path") {
        if (m.paint.opacity !== 1) used.solid.add(m.paint.opacity);
        ops.push(...painted(m.d, m.paint));
      } else ops.push(...lettered(m, faces.get(m)!, lacking, deps, used.fonts));
    }
    contents.push({ stream: await w.stream("", new TextEncoder().encode(ops.join("\n"))), ...used, width: p.width, height: p.height });
  }
  const named = new Map<string, number>();
  for (const f of fonts.values()) if (typeof f !== "string") for (const [name, id] of await f.write(w)) named.set(name, id);
  for (const c of contents) {
    const part = (name: string, entries: string[]) => (entries.length ? ` /${name} << ${entries.join(" ")} >>` : "");
    kids.push(
      w.add(
        `<< /Type /Page /Parent ${ref(tree)} /MediaBox [0 0 ${num(c.width)} ${num(c.height)}] /Contents ${ref(c.stream)} /Resources <<` +
          part("Font", [...c.fonts].map((f) => `/${f} ${ref(named.get(f)!)}`)) +
          part("XObject", [...c.images].map((i) => `/I${i} ${ref(i)}`)) +
          part("ExtGState", [...c.solid].map((o) => `/${solidName(o)} << /ca ${num(o)} >>`)) +
          ` >> >>`,
      ),
    );
  }
  w.put(tree, `<< /Type /Pages /Count ${kids.length} /Kids [${kids.map(ref).join(" ")}] >>`);
  const root = w.add(`<< /Type /Catalog /Pages ${ref(tree)}${title ? " /ViewerPreferences << /DisplayDocTitle true >>" : ""} >>`);
  const info = title ? w.add(`<< /Title ${textString(title)} >>`) : undefined;
  return { bytes: w.file(root, info), notCarried };
}

/** A matrix's figures: finer than a place's, as they are multiplied by one. */
const num6 = (v: number) => {
  const r = Math.round(v * 1e8) / 1e8;
  return r === 0 ? "0" : r.toFixed(8).replace(/\.?0+$/, "");
};

const solidName = (opacity: number) => `S${Math.round(opacity * 1000)}`;

/** A path filled, then its line drawn over it. */
function painted(d: string, p: Paint): string[] {
  const out: string[] = [];
  if (!d) return out;
  if (p.fill) out.push(...(p.opacity !== 1 ? ["q", `/${solidName(p.opacity)} gs`] : []), `${p.fill} rg`, d, "f", ...(p.opacity !== 1 ? ["Q"] : []));
  if (p.stroke && p.width > 0) out.push(`${p.stroke} RG ${num(p.width)} w ${p.cap} J ${p.join} j ${num(p.miter)} M`, d, "S");
  return out;
}

/** What a typeface's letters set `as` asked for are called: "Arial", "Arial Bold Italic". */
const faceName = (family: string, as: Cut) => `${family}${as.weight ? ` ${weightName(as.weight)}` : as.bold ? " Bold" : ""}${as.italic ? " Italic" : ""}`;

/** What some words are set in: the upright letters of their typeface, and - of words set bold or italic - its own of those, where it has them. */
type Faces = { upright: FontInFile | null; cut: FontInFile | null };

/**
 * Words, letter by letter where the page has them, in the font of the file
 * that has each: bold and italic ones in the typeface's own bold and italic.
 * Where it has none of its own, or not that letter, the upright one is
 * thickened or leaned, as on the page (components/letterCuts).
 */
function lettered(m: TextMark, { upright, cut }: Faces, lacking: FontInFile | null, deps: PagesDeps, used: Set<string>): string[] {
  const set = labelFont(m.family).cut(m);
  const halo = !m.paint.fill && !!m.paint.stroke;
  if (!(m.paint.fill || halo) || !(m.size > 0)) return [];
  const line = halo ? m.paint.width / m.size : 2 * deps.bold;
  const mode = { fill: 0, both: 2, line: 1 };
  const words: string[] = [];
  let now = "";
  let thickens = false;
  for (const piece of m.pieces) {
    // (where the page has the next letter, and where the file's pen stands, in ems; and how far the letters lean there)
    let [at, pen] = [0, 0];
    let leaning: number | null = null;
    let shown = "";
    const flush = () => {
      if (shown) words.push(`[${shown}] TJ`);
      shown = "";
    };
    for (const ch of piece.text) {
      const drawn = set.shown(ch).codePointAt(0);
      if (drawn === undefined) continue;
      const own = !!cut?.has(drawn);
      const from = own ? cut : upright?.has(drawn) ? upright : lacking?.has(drawn) ? lacking : null;
      if (from) {
        const ink: Inked = halo ? { how: "line", line } : m.bold && !own ? { how: "both", line } : { how: "fill", line: 0 };
        thickens ||= ink.how === "both";
        const lean = m.italic && !own ? deps.slant : 0;
        if (lean !== leaning) {
          flush();
          words.push(`1 0 ${num6(lean)} -1 ${num(piece.x + at * m.size)} ${num(m.y)} Tm`);
          leaning = lean;
          pen = at;
        }
        const c = from.code(drawn, ch.codePointAt(0)!, ink);
        used.add(c.font);
        const wanted = `/${c.font} ${num(m.size)} Tf ${from.lined ? 0 : mode[ink.how]} Tr`;
        if (wanted !== now) {
          flush();
          words.push(wanted);
          now = wanted;
        }
        if (Math.abs(at - pen) > 5e-5) {
          shown += `${num((pen - at) * 1000)} `;
          pen = at;
        }
        shown += `<${c.hex}>`;
        pen += c.width;
      }
      at += set.advance(ch);
    }
    flush();
  }
  const colours = halo ? [`${m.paint.stroke} RG`] : [`${m.paint.fill} rg`, ...(thickens ? [`${m.paint.fill} RG`] : [])];
  // (a line round letters is no words of its own: a reader finds, and copies, the letters over it alone - 14.9.4)
  return ["q", ...(halo ? ["/Span << /ActualText <FEFF> >> BDC"] : []), ...colours, `1 j ${num(halo || thickens ? line * m.size : 0)} w`, "BT", ...words, "ET", ...(halo ? ["EMC"] : []), "Q"];
}

/** An image written: a JPEG's own bytes, or its pixels, with how solid each is where any is seen through. */
async function written(w: PdfWriter, image: PageImage): Promise<number> {
  const head = `/Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} /BitsPerComponent 8 /Interpolate true`;
  if ("jpeg" in image) {
    const plain = image.components === 1 ? "/DeviceGray" : "/DeviceRGB";
    const space = image.profile ? `[/ICCBased ${ref(await w.stream(`/N ${image.components} /Alternate ${plain}`, image.profile))}]` : plain;
    return w.stream(`${head} /ColorSpace ${space} /Filter /DCTDecode`, image.jpeg);
  }
  const { width, height, rgba } = image;
  const pixels = width * height;
  if (rgba.length !== 4 * pixels) throw new Error("an image whose pixels do not add up");
  const rgb = new Uint8Array(3 * pixels);
  const solid = new Uint8Array(pixels);
  let whole = true;
  for (let i = 0; i < pixels; i++) {
    rgb[3 * i] = rgba[4 * i];
    rgb[3 * i + 1] = rgba[4 * i + 1];
    rgb[3 * i + 2] = rgba[4 * i + 2];
    solid[i] = rgba[4 * i + 3];
    if (solid[i] !== 255) whole = false;
  }
  const mask = whole ? "" : ` /SMask ${ref(await w.stream(`${head} /ColorSpace /DeviceGray`, solid))}`;
  return w.stream(`${head} /ColorSpace /DeviceRGB${mask}`, rgb);
}
