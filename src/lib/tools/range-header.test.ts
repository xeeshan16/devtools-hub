import { describe, expect, it } from "vitest";
import { parseRangeHeader, type RangeResult } from "./range-header";
import type { ToolResult } from "./result";

function parsed(result: ToolResult<RangeResult | null>): RangeResult {
  if (!result.ok) throw new Error(`expected ok, got: ${result.error}`);
  if (!result.value) throw new Error("expected a result, got null");
  return result.value;
}

function error(result: ToolResult<RangeResult | null>): string {
  if (result.ok) throw new Error("expected an error");
  return result.error;
}

describe("parseRangeHeader", () => {
  it("returns null for empty input", () => {
    expect(parseRangeHeader(" \n ", "100")).toEqual({ ok: true, value: null });
  });

  it("parses every range form without a length", () => {
    const result = parsed(parseRangeHeader("Range: bytes=0-499, 500-, -200", ""));
    expect(result.response).toBeNull();
    expect(result.warnings).toEqual([]);
    expect(result.ranges).toEqual([
      { text: "0-499", spec: { kind: "int", first: 0, last: 499 }, meaning: "Bytes 0 to 499: 500 bytes.", resolved: null },
      { text: "500-", spec: { kind: "int", first: 500, last: null }, meaning: "From byte 500 to the end.", resolved: null },
      { text: "-200", spec: { kind: "suffix", length: 200 }, meaning: "The last 200 bytes.", resolved: null },
    ]);
  });

  it("strips curl -v markers and accepts any case of the unit", () => {
    const result = parsed(parseRangeHeader("> range: BYTES=0-0", "10"));
    expect(result.ranges[0].meaning).toBe("Bytes 0 to 0: 1 byte.");
    expect(result.response).toEqual({ status: 206, multipart: false, contentRange: "bytes 0-0/10", bodyBytes: 1 });
  });

  it("answers a single range with 206 and one Content-Range", () => {
    const result = parsed(parseRangeHeader("bytes=0-499", "10000"));
    expect(result.ranges[0].resolved).toEqual({ start: 0, end: 499, length: 500, contentRange: "bytes 0-499/10000" });
    expect(result.response).toEqual({ status: 206, multipart: false, contentRange: "bytes 0-499/10000", bodyBytes: 500 });
  });

  it("clips a last position past the end and resolves open and suffix ranges", () => {
    expect(parsed(parseRangeHeader("bytes=9500-20000", "10000")).ranges[0].resolved?.contentRange).toBe("bytes 9500-9999/10000");
    expect(parsed(parseRangeHeader("bytes=9000-", "10000")).ranges[0].resolved?.contentRange).toBe("bytes 9000-9999/10000");
    expect(parsed(parseRangeHeader("bytes=-500", "10000")).ranges[0].resolved?.contentRange).toBe("bytes 9500-9999/10000");
    // A suffix longer than the representation selects all of it.
    expect(parsed(parseRangeHeader("bytes=-500", "100")).ranges[0].resolved?.contentRange).toBe("bytes 0-99/100");
  });

  it("describes bytes=0- as the whole representation, still sent as 206", () => {
    const result = parsed(parseRangeHeader("bytes=0-", "42"));
    expect(result.ranges[0].meaning).toBe("The whole representation, from byte 0 to the end.");
    expect(result.response).toEqual({ status: 206, multipart: false, contentRange: "bytes 0-41/42", bodyBytes: 42 });
  });

  it("answers several ranges with a multipart/byteranges body", () => {
    const result = parsed(parseRangeHeader("bytes=0-99, 200-299", "1000"));
    expect(result.response).toEqual({ status: 206, multipart: true, bodyBytes: 200 });
    expect(result.ranges.map((r) => r.resolved?.contentRange)).toEqual(["bytes 0-99/1000", "bytes 200-299/1000"]);
    expect(result.warnings).toEqual([]);
  });

  it("answers 416 with the current length when no range is satisfiable", () => {
    const result = parsed(parseRangeHeader("bytes=1000-, -0", "1000"));
    expect(result.ranges.map((r) => r.resolved)).toEqual([null, null]);
    expect(result.ranges[1].meaning).toBe("No bytes: a zero-length suffix never matches.");
    expect(result.response).toEqual({ status: 416, contentRange: "bytes */1000" });
  });

  it("drops unsatisfiable ranges when others are satisfiable", () => {
    const result = parsed(parseRangeHeader("bytes=0-9, 5000-5999", "1000"));
    expect(result.response).toEqual({ status: 206, multipart: false, contentRange: "bytes 0-9/1000", bodyBytes: 10 });
    expect(result.warnings).toEqual([
      "One range starts at or past the end of the 1000-byte representation, so the server leaves it out and sends the rest.",
    ]);
  });

  it("answers 200 with an empty body for a suffix range on an empty representation", () => {
    const result = parsed(parseRangeHeader("bytes=-10", "0"));
    expect(result.response).toEqual({ status: 200, bodyBytes: 0 });
    expect(result.warnings[0]).toMatch(/representation is empty/);
    expect(parsed(parseRangeHeader("bytes=0-", "0")).response).toEqual({ status: 416, contentRange: "bytes */0" });
  });

  it("warns about overlapping, out-of-order and oversized range sets", () => {
    const overlap = parsed(parseRangeHeader("bytes=0-499, 400-599", "1000"));
    expect(overlap.warnings).toEqual([
      "Ranges overlap (0-499 and 400-599). Servers may merge overlapping ranges or ignore the header; this shows each range as asked.",
    ]);
    // A suffix range overlapping an int range is found once both are resolved.
    expect(parsed(parseRangeHeader("bytes=900-, -50", "1000")).warnings[0]).toMatch(/^Ranges overlap \(900-999 and 950-999\)/);

    const order = parsed(parseRangeHeader("bytes=500-599, 0-99", ""));
    expect(order.warnings).toEqual(['"0-99" comes after a range that starts later. Servers may refuse or reorder ranges that are out of order.']);

    const oversized = parsed(parseRangeHeader("bytes=0-, 0-", "10"));
    expect(oversized.warnings).toContain("The ranges add up to 20 bytes, more than the 10-byte representation, so asking for the whole thing would be cheaper.");
  });

  it("skips empty list elements and warns about whitespace around =", () => {
    expect(parsed(parseRangeHeader("bytes=0-1,,2-3,", "")).ranges.map((r) => r.text)).toEqual(["0-1", "2-3"]);
    expect(parsed(parseRangeHeader("bytes = 0-1", "")).warnings).toEqual([
      'There is whitespace around "=". RFC 9110 does not allow it, so some servers will ignore the header.',
    ]);
  });

  it("reports headers a server would ignore", () => {
    expect(error(parseRangeHeader("0-499", ""))).toMatch(/unit, "=" and a list of ranges/);
    expect(error(parseRangeHeader("items=0-9", ""))).toMatch(/range unit is "items"/);
    expect(error(parseRangeHeader("bytes=", ""))).toMatch(/lists no ranges/);
    expect(error(parseRangeHeader("bytes=500-100", ""))).toMatch(/"500-100" ends before it starts/);
    expect(error(parseRangeHeader("bytes=0 - 499", ""))).toMatch(/"0 - 499" is not a byte range/);
    expect(error(parseRangeHeader("bytes=abc", ""))).toMatch(/is not a byte range/);
    expect(error(parseRangeHeader("bytes=-", ""))).toMatch(/is not a byte range/);
    expect(error(parseRangeHeader("Range: bytes=0-1\nRange: bytes=2-3", ""))).toMatch(/single header/);
    expect(error(parseRangeHeader("bytes=0-99999999999999999999", ""))).toMatch(/too large/);
  });

  it("validates the length", () => {
    expect(error(parseRangeHeader("bytes=0-1", "1.5"))).toBe("The length must be a whole number of bytes, e.g. 10000.");
    expect(error(parseRangeHeader("bytes=0-1", "-3"))).toBe("The length must be a whole number of bytes, e.g. 10000.");
    expect(error(parseRangeHeader("bytes=0-1", "99999999999999999999"))).toBe("The length is too large to work with exactly.");
  });
});
