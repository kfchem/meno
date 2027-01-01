/**
 * Which shell this is, said once as Meno starts: imported for that by the
 * page's entry (main.tsx; presenter.tsx), before what asks for it.
 */
import { setPlatform } from "./index";
import { app } from "./app";
import { inApp } from "./app/here";
import { page } from "./page";

setPlatform(inApp() ? app() : page());
