import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { patchWire, wireLook, wireUniforms } from "./wireLook";

const COLOURS = { wire: "grey", lit: "blue", failed: "red" };

describe("a wire's look", () => {
  it("runs into a running step whether or not it is pointed at, taking the highlight as it is", () => {
    expect(wireLook({ running: true, lit: false, failed: false }, COLOURS)).toEqual({ moving: true, color: "grey" });
    expect(wireLook({ running: true, lit: true, failed: false }, COLOURS)).toEqual({ moving: true, color: "blue" });
    expect(wireLook({ running: false, lit: true, failed: true }, COLOURS)).toEqual({ moving: false, color: "blue" });
    expect(wireLook({ running: false, lit: false, failed: true }, COLOURS)).toEqual({ moving: false, color: "red" });
  });

  it("is one material, solid or dashed by a share", () => {
    const u = wireUniforms(0.5);
    const shader = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: THREE.ShaderLib.basic.vertexShader, fragmentShader: THREE.ShaderLib.basic.fragmentShader };
    patchWire(shader, u);
    expect(shader.uniforms.dashed).toBe(u.dashed);
    expect(shader.vertexShader).toContain("vAlong = along;");
    expect(shader.vertexShader).toContain("transformed.xy += ribbonNormal * ribbonHalf;");
    expect(shader.fragmentShader).toContain("diffuseColor.a *= 1.0 - dashed;");
  });
});
