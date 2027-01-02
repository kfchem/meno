import * as THREE from "three";
import { forwardRef, useEffect, useMemo } from "react";
import type { ThreeElements } from "@react-three/fiber";
import { roundLight, roundOf, type RoundLook } from "./roundLight";

/** The material of a light's mesh drawn by one of ./roundLight's shapes: a `meshBasicMaterial` whose corners are round as `look` says - by default as an area's are. */
export const RoundMaterial = forwardRef<THREE.MeshBasicMaterial, Omit<ThreeElements["meshBasicMaterial"], "ref" | "args"> & { look?: RoundLook }>(function RoundMaterial({ look, ...rest }, ref) {
  const round = useMemo(() => roundOf(), []);
  const now = roundOf(look);
  for (const k of ["most", "share", "band", "square"] as const) round[k].value = now[k].value;
  const material = useMemo(() => roundLight(new THREE.MeshBasicMaterial(), round), [round]);
  useEffect(() => () => material.dispose(), [material]);
  return <primitive ref={ref} object={material} attach="material" {...rest} />;
});
