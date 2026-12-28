/**
 * The app's readers of calculation output, and its plugins, filled in as Meno
 * starts (lib/calc/reading): imported for that by main.tsx alone. A browser
 * page has none.
 */
import { fillReading } from "../calc/reading";
import { readingHere } from "../calc/readingHere";
import { inApp } from "./app/here";

if (inApp()) fillReading(readingHere);
