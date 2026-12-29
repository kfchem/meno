/** Every part there from the start, in the files the app begins with: imported by the app, before its first frame (./registry). */
import { conversations } from "./conversations";
import { looks } from "./looks";
import { pictureReading } from "./pictureReading";
import { give, type Doors, type PartName } from "./registry";

const ALL: Doors = { conversations, looks, pictureReading };
for (const name of Object.keys(ALL) as PartName[]) give(name, ALL[name]);
