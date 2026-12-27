import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { COLORS } from "../../../theme/colors";
import { DURATION } from "../../../theme/motion";
import { checkName, exitChip, exitNames, nameBacks, nameLines, EXIT_CHIP_OUT, EXIT_NAME_LINE, EXIT_NAME_OUT, EXIT_NAME_PX, EXIT_NAME_RISE, EXIT_NAME_ROOM } from "./exitNames";
import { exitsOf, KINDS } from "./kinds";
import { pagePx } from "../pageGl/units";
import { textWidth } from "../pageGl/texts";
import { CARD_W, GAP, PORT_STEP, portDown, PX, wirePath } from "./look";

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

  it("is read where the wire of the exit above runs through it, to a set put below or beside: a piece of the page under its letters, over the wires - and clear of its own port's wire", () => {
    const s = { id: 2, x: 0, y: 0, kind: "stereoisomers" as const };
    const names = exitNames([s], (_, exit) => (exit === "out" ? null : "Set aside"));
    expect(names).toHaveLength(1);
    const [back] = nameBacks(names);
    // (as long as its letters, and as high)
    expect(back.x0).toBeLessThan(names[0].x);
    expect((back.x1 - names[0].x) / PX).toBeGreaterThanOrEqual(textWidth("Set aside", EXIT_NAME_PX));
    expect([back.fill, back.fillAlpha]).toEqual([COLORS.background, 1]);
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
    expect(layer).toMatch(/shapes: \[\.\.\.nameBacks\(items\)/);
  });

  it("is drawn by WebGL, as the page's words are, from the sets on the page (Workflow2D)", () => {
    const layer = readFileSync(join(__dirname, "../components/Workflow2D.tsx"), "utf8");
    expect(layer).toMatch(/exitNames\([\s\S]*?\(step, exit\) => \{\s*const b = exitSets\.get\(`\$\{step\}:\$\{exit\}`\);\s*return b && !shown\.has\(b\.id\) \? setName\(b, steps\) : null;/);
    expect(layer).toMatch(/<PagePlaced>\s*<ExitNames items=\{names\} chip=\{chip\} \/>\s*<\/PagePlaced>/);
    expect(layer).toMatch(/usePlaced\(\s*anchor\s*\? \{\s*key: "exit-names",\s*anchor,\s*control: true,/);
  });
});

describe("a step's result set folding into its exit's port, and out of it (docs/WORKFLOWS.md, *Held results*)", () => {
  const layer = readFileSync(join(__dirname, "../components/Workflow2D.tsx"), "utf8");
  const css = readFileSync(join(__dirname, "../../../../App.css"), "utf8");

  it("folds into the port as it is held - about the port, where it stands on the layer - and grows out of it as it is shown", () => {
    expect(layer).toMatch(/const p = exitGives\(b\);[\s\S]*?transformOrigin: `\$\{at\.left\}px \$\{at\.top\}px`/);
    expect(layer).toMatch(/const fold = set\?\.made && unseen\.has\(set\.id\) \? foldAbout\(set\) : undefined;/);
    expect(layer).toMatch(/className=\{fold \? "meno-fold-out" : "meno-fade-out"\} style=\{fold\}/);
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
    expect(layer).toMatch(/steps\.filter\(\(s\) => s\.id !== saying\?\.made\?\.step\)/);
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
