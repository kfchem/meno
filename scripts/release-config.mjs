/**
 * The release workflow's build configuration for the Mac, written to a file
 * the build is given (`tauri build --config <file>`), so that the same
 * workflow builds a release with or without Apple's signing material:
 *
 *   node scripts/release-config.mjs <out.json>
 *
 * What the signing needs comes in through the environment, from repository
 * secrets (docs/RELEASING.md, The Mac). Where none is given, the output is
 * what the workflow built before: the bundle signed ad hoc.
 *
 * It prints one line saying which it is ("macos: ad hoc" or "macos:
 * Developer ID"). A secret half given (a certificate without its identity, a
 * notarization key without its issuer) is an error, so a release is never
 * signed but not notarized, or the other way round, without the run failing.
 */
import { writeFileSync } from "node:fs";

/** A secret that is not set arrives from the workflow as an empty string. */
const given = (env, name) => (env[name] ?? "").trim();

/** Which of the names are given. */
const present = (env, names) => names.filter((n) => given(env, n) !== "");

/** The names' values are all given, or none; some only is an error. */
function allOrNone(env, names, what) {
  const have = present(env, names);
  if (have.length > 0 && have.length < names.length) {
    const missing = names.filter((n) => !have.includes(n));
    throw new Error(`${what}: ${have.join(", ")} given, ${missing.join(", ")} not`);
  }
  return have.length === names.length;
}

export function macosConfig(env) {
  const identity = allOrNone(env, ["APPLE_CERTIFICATE", "APPLE_CERTIFICATE_PASSWORD", "APPLE_SIGNING_IDENTITY"], "Developer ID");
  // The App Store Connect API key's file: the workflow writes it from APPLE_API_KEY_P8 and names it here.
  const notarization = allOrNone(env, ["APPLE_API_ISSUER", "APPLE_API_KEY", "APPLE_API_KEY_PATH"], "Notarization");
  if (identity && !notarization) throw new Error("A Developer ID certificate is given and no notarization: a Mac would refuse the app");
  if (!identity && notarization) throw new Error("Notarization is given and no Developer ID certificate");
  if (!identity) {
    return {
      what: "macos: ad hoc",
      config: { bundle: { createUpdaterArtifacts: true, macOS: { signingIdentity: "-" } } },
    };
  }
  return {
    what: "macos: Developer ID",
    config: {
      bundle: {
        createUpdaterArtifacts: true,
        macOS: {
          signingIdentity: given(env, "APPLE_SIGNING_IDENTITY"),
          // Replaces the ad hoc build's entitlements (src-tauri/tauri.macos.conf.json): see the file.
          entitlements: "Entitlements.developer-id.plist",
        },
      },
    },
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const out = process.argv[2];
  if (!out) {
    console.error("usage: node scripts/release-config.mjs <out.json>");
    process.exit(2);
  }
  try {
    const { what, config } = macosConfig(process.env);
    writeFileSync(out, `${JSON.stringify(config, null, 2)}\n`);
    console.log(what);
  } catch (e) {
    console.error(`release-config: ${e.message}`);
    process.exit(1);
  }
}
