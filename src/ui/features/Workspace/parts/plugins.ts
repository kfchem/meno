/**
 * The door (./registry) of the plugins online (docs/PLUGINS.md, *Plugins online*): the list of them fetched and read, the files of one got
 * and checked, and the manifests of those in place read (lib/plugins/online, catalogue, manifest, inPlace). A part of no name of its own
 * (../pageParts), needed by a gesture alone: what offers a plugin where none here does what was asked. The page keeps the list as it was
 * read (lib/plugins/listed), what is offered of it (lib/plugins/offers) and the plugins it knows of (lib/plugins/known).
 */
import { listOnline } from "../../../../lib/plugins/online";

export const plugins = { listOnline };
