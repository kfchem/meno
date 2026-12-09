/**
 * The check before drawing (README.md): which browser a run would use and
 * where it looked, whether it starts, whether it can make its sandbox, and
 * the WebGL its page gets. Draws nothing; fails where a run could not.
 */
import { it } from "vitest";
import { checked } from "./check";

it("checks the browser a run would use", async () => {
  const { report } = await checked();
  for (const line of report.lines) console.log(line);
  if (!report.ok) throw new Error(`the check failed: a run would not draw here (${report.lines[report.lines.length - 1]})`);
  console.log("ok: a run can draw here");
});
