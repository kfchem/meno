import * as THREE from "three";
import { forwardRef, useEffect, useMemo } from "react";
import type { ThreeElements } from "@react-three/fiber";
import { roundLight } from "./roundLight";
import { CORNER } from "./selectionShade";

/** The material of a light's mesh drawn by ./roundLight's `ROUND`: a `meshBasicMaterial` whose corners are round, by `corner` at most. */
export const RoundMaterial = forwardRef<THREE.MeshBasicMaterial, Omit<ThreeElements["meshBasicMaterial"], "ref" | "args"> & { corner?: number }>(function RoundMaterial({ corner = CORNER, ...rest }, ref) {
  const most = useMemo(() => ({ value: 0 }), []);
  most.value = corner;
  const material = useMemo(() => roundLight(new THREE.MeshBasicMaterial(), most), [most]);
  useEffect(() => () => material.dispose(), [material]);
  return <primitive ref={ref} object={material} attach="material" {...rest} />;
});
