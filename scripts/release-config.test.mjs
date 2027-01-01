import { describe, expect, it } from "vitest";
import { macosConfig } from "./release-config.mjs";

const certificate = { APPLE_CERTIFICATE: "Zm9v", APPLE_CERTIFICATE_PASSWORD: "p", APPLE_SIGNING_IDENTITY: "Developer ID Application: Someone (ABCDE12345)" };
const notarization = { APPLE_API_ISSUER: "00000000-0000-0000-0000-000000000000", APPLE_API_KEY: "ABC123DEFG", APPLE_API_KEY_PATH: "/tmp/AuthKey.p8" };

describe("scripts/release-config.mjs, the Mac", () => {
  it("signs ad hoc where no secret is given, as the workflow did before", () => {
    expect(macosConfig({})).toEqual({
      what: "macos: ad hoc",
      config: { bundle: { createUpdaterArtifacts: true, macOS: { signingIdentity: "-" } } },
    });
  });

  it("takes secrets that arrive empty, or as blanks, for not given", () => {
    const empty = { APPLE_CERTIFICATE: "", APPLE_CERTIFICATE_PASSWORD: "", APPLE_SIGNING_IDENTITY: " ", APPLE_API_ISSUER: "", APPLE_API_KEY: "", APPLE_API_KEY_PATH: "" };
    expect(macosConfig(empty).what).toBe("macos: ad hoc");
  });

  it("signs with the identity and its own entitlements where the certificate and the notarization are given", () => {
    expect(macosConfig({ ...certificate, ...notarization })).toEqual({
      what: "macos: Developer ID",
      config: {
        bundle: {
          createUpdaterArtifacts: true,
          macOS: { signingIdentity: "Developer ID Application: Someone (ABCDE12345)", entitlements: "Entitlements.developer-id.plist" },
        },
      },
    });
  });

  it("refuses a certificate without its identity, or without its password", () => {
    const { APPLE_SIGNING_IDENTITY, ...noIdentity } = certificate;
    expect(() => macosConfig({ ...noIdentity, ...notarization })).toThrow(/Developer ID: .*APPLE_SIGNING_IDENTITY not/);
    const { APPLE_CERTIFICATE_PASSWORD, ...noPassword } = certificate;
    expect(() => macosConfig({ ...noPassword, ...notarization })).toThrow(/APPLE_CERTIFICATE_PASSWORD not/);
  });

  it("refuses a notarization key without its issuer", () => {
    const { APPLE_API_ISSUER, ...noIssuer } = notarization;
    expect(() => macosConfig({ ...certificate, ...noIssuer })).toThrow(/Notarization: .*APPLE_API_ISSUER not/);
  });

  it("refuses a certificate without notarization, and notarization without a certificate", () => {
    expect(() => macosConfig(certificate)).toThrow(/no notarization/);
    expect(() => macosConfig(notarization)).toThrow(/no Developer ID certificate/);
  });
});
