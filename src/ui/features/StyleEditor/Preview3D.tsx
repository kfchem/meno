import type { ComponentProps } from "react";
import Shown3D from "../Workspace/components/Shown3D";
import { SAMPLE_3D, SAMPLE_TURN } from "./sample3d";

/**
 * The sample molecule drawn live in a style, turned by a drag
 * (Workspace/components/Shown3D) - and double-clicked, to go over to the
 * other look.
 */
export default function Preview3D(props: Pick<ComponentProps<typeof Shown3D>, "style" | "look" | "onDouble" | "onTap" | "turnOn" | "idle">) {
  return <Shown3D m={SAMPLE_3D} turn={SAMPLE_TURN} {...props} />;
}
