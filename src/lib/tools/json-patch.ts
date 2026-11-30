import { locateJsonError } from "./json-formatter";
import { formatPointer, jsonType, parsePointer, resolvePointer } from "./json-pointer";
import { err, messageOf, ok, type ToolResult } from "./result";

export const PATCH_OPS = ["add", "remove", "replace", "move", "copy", "test"] as const;
export type PatchOpName = (typeof PATCH_OPS)[number];

export type PatchOperation = {
  op: PatchOpName;
  /** Target location, as unescaped reference tokens. */
  path: string[];
  /** Source location for move and copy. */
  from?: string[];
  /** Operand for add, replace and test. */
  value?: unknown;
};

export type PatchResult = {
  /** The patched document, pretty-printed with two-space indentation. */
  json: string;
  /** Number of operations applied (all of them, since a patch is atomic). */
  applied: number;
};

const ARRAY_INDEX = /^(0|[1-9][0-9]*)$/;

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function describe(op: { op: string; path: string[] }, index: number): string {
  return `Operation ${index} (${op.op} "${formatPointer(op.path)}")`;
}

/**
 * Validates a parsed JSON Patch document (RFC 6902 §3–4): an array of objects,
 * each with a known "op", a "path" pointer, "from" for move and copy, and a
 * "value" member for add, replace and test. Unknown members are ignored, as
 * the RFC requires. Operation indexes in messages are zero-based.
 */
export function parsePatch(patch: unknown): ToolResult<PatchOperation[]> {
  if (!Array.isArray(patch)) {
    return err(`A JSON Patch must be an array of operations, but got ${jsonType(patch) === "object" ? "an object" : `a ${jsonType(patch)}`}. Wrap a single operation in [ ].`);
  }

  const operations: PatchOperation[] = [];
  for (const [index, raw] of patch.entries()) {
    if (!isObject(raw)) {
      return err(`Operation ${index} must be an object like {"op": "add", "path": "/a", "value": 1}.`);
    }
    const { op } = raw;
    if (typeof op !== "string" || !(PATCH_OPS as readonly string[]).includes(op)) {
      return err(`Operation ${index} has ${op === undefined ? "no \"op\"" : `an unknown op ${JSON.stringify(op)}`}; expected one of ${PATCH_OPS.join(", ")}.`);
    }
    if (typeof raw.path !== "string") {
      return err(`Operation ${index} (${op}) needs a "path" string.`);
    }
    const path = parsePointer(raw.path);
    if (!path.ok) return err(`Operation ${index} (${op}) has an invalid "path": ${path.error}`);

    const operation: PatchOperation = { op: op as PatchOpName, path: path.value };

    if (op === "move" || op === "copy") {
      if (typeof raw.from !== "string") {
        return err(`Operation ${index} (${op}) needs a "from" string.`);
      }
      const from = parsePointer(raw.from);
      if (!from.ok) return err(`Operation ${index} (${op}) has an invalid "from": ${from.error}`);
      operation.from = from.value;
    }

    if (op === "add" || op === "replace" || op === "test") {
      // `"value": null` is a legitimate operand, so check presence, not truthiness.
      if (!Object.hasOwn(raw, "value")) {
        return err(`Operation ${index} (${op}) needs a "value" member (null is allowed).`);
      }
      operation.value = raw.value;
    }

    operations.push(operation);
  }
  return ok(operations);
}

/** RFC 6902 §4.6 equality: same type, numbers by value, objects ignoring member order. */
export function jsonEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((item, i) => jsonEqual(item, b[i]));
  }
  if (isObject(a) && isObject(b)) {
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every((key) => Object.hasOwn(b, key) && jsonEqual(a[key], b[key]));
  }
  return false;
}

function clone<T>(value: T): T {
  // JSON values only, and JSON.parse creates "__proto__" as an own member.
  return value === undefined ? value : JSON.parse(JSON.stringify(value));
}

/** Sets an own member without triggering the `__proto__` setter. */
function setMember(target: Record<string, unknown>, key: string, value: unknown): void {
  Object.defineProperty(target, key, { value, writable: true, enumerable: true, configurable: true });
}

type Mutation = ToolResult<unknown>;

/** Adds `value` at `path` and returns the new document root. */
function add(document: unknown, path: string[], value: unknown): Mutation {
  if (path.length === 0) return ok(value);

  const parentTokens = path.slice(0, -1);
  const parent = resolvePointer(document, parentTokens);
  if (!parent.ok) return err(`its parent doesn't exist: ${parent.error}`);

  const token = path[path.length - 1];
  const container = parent.value;
  const at = parentTokens.length === 0 ? "the root" : `"${formatPointer(parentTokens)}"`;

  if (Array.isArray(container)) {
    if (token === "-") {
      container.push(value);
      return ok(document);
    }
    if (!ARRAY_INDEX.test(token)) {
      return err(`the value at ${at} is an array, so "${token}" must be an index like 0 or 12, or "-" to append.`);
    }
    const index = Number(token);
    if (index > container.length) {
      return err(`index ${index} is past the end: the array at ${at} has ${container.length} item${container.length === 1 ? "" : "s"}, so the highest index you can add at is ${container.length} (or use "-").`);
    }
    container.splice(index, 0, value);
    return ok(document);
  }
  if (isObject(container)) {
    setMember(container, token, value);
    return ok(document);
  }
  return err(`the value at ${at} is ${jsonType(container) === "null" ? "null" : `a ${jsonType(container)}`}, so nothing can be added inside it.`);
}

/** Removes the value at `path`, which must exist, and returns the new root. */
function remove(document: unknown, path: string[]): Mutation {
  if (path.length === 0) return err("the whole document can't be removed; use replace with path \"\" instead.");

  const target = resolvePointer(document, path);
  if (!target.ok) return target;

  // The target exists, so its parent is an array with a valid index or an object with the member.
  const container = resolvePointer(document, path.slice(0, -1));
  if (!container.ok) return container;
  const token = path[path.length - 1];
  if (Array.isArray(container.value)) {
    container.value.splice(Number(token), 1);
  } else {
    delete (container.value as Record<string, unknown>)[token];
  }
  return ok(document);
}

function isProperPrefix(prefix: string[], path: string[]): boolean {
  return prefix.length < path.length && prefix.every((token, i) => token === path[i]);
}

function applyOne(document: unknown, operation: PatchOperation): Mutation {
  const { op, path, from = [] } = operation;
  switch (op) {
    case "add":
      return add(document, path, clone(operation.value));
    case "remove":
      return remove(document, path);
    case "replace": {
      const target = resolvePointer(document, path);
      if (!target.ok) return target;
      if (path.length === 0) return ok(clone(operation.value));
      // The target exists, so the parent is an array with a valid index or an object with the member.
      const container = resolvePointer(document, path.slice(0, -1));
      if (!container.ok) return container;
      const token = path[path.length - 1];
      if (Array.isArray(container.value)) {
        container.value[Number(token)] = clone(operation.value);
      } else {
        setMember(container.value as Record<string, unknown>, token, clone(operation.value));
      }
      return ok(document);
    }
    case "move": {
      if (isProperPrefix(from, path)) {
        return err(`a value can't be moved into one of its own children ("${formatPointer(from)}" contains "${formatPointer(path)}").`);
      }
      const source = resolvePointer(document, from);
      if (!source.ok) return err(`"from" doesn't exist: ${source.error}`);
      if (from.length === path.length && from.every((token, i) => token === path[i])) return ok(document);
      // from is not the root here: the root is a proper prefix of every other path.
      const removed = remove(document, from);
      if (!removed.ok) return removed;
      return add(removed.value, path, source.value);
    }
    case "copy": {
      const source = resolvePointer(document, from);
      if (!source.ok) return err(`"from" doesn't exist: ${source.error}`);
      return add(document, path, clone(source.value));
    }
    case "test": {
      const target = resolvePointer(document, path);
      if (!target.ok) return target;
      if (!jsonEqual(target.value, operation.value)) {
        return err(`test failed: expected ${JSON.stringify(operation.value)}, found ${JSON.stringify(target.value)}.`);
      }
      return ok(document);
    }
  }
}

/**
 * Applies operations in order to a copy of `document`. A patch is atomic
 * (RFC 6902 §5): if any operation fails, the error names it and the original
 * document is left untouched.
 */
export function applyPatch(document: unknown, operations: readonly PatchOperation[]): ToolResult<unknown> {
  let current = clone(document);
  for (const [index, operation] of operations.entries()) {
    const result = applyOne(current, operation);
    if (!result.ok) return err(`${describe(operation, index)} failed: ${result.error}`);
    current = result.value;
  }
  return ok(current);
}

function parseJson(label: string, input: string): ToolResult<unknown> {
  try {
    return ok(JSON.parse(input));
  } catch (e) {
    return err(`${label}: ${locateJsonError(input, messageOf(e, "Invalid JSON"))}`);
  }
}

/** Parses a document and a patch and applies one to the other. Either input empty yields null. */
export function applyJsonPatch(documentJson: string, patchJson: string): ToolResult<PatchResult | null> {
  if (!documentJson.trim() || !patchJson.trim()) return ok(null);

  const document = parseJson("Document", documentJson);
  if (!document.ok) return document;
  const patch = parseJson("Patch", patchJson);
  if (!patch.ok) return patch;

  const operations = parsePatch(patch.value);
  if (!operations.ok) return operations;

  const result = applyPatch(document.value, operations.value);
  if (!result.ok) return result;

  return ok({ json: JSON.stringify(result.value, null, 2), applied: operations.value.length });
}
