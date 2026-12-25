import { domainToASCII } from "node:url";
import { describe, expect, it } from "vitest";
import { convertDomain, punycodeDecode, punycodeEncode, type IdnResult } from "./punycode";
import type { ToolResult } from "./result";

function converted(result: ToolResult<IdnResult | null>): IdnResult {
  if (!result.ok) throw new Error(`expected ok, got: ${result.error}`);
  if (!result.value) throw new Error("expected a result, got null");
  return result.value;
}

function errorOf(result: ToolResult<IdnResult | null>): string {
  if (result.ok) throw new Error("expected an error");
  return result.error;
}

// Sample strings from RFC 3492 section 7.1, plus common short labels.
const VECTORS: [string, string][] = [
  ["ليهمابتكلموشعربي؟", "egbpdaj6bu4bxfgehfvwxn"],
  ["他们为什么不说中文", "ihqwcrb4cv8a8dqg056pqjye"],
  ["Pročprostěnemluvíčesky", "Proprostnemluvesky-uyb24dma41a"],
  ["3年B組金八先生", "3B-ww4c5e180e575a65lsy2b"],
  ["bücher", "bcher-kva"],
  ["münchen", "mnchen-3ya"],
  ["日本語", "wgv71a119e"],
  ["☃", "n3h"],
  ["mañana", "maana-pta"],
  ["пример", "e1afmkfd"],
];

describe("punycodeEncode and punycodeDecode", () => {
  it.each(VECTORS)("encodes %s as %s and back", (unicode, encoded) => {
    expect(punycodeEncode(unicode)).toBe(encoded);
    expect(punycodeDecode(encoded)).toEqual({ ok: true, value: unicode });
  });

  it("decodes uppercase digits", () => {
    // Basic characters keep their case; only the encoded digits are case-insensitive.
    expect(punycodeDecode("BCHER-KVA")).toEqual({ ok: true, value: "BüCHER" });
  });

  it("explains invalid input", () => {
    expect(punycodeDecode("bcher-kv")).toEqual({ ok: false, error: "It ends in the middle of an encoded character." });
    expect(punycodeDecode("bcher-k!a")).toMatchObject({ ok: false, error: expect.stringContaining('"!"') });
    expect(punycodeDecode("bü-kva")).toMatchObject({ ok: false, error: expect.stringContaining("not ASCII") });
    expect(punycodeDecode("99999999999")).toMatchObject({ ok: false });
  });
});

describe("convertDomain", () => {
  it("returns null for empty input", () => {
    expect(convertDomain("  ")).toEqual({ ok: true, value: null });
  });

  it("encodes Unicode labels and leaves ASCII labels alone", () => {
    expect(converted(convertDomain("bücher.example"))).toEqual({
      ascii: "xn--bcher-kva.example",
      unicode: "bücher.example",
      labels: [
        { unicode: "bücher", ascii: "xn--bcher-kva", encoded: true },
        { unicode: "example", ascii: "example", encoded: false },
      ],
      warnings: [],
    });
  });

  it("decodes xn-- labels, in any case", () => {
    const result = converted(convertDomain("XN--E1AFMKFD.xn--80akhbyknj4f"));
    expect(result.unicode).toBe("пример.испытание");
    expect(result.ascii).toBe("xn--e1afmkfd.xn--80akhbyknj4f");
    expect(result.warnings).toEqual([]);
  });

  it.each(["Bücher.example", "ＥＸＡＭＰＬＥ.com", "faß.de", "☃.net", "пример.испытание", "例え.テスト", "mañana.com"])(
    "matches the WHATWG URL host conversion for %s",
    (name) => {
      expect(converted(convertDomain(name)).ascii).toBe(domainToASCII(name));
    },
  );

  it("treats ideographic and fullwidth full stops as dots", () => {
    expect(converted(convertDomain("例え。テスト")).ascii).toBe("xn--r8jz45g.xn--zckzah");
    expect(converted(convertDomain("bücher．example")).ascii).toBe("xn--bcher-kva.example");
  });

  it("takes the host out of a pasted URL", () => {
    expect(converted(convertDomain("https://user@bücher.example:8080/path?q=1")).ascii).toBe("xn--bcher-kva.example");
  });

  it("keeps a trailing root dot", () => {
    const result = converted(convertDomain("bücher.example."));
    expect(result.ascii).toBe("xn--bcher-kva.example.");
    expect(result.unicode).toBe("bücher.example.");
  });

  it("warns about labels that mix scripts", () => {
    // The first letter is Cyrillic а (U+0430), not Latin a.
    const result = converted(convertDomain("\u0430pple.com"));
    expect(result.ascii).toBe("xn--pple-43d.com");
    expect(result.warnings).toEqual([expect.stringContaining("mixes Cyrillic and Latin")]);
  });

  it("does not warn about Japanese, which mixes Han and kana", () => {
    expect(converted(convertDomain("日本語のテスト.jp")).warnings).toEqual([]);
  });

  it("warns about non-canonical and ASCII-only Punycode", () => {
    expect(converted(convertDomain("xn--abc-.com")).warnings).toContainEqual(expect.stringContaining("plain ASCII"));
    // "Bcher-kva" decodes to "Bücher", which IDNA lowercases before encoding.
    expect(converted(convertDomain("xn--Bcher-kva.com")).warnings).toEqual([]);
    expect(converted(convertDomain("xn--Bcher-kva.com")).unicode).toBe("bücher.com");
  });

  it("warns about reserved hyphens, edge hyphens and underscores", () => {
    expect(converted(convertDomain("ab--cd.com")).warnings).toEqual([expect.stringContaining("third and fourth")]);
    expect(converted(convertDomain("-bad.com")).warnings).toEqual([expect.stringContaining("hyphen")]);
    expect(converted(convertDomain("_dmarc.example.com")).warnings).toEqual([expect.stringContaining("underscore")]);
  });

  it("rejects empty labels, invalid characters and invalid Punycode", () => {
    expect(errorOf(convertDomain("a..com"))).toBe("Label 2 is empty: there are two dots in a row.");
    expect(errorOf(convertDomain(".com"))).toBe("The name starts with a dot; remove it.");
    expect(errorOf(convertDomain("bad name.com"))).toContain("a space");
    expect(errorOf(convertDomain("a!b.com"))).toContain('"!"');
    expect(errorOf(convertDomain("xn--bcher-kv.com"))).toBe(
      '"xn--bcher-kv" is not valid Punycode. It ends in the middle of an encoded character.',
    );
  });

  it("enforces the label and name length limits on the ASCII form", () => {
    expect(converted(convertDomain(`${"a".repeat(63)}.com`)).ascii).toHaveLength(67);
    expect(errorOf(convertDomain(`${"a".repeat(64)}.com`))).toContain("at most 63");
    // 60 ü characters are short in Unicode but far too long once encoded.
    expect(errorOf(convertDomain(`${"ü".repeat(60)}.com`))).toContain("at most 63");
    const long = Array.from({ length: 4 }, () => "a".repeat(63)).join(".");
    expect(errorOf(convertDomain(long))).toContain("at most 253");
  });
});
