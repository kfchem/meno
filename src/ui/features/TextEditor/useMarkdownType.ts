import { useEffect, useSyncExternalStore } from "react";
import { markdownTypeReady, onType, typeVersion } from "./markdownType";

/** The type's version, as it changes (./markdownType) - asking for the type to come. */
export function useMarkdownType(): number {
  useEffect(() => void markdownTypeReady(), []);
  return useSyncExternalStore(onType, typeVersion);
}
