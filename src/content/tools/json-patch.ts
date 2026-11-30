import type { ToolContent } from "@/content/types";

export const jsonPatchContent: ToolContent = {
  howToUse: [
    "Paste a JSON document on the left and a JSON Patch on the right. The patch is an array of operations such as add, remove, replace, move, copy and test, and the patched document appears below as you type.",
    "Operations run in order, each against the result of the one before. A patch is all or nothing: if any operation fails, for example because its path doesn't exist or a test doesn't match, nothing is applied and the error names the operation by its zero-based index.",
    "Paths are JSON Pointers (RFC 6901). Use the JSON Pointer Tester to find the exact path to a value, and remember that - as the last token of an add path appends to an array.",
  ],
  examples: [
    {
      title: "Add a member",
      input: '{"foo": "bar"}  ·  [{"op": "add", "path": "/baz", "value": "qux"}]',
      output: '{"foo": "bar", "baz": "qux"}',
    },
    {
      title: "Append to an array",
      note: "The - token is the slot after the last element.",
      input: '{"tags": ["a"]}  ·  [{"op": "add", "path": "/tags/-", "value": "b"}]',
      output: '{"tags": ["a", "b"]}',
    },
    {
      title: "Move an array element",
      note: "The element is removed first, then inserted at the target index.",
      input: '{"foo": ["all", "grass", "cows", "eat"]}  ·  [{"op": "move", "from": "/foo/1", "path": "/foo/3"}]',
      output: '{"foo": ["all", "cows", "eat", "grass"]}',
    },
    {
      title: "Guard with test",
      note: "A failing test aborts the whole patch, which makes it a cheap precondition.",
      input: '{"version": 3}  ·  [{"op": "test", "path": "/version", "value": 2}, {"op": "replace", "path": "/version", "value": 4}]',
      output: 'Error: Operation 0 (test "/version") failed: test failed: expected 2, found 3.',
    },
  ],
  faq: [
    {
      question: "What is JSON Patch?",
      answer:
        "JSON Patch, defined in RFC 6902, is a JSON format for describing changes to a JSON document as a list of operations. Each operation has an op, a path written as a JSON Pointer and, depending on the op, a value or a from path. HTTP APIs accept it with PATCH and the media type application/json-patch+json, and Kubernetes uses it for kubectl patch --type=json.",
    },
    {
      question: "What's the difference between add and replace?",
      answer:
        "replace requires the target to exist and overwrites it. add creates the target: on an object it sets the member, replacing it if it already exists, and on an array it inserts at the index and shifts later elements right instead of overwriting. Adding at index n of an array with n elements, or at -, appends.",
    },
    {
      question: "Why did my whole patch fail when only one operation was wrong?",
      answer:
        "RFC 6902 makes a patch atomic: if any operation fails, the document must be left unchanged. This tool works on a copy and only shows a result when every operation succeeded. The error names the failing operation by its zero-based index so you can fix it.",
    },
    {
      question: "How does test compare values?",
      answer:
        "Strictly by JSON type and value: the string \"10\" doesn't equal the number 10, arrays must have the same elements in the same order, and objects must have the same members with equal values, in any order. Numbers compare by value, so 1.0 equals 1.",
    },
    {
      question: "How is JSON Patch different from JSON Merge Patch?",
      answer:
        "JSON Merge Patch (RFC 7396) is a partial document that is merged into the target, with null meaning delete. It is simpler to write but can't set a value to null, insert into an array or express a precondition. JSON Patch is a list of explicit operations that can do all three.",
    },
  ],
};
