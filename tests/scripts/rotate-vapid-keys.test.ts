import { describe, expect, it } from "vitest";
import * as vapid from "../../scripts/rotate-vapid-keys.mjs";

const { generateVapidPair, publicKeyFromPrivate, setPublicKeyInConfig } =
  vapid as unknown as {
    generateVapidPair: () => { privateKey: string; publicKey: string };
    publicKeyFromPrivate: (privateKey: string) => string;
    setPublicKeyInConfig: (config: string, publicKey: string) => string;
  };

describe("scripts/rotate-vapid-keys.mjs", () => {
  it("generates a matching P-256 pair in the Web Push format", () => {
    const { privateKey, publicKey } = generateVapidPair();
    expect(Buffer.from(privateKey, "base64url")).toHaveLength(32);
    const pub = Buffer.from(publicKey, "base64url");
    expect(pub).toHaveLength(65);
    expect(pub[0]).toBe(0x04);
    expect(publicKeyFromPrivate(privateKey)).toBe(publicKey);
  });

  it("produces a different pair each time", () => {
    expect(generateVapidPair().publicKey).not.toBe(
      generateVapidPair().publicKey,
    );
  });

  it("changes only the production public key in wrangler.jsonc", () => {
    const key = '"NEXT_PUBLIC_VAPID_PUBLIC_KEY": "';
    const config = `{ "vars": { ${key}old" }, "env": { "review": { "vars": { ${key}review" } } } }`;
    expect(setPublicKeyInConfig(config, "new")).toBe(
      config.replace("old", "new"),
    );
    expect(() =>
      setPublicKeyInConfig('{ "vars": {}, "env": {} }', "new"),
    ).toThrow();
  });
});
