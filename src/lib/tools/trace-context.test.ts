import { describe, expect, it } from "vitest";
import type { ToolResult } from "./result";
import { parseTraceContext, type TraceContextResult } from "./trace-context";

const TRACE_ID = "4bf92f3577b34da6a3ce929d0e0e4736";
const PARENT_ID = "00f067aa0ba902b7";
const PARENT = `00-${TRACE_ID}-${PARENT_ID}-01`;

function parsed(result: ToolResult<TraceContextResult | null>): TraceContextResult {
  if (!result.ok) throw new Error(`expected ok, got: ${result.error}`);
  if (!result.value) throw new Error("expected a result, got null");
  return result.value;
}

function errorOf(input: string): string {
  const result = parseTraceContext(input);
  if (result.ok) throw new Error("expected an error");
  return result.error;
}

const withState = (state: string) => parsed(parseTraceContext(`${PARENT}\ntracestate: ${state}`));

describe("parseTraceContext: traceparent", () => {
  it("returns null for empty input", () => {
    expect(parseTraceContext(" \n ")).toEqual({ ok: true, value: null });
  });

  it("parses a bare version 00 value", () => {
    expect(parsed(parseTraceContext(PARENT))).toEqual({
      version: "00",
      traceId: TRACE_ID,
      parentId: PARENT_ID,
      flags: "01",
      sampled: true,
      random: false,
      state: [],
      warnings: [],
    });
  });

  it("finds the headers in a pasted curl -v request", () => {
    const result = parsed(
      parseTraceContext(
        `* Connected to localhost\r\n> GET /v1/payments?id=1 HTTP/1.1\r\n> Host: localhost:8080\r\n> TraceParent: ${PARENT}\r\n> tracestate: congo=t61rcWkgMzE\r\n>\r\n`,
      ),
    );
    expect(result.traceId).toBe(TRACE_ID);
    expect(result.state).toEqual([{ key: "congo", value: "t61rcWkgMzE" }]);
  });

  it.each([
    ["00", false, false],
    ["01", true, false],
    ["02", false, true],
    ["03", true, true],
  ])("reads flags %s as bits", (flags, sampled, random) => {
    const result = parsed(parseTraceContext(`00-${TRACE_ID}-${PARENT_ID}-${flags}`));
    expect(result).toMatchObject({ sampled, random, warnings: [] });
  });

  it("warns about undefined flag bits but still reads the sampled bit", () => {
    const result = parsed(parseTraceContext(`00-${TRACE_ID}-${PARENT_ID}-09`));
    expect(result.sampled).toBe(true);
    expect(result.warnings).toEqual([expect.stringContaining("no defined meaning")]);
  });

  it("reads the version 00 fields of a later version that appends more", () => {
    const result = parsed(parseTraceContext(`cc-${TRACE_ID}-${PARENT_ID}-01-what-the-future-holds`));
    expect(result).toMatchObject({ version: "cc", traceId: TRACE_ID, sampled: true });
    expect(result.warnings).toEqual([expect.stringContaining("Version cc")]);
  });

  it.each([
    ["too few fields", `00-${TRACE_ID}-01`, /four fields.*found 3/],
    ["extra fields in version 00", `${PARENT}-extra`, /exactly four fields; found 5/],
    ["a short trace id", `00-${TRACE_ID.slice(1)}-${PARENT_ID}-01`, /trace id must be 32 hex digits.*has 31/],
    ["a non-hex parent id", `00-${TRACE_ID}-zzf067aa0ba902b7-01`, /parent id .* is not hexadecimal/],
    ["uppercase hex", `00-${TRACE_ID.toUpperCase()}-${PARENT_ID}-01`, /trace id must use lowercase/],
    ["version ff", `ff-${TRACE_ID}-${PARENT_ID}-01`, /Version ff is forbidden/],
    ["an all-zero trace id", `00-${"0".repeat(32)}-${PARENT_ID}-01`, /all-zero trace id/],
    ["an all-zero parent id", `00-${TRACE_ID}-${"0".repeat(16)}-01`, /all-zero parent id/],
    ["two traceparents", `${PARENT}\n${PARENT}`, /Found 2 traceparent values/],
    ["tracestate alone", "tracestate: congo=1", /only has meaning next to a traceparent/],
    ["other headers only", "Host: example.com", /No traceparent found/],
  ])("rejects %s", (_, input, message) => {
    expect(errorOf(input)).toMatch(message);
  });
});

describe("parseTraceContext: tracestate", () => {
  it("keeps order, trims whitespace and allows empty members", () => {
    const result = withState("rojo=00f067aa0ba902b7 , ,\tcongo=a b,");
    expect(result.state).toEqual([
      { key: "rojo", value: "00f067aa0ba902b7" },
      { key: "congo", value: "a b" },
    ]);
    expect(result.warnings).toEqual([]);
  });

  it("combines repeated headers in order", () => {
    const result = withState("a=1\ntracestate: b=2,c=3");
    expect(result.state.map((entry) => entry.key)).toEqual(["a", "b", "c"]);
  });

  it("accepts multi-tenant keys", () => {
    const result = withState("0tenant@vendor=1");
    expect(result.state).toEqual([{ key: "0tenant@vendor", value: "1" }]);
    expect(result.warnings).toEqual([]);
  });

  it("flags keys only the Level 2 draft allows", () => {
    const result = withState("1a=1");
    expect(result.state).toHaveLength(1);
    expect(result.warnings).toEqual([expect.stringContaining("only valid in the Level 2 draft")]);
  });

  it.each([
    ["a member without =", "congo", /not a key=value pair/],
    ["an uppercase key", "Congo=1", /key "Congo" is invalid/],
    ["an empty value", "congo=", /value for "congo" is invalid/],
    ["an equals sign in the value", "congo=a=b", /value for "congo" is invalid/],
    ["a value over 256 characters", `congo=${"x".repeat(257)}`, /value for "congo" is invalid/],
  ])("drops %s without rejecting the traceparent", (_, member, message) => {
    const result = withState(`ok=1,${member}`);
    expect(result.traceId).toBe(TRACE_ID);
    expect(result.state).toEqual([{ key: "ok", value: "1" }]);
    expect(result.warnings[0]).toMatch(message);
    expect(result.warnings[1]).toMatch(/may discard the whole tracestate/);
  });

  it("warns about duplicate keys", () => {
    expect(withState("a=1,a=2").warnings[0]).toMatch(/"a" appears more than once/);
  });

  it("allows 32 members and warns at 33", () => {
    const members = (n: number) => Array.from({ length: n }, (_, i) => `k${i}=1`).join(",");
    expect(withState(members(32)).warnings).toEqual([]);
    expect(withState(members(33)).warnings[0]).toMatch(/33 members; the maximum is 32/);
  });

  it("warns past the 512 characters services are expected to propagate", () => {
    const value = "x".repeat(253);
    expect(withState(`a=${value},b=${value}`).warnings).toEqual([]);
    expect(withState(`a=${value},b=${value}xx`).warnings).toEqual([expect.stringContaining("is 513 characters")]);
  });
});
