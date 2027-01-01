import { parse } from "opentype.js/dist/opentype.mjs";
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { COLORS } from "../../../theme/colors";
import { DURATION } from "../../../theme/motion";
import { checkName, exitChip, exitNames, exitWords, gapPast, markTop, nameBacks, nameLines, EXIT_CHIP_OUT, EXIT_NAME_LINE, EXIT_NAME_OUT, EXIT_NAME_PX, EXIT_NAME_RISE, EXIT_NAME_ROOM, NAME_CLEAR } from "./exitNames";
import { exitsOf, KINDS, type StepKind } from "./kinds";
import { cardFrameOf, placeFor } from "./place";
import type { WorkspaceDocument } from "../document";
import { pagePx } from "../pageGl/units";
import { textWidth } from "../pageGl/texts";
import { NOTES_MARK_PX } from "../utils/molecule3d";
import { CARD_W, GAP, PORT_STEP, portDown, PX, lineCrosses, setTakes, wirePath, wireRoute } from "./look";

describe("an exit's name beside its port (docs/WORKFLOWS.md, *Exit names*)", () => {
  // (an Atom map - three exits - and an Optimise - two - and a Number - one)
  const steps = [
    { id: 1, x: 0, y: 0, kind: "atom-map" as const },
    { id: 2, x: 20, y: -10, kind: "optimise" as const },
    { id: 3, x: 40, y: 0, kind: "number" as const },
  ];

  it("names each exit whose set is on no page beside it, where its step has more than one - one on the page is named by its frame", () => {
    // (each by the name its frame would have: here its step and exit, said)
    const named = exitNames(steps, (step, exit) => (step === 1 && exit === "rest" ? null : `${exit} of ${step}`));
    expect(named.map((t) => t.key)).toEqual(["exit:1:out", "exit:1:changes", "exit:2:out", "exit:2:failed"]);
    expect(named.map((t) => t.text)).toEqual(["out of 1", "changes of 1", "out of 2", "failed of 2"]);
    // (a step of one exit names none, whatever its set)
    expect(exitNames([steps[2]], () => "x")).toEqual([]);
  });

  it("stands outside the card's right side, just above its own port - nearer it than the port above - in the quiet words an input's name is in", () => {
    const [first, second] = exitNames([steps[1]], () => "x");
    expect([first.x, first.y, second.y]).toEqual([20 + CARD_W + EXIT_NAME_OUT * PX, -10 - portDown(0) + EXIT_NAME_RISE * PX, -10 - portDown(1) + EXIT_NAME_RISE * PX]);
    // (nearer its own port's wire than the port above's)
    expect(EXIT_NAME_RISE * PX).toBeLessThan(PORT_STEP / 2);
    expect([first.anchor, first.baseline, first.sizePx, first.color, EXIT_NAME_PX]).toEqual(["start", "middle", 10, COLORS.quiet, 10]);
  });

  it("stands on no wire: the foot of its p's and g's is clear of its own port's, of one line or two", () => {
    const font = parse(new Uint8Array(readFileSync(join(__dirname, "../../../../assets/fonts/IBMPlexSans-Regular.ttf"))).buffer);
    /** How far the letters of a name reach under its middle, in page px. */
    const foot = (text: string) => ((698 / 2 + Math.max(0, ...[...text].flatMap((c) => font.charToGlyph(c).getPath(0, 0, 1000).commands.flatMap((k) => ("y" in k ? [k.y] : []))))) / 1000) * EXIT_NAME_PX;
    const s = { id: 2, x: 20, y: -10, kind: "conformers" as const };
    for (const [name, lines] of [["With descriptors", 2], ["Frequencies", 1], ["Stereo-aligning", 2]] as const) {
      const names = exitNames([s], (_, exit) => (exit === "out" ? name : null));
      expect(names).toHaveLength(lines);
      const last = names[names.length - 1];
      // (a wire a page pixel and a quarter wide, and as much of the page between)
      expect((last.y - (s.y - portDown(0))) / PX - foot(last.text), name).toBeGreaterThanOrEqual(1.25 / 2 + 1);
      expect(NAME_CLEAR.under).toBeGreaterThanOrEqual(foot(last.text));
    }
  });

  it("is under the mark beside the card's top right corner, on one line or two: the mark over it where it reaches the corner, else level with the card's top", () => {
    const s = { id: 2, x: 20, y: -10, kind: "optimise" as const };
    for (const [name, lines] of [["Kept", 1], ["Within the window", 2]] as const) {
      const named = (_: number, exit: string) => (exit === exitsOf("optimise")[0].id ? name : null);
      const names = exitNames([s], named);
      expect(names).toHaveLength(lines);
      const top = markTop(s, named);
      const foot = top - NOTES_MARK_PX * PX;
      expect(foot, name).toBeGreaterThanOrEqual(Math.max(...names.map((t) => t.y)) + (EXIT_NAME_PX / 2) * PX);
      if (lines === 1) expect(top).toBe(s.y);
      else expect((top - s.y) / PX).toBeLessThan(NOTES_MARK_PX);
    }
  });

  it("is never cut: the first on the lines it needs, over its port and short of where its frame would stand; those under it on one", () => {
    const s = { id: 2, x: 20, y: -10, kind: "stereoisomers" as const };
    const at = (name: string) => exitNames([s], (_, exit) => (exit === "out" ? name : null));
    expect(at("Stereoisomers").map((t) => t.text)).toEqual(["Stereo-", "isomers"]);
    expect(at("Within 3 kcal/mol").map((t) => t.text)).toEqual(["Within 3", "kcal/mol"]);
    expect(at("Non-covalent interactions").map((t) => t.text)).toEqual(["Non-", "covalent", "interactions"]);
    expect(at("Frequencies").map((t) => t.text)).toEqual(["Frequencies"]);
    // (its last line where a name of one line stands, the others over it, each with a key of its own)
    const [over, last] = at("Stereoisomers");
    expect(last.y).toBeCloseTo(s.y - portDown(0) + EXIT_NAME_RISE * PX);
    expect((over.y - last.y) / PX).toBeCloseTo(EXIT_NAME_LINE);
    expect(EXIT_NAME_LINE).toBeGreaterThanOrEqual(EXIT_NAME_PX);
    expect(over.key).not.toBe(last.key);
    // (a name the chemist gave, a word wider than a line: every letter of it there)
    const own = at("Electronicenergydifference of both").map((t) => t.text);
    expect(own.join("").replace(/ /g, "")).toBe("Electronicenergydifferenceofboth");
    for (const l of own) expect(textWidth(l, EXIT_NAME_PX)).toBeLessThanOrEqual(EXIT_NAME_ROOM);
    // (what each kind calls its first exit: whole words, or a word broken after a hyphen)
    for (const k of KINDS.filter((x) => exitsOf(x.kind).length > 1)) {
      const lines = nameLines(k.made);
      for (const l of lines) expect(textWidth(l, EXIT_NAME_PX), `${k.made}: ${l}`).toBeLessThanOrEqual(EXIT_NAME_ROOM);
      const read = lines.reduce((all, l) => (all.endsWith("-") ? all + l : `${all} ${l}`));
      expect([k.made, k.made.replace("Stereoisomers", "Stereo-isomers")]).toContain(read);
    }
    expect(EXIT_NAME_OUT + EXIT_NAME_ROOM).toBe(GAP / PX);
    // (one under it: beside its own port alone, so on one line, however long)
    const [under] = exitNames([s], (_, exit) => (exit === "out" ? null : "Failed and set aside"));
    expect([under.text, under.maxWidthPx]).toEqual(["Failed and set aside", undefined]);
  });

  it("is read where a wire that cannot go past it runs through it: a piece of the page under its letters, over the wires - and clear of its own port's wire", () => {
    const s = { id: 2, x: 0, y: 0, kind: "stereoisomers" as const };
    const names = exitNames([s], (_, exit) => (exit === "out" ? null : "Set aside"));
    expect(names).toHaveLength(1);
    const [back] = nameBacks(names);
    // (as long as its letters, and as high)
    expect(back.x0).toBeLessThan(names[0].x);
    expect((back.x1 - names[0].x) / PX).toBeGreaterThanOrEqual(textWidth("Set aside", EXIT_NAME_PX));
    // (a room alone, with nothing to paint: a drawing's bonds under it are seen whole)
    expect(Object.keys(back).sort()).toEqual(["x0", "x1", "y0", "y1"]);
    // (its own wire, level with its port, and the one level above: neither touched, a wire a page pixel and a half wide)
    const own = s.y - portDown(1);
    expect((back.y0 - own) / PX).toBeGreaterThan(0.75);
    expect((s.y - portDown(0) - back.y1) / PX).toBeGreaterThan(0.75);
    // (the wire to a set below, and to one beside it that stands lower: each runs through the name, and what of it does is under the back)
    const card = { x0: 0, x1: CARD_W, y0: -76 * PX, y1: 0 };
    const p = { x: CARD_W, y: s.y - portDown(0) };
    for (const to of [
      { x0: 0, x1: 300 * PX, y0: -400 * PX, y1: -140 * PX },
      { x0: CARD_W + GAP, x1: CARD_W + GAP + 200 * PX, y0: -260 * PX, y1: 0 },
    ]) {
      const wire = wirePath(p, { x: to.x0, y: (to.y0 + to.y1) / 2 }, { from: card, to }, []);
      const letters = { x0: names[0].x, x1: names[0].x + textWidth("Set aside", EXIT_NAME_PX) * PX, y0: names[0].y - 4 * PX, y1: names[0].y + 4 * PX };
      const inside = (f: typeof letters) => wire.filter((q) => q.x > f.x0 && q.x < f.x1 && q.y > f.y0 && q.y < f.y1);
      expect(inside(letters).length).toBeGreaterThan(0);
      expect(inside(letters).every((q) => inside(back).includes(q))).toBe(true);
    }
    const layer = readFileSync(join(__dirname, "..", "components", "Workflow2D.tsx"), "utf8");
    expect(layer).not.toMatch(/shapes: \[\.\.\.nameBacks/);
    expect(layer).toMatch(/const behind = \[\.\.\.inputBacks\(steps, wiresAt\), \.\.\.\(talking \? \[\] : nameBacks\(names\)\)\];/);
  });

  it("is drawn by WebGL, as the page's words are, from the sets on the page (Workflow2D)", () => {
    const layer = readFileSync(join(__dirname, "../components/Workflow2D.tsx"), "utf8");
    expect(layer).toMatch(/exitNames\([\s\S]*?\(step, exit\) => \{\s*const b = exitSets\.get\(`\$\{step\}:\$\{exit\}`\);\s*return b && !shown\.has\(b\.id\) \? setName\(b, steps\) : null;/);
    expect(layer).toMatch(/<PagePlaced>\s*<ExitNames items=\{names\} chip=\{chip\} \/>\s*<\/PagePlaced>/);
    expect(layer).toMatch(/usePlaced\(\s*anchor\s*\? \{\s*key: "exit-names",\s*anchor,\s*control: true,/);
  });
});

describe("the wires of a card past the names beside its ports (docs/WORKFLOWS.md, *Exit names*)", () => {
  type F = { x0: number; x1: number; y0: number; y1: number };
  const card = (kind: StepKind) => cardFrameOf({ x: 0, y: 0, kind });
  /** The wire out of exit `k` of a card at the page's middle, its other exits' names beside it, to a set `to`; and the rooms those names take. */
  const wire = (kind: StepKind, k: number, to: F, around: F[] = []) => {
    const exits = exitsOf(kind);
    const names = exitNames([{ id: 1, x: 0, y: 0, kind }], (_, exit) => (exit === exits[k].id ? null : exits.find((x) => x.id === exit)!.name));
    const words = exitWords(names).get(1) ?? [];
    const route = wireRoute({ x: CARD_W, y: -portDown(k) }, setTakes(to), { from: card(kind), to, words }, around);
    return { words, route, clear: words.every((w) => !lineCrosses(route.pts, w)) };
  };
  const at = (x: number, y: number, w = 200, h = 220): F => ({ x0: x, x1: x + w * PX, y0: y - h * PX, y1: y });
  const several = KINDS.filter((k) => exitsOf(k.kind).length > 1).map((k) => k.kind);
  /** Where what the first exit gives may lie: right of the card, where it is put; lower and higher there; straight below and above; to the left; and far off each way. */
  const places = (kind: StepKind): Record<string, F> => {
    const beside = CARD_W + gapPast(kind);
    return {
      right: at(beside, 0),
      "right, lower": at(beside, -200 * PX),
      "right, much lower": at(beside, -900 * PX),
      below: at(0, -200 * PX),
      left: at(-600 * PX, -300 * PX),
      far: at(CARD_W + 900 * PX, -700 * PX),
      "far, higher": at(CARD_W + 900 * PX, 700 * PX),
      above: at(0, 400 * PX),
    };
  };

  it("runs through none of them, wherever what the first exit gives lies - of every kind of step with more than one", () => {
    for (const kind of several)
      for (const [where, to] of Object.entries(places(kind))) expect(wire(kind, 0, to).clear, `${kind}: ${where}`).toBe(true);
  });

  it("goes as it would without them where it meets none: level, or up", () => {
    for (const where of ["above", "far, higher"]) {
      const { route } = wire("conformers", 0, places("conformers")[where]);
      expect(route.pts).toEqual(wirePath({ x: CARD_W, y: -portDown(0) }, setTakes(places("conformers")[where]), { from: card("conformers"), to: places("conformers")[where] }));
    }
    // (a wire out of the lower exit, up past the name of the upper one)
    const { words, clear } = wire("conformers", 1, places("conformers").above);
    expect([words.length, clear]).toEqual([1, true]);
  });

  it("runs level to the end of the name, and turns down after it; close beside it, in the room there is", () => {
    const { route, words } = wire("as-conformers", 0, places("as-conformers").right);
    const end = Math.max(...words.map((w) => w.x1));
    for (const pt of route.pts) if (pt.x < end) expect(pt.y).toBeCloseTo(-portDown(0));
    // (short of the set it goes into)
    expect(Math.max(...route.pts.map((pt) => pt.x))).toBeCloseTo(places("as-conformers").right.x0);
    // (and past another set that stands in the way, not over it)
    const other = at(CARD_W + GAP, 0, 200, 150);
    const to = at(CARD_W + 700 * PX, -400 * PX);
    const past = wire("conformers", 0, to, [other]);
    expect([past.clear, lineCrosses(past.route.pts, other)]).toEqual([true, false]);
    // (and clear of a set beside the card, on its way to one below)
    for (const beside of [other, at(CARD_W + GAP, -60 * PX, 200, 150)]) {
      const under = wire("conformers", 0, at(0, -300 * PX), [beside]);
      expect([under.clear, lineCrosses(under.route.pts, beside)]).toEqual([true, false]);
    }
  });

  it("is so on the page: each wire out of a step's exit, and each line to its result set, given the names beside that card (Workflow2D)", () => {
    const layer = readFileSync(join(__dirname, "../components/Workflow2D.tsx"), "utf8");
    expect(layer).toMatch(/by \? \{ from: cardFrame\(by\), \.\.\.beside\(by, exitPlace\(by\.kind, from!\.made!\.exit\)\) \}/);
    expect(layer).toMatch(/const beside = [^\n]* besideCard\(s, row, around, words\.get\(s\.id\), /);
    expect(layer).toMatch(/\{ from: cardFrame\(s\), to: shownOf\(b\), \.\.\.exitLane\(gaveBeside\.get\(s\.id\) \?\? \[\], s, b, around\), \.\.\.beside\(s, exitPlace\(s\.kind, b\.made!\.exit\)\) \}/);
    expect(layer).toMatch(/wireRoute\(it\.p, it\.q, it\.ends && \{[^}]*words: it\.ends\.words \}/);
  });

  it("is let go behind the name where what it goes into stands too close to turn past it", () => {
    const to = at(CARD_W + 40 * PX, -100 * PX);
    const { route, clear } = wire("conformers", 0, to);
    expect(clear).toBe(false);
    expect(route.pts).toEqual(wirePath({ x: CARD_W, y: -portDown(0) }, setTakes(to), { from: card("conformers"), to }));
  });

  it("has room for it where a step puts its result: further out only where a name is longer than the usual gap leaves", () => {
    expect([gapPast("conformers"), gapPast("check-structures"), gapPast("number")]).toEqual([GAP, GAP, GAP]);
    expect(gapPast("rebond")).toBeGreaterThan(GAP);
    // (the last exit has no name under it)
    expect(gapPast("rebond", exitsOf("rebond")[1].id)).toBe(GAP);
    const steps = [{ id: 1, x: 0, y: 0, kind: "rebond" as const }];
    const doc = { model: { atoms: [], bonds: [] }, steps } as unknown as WorkspaceDocument;
    expect(placeFor(doc, steps[0], exitsOf("rebond")[0].id, 4, 4).x0).toBeCloseTo(CARD_W + gapPast("rebond"));
  });
});

describe("a step's result set folding into its exit's port, and out of it (docs/WORKFLOWS.md, *Held results*)", () => {
  const layer = readFileSync(join(__dirname, "../components/Workflow2D.tsx"), "utf8");
  const css = readFileSync(join(__dirname, "../../../../App.css"), "utf8");

  it("folds into the port as it is held - about the port, where it stands on the layer - and grows out of it as it is shown", () => {
    expect(layer).toMatch(/const p = exitGives\(b\);[\s\S]*?transformOrigin: `\$\{at\.left\}px \$\{at\.top\}px`/);
    expect(layer).toMatch(/const fold = set\?\.made && unseen\.has\(set\.id\) \? foldAbout\(set\) : undefined;/);
    expect(layer).toMatch(/className=\{!leaving \? undefined : fold \? "meno-fold-out" : "meno-fade-out"\} style=\{fold\}/);
    expect(layer).toMatch(/className=\{b\.made && growing\(b\.id\) \? "meno-fold-in" : undefined\} style=\{b\.made \? foldAbout\(b\) : undefined\}/);
  });

  it("takes Meno's base time with its ease, and is kept on the page as long", () => {
    const ms = DURATION.base * 1000;
    expect(css).toMatch(new RegExp(`\\.meno-fold-out \\{\\s*animation: meno-fold-out ${ms}ms var\\(--ease-meno\\) both;`));
    expect(css).toMatch(new RegExp(`\\.meno-fold-in \\{\\s*animation: meno-fold-in ${ms}ms var\\(--ease-meno\\) both;`));
    expect(layer).toMatch(/usePresence\(parts, \(el\) => String\(el\.key\), DURATION\.base \* 1000\)/);
    expect(layer).toMatch(/now - \(cameAt\.current\.get\(id\) \?\? -Infinity\) < DURATION\.base \* 1000/);
  });
});

describe("what a held exit's set holds, said beside its port as the pointer is on it (docs/WORKFLOWS.md, *Held results*)", () => {
  it("is its name and its count in a large set's words, in a chip out to the right of the port, level with it, taking no pointer", () => {
    const port = { x: 10, y: -2 };
    const chip = exitChip("exit-chip:7", "Failed", "3 molecules", port);
    expect(chip.texts.map((t) => t.text).join("")).toBe("Failed · 3 molecules");
    const box = chip.shapes[0] as { x0: number; x1: number; y0: number; y1: number };
    expect(box.x0).toBeCloseTo(port.x + pagePx(EXIT_CHIP_OUT));
    expect((box.y0 + box.y1) / 2).toBeCloseTo(port.y);
    expect(chip.regions).toEqual([]);
    // (whole, not let through: its port's wire runs under it)
    expect([(chip.shapes[0] as { opacity?: number }).opacity, (chip.shapes[0] as { fillAlpha?: number }).fillAlpha, ...chip.texts.map((t) => t.opacity)]).toEqual([1, 1, 1, 1]);
  });

  it("is told by the port, whatever draws it (store `exitPortHovered`), and said only for a held set that holds anything - its step's names gone meanwhile", () => {
    const layer = readFileSync(join(__dirname, "../components/Workflow2D.tsx"), "utf8");
    expect(layer).toMatch(/onHover=\{\(on\) => store\.getState\(\)\.exitPortHovered\(b\.id, on\)\}/);
    // (and gone as its menu opens over it)
    expect(layer).toMatch(/onContextMenu=\{\(e\) => \{[\s\S]*?store\.getState\(\)\.exitPortHovered\(b\.id, false\);\s*menuOf\("set", b\.id\)\(e\);/);
    expect(layer).toMatch(/b\?\.made && \(b\.collection\?\.length \|\| b\.drawnCollection\?\.length\) && !onPage\.some\(\(x\) => x\.id === b\.id\) \? b : undefined/);
    expect(layer).toMatch(/namesAll\.filter\(\(t\) => !t\.key\.startsWith\(`exit:\$\{saidOf\}:`\)\)/);
    expect(layer).toMatch(/exitChip\(`exit-chip:\$\{saying\.id\}`, info\.name, `\$\{info\.summary\.count\} \$\{info\.summary\.nouns\}`, p\)/);
  });
});

describe("the name of a PDF's compounds' set's To check port", () => {
  it("stands as an exit's name does: out from the set's right side, just above its port - nearer it than its own port above - in the same quiet words", () => {
    const port = { x: 100, y: -150 - PORT_STEP };
    expect(checkName(4, port, "To check")).toEqual({ key: "check:4", x: 100 + EXIT_NAME_OUT * PX, y: port.y + EXIT_NAME_RISE * PX, anchor: "start", baseline: "middle", text: "To check", sizePx: EXIT_NAME_PX, color: COLORS.quiet });
    expect(EXIT_NAME_RISE * PX).toBeLessThan(PORT_STEP / 2);
  });
});
