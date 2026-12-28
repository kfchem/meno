/**
 * The app's files as the platform (lib/platform), the shell's commands
 * behind them stood in for by the test (`vi.mock` of its packages), beside
 * whatever else the platform has. `appsDocuments`: a document's writing and
 * what is known of it alone, with neither dialog nor disk.
 */
import { platform, setPlatform } from "../lib/platform";
import { documents } from "../lib/platform/app/documents";
import { desktop, type Transport } from "../lib/platform/app/transport";
import type { Files } from "../lib/platform/types";

export const documentsBy = (shell: Transport): Files => documents(shell) as unknown as Files;
export const appsDocuments = (): void => setPlatform({ ...platform(), files: documentsBy(desktop) });
export const appsFiles = async (): Promise<void> => {
  const { files } = await import("../lib/platform/app/files");
  setPlatform({ ...platform(), files: files(desktop) });
};
