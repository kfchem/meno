/** Every part fetched when it is first needed: imported by what mounts the page where it is not Meno's (./registry). */
import { giveLater, type Doors, type PartName } from "./registry";

const FETCHED: { [N in PartName]: () => Promise<Doors[N]> } = {
  calculations: () => import("./calculations").then((m) => m.calculations),
  // (with a way to start its workers that this page lets be, found before the first layout)
  cleaning: () => Promise.all([import("./cleaning"), import("../chem/layOut").then((m) => m.layoutWorkersFound())]).then(([m]) => m.cleaning),
  column: () => import("./column").then((m) => m.column),
  conversations: () => import("./conversations").then((m) => m.conversations),
  exporting: () => import("./exporting").then((m) => m.exporting),
  looks: () => import("./looks").then((m) => m.looks),
  pictureReading: () => import("./pictureReading").then((m) => m.pictureReading),
  plugins: () => import("./plugins").then((m) => m.plugins),
  presenting: () => import("./presenting").then((m) => m.presenting),
  renders: () => import("./renders").then((m) => m.renders),
  workflow: () => import("./workflow").then((m) => m.workflow),
};
for (const name of Object.keys(FETCHED) as PartName[]) giveLater(name, FETCHED[name]);
