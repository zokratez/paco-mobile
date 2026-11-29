// The mobile backend URL flip-flopped twice (dd8d44f -> api.pacohealth.co, aaaa317 -> back to
// www.pacopeptide.com). These checks pin it so the next change has to be deliberate.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { DEFAULT_PACO_API_BASE_URL, PACO_API_BASE_URL, cleanBaseUrl } from "../lib/api-config.ts";

test("default backend is pinned to https://www.pacopeptide.com (fix aaaa317)", () => {
  assert.equal(DEFAULT_PACO_API_BASE_URL, "https://www.pacopeptide.com");
  if (!process.env.EXPO_PUBLIC_PACO_API_URL) assert.equal(PACO_API_BASE_URL, DEFAULT_PACO_API_BASE_URL);
});

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (name === "node_modules" || name.startsWith(".")) return [];
    return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(name) ? [p] : [];
  });
}

test("no source file other than lib/api-config.ts hard-codes a PACO backend host", () => {
  const files = ["lib", "components", "contexts", "constants", "App.tsx"].flatMap((p) =>
    statSync(p).isDirectory() ? walk(p) : [p],
  );
  const offenders = files.filter(
    (f) => f !== join("lib", "api-config.ts") && /https?:\/\/[^"'`\s]*(pacopeptide|pacohealth)\./i.test(readFileSync(f, "utf8")),
  );
  assert.deepEqual(offenders, []);
});

test("cleanBaseUrl: trims, drops one trailing slash, empty -> null", () => {
  fc.assert(
    fc.property(fc.webUrl({ withQueryParameters: false, withFragments: false }), fc.constantFrom("", " ", "\n"), fc.boolean(), (url, ws, slash) => {
      const base = url.replace(/\/+$/, "");
      assert.equal(cleanBaseUrl(`${ws}${base}${slash ? "/" : ""}${ws}`), base);
    }),
    { numRuns: 2000, seed: 9 },
  );
  assert.equal(cleanBaseUrl(undefined), null);
  assert.equal(cleanBaseUrl("   "), null);
});
