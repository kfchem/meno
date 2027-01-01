import { pluginsFilling } from "../../../lib/calc/catalog";
import { MENO_FILLS, ROLES, roleOptionsRole, type Role, type RoleId } from "../../../lib/plugins/roles";
import { filledByMeno, rolePlugin } from "../../../lib/roles/worker";
import { useAppSettings } from "../../../lib/settings/appSettings";
import { useReaders } from "../../../lib/calc/workers";
import { valuesOf } from "../../../lib/options";
import OptionRows from "../../options/OptionRows";
import clsx from "clsx";
import Select from "../../controls/Select";
import { takersSaid } from "../../../lib/plugins/accepts";

/**
 * Who fills each role shown in a part of Settings (docs/PLUGINS.md, the
 * roles chosen where they are used): the plugin, by name - a choice where
 * more than one fills it, and for a role Meno does itself, *Meno* first of
 * them, taken where none is chosen (lib/roles/worker `filledByMeno`) - and the options it takes for the role, as its
 * manifest declares them, each a row under the role's, remembered. A role
 * every plugin that fills it does, each asked what it says it takes (A
 * structure found by its name: lib/plugins/accepts), is no choice: each of
 * them is a row under it, with what it takes and whether it is added. Laid
 * out as the settings beside it are: under a heading, where it is given
 * one, rows in one card.
 */
export default function RoleChoices({ where, heading }: { where: Role["where"]; heading?: string }) {
  const plugins = useAppSettings((s) => s.plugins);
  const setPlugins = useAppSettings((s) => s.setPlugins);
  const remembered = useAppSettings((s) => s.options);
  const rememberOptions = useAppSettings((s) => s.rememberOptions);
  // (who fills a role nobody chose follows what is added)
  const state = useReaders((s) => s.state);
  const roles = (Object.keys(ROLES) as RoleId[]).filter((r) => ROLES[r].where === where);
  const card = (
    <div className={clsx("rounded-lg border border-gh-line bg-white divide-y divide-gh-line", heading && "mt-2")}>
      {roles.map((role) => {
        const can = pluginsFilling(role);
        // (each that fills it asked what it takes: every one listed, none chosen)
        if ("accepts" in ROLES[role])
          return (
            <div key={role} className="divide-y divide-gh-line/60">
              <div className="px-3 py-2.5 flex items-center gap-3">
                <span className="min-w-0 flex-1 text-sm text-gh-black">{ROLES[role].name}</span>
                {!can.length && <span className="text-xs text-gh-gray">Nothing yet</span>}
              </div>
              {takersSaid(role, can, (id) => state[id] === "absent" || state[id] === "removing").map((t) => (
                <div key={t.id} className="py-2 pr-3 pl-8 flex items-center gap-3">
                  <span className="shrink-0 text-xs text-gh-black">{t.name}</span>
                  <span className="min-w-0 flex-1 text-right text-xs text-gh-gray">{t.takes}</span>
                </div>
              ))}
            </div>
          );
        // (Meno, for a role it does itself, unless a plugin that is here was chosen: "" among the choices, no plugin's id)
        const meno = filledByMeno(role);
        const chosen = meno ? undefined : rolePlugin(role);
        const choices = [...(MENO_FILLS.includes(role) ? [{ value: "", label: "Meno" }] : []), ...can.map((p) => ({ value: p.id, label: p.name }))];
        const choose = (id: string) => {
          const { [role]: _before, ...others } = plugins.roles;
          setPlugins({ ...plugins, roles: id ? { ...others, [role]: id } : others });
        };
        const options = chosen?.roleOptions[role] ?? [];
        return (
          <div key={role} className="divide-y divide-gh-line/60">
            <div className="px-3 py-2.5 flex items-center gap-3">
              <span className="min-w-0 flex-1 text-sm text-gh-black">{ROLES[role].name}</span>
              {choices.length > 1 ? (
                <Select
                  label={`Who does this: ${ROLES[role].name}`}
                  value={meno ? "" : (chosen?.id ?? null)}
                  placeholder="Choose which"
                  options={choices}
                  onChange={choose}
                />
              ) : (
                <span className="text-xs text-gh-black">{meno ? "Meno" : (chosen?.name ?? <span className="text-gh-gray">Nothing yet</span>)}</span>
              )}
            </div>
            {options.length > 0 && (
              <OptionRows
                indent
                options={options}
                values={valuesOf(options, remembered[roleOptionsRole(role)])}
                onChange={(v) => rememberOptions(roleOptionsRole(role), v)}
              />
            )}
          </div>
        );
      })}
    </div>
  );
  if (!heading) return card;
  return (
    <section className="mt-6">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-gh-gray">{heading}</h3>
      {card}
    </section>
  );
}
