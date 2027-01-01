/**
 * The roles Meno defines (docs/PLUGINS.md, *Roles*): jobs besides reading
 * and writing files, each with what it is given and what it gives, filled by
 * a plugin that says in its manifest that it fills it. Meno names roles, not
 * plugins. A core role is one Meno's everyday drawing rests on; it is chosen
 * where it is used - in Settings, *Chemistry*, molecules in 3D's on its *3D* card.
 */

export type Role = {
  /** What it does, as the chemist reads it in Settings. */
  name: string;
  /** Where in Settings who fills it is chosen. */
  where: "chemistry" | "molecules3d" | "conversations";
  /** Whether it takes options - the plugin's that fills it, drawn in Settings where it is chosen and sent with each request. */
  options?: true;
  /** Whether a plugin that fills it declares, as data, below what confidence of its model's a reading is unsure (`RoleDecl.unsure`): models' confidences are not on one scale. */
  unsure?: true;
  /** Whether a plugin that fills it names, as data, the hosts it talks to (`RoleDecl.hosts`): its only way out, through Meno's network gate, and what the consent names. A plugin fills at most one such role (lib/plugins/manifest `acceptManifest`): what its worker goes out for is never in doubt. */
  hosts?: true;
  /**
   * Whether a plugin that fills it may declare, as data, what text it takes (`RoleDecl.accepts`: lib/plugins/accepts) - and then
   * is asked only that, and every plugin that fills it and takes a text is asked it, not one chosen: the two of a structure found by
   * its name.
   */
  accepts?: true;
  /**
   * Whether a plugin that fills it fills nothing else - no other role, no step, no file read or written - and names no hosts, or it
   * is none (lib/plugins/manifest `acceptManifest`): what it brings serves that role alone, and goes out nowhere.
   */
  alone?: true;
  /**
   * Whether a plugin that fills it brings a bridge and runs no worker: its `bridge.py`, which Meno's backend copies for a program
   * outside Meno to start as its command (docs/CONVERSATIONS.md, *The outside entrance, as built*), its environment giving that
   * command its Python (lib/pyEnv `ensurePyEnv`). Nothing starts a worker of it (lib/plugins/process `workerOf`).
   */
  bridge?: true;
};

export const ROLES = {
  smiles: { name: "Structures from SMILES", where: "chemistry" },
  pictures: { name: "Structures read from pictures", where: "chemistry", unsure: true },
  stereoisomers: { name: "Stereoisomers of what is drawn without a configuration", where: "molecules3d" },
  configurations: { name: "Which stereoisomer each molecule in 3D is", where: "molecules3d" },
  conformers: { name: "Structures in 3D, and their conformers", where: "molecules3d", options: true },
  drawing: { name: "Formulas drawn from molecules in 3D", where: "molecules3d" },
  render: { name: "Pictures and films of molecules in 3D, rendered", where: "molecules3d", options: true },
  "language-model": { name: "Talking with a model, in a conversation", where: "conversations", options: true, hosts: true },
  names: { name: "A structure found by its name, in a database outside Meno", where: "chemistry", hosts: true, accepts: true },
  /** The same asked of a dictionary its plugin holds on this computer: no host named, so its worker is given no way out (docs/PLUGINS.md, *A name is looked up at every plugin that takes it*). */
  "names-here": { name: "A structure found by its name, in a dictionary on this computer", where: "chemistry", accepts: true, alone: true },
  /**
   * The outside entrance (docs/CONVERSATIONS.md, *The outside entrance, as built*): Meno's backend listens, while a conversation
   * waits with a code or holds a pair, and hands each call a program outside Meno makes on to core, which answers it as it answers a
   * model's; the plugin brings the bridge that program starts (`bridge`).
   */
  "outside-entrance": { name: "A program outside Meno, connecting to a conversation", where: "conversations", alone: true, bridge: true },
} as const satisfies Record<string, Role>;

export type RoleId = keyof typeof ROLES;

/** Whether an id is a role Meno defines. */
export const isRole = (id: string): id is RoleId => Object.prototype.hasOwnProperty.call(ROLES, id);

/**
 * The roles Meno fills itself, with no plugin: who is taken where nobody has chosen one (lib/roles/worker `filledByMeno`). A plugin that
 * fills it stays beside it - for a workflow's step, and wherever it was chosen.
 */
export const MENO_FILLS: readonly RoleId[] = ["smiles", "drawing", "stereoisomers", "configurations"];

/**
 * Roles an earlier Meno asked of a plugin and this one does itself: `checks`, what a structure drawn is made of (now
 * workflow/checkStructures, lib/chem/perception, lib/chem/cip). A plugin that still names one is as any other for the rest it does -
 * here and in the list online - and is not a newer Meno's.
 */
const DONE_BY_MENO: ReadonlySet<string> = new Set(["checks"]);

/** Whether an id is a role this Meno or an earlier one defines: what a plugin may name and be taken for. */
export const isRoleOrWas = (id: string): boolean => isRole(id) || DONE_BY_MENO.has(id);

/** The role a role's options are remembered under (lib/settings/appSettings `options`): the plugin's that fills it, as Settings draws them. */
export const roleOptionsRole = (role: RoleId) => `role:${role}`;
