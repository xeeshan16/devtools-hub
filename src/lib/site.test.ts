import { afterEach, describe, expect, it, vi } from "vitest";
import { absoluteUrl, site } from "./site";

/** Re-evaluates site.ts so the module reads NEXT_PUBLIC_SITE_URL afresh. */
async function loadSite(url: string | undefined) {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", url);
  return import("./site");
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("absoluteUrl", () => {
  it("joins a rooted path onto the site URL", () => {
    expect(absoluteUrl("/tools/jwt-decoder")).toBe(`${site.url}/tools/jwt-decoder`);
  });

  it("adds the slash a relative path is missing", () => {
    expect(absoluteUrl("sitemap.xml")).toBe(`${site.url}/sitemap.xml`);
  });

  it("points at the home page by default", () => {
    expect(absoluteUrl()).toBe(`${site.url}/`);
  });
});

describe("site.url", () => {
  it("never ends in a slash, so joined paths never double it", () => {
    expect(site.url).not.toMatch(/\/$/);
  });

  it("falls back to the production URL when NEXT_PUBLIC_SITE_URL is unset", async () => {
    const { site } = await loadSite(undefined);
    expect(site.url).toBe("https://devtools-hub-sigma.vercel.app");
  });

  it("takes a preview deployment's URL from NEXT_PUBLIC_SITE_URL", async () => {
    const { site, absoluteUrl } = await loadSite("https://preview-123.example.dev");
    expect(site.url).toBe("https://preview-123.example.dev");
    expect(absoluteUrl("/about")).toBe("https://preview-123.example.dev/about");
  });

  it("drops a trailing slash from NEXT_PUBLIC_SITE_URL", async () => {
    const { site, absoluteUrl } = await loadSite("https://preview-123.example.dev/");
    expect(site.url).toBe("https://preview-123.example.dev");
    expect(absoluteUrl("/about")).toBe("https://preview-123.example.dev/about");
  });

  it("is an absolute URL that metadataBase can parse", () => {
    expect(new URL(site.url).protocol).toBe("https:");
  });
});
