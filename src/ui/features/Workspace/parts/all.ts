/** Every part there from the start, in the files the app begins with: imported by the app, before its first frame (./registry). */
import { calculations } from "./calculations";
import { cleaning } from "./cleaning";
import { column } from "./column";
import { conversations } from "./conversations";
import { exporting } from "./exporting";
import { looks } from "./looks";
import { pictureReading } from "./pictureReading";
import { plugins } from "./plugins";
import { presenting } from "./presenting";
import { renders } from "./renders";
import { workflow } from "./workflow";
import { give, type Doors, type PartName } from "./registry";

const ALL: Doors = { calculations, cleaning, column, conversations, exporting, looks, pictureReading, plugins, presenting, renders, workflow };
for (const name of Object.keys(ALL) as PartName[]) give(name, ALL[name]);
