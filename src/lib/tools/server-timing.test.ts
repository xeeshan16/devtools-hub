import { describe, expect, it } from "vitest";
import { parseServerTiming, type ServerTimingResult } from "./server-timing";
import type { ToolResult } from "./result";

function parsed(result: ToolResult<ServerTimingResult | null>): ServerTimingResult {
  if (!result.ok) throw new Error(`expected ok, got: ${result.error}`);
  if (!result.value) throw new Error("expected a result, got null");
  return result.value;
}

describe("parseServerTiming", () => {
  it("returns null for empty input", () => {
    expect(parseServerTiming(" \n ")).toEqual({ ok: true, value: null });
  });

  it("parses metrics with durations and descriptions", () => {
    const result = parsed(parseServerTiming('Server-Timing: db;dur=53.2;desc="Primary DB", cache;desc=hit, app;dur=47'));
    expect(result).toEqual({
      metrics: [
        { name: "db", duration: 53.2, description: "Primary DB", otherParams: [] },
        { name: "cache", duration: null, description: "hit", otherParams: [] },
        { name: "app", duration: 47, description: null, otherParams: [] },
      ],
      totalDuration: 100.2,
      maxDuration: 53.2,
      warnings: [],
    });
  });

  it("combines several header lines and strips curl -v markers", () => {
    const result = parsed(parseServerTiming("< server-timing: edge;dur=4\n< Server-Timing: origin;dur=120"));
    expect(result.metrics.map((m) => m.name)).toEqual(["edge", "origin"]);
    expect(result.totalDuration).toBe(124);
    expect(result.warnings).toEqual([]);
  });

  it("allows whitespace around separators and case-insensitive parameter names", () => {
    const result = parsed(parseServerTiming("total ; DUR = 12 ; Desc = all"));
    expect(result.metrics[0]).toEqual({ name: "total", duration: 12, description: "all", otherParams: [] });
  });

  it("keeps commas and semicolons inside quoted descriptions and unescapes them", () => {
    const result = parsed(parseServerTiming('db;desc="read; write, \\"replica\\"";dur=5, cpu;dur=1'));
    expect(result.metrics).toHaveLength(2);
    expect(result.metrics[0].description).toBe('read; write, "replica"');
    expect(result.metrics[0].duration).toBe(5);
  });

  it("accepts a metric with only a name", () => {
    const result = parsed(parseServerTiming("miss"));
    expect(result.metrics).toEqual([{ name: "miss", duration: null, description: null, otherParams: [] }]);
    expect(result.maxDuration).toBe(0);
  });

  it("uses the first dur and desc and warns about repeats", () => {
    const result = parsed(parseServerTiming("db;dur=1;dur=2;desc=a;desc=b"));
    expect(result.metrics[0]).toMatchObject({ duration: 1, description: "a" });
    expect(result.warnings).toEqual([
      "db has more than one dur; browsers use the first.",
      "db has more than one desc; browsers use the first.",
    ]);
  });

  it("reports an invalid dur as 0, the way browsers do", () => {
    const result = parsed(parseServerTiming("db;dur=12ms, cache;dur"));
    expect(result.metrics.map((m) => m.duration)).toEqual([0, 0]);
    expect(result.warnings).toEqual([
      expect.stringContaining("dur=12ms, which is not a number"),
      expect.stringContaining("dur=, which is not a number"),
    ]);
  });

  it("accepts exponent and leading-dot durations", () => {
    const result = parsed(parseServerTiming("a;dur=1e2, b;dur=.5"));
    expect(result.metrics.map((m) => m.duration)).toEqual([100, 0.5]);
    expect(result.warnings).toEqual([]);
  });

  it("warns about a negative duration", () => {
    expect(parsed(parseServerTiming("skew;dur=-3")).warnings).toEqual(["skew has a negative duration (-3 ms)."]);
  });

  it("collects other parameters and warns that browsers ignore them", () => {
    const result = parsed(parseServerTiming("db;dur=5;region=eu;cached"));
    expect(result.metrics[0].otherParams).toEqual([
      { name: "region", value: "eu" },
      { name: "cached", value: null },
    ]);
    expect(result.warnings).toHaveLength(2);
    expect(result.warnings[0]).toContain("browsers ignore everything except dur and desc");
  });

  it("warns about unquoted values with spaces and unclosed quotes", () => {
    const spaces = parsed(parseServerTiming("db;desc=Primary DB"));
    expect(spaces.metrics[0].description).toBe("Primary DB");
    expect(spaces.warnings).toEqual([expect.stringContaining("must be in double quotes")]);

    const unclosed = parsed(parseServerTiming('db;desc="Primary'));
    expect(unclosed.metrics[0].description).toBe("Primary");
    expect(unclosed.warnings).toEqual(["The desc value of db has no closing quote."]);
  });

  it("skips entries without a name and flags invalid names", () => {
    const result = parsed(parseServerTiming(";dur=3, , db query;dur=4"));
    expect(result.metrics.map((m) => m.name)).toEqual(["db query"]);
    expect(result.warnings).toEqual([
      expect.stringContaining("has no metric name"),
      expect.stringContaining('"db query" is not a valid token'),
    ]);
  });

  it("warns once about a repeated metric name", () => {
    const result = parsed(parseServerTiming("db;dur=1, db;dur=2, db;dur=3"));
    expect(result.metrics).toHaveLength(3);
    expect(result.totalDuration).toBe(6);
    expect(result.warnings).toEqual([expect.stringContaining("The metric db appears 3 times")]);
  });
});
