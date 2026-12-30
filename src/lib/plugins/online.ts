/**
 * The plugins online, as Settings lists them and gets one (docs/PLUGINS.md,
 * *Plugins online*): the catalogue, as Meno's backend last checked it -
 * fetched at most once a launch where the network was allowed for it, and
 * whenever the chemist asks; else the one kept from before, offline too -
 * and a plugin's files got from it. A plugin got is only files in their
 * folder: it is added after, set up and asked of as any plugin is
 * (lib/calc/workers `addPlugin`).
 */
import { askToConnect, useNetwork, type ConsentRequest } from "../net/network";
import { acceptCatalogue, CATALOGUE_HOSTS, CATALOGUE_PURPOSE, type CatalogueEntry } from "./catalogue";
import { refreshPlugins } from "./inPlace";
import { setListedNames } from "./known";
import { acceptManifest } from "./manifest";
import { getsBy, onlineEntry, useOnline, type Online } from "./listed";
import { ofPlugins, type OfPlugins } from "./ofPlugins";

export { onlineEntry, useOnline, type Online };

/** What listing the plugins online asks, as any first use of the network is asked. */
export const CATALOGUE_REQUEST: ConsentRequest = {
  purpose: CATALOGUE_PURPOSE,
  title: "List the plugins online?",
  detail: "Meno fetches the list of the plugins it can get - each one's name, version, licence and size - and, when you add one, its files. Nothing is got until you add it.",
  sources: ["The list and the plugins' files: github.com, which hands them on to objects.githubusercontent.com or release-assets.githubusercontent.com"],
  hosts: CATALOGUE_HOSTS,
};

/** What the backend gives (`catalogue_get`): the catalogue it checked, when it was fetched, and why it is the one kept, where it is. */
type Got = { catalogue: unknown; fetchedAt?: string; kept?: string };

let fetched = false;

const said = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * Lists the plugins online. Asked for (`again`), it fetches - asking first,
 * where the network was not allowed for it yet. As Settings opens, where
 * the network was allowed for it: it fetches once a launch, and shows the
 * one kept from before after that. Where it was never allowed, nothing is
 * asked, fetched or shown until the person asks. Offline, or where the
 * fetch fails, the one kept from before is shown, saying so.
 */
export async function listOnline(again = false, of: OfPlugins = ofPlugins): Promise<void> {
  if (useOnline.getState().state === "listing") return;
  if (!again && !useNetwork.getState().granted.includes(CATALOGUE_PURPOSE)) return;
  let fetch = again || !fetched;
  fetched = true;
  useOnline.setState({ state: "listing", problem: undefined });
  // (no network for it - offline, or not allowed: the one kept from before, saying why)
  let offline: string | undefined;
  if (fetch && !(await askToConnect(CATALOGUE_REQUEST))) {
    fetch = false;
    offline = "Meno is offline, or the network was not allowed for it";
  }
  let got: Got | null;
  try {
    got = await of((p) => p.listed(fetch));
  } catch (e) {
    useOnline.setState((s) => (s.catalogue ? { state: "listed", kept: said(e) } : { state: "failed", problem: `The plugins online could not be listed: ${said(e)}.` }));
    return;
  }
  // (none kept, and none fetched: nothing to show - or, with no network for it, why)
  if (!got) return useOnline.setState(offline ? { state: "failed", problem: `Listing them needs the network: ${offline}.` } : { state: "unlisted" });
  const read = acceptCatalogue(got.catalogue);
  if ("why" in read) return useOnline.setState({ state: "failed", catalogue: undefined, problem: `The list of plugins online could not be read: ${read.why}.` });
  setListedNames(read.catalogue.plugins);
  useOnline.setState({ state: "listed", catalogue: read.catalogue, fetchedAt: got.fetchedAt, kept: got.kept ?? offline, problem: undefined });
}

/**
 * The list kept from before, read as Meno starts - nothing fetched, nothing
 * asked - so that the kinds of file its plugins read are told from the
 * start, not only once Settings is opened (lib/io/kinds `offeredKinds`).
 * None kept, or one listed already: nothing.
 */
export async function keptOnline(of: OfPlugins = ofPlugins): Promise<void> {
  if (useOnline.getState().state !== "unlisted") return;
  const got = (await of((p) => p.listed(false)).catch(() => null)) ?? null;
  const read = got ? acceptCatalogue(got.catalogue) : null;
  if (!read || "why" in read || useOnline.getState().state !== "unlisted") return;
  setListedNames(read.catalogue.plugins);
  useOnline.setState({ state: "listed", catalogue: read.catalogue, fetchedAt: got!.fetchedAt, kept: got!.kept });
}

/**
 * A plugin's files, as Meno's backend handles them: staged - fetched,
 * checked against the catalogue's fingerprint and size, and unpacked apart
 * from the plugins in use - then taken into use, or thrown away; and the
 * plugins in use read again once one is.
 */
export type PluginFiles = {
  stage(id: string, version: string): Promise<{ stage: string; manifest: string }>;
  commit(stage: string): Promise<void>;
  discard(stage: string): Promise<void>;
  reload(): Promise<void>;
};

/** The backend's own (`plugin_stage`, `plugin_commit`, `plugin_discard`). */
export const PLUGIN_FILES: PluginFiles = {
  stage: (id, version) => ofPlugins((p) => p.stage(id, version)),
  commit: (stage) => ofPlugins((p) => p.commit(stage)),
  discard: (stage) => ofPlugins((p) => p.discard(stage)),
  // (the plugins in place read again, so that the one got is known at once: lib/plugins/known)
  reload: () => refreshPlugins(),
};

/** The SHA-256 of a text's UTF-8 bytes, in hex. */
async function sha256Of(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Gets a plugin's files from the catalogue: staged - the backend refusing
 * them, before it answers, where their archive's fingerprint and size, or
 * its manifest's fingerprint, are not the catalogue's - then its manifest
 * checked again here, by its fingerprint, and read as any plugin's is: the
 * plugin and version the catalogue offered, or thrown away, nothing of it
 * used. Only then taken into use. Nothing of it runs before all that; it is
 * added after, by the caller, as any plugin is.
 */
export async function getPlugin(entry: CatalogueEntry, files: PluginFiles = PLUGIN_FILES): Promise<void> {
  if (!(await askToConnect(CATALOGUE_REQUEST))) throw new Error(`${entry.name} was not got: it needs the network, and Meno is offline or the network was not allowed.`);
  const { stage, manifest } = await files.stage(entry.id, entry.version);
  let m: ReturnType<typeof acceptManifest> = null;
  try {
    m = (await sha256Of(manifest)) === entry.manifestSha256 ? acceptManifest(JSON.parse(manifest)) : null;
  } catch {
    m = null;
  }
  if (!m || m.id !== entry.id || m.version !== entry.version) {
    await files.discard(stage).catch(() => {});
    throw new Error(`${entry.name} was not got: its files are not the plugin the list offered.`);
  }
  await files.commit(stage);
  await files.reload();
}

// (what adds one asks for its files by the entry it has: ./listed)
getsBy((entry) => getPlugin(entry));

/**
 * A plugin's files taken away, where it is here and not added (Meno's
 * backend, `plugin_files_remove`: the version in use unnamed first, then
 * its folder) - then the plugins in place read again, so that it is gone at
 * once. It can be got again from the list, as any plugin is.
 */
export async function removeFiles(id: string, remove = (id: string) => ofPlugins((p) => p.removeFiles(id)), reload: () => Promise<void> = refreshPlugins): Promise<void> {
  await remove(id);
  await reload();
}
