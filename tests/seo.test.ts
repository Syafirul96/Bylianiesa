import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import {
  buildCanonicalUrl,
  DEFAULT_PUBLIC_SITE_URL,
  getCanonicalSiteUrl,
  getSiteUrl,
} from "../src/lib/siteUrl.ts";

const ENV_KEYS = [
  "NODE_ENV",
  "NEXT_PUBLIC_SITE_URL",
  "VERCEL_PROJECT_PRODUCTION_URL",
  "VERCEL_URL",
] as const;

const ORIGINAL_ENV: Record<string, string | undefined> = Object.fromEntries(
  ENV_KEYS.map((k) => [k, process.env[k]])
);

function setEnv(key: (typeof ENV_KEYS)[number], val: string | undefined) {
  const env = process.env as Record<string, string | undefined>;
  if (val === undefined) {
    delete env[key];
  } else {
    env[key] = val;
  }
}

function restoreEnv() {
  for (const key of ENV_KEYS) {
    setEnv(key, ORIGINAL_ENV[key]);
  }
}

describe("Phase G: Site URL & Canonical URL Normalization", () => {
  afterEach(() => {
    restoreEnv();
  });

  it("prioritizes NEXT_PUBLIC_SITE_URL and strips trailing slash, path, and query", () => {
    setEnv("NEXT_PUBLIC_SITE_URL", "https://shop.bylianiesa.my/store/?ref=test#top");
    setEnv("VERCEL_PROJECT_PRODUCTION_URL", "bylianiesa.vercel.app");

    assert.equal(getSiteUrl(), "https://shop.bylianiesa.my");
    assert.equal(getCanonicalSiteUrl(), "https://shop.bylianiesa.my");
  });

  it("rejects localhost URLs in production and falls back safely", () => {
    setEnv("NODE_ENV", "production");
    setEnv("NEXT_PUBLIC_SITE_URL", "http://localhost:3000");
    setEnv("VERCEL_PROJECT_PRODUCTION_URL", undefined);
    setEnv("VERCEL_URL", undefined);

    assert.equal(getSiteUrl(), null);
    assert.equal(getCanonicalSiteUrl(), DEFAULT_PUBLIC_SITE_URL);
  });

  it("builds clean canonical URLs without double slashes, query params, or trailing slashes", () => {
    setEnv("NEXT_PUBLIC_SITE_URL", "https://bylianiesa.my/");

    assert.equal(buildCanonicalUrl("/"), "https://bylianiesa.my");
    assert.equal(
      buildCanonicalUrl("//products/?category=charms&sort=price_asc#grid"),
      "https://bylianiesa.my/products"
    );
    assert.equal(
      buildCanonicalUrl("/products/butterfly-charm/"),
      "https://bylianiesa.my/products/butterfly-charm"
    );
  });
});
