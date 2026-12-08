import type { ToolContent } from "@/content/types";

export const jsonMergePatchContent: ToolContent = {
  howToUse: [
    "Paste a JSON document on the left and a JSON Merge Patch on the right. The patch looks like the document itself, listing only what changes, and the merged result appears below as you type.",
    "Members in the patch overwrite the same members in the document, nested objects merge recursively, and a member set to null is removed. Arrays and other non-object values replace the target wholesale.",
    "The footer counts the members the patch set and the ones it removed, so you can spot a null that deleted more than you meant or a key that didn't match.",
  ],
  examples: [
    {
      title: "Change and add members",
      input: '{"a": "b"}  ·  {"a": "c", "d": "e"}',
      output: '{"a": "c", "d": "e"}',
    },
    {
      title: "Remove a member with null",
      input: '{"a": "b", "b": "c"}  ·  {"a": null}',
      output: '{"b": "c"}',
    },
    {
      title: "Merge a nested object",
      note: "Only the listed nested members change; the rest are kept.",
      input: '{"author": {"givenName": "John", "familyName": "Doe"}}  ·  {"author": {"familyName": null}}',
      output: '{"author": {"givenName": "John"}}',
    },
    {
      title: "Arrays are replaced, not merged",
      input: '{"tags": ["example", "sample"]}  ·  {"tags": ["example"]}',
      output: '{"tags": ["example"]}',
    },
  ],
  faq: [
    {
      question: "What is JSON Merge Patch?",
      answer:
        "JSON Merge Patch, defined in RFC 7396, describes changes to a JSON document with a partial document of the same shape: members in the patch replace members in the target, nested objects merge recursively and null deletes a member. HTTP APIs accept it with PATCH and the media type application/merge-patch+json, and Kubernetes supports it with kubectl patch --type=merge.",
    },
    {
      question: "How do I set a value to null with a merge patch?",
      answer:
        "You can't: null in a merge patch always means remove the member. If an API needs explicit nulls, use JSON Patch (RFC 6902) with a replace or add operation whose value is null, or agree on a different representation such as an empty string.",
    },
    {
      question: "Why did my array lose its other elements?",
      answer:
        "A merge patch only merges objects. Any array in the patch replaces the target array entirely, so to append one item you send the full new array. JSON Patch can insert or remove single elements by index instead.",
    },
    {
      question: "What happens if the patch isn't an object?",
      answer:
        "Any patch that isn't an object, such as an array, a string, a number or null, replaces the whole document. Likewise, if the patch has an object where the document has a string or array, that member becomes a new object built from the patch, with its null members dropped.",
    },
    {
      question: "Should I use JSON Merge Patch or JSON Patch?",
      answer:
        "Merge Patch is easier to read and write and is a good fit for updating a few fields of a resource. JSON Patch is a list of explicit operations that can set nulls, insert into or remove from arrays, move or copy values and guard the change with a test precondition, at the cost of being more verbose.",
    },
  ],
};
