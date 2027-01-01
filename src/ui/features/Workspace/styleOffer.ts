/**
 * Whether a workspace is asked to take Settings' styles (docs/WORKSPACE.md,
 * *Drawing style*): Settings' are for new workspaces, and a workspace keeps
 * its own - but a style changed in Settings while it is open is offered to
 * it, once, by a question over its canvas (SettingsStyleAsk). Asked only
 * where Settings has changed since the workspace was opened, or since it
 * was last answered: a workspace drawn in another style - someone else's,
 * or saved in one - is never asked about for that alone.
 */
import { STYLE_PRESETS, type StyleChoice } from "../../../lib/chem/style";
import { LOOK_3D_FIELDS, type Style3DChoice } from "../../../lib/chem/style3d";
import { workspace3dOf, type Workspace3D } from "../../../lib/chem/workspaceStyle3d";

/** A value as a key: its fields in order, however they were made or read. */
export function keyOf(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(keyOf).join(",")}]`;
  if (v && typeof v === "object")
    return `{${Object.keys(v as object)
      .filter((k) => (v as Record<string, unknown>)[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${keyOf((v as Record<string, unknown>)[k])}`)
      .join(",")}}`;
  return JSON.stringify(v) ?? "null";
}

/** A workspace's styles in 3D as asked about: its two looks, primary and secondary. (Its light travels with it, and is changed from its own Styles card.) */
export type Roles3D = Pick<Workspace3D, "primary" | "secondary">;

/** Settings' styles as a workspace would take them: the drawing style, and the 3D styles in their roles. */
export type SettingsStyles = { drawing: StyleChoice; roles: Roles3D };

export function settingsStylesOf(drawing: StyleChoice, style3d: Style3DChoice): SettingsStyles {
  const ws = workspace3dOf(style3d);
  return { drawing, roles: { primary: ws.primary, secondary: ws.secondary } };
}

/** A drawing style's name as Settings shows it - a user's own by its name - and said to be changed where it is. */
export function drawingName(c: StyleChoice): string {
  const name = c.own?.name ?? STYLE_PRESETS.find((p) => p.id === c.preset)?.name ?? c.preset;
  return Object.keys(c.changes ?? {}).length ? `${name}, changed` : name;
}

/** Two looks' names, a workspace's and Settings', and where they are one name what differs: a setting or two chosen from a list as Settings has it, each with what it is; anything else, Settings' said to be changed. */
function lookNames(now: Roles3D["primary"], settings: Roles3D["primary"]): [now: string, settings: string] {
  if (now.name !== settings.name || keyOf(now) === keyOf(settings)) return [now.name, settings.name];
  const [a, b] = [now.look, settings.look];
  const chosen = LOOK_3D_FIELDS.flatMap((f) => (f.kind === "choice" && a[f.key] !== b[f.key] ? [f] : []));
  if (!chosen.length || chosen.length > 2 || keyOf({ ...b, ...Object.fromEntries(chosen.map((f) => [f.key, a[f.key]])) }) !== keyOf(a)) return [now.name, `${settings.name}, changed`];
  const said = (look: typeof a) => `${now.name} (${chosen.map((f) => `${f.label}: ${f.options.find((o) => o.value === look[f.key])?.label}`).join(", ")})`;
  return [said(a), said(b)];
}

/** What a workspace is asked: for each kind of style that differs from Settings', its name now and Settings'. */
export type StyleAsk = { drawing?: { now: string; settings: string }; d3?: { now: string; settings: string } };

/** Which of a workspace's styles differ from Settings': its drawing style, its 3D styles in their roles - or none. */
export function settingsDiffer(ws: { style: StyleChoice; style3d: Workspace3D }, settings: SettingsStyles): { drawing: boolean; d3: boolean } | null {
  const drawing = keyOf(ws.style) !== keyOf(settings.drawing);
  const d3 = keyOf({ primary: ws.style3d.primary, secondary: ws.style3d.secondary }) !== keyOf(settings.roles);
  return drawing || d3 ? { drawing, d3 } : null;
}

/**
 * What to ask a workspace in `ws`'s styles, Settings' being `settings`, and
 * answered (or opened) when Settings' were `answered` (`keyOf`): nothing
 * where Settings' are as they were then, or where they are now the
 * workspace's own - nor before Settings have been read (`answered` null).
 */
export function styleAsk(ws: { style: StyleChoice; style3d: Workspace3D }, settings: SettingsStyles, answered: string | null): StyleAsk | null {
  if (answered === null || keyOf(settings) === answered) return null;
  const differ = settingsDiffer(ws, settings);
  if (!differ) return null;
  const { drawing, d3 } = differ;
  const roles = (now: Roles3D, to: Roles3D) => {
    const [first, second] = [lookNames(now.primary, to.primary), lookNames(now.secondary, to.secondary)];
    return { now: `${first[0]} and ${second[0]}`, settings: `${first[1]} and ${second[1]}` };
  };
  return {
    ...(drawing ? { drawing: { now: drawingName(ws.style), settings: drawingName(settings.drawing) } } : {}),
    ...(d3 ? { d3: roles(ws.style3d, settings.roles) } : {}),
  };
}

/**
 * Settings' styles as a workspace has them to compare: as it was opened -
 * and, where it was opened before Settings were read (the defaults are in
 * the store until then), as they were when first read - or as last
 * answered (`held`). A change after they were read is the one asked about,
 * never their being read.
 */
export function answeredWith(held: string | null, loaded: boolean, settings: SettingsStyles): string | null {
  return held ?? (loaded ? keyOf(settings) : null);
}
