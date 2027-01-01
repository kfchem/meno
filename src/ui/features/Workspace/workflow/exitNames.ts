/**
 * The names of a step's exits beside their ports (docs/WORKFLOWS.md, *Exit
 * names*), drawn by WebGL (pageGl `PageTexts`).
 */
import type { WorkflowStep } from "../store/types";
import { COLORS } from "../../../theme/colors";
import { CHIP, chipLine } from "../pageGl/chips";
import type { Drawn } from "../pageGl/PagePlaced";
import { textWidth, type PageText } from "../pageGl/texts";
import { pagePx } from "../pageGl/units";
import { exitsOf, inputsOf, rightInputs } from "./kinds";
import { CARD_W, GAP, portDown, PX, WORD_TURN, type WireEnds } from "./look";
import { NOTES_MARK_PX } from "../utils/molecule3d";

type Room = NonNullable<WireEnds["words"]>[number];

/** How far out from the card's side a name begins, as an input's (StepCard), and how large its letters are, in page px. */
export const EXIT_NAME_OUT = 8;
export const EXIT_NAME_PX = 10;
/** How far above its port's wire a name's middle stands, in page px: the foot of a p or a g clear of the wire, and nearer its own port than the port above it, which a port's step (20) would make no nearer. */
export const EXIT_NAME_RISE = 7.5;
/** From one line of a first exit's name to the next, in page px. */
export const EXIT_NAME_LINE = 11;
/** How long a line of a first exit's name may be, in page px: to where its set's frame, or the next step's card, would stand (`GAP` out from the card). */
export const EXIT_NAME_ROOM = GAP / PX - EXIT_NAME_OUT;

/** Where a word of a step's own names goes on to a second line, where it is wider than one. */
const WORD_BREAKS: Readonly<Record<string, readonly string[]>> = { Stereoisomers: ["Stereo-", "isomers"] };

/**
 * A name on the lines it needs, each no wider than `roomPx`: broken at its
 * spaces, and after a hyphen; a word wider than a line where `WORD_BREAKS`
 * has it go on, else - a name the chemist gave - where its line is full. All
 * its letters are there: a name is never cut.
 */
export function nameLines(name: string, roomPx = EXIT_NAME_ROOM): string[] {
  const wide = (t: string) => textWidth(t, EXIT_NAME_PX);
  const lines: string[] = [];
  let line = "";
  const put = (part: string, gap: string) => {
    if (line && wide(line + gap + part) <= roomPx) line += gap + part;
    else {
      if (line) lines.push(line);
      line = part;
    }
  };
  for (const word of name.trim().split(/\s+/)) {
    const parts = wide(word) <= roomPx ? [word] : (WORD_BREAKS[word] ?? word.split(/(?<=-)(?=[^-])/));
    parts.forEach((part, k) => {
      put(part, k === 0 ? " " : "");
      while (wide(line) > roomPx) {
        const letters = [...line];
        let n = Math.max(1, letters.length - 1);
        while (n > 1 && wide(letters.slice(0, n).join("")) > roomPx) n--;
        if (n === letters.length) break;
        lines.push(letters.slice(0, n).join(""));
        line = letters.slice(n).join("");
      }
    });
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * Each exit's name, where its step has more than one exit and its set is on
 * no page beside it (`named`: the name its frame would have - doers
 * `setName`, its kind's words filled from the step's options - for one held
 * off the page, workflow/held; none for one on the page, which its frame
 * names). Outside the card's right side, just above its own port - nearer
 * it than the port above, so that no name reads as the one beside the other
 * - between the wire that leaves its port level and the line above, through
 * neither, and over any that turns down past it (`nameBacks`). In the quiet
 * words an input's name is in. The first on the lines it needs short of
 * where its set's frame would stand (`GAP` out: `nameLines`), its last just
 * above its port and the others over it, where no port is; those under it on
 * one line. None is cut.
 */
export function exitNames(steps: readonly Pick<WorkflowStep, "id" | "x" | "y" | "kind">[], named: (step: number, exit: string) => string | null): PageText[] {
  return steps.flatMap((s) => {
    const exits = exitsOf(s.kind);
    if (exits.length < 2) return [];
    return exits.flatMap((x, k): PageText[] => {
      const name = named(s.id, x.id);
      if (!name) return [];
      const lines = k === 0 ? nameLines(name) : [name];
      return lines.map((text, i) => {
        // (how many lines stand under it)
        const under = lines.length - 1 - i;
        return {
          key: `exit:${s.id}:${x.id}${under ? `:${under}` : ""}`,
          x: s.x + CARD_W + EXIT_NAME_OUT * PX,
          y: s.y - portDown(k) + (EXIT_NAME_RISE + under * EXIT_NAME_LINE) * PX,
          anchor: "start",
          baseline: "middle",
          text,
          sizePx: EXIT_NAME_PX,
          color: COLORS.quiet,
        };
      });
    });
  });
}

/** The page kept clear about a name, in page px: beside its letters, over them and under them - short of its own port's wire, `EXIT_NAME_RISE` under their middle. */
export const NAME_CLEAR = { side: 2, over: 6, under: 6 } as const;

/**
 * The piece of the page under each name, as long as its letters, where no wire is drawn (./wireRibbon). The wires of its own card go past
 * it (`exitWords`); one that cannot - what it goes into dragged up against the name - and any other wire that crosses there is let go for
 * the name's height and is whole again past it, and the name is read. Nothing is painted there: a drawing under a name is seen whole.
 */
export function nameBacks(names: readonly PageText[]): Room[] {
  return names.map((t) => {
    const w = textWidth(t.text, t.sizePx);
    return { x0: t.x - NAME_CLEAR.side * PX, x1: t.x + (w + NAME_CLEAR.side) * PX, y0: t.y - NAME_CLEAR.under * PX, y1: t.y + NAME_CLEAR.over * PX };
  });
}

/** The room each step's exits' names take beside its card (`nameBacks`), by step: what no wire leaving it runs through (look `WireEnds` `words`). */
export function exitWords(names: readonly PageText[]): Map<number, NonNullable<WireEnds["words"]>> {
  const of = new Map<number, Room[]>();
  nameBacks(names).forEach((back, i) => {
    const step = Number(names[i].key.split(":")[1]);
    of.set(step, [...(of.get(step) ?? []), back]);
  });
  return of;
}

/**
 * Where the top of the mark beside a step's card stands (components/NotesMark3D): level with the card's top - or, where its first exit's
 * name takes lines enough to reach there, just over the name. Said just now or not (`named`): the mark stays where it is as a name comes
 * or goes.
 */
export function markTop(step: Pick<WorkflowStep, "id" | "x" | "y" | "kind">, named: (step: number, exit: string) => string | null): number {
  return Math.max(step.y, ...exitNames([step], named).map((t) => t.y + (EXIT_NAME_LINE / 2 + NOTES_MARK_PX) * PX));
}

/** How far to the right of a step's card what its exit `exit` gives is put: `GAP` - and more, where the names of the exits under it are longer than leaves its wire room to turn down past them (`WORD_TURN`) - and, where inputs stand under them, theirs too, with a lane as wide for each port's wires (place `besideCard`). */
export function gapPast(kind: WorkflowStep["kind"], exit?: string): number {
  const exits = exitsOf(kind);
  const under = exits.slice(Math.max(0, exits.findIndex((x) => x.id === exit)) + 1);
  const right = rightInputs(kind);
  const names = [...under, ...inputsOf(kind).filter((p) => p.right)];
  return Math.max(GAP, ...names.map((x) => (EXIT_NAME_OUT + textWidth(x.name, EXIT_NAME_PX) + NAME_CLEAR.side) * PX + (right ? exits.length + right : 1) * WORD_TURN));
}

/**
 * The name of a set's *To check* port (flow `TO_CHECK_NAME`), as an exit's
 * is beside its port: outside the set's right side, just above the port -
 * between the wire its own port gives level and the one *To check* gives -
 * in the same quiet words. Its own port has none: the set's frame names it.
 */
export function checkName(set: number, port: { x: number; y: number }, name: string): PageText {
  return { key: `check:${set}`, x: port.x + EXIT_NAME_OUT * PX, y: port.y + EXIT_NAME_RISE * PX, anchor: "start", baseline: "middle", text: name, sizePx: EXIT_NAME_PX, color: COLORS.quiet };
}

/** How far out from its port a held exit's chip begins, in page px. */
export const EXIT_CHIP_OUT = 8;

/**
 * What a held exit's set holds, said beside its port as the pointer is on
 * it (docs/WORKFLOWS.md, *Held results*): its name, then its count in the
 * words a large set's summary says it in ("Failed · 3 molecules") - in a
 * chip as a molecule's frames chip is drawn (pageGl `chips`: its box, its
 * words, their sizes and tones), but whole, not let through: it stands on
 * its port's wire, which would show through it. Out to the right of the
 * port, its middle level with it; taking no pointer, so that the port
 * keeps it.
 */
export function exitChip(key: string, name: string, holds: string, port: { x: number; y: number }): Drawn {
  const line = chipLine([
    { text: `${name} \u00b7 `, tone: "quiet" },
    { text: holds, tone: "ink" },
  ]);
  const w = pagePx(line.width + 2 * CHIP.side);
  const h = pagePx(CHIP.line + 2 * CHIP.pad + 2 * CHIP.border);
  const x0 = port.x + pagePx(EXIT_CHIP_OUT);
  const box = { x0, x1: x0 + w, y0: port.y - h / 2, y1: port.y + h / 2 };
  // (its baseline as Plex sets its words in its line: half the room the letters leave, then their ascent - as a frames chip's)
  const baseline = box.y1 - pagePx(CHIP.border + CHIP.pad + (CHIP.line - 1.3 * CHIP.size) / 2 + 1.025 * CHIP.size);
  const left = x0 + pagePx(CHIP.side);
  const tone = { quiet: COLORS.quiet, ink: COLORS.ink, attention: COLORS.attention };
  return {
    shapes: [{ kind: "box", key, ...box, radiusPx: CHIP.radius, fill: COLORS.background, fillAlpha: 1, line: { widthPx: CHIP.border, color: COLORS.hairline }, shadow: CHIP.shadow, opacity: 1 }],
    texts: line.runs.map((r, i) => ({ key: `${key}:${i}`, x: left + pagePx(r.from), y: baseline, anchor: "start", text: r.text, sizePx: CHIP.size, color: tone[r.tone], z: 1, opacity: 1 })),
    regions: [],
  };
}
