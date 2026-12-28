import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MENO_KINDS } from "../../../lib/io/kinds";
import { WRITERS } from "../../../lib/io/writers";
import FileSettings from "./FileSettings";

// Settings, Files: who writes each kind, by its row's last word.

/** Each row's kind, by its name, and who writes it. */
const written = () =>
  new Map(
    renderToStaticMarkup(<FileSettings />)
      .split(/<div class="grid /)
      .slice(2)
      .map((row) => {
        const words = [...row.matchAll(/>([^<>]+)</g)].map((m) => m[1].trim()).filter(Boolean);
        return [words[0], words[words.length - 1]] as const;
      }),
  );

describe("the kinds of file in Settings", () => {
  it("say Meno writes each kind Export writes, and the workspace - an XYZ file among them - and no other", () => {
    const rows = written();
    expect(rows.get("XYZ file")).toBe("Meno");
    const kinds = Object.values(MENO_KINDS).filter((k) => k.id !== MENO_KINDS.record.id);
    expect(rows.size).toBeGreaterThanOrEqual(kinds.length);
    for (const k of kinds) expect([k.name, rows.get(k.name)]).toEqual([k.name, k.id === MENO_KINDS.workspace.id || k.id in WRITERS ? "Meno" : "-"]);
  });
});
