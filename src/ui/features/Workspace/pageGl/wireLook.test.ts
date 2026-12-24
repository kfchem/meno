import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { easeWire, patchWire, wireLook, wireUniforms } from "./wireLook";
import { COLORS } from "../../../theme/colors";
import { DURATION } from "../../../theme/motion";

const COLOURS = { wire: "grey", lit: "blue", failed: "red" };

describe("a wire's look", () => {
  it("runs into a running step whether or not it is pointed at, taking the highlight as it is", () => {
    expect(wireLook({ running: true, lit: false, failed: false }, COLOURS)).toEqual({ moving: true, color: "grey" });
    expect(wireLook({ running: true, lit: true, failed: false }, COLOURS)).toEqual({ moving: true, color: "blue" });
    expect(wireLook({ running: false, lit: true, failed: true }, COLOURS)).toEqual({ moving: false, color: "blue" });
    expect(wireLook({ running: false, lit: false, failed: true }, COLOURS)).toEqual({ moving: false, color: "red" });
  });

  it("asks for no frame once its colour's ease has had its time, and is that colour", () => {
    // (the wire's three colours, Workflow2D: at rest, lit, failed)
    const wires = ["rgb(89, 99, 110)", COLORS.highlight, "rgb(205, 69, 96)"];
    for (const a of wires)
      for (const b of wires.filter((c) => c !== a)) {
        const t = { from: new THREE.Color(a), to: new THREE.Color(b), at: 1000, lit: b === COLORS.highlight };
        const drawn = t.from.clone();
        expect(easeWire(drawn, t, 1000 + DURATION.quick * 500)).toBe(true);
        expect(easeWire(drawn, t, 1000 + DURATION.quick * 1000)).toBe(false);
        expect(drawn.toArray()).toEqual(t.to.toArray());
        expect(easeWire(drawn, t, 1000 + DURATION.quick * 2000)).toBe(false);
      }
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
