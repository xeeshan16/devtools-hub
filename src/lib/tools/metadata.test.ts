import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { toolMetadata } from "./metadata";
import { TOOLS, toolPath } from "./registry";

describe("toolMetadata", () => {
  it("builds the head of a tool page from its registry entry", () => {
    expect(toolMetadata("jwt-decoder")).toEqual({
      title: "JWT Decoder — Inspect Token Header & Claims",
      description: TOOLS.find((t) => t.slug === "jwt-decoder")?.description,
      keywords: expect.arrayContaining(["JWT Decoder"]),
      alternates: { canonical: "/tools/jwt-decoder" },
      openGraph: {
        type: "website",
        url: "/tools/jwt-decoder",
        title: "JWT Decoder — Inspect Token Header & Claims",
        description: expect.any(String),
      },
      twitter: {
        card: "summary_large_image",
        title: "JWT Decoder — Inspect Token Header & Claims",
        description: expect.any(String),
      },
    });
  });

  it("keeps the canonical URL, Open Graph and Twitter tags in step for every tool", () => {
    for (const tool of TOOLS) {
      const meta = toolMetadata(tool.slug);
      expect(meta.alternates?.canonical, tool.slug).toBe(toolPath(tool.slug));
      expect(meta.openGraph?.url, tool.slug).toBe(toolPath(tool.slug));
      for (const tags of [meta, meta.openGraph, meta.twitter]) {
        expect(tags?.title, tool.slug).toBe(tool.seoTitle);
        expect(tags?.description, tool.slug).toBe(tool.description);
      }
    }
  });

  it("leads the keywords with the tool's name, then its registry keywords", () => {
    for (const tool of TOOLS) {
      expect(toolMetadata(tool.slug).keywords, tool.slug).toEqual([tool.name, ...tool.keywords]);
    }
  });

  it("throws on a slug that is not registered, so a typo fails the build", () => {
    expect(() => toolMetadata("no-such-tool")).toThrow("Unknown tool slug: no-such-tool");
  });
});

/**
 * New routes are made by copying an existing page, so the easy mistake is to
 * keep the old SLUG: the page then builds and ships another tool's head and UI.
 */
describe("tool routes", () => {
  it("wire each page to the tool its directory is named after", () => {
    for (const tool of TOOLS) {
      const source = readFileSync(
        join(process.cwd(), "src/app/tools", tool.slug, "page.tsx"),
        "utf8",
      );
      expect(source.match(/^const SLUG = "([^"]+)";$/m)?.[1], tool.slug).toBe(tool.slug);
      expect(source, tool.slug).toContain("export const metadata = toolMetadata(SLUG);");
    }
  });
});
