import { describe, expect, it } from "vitest";
import type { ToolResult } from "./result";
import { parseStructuredField, serializeBareItem, type FieldType, type StructuredFieldResult } from "./structured-fields";

function parsed(result: ToolResult<StructuredFieldResult | null>): StructuredFieldResult {
  if (!result.ok) throw new Error(`expected ok, got: ${result.error}`);
  if (!result.value) throw new Error("expected a result, got null");
  return result.value;
}

function error(result: ToolResult<StructuredFieldResult | null>): string {
  if (result.ok) throw new Error("expected an error");
  return result.error;
}

function canonical(value: string, type: FieldType): string {
  return parsed(parseStructuredField(value, type)).serialized;
}

describe("parseStructuredField", () => {
  it("returns null for empty input", () => {
    expect(parseStructuredField(" \n ")).toEqual({ ok: true, value: null });
    expect(parseStructuredField("Priority:")).toEqual({ ok: true, value: null });
  });

  it("takes the type of a known header and explains it", () => {
    const result = parsed(parseStructuredField("Priority: u=1, i"));
    expect(result.header).toBe("priority");
    expect(result.type).toBe("dictionary");
    expect(result.typeFrom).toBe("header");
    expect(result.about).toContain("RFC 9218");
    expect(result.entries).toEqual([
      { key: "u", value: { kind: "item", value: { type: "integer", value: 1 }, params: [] } },
      { key: "i", value: { kind: "item", value: { type: "boolean", value: true }, params: [] } },
    ]);
    expect(result.serialized).toBe("u=1, i");
    expect(result.canonical).toBe(true);
    expect(result.warnings).toEqual([]);
  });

  it("parses a list of items and inner lists with parameters", () => {
    const result = parsed(parseStructuredField('("foo" "bar");lvl=5, abc;q=0.5, ?0', "list"));
    expect(result.entries.map((entry) => entry.key)).toEqual([null, null, null]);
    expect(result.entries[0].value).toEqual({
      kind: "inner-list",
      items: [
        { kind: "item", value: { type: "string", value: "foo" }, params: [] },
        { kind: "item", value: { type: "string", value: "bar" }, params: [] },
      ],
      params: [{ key: "lvl", value: { type: "integer", value: 5 } }],
    });
    expect(result.entries[1].value).toEqual({
      kind: "item",
      value: { type: "token", value: "abc" },
      params: [{ key: "q", value: { type: "decimal", value: 0.5 } }],
    });
    expect(result.serialized).toBe('("foo" "bar");lvl=5, abc;q=0.5, ?0');
  });

  it("combines several lines into one field and strips curl -v markers", () => {
    const result = parsed(parseStructuredField("< cache-status: ExampleCache; hit\n< Cache-Status: OriginCache; fwd=uri-miss"));
    expect(result.header).toBe("cache-status");
    expect(result.type).toBe("list");
    expect(result.serialized).toBe("ExampleCache;hit, OriginCache;fwd=uri-miss");
    expect(result.canonical).toBe(false);
  });

  it("parses every bare item type", () => {
    const item = (value: string) => {
      const [entry] = parsed(parseStructuredField(value, "item")).entries;
      if (entry.value.kind !== "item") throw new Error("expected an item");
      return entry.value.value;
    };
    expect(item("-42")).toEqual({ type: "integer", value: -42 });
    expect(item("4.5")).toEqual({ type: "decimal", value: 4.5 });
    expect(item('"say \\"hi\\" \\\\ bye"')).toEqual({ type: "string", value: 'say "hi" \\ bye' });
    expect(item("*foo/bar:baz")).toEqual({ type: "token", value: "*foo/bar:baz" });
    expect(item(":aGVsbG8=:")).toEqual({ type: "byte-sequence", value: "aGVsbG8=", length: 5 });
    expect(item("?1")).toEqual({ type: "boolean", value: true });
    expect(item("@1659578233")).toEqual({ type: "date", value: 1659578233 });
    expect(item('%"f%c3%bc%c3%bc"')).toEqual({ type: "display-string", value: "füü" });
  });

  it("serializes canonically", () => {
    expect(canonical("1.500", "item")).toBe("1.5");
    expect(canonical("007", "item")).toBe("7");
    expect(canonical("-0", "item")).toBe("0");
    expect(canonical("2.0", "item")).toBe("2.0");
    expect(canonical(":aGVsbG8:", "item")).toBe(":aGVsbG8=:");
    expect(canonical('%"100%25 \\ "', "item")).toBe('%"100%25 \\ "');
    expect(canonical("a=?1;x, b=?0", "dictionary")).toBe("a;x, b=?0");
    expect(canonical("( a  b )", "list")).toBe("(a b)");
    expect(canonical("a;  b=1", "list")).toBe("a;b=1");
    expect(serializeBareItem({ type: "display-string", value: 'é "' })).toBe('%"%c3%a9 %22"');
    expect(serializeBareItem({ type: "decimal", value: -1.25 })).toBe("-1.25");
  });

  it("enforces the number limits", () => {
    expect(canonical("999999999999999", "item")).toBe("999999999999999");
    expect(error(parseStructuredField("1000000000000000", "item"))).toContain("at most 15 digits");
    expect(canonical("999999999999.999", "item")).toBe("999999999999.999");
    expect(error(parseStructuredField("1234567890123.0", "item"))).toContain("at most 12 digits before the point");
    expect(error(parseStructuredField("1.2345", "item"))).toContain("at most 3 digits after the point");
    expect(error(parseStructuredField("1.", "item"))).toContain("at least one digit after the point");
    expect(error(parseStructuredField("-a", "item"))).toContain("Expected a digit");
    expect(error(parseStructuredField("@1.5", "item"))).toContain("whole number of seconds");
  });

  it("rejects invalid strings, byte sequences, booleans and display strings", () => {
    expect(error(parseStructuredField('"abc', "item"))).toContain("closing double quote");
    expect(error(parseStructuredField('"a\\nb"', "item"))).toContain("escapes are allowed");
    expect(error(parseStructuredField('"café"', "item"))).toContain("display string");
    expect(error(parseStructuredField("'abc'", "item"))).toContain("double quotes, not single quotes");
    expect(error(parseStructuredField(":aGVs bG8=:", "item"))).toContain("standard Base64");
    expect(error(parseStructuredField(":aGVsbG8=", "item"))).toContain('closing ":"');
    expect(error(parseStructuredField(":a:", "item"))).toContain("not valid Base64");
    expect(error(parseStructuredField("?2", "item"))).toContain("?1 or ?0");
    expect(error(parseStructuredField('%"%C3%A9"', "item"))).toContain("lowercase hex");
    expect(error(parseStructuredField('%"%c3"', "item"))).toContain("not valid UTF-8");
    expect(error(parseStructuredField('%"é"', "item"))).toContain("percent escapes");
    expect(error(parseStructuredField('%abc', "item"))).toContain('starts with %"');
  });

  it("rejects malformed lists and dictionaries with the position", () => {
    expect(error(parseStructuredField("a, b,", "list"))).toContain("Trailing comma");
    expect(error(parseStructuredField("a b", "list"))).toBe('Not a valid structured field list: Expected "," between list members but found "b" (at character 3).');
    expect(error(parseStructuredField("(a b", "list"))).toContain("closing \")\"");
    expect(error(parseStructuredField("(a,b)", "list"))).toContain('Expected a space or ")"');
    expect(error(parseStructuredField("U=1", "dictionary"))).toContain("Keys must be lowercase");
    expect(error(parseStructuredField("aB=1", "dictionary"))).toContain("Keys must be lowercase");
    expect(error(parseStructuredField("a=1 ;b", "dictionary"))).toContain("parameters must follow their value directly");
    expect(error(parseStructuredField("a=1,", "dictionary"))).toContain("Trailing comma");
    expect(error(parseStructuredField("a b", "item"))).toContain("Expected the end of the item");
  });

  it("guesses the most specific type when the header is unknown", () => {
    expect(parsed(parseStructuredField("?1"))).toMatchObject({ type: "item", typeFrom: "guess", header: null });
    expect(parsed(parseStructuredField("a, b"))).toMatchObject({ type: "list", typeFrom: "guess" });
    expect(parsed(parseStructuredField("X-Custom: a=1, b"))).toMatchObject({ type: "dictionary", typeFrom: "guess", header: "x-custom", about: null });
    expect(error(parseStructuredField("a=1 b"))).toBe('Expected "," between dictionary members but found "b" (at character 5). The value does not parse as a list, dictionary or item.');
  });

  it("does not mistake a token with a colon for a header name", () => {
    const result = parsed(parseStructuredField("urn:example", "item"));
    expect(result.header).toBeNull();
    expect(result.entries[0].value).toMatchObject({ value: { type: "token", value: "urn:example" } });
  });

  it("rejects lines from different headers", () => {
    expect(error(parseStructuredField("Priority: u=1\nAccept-CH: Sec-CH-UA-Model"))).toContain("several headers");
  });

  it("warns about duplicate keys and keeps the last value in the first position", () => {
    const result = parsed(parseStructuredField("a=1, b=2, a=3;x;x=?0", "dictionary"));
    expect(result.serialized).toBe("a=3;x=?0, b=2");
    expect(result.warnings).toEqual([
      expect.stringContaining('parameter "x" appears more than once'),
      expect.stringContaining('key "a" appears more than once'),
    ]);
  });

  it("warns when the chosen type differs from the header's", () => {
    const result = parsed(parseStructuredField("Priority: u, i", "list"));
    expect(result.typeFrom).toBe("choice");
    expect(result.warnings).toEqual(["Priority is defined as a dictionary, but it was parsed as a list as chosen."]);
    expect(error(parseStructuredField("Priority: u=1 i"))).toContain("Not a valid structured field dictionary");
  });

  it("checks Priority urgency and incremental values", () => {
    expect(parsed(parseStructuredField("Priority: u=9, i=1, x")).warnings).toEqual([
      expect.stringContaining("u must be an integer from 0 to 7"),
      expect.stringContaining("i must be a boolean"),
      expect.stringContaining('"x" is not a Priority parameter'),
    ]);
  });

  it("checks digest algorithms and lengths", () => {
    const sha256 = btoa("x".repeat(32));
    expect(parsed(parseStructuredField(`Content-Digest: sha-256=:${sha256}:`)).warnings).toEqual([]);
    expect(parsed(parseStructuredField("Repr-Digest: sha-512=:aGVsbG8=:, md5=:aGVsbG8=:, foo=:aGVsbG8=:, sha-256=abc")).warnings).toEqual([
      "A sha-512 digest is 64 bytes, but this one is 5.",
      expect.stringContaining("md5 is deprecated for Repr-Digest"),
      expect.stringContaining('"foo" is not a registered digest algorithm'),
      expect.stringContaining("must be a byte sequence"),
    ]);
  });

  it("checks the bare item type of item headers", () => {
    expect(parsed(parseStructuredField("Sec-CH-UA-Mobile: ?0")).warnings).toEqual([]);
    expect(parsed(parseStructuredField('Sec-CH-UA-Mobile: "?0"')).warnings).toEqual(["Sec-CH-UA-Mobile should be a boolean, not a string."]);
    expect(parsed(parseStructuredField('Cross-Origin-Embedder-Policy: require-corp; report-to="coep"')).warnings).toEqual([]);
  });

  it("parses a Sec-CH-UA brand list", () => {
    const result = parsed(parseStructuredField('sec-ch-ua: "Chromium";v="124", "Google Chrome";v="124", "Not-A.Brand";v="99"'));
    expect(result.type).toBe("list");
    expect(result.entries).toHaveLength(3);
    expect(result.entries[1].value).toEqual({
      kind: "item",
      value: { type: "string", value: "Google Chrome" },
      params: [{ key: "v", value: { type: "string", value: "124" } }],
    });
    expect(result.canonical).toBe(true);
  });
});
