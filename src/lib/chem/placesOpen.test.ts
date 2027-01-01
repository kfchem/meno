/**
 * The open places (perception/stereo/open `openIn`, asked by identity's `placesOpen`) are the places the count of stereoisomers finds
 * deciding (./isomers `decidingOf`): every place left open whose two ways write two compounds. The count writes each way's identity;
 * the open places write none. So the count is the oracle here, on every figure the figure reader's tests read and on the layout's
 * diastereomers and cages, as read and with nothing read, wherever it counts: it does not where a cage's centres are left open
 * untied, or past its 1024 ways - of the figures, ginkgolide B's and monensin's with nothing read, and picrotoxinin's either way -
 * and there the open places are not asked of it. Where the count ties a centre to the one beside it through their bond's small rings
 * (./isomers `bondTies`), which the open places do not yet see (./perception/stereo/ties), the count finds fewer deciding, never others:
 * ibogaine's figure as read, the centre read on its cage's bridge holding both bridgeheads, which the open places still ask.
 */
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { FigureDrawn } from "../figure/drawn";
import { figureFrom } from "../../ui/features/Workspace/utils/figures";
import type { FigureResult, Unread } from "../../ui/features/Workspace/utils/figurePlaces";
import { identityInputOf } from "../../ui/features/Workspace/chem/identityOf";
import { measured } from "../../testing/timeouts";
import { smilesInput } from "../layout/smilesInput";
import { hydrogensFolded, placesOpen, type IdentityInput } from "./identity";
import { decidingOf } from "./isomers";

const DIR = resolve(__dirname, "../figure/fixtures");
const fixtures = readdirSync(DIR)
  .filter((f) => f.endsWith(".json") && f !== "schemes.json")
  .sort()
  .map((f) => [f, JSON.parse(readFileSync(resolve(DIR, f), "utf8")) as FigureDrawn] as const);

/** The structure with nothing read. */
const bare = (g: IdentityInput): IdentityInput => ({
  atoms: g.atoms.map(({ tetra: _t, ...a }) => a),
  bonds: g.bonds.map(({ stereo: _s, ...b }) => b),
  ...(g.arrangements ? { arrangements: g.arrangements } : {}),
});

const key = (xs: readonly number[]) => [...xs].sort((p, q) => p - q).join("-");

/** The open places and the deciding ones of `g` (its plain hydrogens folded), each written alike: null where the count does not count. */
function both(g: IdentityInput) {
  const p = placesOpen(g);
  const open = {
    atoms: p.open.flatMap((x) => (x.kind === "centre" ? [x.at] : [])).sort((a, b) => a - b),
    bonds: p.open.flatMap((x) => (x.kind === "bond" ? [key(x.ends)] : [])).sort(),
    runs: p.open.flatMap((x) => (x.kind === "axis" || x.kind === "cumulated" ? [key(x.ends)] : [])).sort(),
  };
  const d = decidingOf(g);
  const deciding = d && { atoms: d.atoms, bonds: d.bonds.map((k) => key([g.bonds[k].a, g.bonds[k].b])).sort(), runs: d.runs.map(key).sort() };
  return { open, deciding, complete: p.complete };
}

describe("the open places are the deciding ones", () => {
  it(
    "on every figure fixture, as read and with nothing read, wherever the count counts; and where it does not, only on those named",
    () => {
      const uncounted: string[] = [];
      const fewer: string[] = [];
      let compared = 0;
      for (const [name, d] of fixtures) {
        const r = figureFrom(d, "a".repeat(64), 0) as FigureResult | Unread;
        expect([name, "none" in r]).toEqual([name, false]);
        if ("none" in r) continue;
        const read = hydrogensFolded(identityInputOf(r.model).input);
        for (const [how, g] of [
          ["as read", read],
          ["nothing read", bare(read)],
          ...(name.startsWith("ibogaine") ? [["its bridge's centre alone", { ...read, atoms: read.atoms.map((a, k) => (k === 9 ? a : bare(read).atoms[k])) }] as const] : []),
        ] as const) {
          const { open, deciding, complete } = both(g);
          expect([name, how, complete]).toEqual([name, how, true]);
          if (!deciding) {
            uncounted.push(`${name.replace(/-[a-z0-9]+\.json$/, "")} ${how}`);
            continue;
          }
          // (a centre the count ties through a bond, which the open places still ask: there every deciding one is open, and no more is told apart)
          if (deciding.atoms.length < open.atoms.length) {
            expect([name, how, deciding.atoms.every((x) => open.atoms.includes(x)), open.bonds, open.runs]).toEqual([name, how, true, deciding.bonds, deciding.runs]);
            fewer.push(`${name.replace(/-[a-z0-9]+\.json$/, "")} ${how}`);
            continue;
          }
          expect([name, how, open]).toEqual([name, how, deciding]);
          compared++;
        }
      }
      expect(fixtures).toHaveLength(40);
      // (ibogaine's centre on its cage's bridge, atom 9, where it is the only one read, holds the bridgehead beside it, atom 10, and so the other, atom 7: the
      //  7-ring through that bond closes only with the indole on the side of the bridge toward the N; only the ethyl's atom 5 is left)
      expect(fewer).toEqual(["ibogaine its bridge's centre alone"]);
      expect(uncounted).toEqual([
        "ginkgolide-b nothing read",
        "ginkgolide-b nothing read",
        "monensin nothing read",
      ]);
      expect(compared).toBe(77);
    },
    measured(3000),
  );

  it(
    "on the layout's diastereomers and cages, as read and with nothing read, wherever the count counts",
    () => {
      const data = (f: string) => JSON.parse(readFileSync(resolve(__dirname, "../layout/testdata", f), "utf8"));
      const cages = Object.entries(data("cages.json") as Record<string, { smiles: string }>).map(([name, { smiles }]) => ({ name, smiles }));
      const molecules = [...(data("diastereomers.json") as { molecules: { name: string; smiles: string }[] }).molecules, ...cages];
      expect(cages).toHaveLength(4);
      let compared = 0;
      for (const m of molecules) {
        const read = hydrogensFolded(smilesInput(m.smiles) as unknown as IdentityInput);
        for (const [how, g] of [
          ["as read", read],
          ["nothing read", bare(read)],
        ] as const) {
          const { open, deciding } = both(g);
          if (!deciding) continue;
          expect([m.name, how, open]).toEqual([m.name, how, deciding]);
          compared++;
        }
      }
      // (the two cages of gibberellic acid and gelsemine counted one by one: ten more of their epimers, as read and with nothing
      //  read; and ibogaine's epimer at the indole's carbon on its cage's bridge no longer, the 7-ring unable to close round it; and the epimers of a cage whose bridgeheads are tried in space, eight more)
      expect(compared).toBe(120);
    },
    measured(13_000),
  );
});
