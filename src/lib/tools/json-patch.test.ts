import { describe, expect, it } from "vitest";
import { applyJsonPatch, applyPatch, jsonEqual, parsePatch, type PatchResult } from "./json-patch";
import type { ToolResult } from "./result";

function errorOf(result: ToolResult<unknown>): string {
  if (result.ok) throw new Error("expected an error");
  return result.error;
}

function patched(result: ToolResult<PatchResult | null>): unknown {
  if (!result.ok) throw new Error(`expected ok, got: ${result.error}`);
  if (!result.value) throw new Error("expected a result, got null");
  return JSON.parse(result.value.json);
}

/** Applies a patch given as JS values and returns the patched document. */
function apply(document: unknown, patch: unknown): unknown {
  return patched(applyJsonPatch(JSON.stringify(document), JSON.stringify(patch)));
}

function applyError(document: unknown, patch: unknown): string {
  return errorOf(applyJsonPatch(JSON.stringify(document), JSON.stringify(patch)));
}

// The examples from RFC 6902 Appendix A.
describe("RFC 6902 Appendix A", () => {
  it("A.1 adds an object member", () => {
    expect(apply({ foo: "bar" }, [{ op: "add", path: "/baz", value: "qux" }])).toEqual({ baz: "qux", foo: "bar" });
  });

  it("A.2 adds an array element", () => {
    expect(apply({ foo: ["bar", "baz"] }, [{ op: "add", path: "/foo/1", value: "qux" }])).toEqual({ foo: ["bar", "qux", "baz"] });
  });

  it("A.3 removes an object member", () => {
    expect(apply({ baz: "qux", foo: "bar" }, [{ op: "remove", path: "/baz" }])).toEqual({ foo: "bar" });
  });

  it("A.4 removes an array element", () => {
    expect(apply({ foo: ["bar", "qux", "baz"] }, [{ op: "remove", path: "/foo/1" }])).toEqual({ foo: ["bar", "baz"] });
  });

  it("A.5 replaces a value", () => {
    expect(apply({ baz: "qux", foo: "bar" }, [{ op: "replace", path: "/baz", value: "boo" }])).toEqual({ baz: "boo", foo: "bar" });
  });

  it("A.6 moves a value", () => {
    const doc = { foo: { bar: "baz", waldo: "fred" }, qux: { corge: "grault" } };
    expect(apply(doc, [{ op: "move", from: "/foo/waldo", path: "/qux/thud" }])).toEqual({
      foo: { bar: "baz" },
      qux: { corge: "grault", thud: "fred" },
    });
  });

  it("A.7 moves an array element", () => {
    expect(apply({ foo: ["all", "grass", "cows", "eat"] }, [{ op: "move", from: "/foo/1", path: "/foo/3" }])).toEqual({
      foo: ["all", "cows", "eat", "grass"],
    });
  });

  it("A.8 passes a test", () => {
    const doc = { baz: "qux", foo: ["a", 2, "c"] };
    expect(
      apply(doc, [
        { op: "test", path: "/baz", value: "qux" },
        { op: "test", path: "/foo/1", value: 2 },
      ]),
    ).toEqual(doc);
  });

  it("A.9 fails a test", () => {
    expect(applyError({ baz: "qux" }, [{ op: "test", path: "/baz", value: "bar" }])).toBe(
      'Operation 0 (test "/baz") failed: test failed: expected "bar", found "qux".',
    );
  });

  it("A.10 adds a nested member object", () => {
    expect(apply({ foo: "bar" }, [{ op: "add", path: "/child", value: { grandchild: {} } }])).toEqual({
      foo: "bar",
      child: { grandchild: {} },
    });
  });

  it("A.11 ignores unrecognized members", () => {
    expect(apply({ foo: "bar" }, [{ op: "add", path: "/baz", value: "qux", xyz: 123 }])).toEqual({ foo: "bar", baz: "qux" });
  });

  it("A.12 refuses to add to a nonexistent target", () => {
    expect(applyError({ foo: "bar" }, [{ op: "add", path: "/baz/bat", value: "qux" }])).toBe(
      'Operation 0 (add "/baz/bat") failed: its parent doesn\'t exist: No member "baz" in the object at the root.',
    );
  });

  it("A.13 uses the last of duplicate op members, as JSON.parse does", () => {
    const result = applyJsonPatch('{"foo":"bar"}', '[{ "op": "add", "path": "/baz", "value": "qux", "op": "remove" }]');
    expect(errorOf(result)).toBe('Operation 0 (remove "/baz") failed: No member "baz" in the object at the root.');
  });

  it("A.14 unescapes ~ before comparing", () => {
    const doc = { "/": 9, "~1": 10 };
    expect(apply(doc, [{ op: "test", path: "/~01", value: 10 }])).toEqual(doc);
  });

  it("A.15 compares strings and numbers strictly", () => {
    expect(applyError({ "/": 9, "~1": 10 }, [{ op: "test", path: "/~01", value: "10" }])).toBe(
      'Operation 0 (test "/~01") failed: test failed: expected "10", found 10.',
    );
  });

  it("A.16 adds an array value", () => {
    expect(apply({ foo: ["bar"] }, [{ op: "add", path: "/foo/-", value: ["abc", "def"] }])).toEqual({ foo: ["bar", ["abc", "def"]] });
  });
});

describe("parsePatch", () => {
  it("requires an array of objects", () => {
    expect(errorOf(parsePatch({ op: "add" }))).toBe("A JSON Patch must be an array of operations, but got an object. Wrap a single operation in [ ].");
    expect(errorOf(parsePatch("add"))).toContain("but got a string");
    expect(errorOf(parsePatch([1]))).toBe('Operation 0 must be an object like {"op": "add", "path": "/a", "value": 1}.');
  });

  it("rejects missing or unknown ops", () => {
    expect(errorOf(parsePatch([{ path: "/a" }]))).toBe('Operation 0 has no "op"; expected one of add, remove, replace, move, copy, test.');
    expect(errorOf(parsePatch([{ op: "remove", path: "/a" }, { op: "merge", path: "/a" }]))).toBe(
      'Operation 1 has an unknown op "merge"; expected one of add, remove, replace, move, copy, test.',
    );
  });

  it("requires a valid path, and from for move and copy", () => {
    expect(errorOf(parsePatch([{ op: "remove" }]))).toBe('Operation 0 (remove) needs a "path" string.');
    expect(errorOf(parsePatch([{ op: "remove", path: "a" }]))).toContain('Operation 0 (remove) has an invalid "path": A JSON Pointer must be empty or start with "/"');
    expect(errorOf(parsePatch([{ op: "copy", path: "/a" }]))).toBe('Operation 0 (copy) needs a "from" string.');
    expect(errorOf(parsePatch([{ op: "move", from: "/a~2", path: "/b" }]))).toContain('Operation 0 (move) has an invalid "from"');
  });

  it("requires a value member for add, replace and test, but allows null", () => {
    expect(errorOf(parsePatch([{ op: "replace", path: "/a" }]))).toBe('Operation 0 (replace) needs a "value" member (null is allowed).');
    const parsed = parsePatch([{ op: "add", path: "/a", value: null }]);
    expect(parsed).toEqual({ ok: true, value: [{ op: "add", path: ["a"], value: null }] });
  });

  it("decodes pointers into tokens", () => {
    expect(parsePatch([{ op: "move", from: "/a~1b", path: "#/c%20d" }])).toEqual({
      ok: true,
      value: [{ op: "move", from: ["a/b"], path: ["c d"] }],
    });
  });
});

describe("applyPatch", () => {
  it("replaces or adds the whole document with an empty path", () => {
    expect(apply({ a: 1 }, [{ op: "replace", path: "", value: [1, 2] }])).toEqual([1, 2]);
    expect(apply({ a: 1 }, [{ op: "add", path: "", value: "x" }])).toBe("x");
  });

  it("refuses to remove the whole document", () => {
    expect(applyError({ a: 1 }, [{ op: "remove", path: "" }])).toContain("the whole document can't be removed");
  });

  it("replaces and removes only values that exist", () => {
    expect(applyError({ a: 1 }, [{ op: "replace", path: "/b", value: 2 }])).toBe('Operation 0 (replace "/b") failed: No member "b" in the object at the root.');
    expect(applyError({ a: [1] }, [{ op: "remove", path: "/a/1" }])).toContain("Index 1 is out of range");
    expect(applyError({ a: [1] }, [{ op: "remove", path: "/a/-" }])).toContain('"-" at "/a" refers to the element after the last one');
  });

  it("replaces array elements in place", () => {
    expect(apply({ a: [1, 2, 3] }, [{ op: "replace", path: "/a/1", value: "two" }])).toEqual({ a: [1, "two", 3] });
  });

  it("adds at the end index but not past it", () => {
    expect(apply({ a: [1] }, [{ op: "add", path: "/a/1", value: 2 }])).toEqual({ a: [1, 2] });
    expect(applyError({ a: [1] }, [{ op: "add", path: "/a/2", value: 2 }])).toBe(
      'Operation 0 (add "/a/2") failed: index 2 is past the end: the array at "/a" has 1 item, so the highest index you can add at is 1 (or use "-").',
    );
    expect(applyError({ a: [1] }, [{ op: "add", path: "/a/01", value: 2 }])).toContain('"01" must be an index like 0 or 12, or "-" to append');
  });

  it("can't add inside a scalar", () => {
    expect(applyError({ a: 1 }, [{ op: "add", path: "/a/b", value: 2 }])).toContain("the value at \"/a\" is a number, so nothing can be added inside it.");
    expect(applyError({ a: null }, [{ op: "add", path: "/a/b", value: 2 }])).toContain("the value at \"/a\" is null");
  });

  it("adding an existing member replaces it", () => {
    expect(apply({ a: 1 }, [{ op: "add", path: "/a", value: 2 }])).toEqual({ a: 2 });
  });

  it("copies deeply, so later changes don't affect the source", () => {
    const result = apply({ a: { b: [1] } }, [
      { op: "copy", from: "/a", path: "/c" },
      { op: "add", path: "/c/b/-", value: 2 },
    ]);
    expect(result).toEqual({ a: { b: [1] }, c: { b: [1, 2] } });
  });

  it("doesn't alias added values across operations", () => {
    const result = apply({}, [
      { op: "add", path: "/a", value: { n: 1 } },
      { op: "add", path: "/b", value: { n: 1 } },
      { op: "replace", path: "/a/n", value: 2 },
    ]);
    expect(result).toEqual({ a: { n: 2 }, b: { n: 1 } });
  });

  it("refuses to move a value into its own child", () => {
    expect(applyError({ a: { b: {} } }, [{ op: "move", from: "/a", path: "/a/b/c" }])).toContain(
      'a value can\'t be moved into one of its own children ("/a" contains "/a/b/c").',
    );
    expect(applyError({ a: 1 }, [{ op: "move", from: "", path: "/a" }])).toContain("can't be moved into one of its own children");
  });

  it("treats a move to the same place as a no-op", () => {
    expect(apply({ a: [1, 2] }, [{ op: "move", from: "/a/0", path: "/a/0" }])).toEqual({ a: [1, 2] });
  });

  it("reports a missing from", () => {
    expect(applyError({ a: 1 }, [{ op: "copy", from: "/x", path: "/y" }])).toBe(
      'Operation 0 (copy "/y") failed: "from" doesn\'t exist: No member "x" in the object at the root.',
    );
  });

  it("is atomic: a failing operation leaves the input untouched", () => {
    const doc = { a: [1, 2] };
    const result = applyPatch(doc, [
      { op: "remove", path: ["a", "0"] },
      { op: "test", path: ["a", "0"], value: 1 },
    ]);
    expect(errorOf(result)).toBe('Operation 1 (test "/a/0") failed: test failed: expected 1, found 2.');
    expect(doc).toEqual({ a: [1, 2] });
  });

  it("creates __proto__ as an ordinary member", () => {
    const result = apply({}, [{ op: "add", path: "/__proto__", value: { polluted: true } }]) as Record<string, unknown>;
    expect(Object.hasOwn(result, "__proto__")).toBe(true);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.getPrototypeOf(result)).toBe(Object.prototype);
  });
});

describe("jsonEqual", () => {
  it("ignores object member order but not array order", () => {
    expect(jsonEqual({ a: 1, b: [1, 2] }, { b: [1, 2], a: 1 })).toBe(true);
    expect(jsonEqual([1, 2], [2, 1])).toBe(false);
  });

  it("distinguishes types", () => {
    expect(jsonEqual(1, "1")).toBe(false);
    expect(jsonEqual(null, {})).toBe(false);
    expect(jsonEqual([], {})).toBe(false);
    expect(jsonEqual({ a: undefined }, { b: undefined })).toBe(false);
    expect(jsonEqual(1.0, 1)).toBe(true);
  });
});

describe("applyJsonPatch", () => {
  it("returns null until both inputs are present", () => {
    expect(applyJsonPatch("", "[]")).toEqual({ ok: true, value: null });
    expect(applyJsonPatch("{}", "  ")).toEqual({ ok: true, value: null });
  });

  it("labels JSON syntax errors with the input they came from", () => {
    expect(errorOf(applyJsonPatch("{", "[]"))).toMatch(/^Document: /);
    expect(errorOf(applyJsonPatch("{}", "[{]"))).toMatch(/^Patch: .*\(line 1, column \d+\)$/);
  });

  it("pretty-prints the result and counts operations", () => {
    expect(applyJsonPatch('{"a":1}', '[{"op":"replace","path":"/a","value":2}]')).toEqual({
      ok: true,
      value: { json: '{\n  "a": 2\n}', applied: 1 },
    });
  });

  it("applies an empty patch as a no-op", () => {
    expect(applyJsonPatch('{"a":1}', "[]")).toEqual({ ok: true, value: { json: '{\n  "a": 1\n}', applied: 0 } });
  });
});
