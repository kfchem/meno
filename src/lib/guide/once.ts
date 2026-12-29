/** Meno's first steps in a page that is not Meno's, whose visitor has no Settings to ask for them in: shown of themselves, once. */
import { showGuide } from "./guide";
import { DRAWING_STEPS } from "./steps";

/** Where it is kept that they were shown (lib/platform/page/storage); null where nothing may be. */
type Kept = { read(key: "firstSteps"): Promise<string | null>; write(key: "firstSteps", text: string): Promise<void> } | null;

/** The steps of a page that is the drawing alone, shown where they were not before. Where that cannot be kept they are not shown: they would be again on every page. */
export async function showStepsOnce(kept: Kept): Promise<void> {
  try {
    if (!kept || (await kept.read("firstSteps")) !== null) return;
    await kept.write("firstSteps", "seen");
    showGuide(DRAWING_STEPS);
  } catch {
    // (the browser refuses it)
  }
}
