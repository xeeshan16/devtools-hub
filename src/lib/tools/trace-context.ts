import { err, ok, type ToolResult } from "./result";

/** One `key=value` member of a `tracestate` header, leftmost (most recent) first. */
export type TraceStateEntry = {
  key: string;
  value: string;
};

export type TraceContextResult = {
  version: string;
  traceId: string;
  /** The caller's span id; the specification calls this field parent-id. */
  parentId: string;
  /** The two flag digits as written. */
  flags: string;
  sampled: boolean;
  /** The random-trace-id flag, which the Level 2 draft adds. */
  random: boolean;
  /** Well-formed tracestate members, with repeated headers combined in order. */
  state: TraceStateEntry[];
  /** Mistakes receivers may act on, and parts they ignore. */
  warnings: string[];
};

const EXAMPLE = "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01";
const PREFIX = /^(?:[<>]\s*)?(traceparent|tracestate)\s*:\s*/i;
/** Any other line of a pasted request: curl -v output, a header or the request line. */
const OTHER_LINE = /^[<>*]|^[\w-]+\s*:(?:\s|$)|\sHTTP\/\d/;

const SAMPLED = 0x01;
const RANDOM = 0x02;

const MAX_MEMBERS = 32;
const MIN_PROPAGATED = 512;

/** Level 1 (the Recommendation): a simple key, or tenant@system. */
const KEY_LEVEL_1 = /^(?:[a-z][a-z0-9_\-*/]{0,255}|[a-z0-9][a-z0-9_\-*/]{0,240}@[a-z][a-z0-9_\-*/]{0,13})$/;
/** Level 2 (draft): a superset that may start with a digit and use @ anywhere. */
const KEY_LEVEL_2 = /^[a-z0-9][a-z0-9_\-*/@]{0,255}$/;
/** Printable ASCII except comma and equals, not ending in a space. */
const STATE_VALUE = /^[\x20-\x2b\x2d-\x3c\x3e-\x7e]{0,255}[\x21-\x2b\x2d-\x3c\x3e-\x7e]$/;

/**
 * Parses a W3C `traceparent` header and any `tracestate` headers sent with it
 * (https://www.w3.org/TR/trace-context/). Header names and curl -v markers are
 * optional, and other request lines are skipped, so a whole request can be
 * pasted. An invalid traceparent is an error, because receivers ignore it and
 * start a new trace; tracestate problems are warnings, because they never
 * affect the traceparent.
 */
export function parseTraceContext(input: string): ToolResult<TraceContextResult | null> {
  const parents: string[] = [];
  const states: string[] = [];
  for (const raw of input.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === "") continue;
    const prefix = PREFIX.exec(line);
    if (prefix) {
      const value = line.slice(prefix[0].length);
      (prefix[1].toLowerCase() === "traceparent" ? parents : states).push(value);
    } else if (!OTHER_LINE.test(line)) {
      // A traceparent never contains "=", and every tracestate member does.
      (line.includes("=") ? states : parents).push(line);
    }
  }

  if (parents.length === 0) {
    if (states.length > 0) return err("tracestate only has meaning next to a traceparent; receivers discard it on its own.");
    if (input.trim() === "") return ok(null);
    return err(`No traceparent found. One looks like: ${EXAMPLE}`);
  }
  if (parents.length > 1) {
    return err(`Found ${parents.length} traceparent values; a request carries exactly one.`);
  }

  const parent = parseTraceparent(parents[0]);
  if (!parent.ok) return parent;

  const warnings: string[] = [];
  const { version, flags } = parent.value;
  if (version !== "00") {
    warnings.push(
      `Version ${version} is newer than 00, the only published version; only the fields version 00 defines are read.`,
    );
  }
  const bits = parseInt(flags, 16);
  if ((bits & ~(SAMPLED | RANDOM)) !== 0) {
    warnings.push(`Flags ${flags} set bits with no defined meaning; senders must leave them zero.`);
  }

  return ok({
    ...parent.value,
    sampled: (bits & SAMPLED) !== 0,
    random: (bits & RANDOM) !== 0,
    state: parseTracestate(states, warnings),
    warnings,
  });
}

type Traceparent = Pick<TraceContextResult, "version" | "traceId" | "parentId" | "flags">;

function parseTraceparent(value: string): ToolResult<Traceparent> {
  const fields = value.split("-");
  if (fields.length < 4) {
    return err(
      `A traceparent has four fields separated by dashes (version, trace id, parent id, flags); found ${fields.length}. Example: ${EXAMPLE}`,
    );
  }

  const [version, traceId, parentId, flags] = fields;
  const checks: [label: string, field: string, length: number][] = [
    ["version", version, 2],
    ["trace id", traceId, 32],
    ["parent id", parentId, 16],
    ["flags", flags, 2],
  ];
  for (const [label, field, length] of checks) {
    if (!/^[0-9a-f]*$/i.test(field)) return err(`The ${label} "${field}" is not hexadecimal.`);
    if (field.length !== length) {
      return err(`The ${label} must be ${length} hex digits; "${field}" has ${field.length}.`);
    }
    if (field !== field.toLowerCase()) {
      return err(`The ${label} must use lowercase hex; receivers reject "${field}".`);
    }
  }

  if (version === "ff") return err("Version ff is forbidden, so receivers ignore this traceparent.");
  if (/^0+$/.test(traceId)) return err("An all-zero trace id is invalid, so receivers ignore this traceparent.");
  if (/^0+$/.test(parentId)) return err("An all-zero parent id is invalid, so receivers ignore this traceparent.");
  // Later versions may append fields; version 00 is exactly these four.
  if (version === "00" && fields.length > 4) {
    return err(`Version 00 has exactly four fields; found ${fields.length}.`);
  }

  return ok({ version, traceId, parentId, flags });
}

/** Collects the well-formed members and appends a warning for each problem. */
function parseTracestate(headers: string[], warnings: string[]): TraceStateEntry[] {
  // Repeated headers are one list, combined in order. Empty members are allowed.
  const combined = headers.join(",");
  const members = combined
    .split(",")
    .map((member) => member.trim())
    .filter((member) => member !== "");

  const entries: TraceStateEntry[] = [];
  const seen = new Set<string>();
  let malformed = false;

  for (const member of members) {
    const eq = member.indexOf("=");
    if (eq === -1) {
      malformed = true;
      warnings.push(`tracestate member "${member}" is not a key=value pair.`);
      continue;
    }
    const key = member.slice(0, eq);
    const value = member.slice(eq + 1);

    if (!KEY_LEVEL_2.test(key)) {
      malformed = true;
      warnings.push(
        `tracestate key "${key}" is invalid: keys start with a lowercase letter or digit and use only a-z, 0-9, _ - * / and @, up to 256 characters.`,
      );
      continue;
    }
    if (!STATE_VALUE.test(value)) {
      malformed = true;
      warnings.push(
        `tracestate value for "${key}" is invalid: values are 1 to 256 printable ASCII characters without commas or equals signs.`,
      );
      continue;
    }
    if (!KEY_LEVEL_1.test(key)) {
      warnings.push(`tracestate key "${key}" is only valid in the Level 2 draft; Level 1 parsers may reject it.`);
    }
    if (seen.has(key)) {
      malformed = true;
      warnings.push(`tracestate key "${key}" appears more than once; only one entry per key is allowed.`);
    }
    seen.add(key);
    entries.push({ key, value });
  }

  if (members.length > MAX_MEMBERS) {
    malformed = true;
    warnings.push(`tracestate has ${members.length} members; the maximum is ${MAX_MEMBERS}.`);
  }
  if (malformed) {
    warnings.push("Receivers may discard the whole tracestate when part of it is invalid. The traceparent still applies.");
  }
  if (combined.length > MIN_PROPAGATED) {
    warnings.push(
      `tracestate is ${combined.length} characters; services are only expected to propagate ${MIN_PROPAGATED}, so entries may be dropped along the way.`,
    );
  }
  return entries;
}
