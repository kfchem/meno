import { describe, expect, it } from "vitest";
import { pluginOf, type PythonPlugin } from "../calc/catalog";
import { MANIFESTS } from "./known";
import { FREE_SHARE, searchFree } from "./searchFree";

describe("what a plugin's search for conformers is told of its own rules for torsions", () => {
  const sketchkit = MANIFESTS.find((m) => m.id === "sketchkit")!;
  const saying = (said: object) => pluginOf({ ...sketchkit, roles: sketchkit.roles.map((r) => (r.role === "conformers" ? { ...r, ...said } : r)) }) as PythonPlugin;

  it("is to take half its tries free of them, where its role says it can; nothing, where it does not", () => {
    expect(searchFree(saying({ tries: true, free: true }))).toEqual({ free: 0.5 });
    expect(searchFree(saying({ tries: true }))).toEqual({});
    expect(saying({ tries: true })).not.toHaveProperty("roleFree");
  });

  it("is a share both kinds have a part in: neither alone makes every conformer", () => {
    expect(FREE_SHARE).toBeGreaterThan(0);
    expect(FREE_SHARE).toBeLessThan(1);
  });
});
