import { describe, expect, it } from "vitest";
import { applyJsonMergePatch, mergePatch, type MergePatchResult } from "./json-merge-patch";
import type { ToolResult } from "./result";

function errorOf(result: ToolResult<unknown>): string {
  if (result.ok) throw new Error("expected an error");
  return result.error;
}

function merged(result: ToolResult<MergePatchResult | null>): MergePatchResult {
  if (!result.ok) throw new Error(`expected ok, got: ${result.error}`);
  if (!result.value) throw new Error("expected a result, got null");
  return result.value;
}

/** Merges a patch given as JS values and returns the merged document. */
function apply(document: unknown, patch: unknown): unknown {
  return JSON.parse(merged(applyJsonMergePatch(JSON.stringify(document), JSON.stringify(patch))).json);
}

// The test cases from RFC 7396 Appendix A, in order.
describe("RFC 7396 Appendix A", () => {
  const cases: [unknown, unknown, unknown][] = [
    [{ a: "b" }, { a: "c" }, { a: "c" }],
    [{ a: "b" }, { b: "c" }, { a: "b", b: "c" }],
    [{ a: "b" }, { a: null }, {}],
    [{ a: "b", b: "c" }, { a: null }, { b: "c" }],
    [{ a: ["b"] }, { a: "c" }, { a: "c" }],
    [{ a: "c" }, { a: ["b"] }, { a: ["b"] }],
    [{ a: { b: "c" } }, { a: { b: "d", c: null } }, { a: { b: "d" } }],
    [{ a: [{ b: "c" }] }, { a: [1] }, { a: [1] }],
    [["a", "b"], ["c", "d"], ["c", "d"]],
    [{ a: "b" }, ["c"], ["c"]],
    [{ a: "foo" }, null, null],
    [{ a: "foo" }, "bar", "bar"],
    [{ e: null }, { a: 1 }, { e: null, a: 1 }],
    [[1, 2], { a: "b", c: null }, { a: "b" }],
    [{}, { a: { bb: { ccc: null } } }, { a: { bb: {} } }],
  ];

  it.each(cases)("merges %j with %j", (target, patch, expected) => {
    expect(apply(target, patch)).toEqual(expected);
  });
});

describe("mergePatch", () => {
  it("applies the RFC 7396 §3 example", () => {
    const target = {
      title: "Goodbye!",
      author: { givenName: "John", familyName: "Doe" },
      tags: ["example", "sample"],
      content: "This will be unchanged",
    };
    const patch = { title: "Hello!", phoneNumber: "+01-123-456-7890", author: { familyName: null }, tags: ["example"] };
    expect(mergePatch(target, patch).value).toEqual({
      title: "Hello!",
      author: { givenName: "John" },
      tags: ["example"],
      content: "This will be unchanged",
      phoneNumber: "+01-123-456-7890",
    });
  });

  it("keeps nulls inside arrays, which are replaced as values", () => {
    expect(mergePatch({ a: 1 }, { list: [null, { b: null }] }).value).toEqual({ a: 1, list: [null, { b: null }] });
  });

  it("leaves the inputs untouched", () => {
    const target = { a: { b: 1 } };
    const patch = { a: { c: 2 } };
    mergePatch(target, patch);
    expect(target).toEqual({ a: { b: 1 } });
    expect(patch).toEqual({ a: { c: 2 } });
  });

  it("counts set and removed members", () => {
    const result = mergePatch({ a: 1, b: { c: 2, d: 3 } }, { a: 5, b: { c: null, e: { f: 1, g: 2 } }, missing: null });
    expect(result.value).toEqual({ a: 5, b: { d: 3, e: { f: 1, g: 2 } } });
    expect(result.set).toBe(3);
    // Deleting an absent member is a no-op, so "missing" isn't counted.
    expect(result.removed).toBe(1);
  });

  it("treats __proto__ as an ordinary member", () => {
    const value = mergePatch({}, JSON.parse('{"__proto__": {"polluted": true}}')).value as Record<string, unknown>;
    expect(Object.hasOwn(value, "__proto__")).toBe(true);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.getPrototypeOf(value)).toBe(Object.prototype);
  });
});

describe("applyJsonMergePatch", () => {
  it("returns null until both inputs have content", () => {
    expect(applyJsonMergePatch("", '{"a": 1}')).toEqual({ ok: true, value: null });
    expect(applyJsonMergePatch('{"a": 1}', "  ")).toEqual({ ok: true, value: null });
  });

  it("pretty-prints the result with counts", () => {
    expect(merged(applyJsonMergePatch('{"a":1,"b":2}', '{"b":null,"c":3}'))).toEqual({
      json: '{\n  "a": 1,\n  "c": 3\n}',
      set: 1,
      removed: 1,
    });
  });

  it("names the input that isn't valid JSON", () => {
    expect(errorOf(applyJsonMergePatch("{a:1}", "{}"))).toMatch(/^Document: /);
    expect(errorOf(applyJsonMergePatch("{}", '{"a":}'))).toMatch(/^Merge patch: /);
  });
});
