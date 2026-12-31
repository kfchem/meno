// Tests: Meno's made-up test plugins (./plugins: invented programs, hand-written, standing for any a chemist adds)
// taken as if put in place (lib/plugins/known) - each folder's manifest and grammars, at plugins/<id>/<version> of a
// data folder of no computer's - before any test reads them. Meno carries no plugin. And what reads files filled in as
// the app has it (lib/calc/readingHere), loaded only by the test that reads one.
import { fillReading, MENO_ALONE, type Reading } from "../lib/calc/reading";
import { setInstalled } from "../lib/plugins/inPlace";

const manifests = import.meta.glob<string>("/src/test/plugins/*/manifest.json", { eager: true, query: "?raw", import: "default" });
const grammars = import.meta.glob<string>("/src/test/plugins/*/*.grammar", { eager: true, query: "?raw", import: "default" });

setInstalled(
  Object.entries(manifests).map(([path, manifest]) => {
    const id = path.split("/").slice(-2)[0];
    const version = String((JSON.parse(manifest) as { version?: unknown }).version ?? "");
    const own = Object.entries(grammars).filter(([g]) => g.split("/").slice(-2)[0] === id);
    return { id, version, dir: `/data/plugins/${id}/${version}`, manifest, grammars: Object.fromEntries(own.map(([g, text]) => [g.split("/").pop()!, text])) };
  }),
);

const read = () => import("../lib/calc/readingHere").then((m) => m.readingHere);
fillReading({
  remember: async (...a) => (await read()).remember(...a),
  output: async (...a) => (await read()).output(...a),
  structure: async (...a) => (await read()).structure(...a),
  drawing: async (...a) => (await read()).drawing(...a),
  // (Meno's own to read and draw, as where nobody has chosen a plugin for it; a test of one chosen fills in the app's: chem/chosenPlugin.test)
  smilesDrawn: MENO_ALONE.smilesDrawn,
} satisfies Reading);
