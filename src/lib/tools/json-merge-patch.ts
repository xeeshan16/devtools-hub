import { locateJsonError } from "./json-formatter";
import { err, messageOf, ok, type ToolResult } from "./result";

export type MergePatchResult = {
  /** The merged document, pretty-printed with two-space indentation. */
  json: string;
  /** Members the patch set or replaced (a nested object counts its leaves). */
  set: number;
  /** Members a null in the patch removed; nulls for absent members don't count. */
  removed: number;
};

type Counts = { set: number; removed: number };

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** Sets an own member without triggering the `__proto__` setter. */
function setMember(target: Record<string, unknown>, key: string, value: unknown): void {
  Object.defineProperty(target, key, { value, writable: true, enumerable: true, configurable: true });
}

function clone<T>(value: T): T {
  // JSON values only, and JSON.parse creates "__proto__" as an own member.
  return value === undefined ? value : JSON.parse(JSON.stringify(value));
}

/**
 * The RFC 7396 §2 MergePatch function, mutating `target` (already a copy).
 * Recursing into a member the target lacks merges into a fresh {}, so nulls
 * in a newly added object are dropped. Arrays are values, not patches, so
 * nulls inside them are kept.
 */
function merge(target: unknown, patch: unknown, counts: Counts): unknown {
  if (!isObject(patch)) {
    counts.set++;
    return patch;
  }
  const result: Record<string, unknown> = isObject(target) ? target : {};
  for (const [name, value] of Object.entries(patch)) {
    if (value === null) {
      if (Object.hasOwn(result, name)) {
        delete result[name];
        counts.removed++;
      }
    } else {
      const current = Object.hasOwn(result, name) ? result[name] : undefined;
      setMember(result, name, merge(current, value, counts));
    }
  }
  return result;
}

/**
 * Applies a JSON Merge Patch (RFC 7396 §2) to a copy of `target`. An object
 * patch is merged member by member, where null removes a member and nested
 * objects merge recursively; any other patch (an array, string, number,
 * boolean or null) replaces the target outright.
 */
export function mergePatch(target: unknown, patch: unknown): { value: unknown; set: number; removed: number } {
  const counts: Counts = { set: 0, removed: 0 };
  const value = merge(clone(target), clone(patch), counts);
  return { value, ...counts };
}

function parseJson(label: string, input: string): ToolResult<unknown> {
  try {
    return ok(JSON.parse(input));
  } catch (e) {
    return err(`${label}: ${locateJsonError(input, messageOf(e, "Invalid JSON"))}`);
  }
}

/** Parses a document and a merge patch and merges one into the other. Either input empty yields null. */
export function applyJsonMergePatch(documentJson: string, patchJson: string): ToolResult<MergePatchResult | null> {
  if (!documentJson.trim() || !patchJson.trim()) return ok(null);

  const document = parseJson("Document", documentJson);
  if (!document.ok) return document;
  const patch = parseJson("Merge patch", patchJson);
  if (!patch.ok) return patch;

  const { value, set, removed } = mergePatch(document.value, patch.value);
  return ok({ json: JSON.stringify(value, null, 2), set, removed });
}
