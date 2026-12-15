import { describe, expect, it } from "vitest";
import { parseContentType, type ContentTypeResult } from "./content-type";
import type { ToolResult } from "./result";

function parsed(result: ToolResult<ContentTypeResult | null>): ContentTypeResult {
  if (!result.ok) throw new Error(`expected ok, got: ${result.error}`);
  if (!result.value) throw new Error("expected a result, got null");
  return result.value;
}

function errorOf<T>(result: ToolResult<T>): string {
  if (result.ok) throw new Error("expected an error");
  return result.error;
}

describe("parseContentType", () => {
  it("returns null for empty input", () => {
    expect(parseContentType(" \n ")).toEqual({ ok: true, value: null });
  });

  it("parses a media type with a charset and the header prefix", () => {
    const result = parsed(parseContentType("Content-Type: text/HTML; Charset=UTF-8"));
    expect(result).toEqual({
      type: "text",
      subtype: "html",
      essence: "text/html",
      suffix: null,
      meaning: "An HTML document.",
      charset: "UTF-8",
      boundary: null,
      params: [{ name: "charset", value: "UTF-8" }],
      warnings: [],
    });
  });

  it("strips curl -v markers", () => {
    expect(parsed(parseContentType("< content-type: application/json")).essence).toBe("application/json");
  });

  it("reads a quoted multipart boundary with escapes", () => {
    const result = parsed(parseContentType('multipart/form-data; boundary="----abc \\"x\\""'));
    expect(result.boundary).toBe('----abc "x"');
    expect(result.warnings).toEqual([expect.stringContaining("doesn't allow")]);
  });

  it("accepts a valid token boundary without warnings", () => {
    const result = parsed(parseContentType("multipart/form-data; boundary=----WebKitFormBoundary7MA4YWxkTrZu0gW"));
    expect(result.boundary).toBe("----WebKitFormBoundary7MA4YWxkTrZu0gW");
    expect(result.meaning).toContain("form submission");
    expect(result.warnings).toEqual([]);
  });

  it("warns when a multipart type has no boundary", () => {
    expect(parsed(parseContentType("multipart/form-data")).warnings).toEqual([expect.stringContaining("needs a boundary")]);
  });

  it("warns when a boundary is longer than 70 characters", () => {
    const result = parsed(parseContentType(`multipart/mixed; boundary=${"a".repeat(71)}`));
    expect(result.warnings).toEqual([expect.stringContaining("71 characters")]);
  });

  it("warns about a boundary on a non-multipart type", () => {
    expect(parsed(parseContentType("text/plain; charset=utf-8; boundary=x")).warnings).toEqual([
      expect.stringContaining("only applies to multipart"),
    ]);
  });

  it("recognises structured syntax suffixes", () => {
    const problem = parsed(parseContentType("application/problem+json"));
    expect(problem.suffix).toBe("json");
    expect(problem.meaning).toContain("problem details");

    const vendor = parsed(parseContentType("application/vnd.github+json"));
    expect(vendor.suffix).toBe("json");
    expect(vendor.meaning).toContain("+json suffix");
  });

  it("warns that JSON has no charset parameter", () => {
    expect(parsed(parseContentType("application/json; charset=utf-8")).warnings).toEqual([
      expect.stringContaining("RFC 8259"),
    ]);
  });

  it("warns when text has no charset", () => {
    expect(parsed(parseContentType("text/plain")).warnings).toEqual([expect.stringContaining("add charset=utf-8")]);
  });

  it("suggests the standard spelling of a charset label", () => {
    expect(parsed(parseContentType("text/html; charset=utf8")).warnings).toEqual([
      expect.stringContaining("charset=utf-8"),
    ]);
  });

  it("warns about charset on binary content", () => {
    expect(parsed(parseContentType("image/png; charset=utf-8")).warnings).toEqual([
      expect.stringContaining("no meaning for binary content"),
    ]);
  });

  it("suggests replacements for obsolete types", () => {
    expect(parsed(parseContentType("application/javascript")).warnings).toEqual([
      expect.stringContaining("send text/javascript instead"),
    ]);
    expect(parsed(parseContentType("image/jpg")).warnings).toEqual([expect.stringContaining("send image/jpeg instead")]);
  });

  it("warns about wildcards and unregistered top-level types", () => {
    expect(parsed(parseContentType("*/*")).warnings).toEqual([expect.stringContaining("only belongs in Accept")]);
    expect(parsed(parseContentType("foo/bar")).warnings).toEqual([expect.stringContaining("not a registered top-level type")]);
  });

  it("warns about duplicate, valueless, unquoted and unterminated parameters", () => {
    const result = parsed(parseContentType('text/plain; charset=utf-8; charset=ascii; flowed; title=a b; name="open'));
    expect(result.charset).toBe("utf-8");
    expect(result.params.map((param) => param.name)).toEqual(["charset", "charset", "flowed", "title", "name"]);
    expect(result.warnings).toEqual([
      expect.stringContaining("flowed parameter has no value"),
      expect.stringContaining("must be in double quotes"),
      expect.stringContaining("no closing quote"),
      expect.stringContaining("charset parameter appears more than once"),
    ]);
  });

  it("only parses the first line", () => {
    const result = parsed(parseContentType("text/css; charset=utf-8\ntext/html; charset=utf-8"));
    expect(result.essence).toBe("text/css");
    expect(result.warnings).toEqual([expect.stringContaining("Only the first line")]);
  });

  it("rejects malformed media types with a specific message", () => {
    expect(errorOf(parseContentType("; charset=utf-8"))).toContain("must start with a media type");
    expect(errorOf(parseContentType("json"))).toContain("missing a subtype");
    expect(errorOf(parseContentType("charset=utf-8"))).toContain("is a parameter");
    expect(errorOf(parseContentType("text/html charset=utf-8"))).toContain("missing a semicolon");
    expect(errorOf(parseContentType("text / html"))).toContain("spaces around the /");
    expect(errorOf(parseContentType("text/html, application/json"))).toContain("belong in Accept");
    expect(errorOf(parseContentType("text/ht(ml)"))).toContain("not a valid media type");
    expect(errorOf(parseContentType("text/"))).toContain("not a valid media type");
  });
});
