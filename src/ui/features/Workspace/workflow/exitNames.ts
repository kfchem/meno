/**
 * The names of a step's exits beside their ports (docs/WORKFLOWS.md, *Exit
 * names*), drawn by WebGL (pageGl `PageTexts`).
 */
import type { WorkflowStep } from "../store/types";
import { COLORS } from "../../../theme/colors";
import { CHIP, chipLine } from "../pageGl/chips";
import type { Drawn } from "../pageGl/PagePlaced";
import type { Box } from "../pageGl/shapes";
import { fitted, textWidth, type PageText } from "../pageGl/texts";
import { pagePx } from "../pageGl/units";
import { exitsOf } from "./kinds";
import { CARD_W, GAP, portDown, PX } from "./look";

/** How far out from the card's side a name begins, as an input's (StepCard), and how large its letters are, in page px. */
export const EXIT_NAME_OUT = 8;
export const EXIT_NAME_PX = 10;
/** How far above its port's wire a name's middle stands, in page px: nearer its own port than the port above it, which a port's step (20) would make no nearer. */
export const EXIT_NAME_RISE = 6;

/**
 * Each exit's name, where its step has more than one exit and its set is on
 * no page beside it (`named`: the name its frame would have - doers
 * `setName`, its kind's words filled from the step's options - for one held
 * off the page, workflow/held; none for one on the page, which its frame
 * names). Outside the card's right side, just above its own port - nearer
 * it than the port above, so that no name reads as the one beside the other
 * - between the wire that leaves its port level and the line above, through
 * neither, and over any that turns down past it (`nameBacks`). In the quiet
 * words an input's name is in. The first cut with an ellipsis short of
 * where its set's frame would stand (`GAP` out), as a wire leaves it level
 * there; those under it whole.
 */
export function exitNames(steps: readonly Pick<WorkflowStep, "id" | "x" | "y" | "kind">[], named: (step: number, exit: string) => string | null): PageText[] {
  return steps.flatMap((s) => {
    const exits = exitsOf(s.kind);
    if (exits.length < 2) return [];
    return exits.flatMap((x, k): PageText[] => {
      const name = named(s.id, x.id);
      return name
        ? [
            {
              key: `exit:${s.id}:${x.id}`,
              x: s.x + CARD_W + EXIT_NAME_OUT * PX,
              y: s.y - portDown(k) + EXIT_NAME_RISE * PX,
              anchor: "start",
              baseline: "middle",
              text: name,
              sizePx: EXIT_NAME_PX,
              color: COLORS.quiet,
              ...(k === 0 ? { maxWidthPx: GAP / PX - 2 * EXIT_NAME_OUT } : {}),
            },
          ]
        : [];
    });
  });
}

/** The page kept clear about a name, in page px: beside its letters, over them and under them - short of its own port's wire, `EXIT_NAME_RISE` under their middle. */
export const NAME_CLEAR = { side: 2, over: 6, under: 4.5 } as const;

/**
 * What lies under each name, over the wires: a box of the page's own colour as long as its letters. The wire from the port above that turns
 * down to a set put below or beside runs through where the name stands, whichever way it goes; it is let go for the name's height and is
 * whole again past it, and the name is read.
 */
export function nameBacks(names: readonly PageText[]): Box[] {
  return names.map((t) => {
    const w = textWidth(fitted(t.text, t.sizePx, 400, t.maxWidthPx), t.sizePx);
    return { kind: "box", key: `back:${t.key}`, x0: t.x - NAME_CLEAR.side * PX, x1: t.x + (w + NAME_CLEAR.side) * PX, y0: t.y - NAME_CLEAR.under * PX, y1: t.y + NAME_CLEAR.over * PX, radiusPx: 0, fill: COLORS.background, fillAlpha: 1 };
  });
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
