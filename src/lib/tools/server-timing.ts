import { ok, type ToolResult } from "./result";

/** A parameter other than dur or desc, which browsers ignore. */
export type ServerTimingParam = {
  /** Parameter name, lowercased; parameter names are case-insensitive. */
  name: string;
  /** The value with quotes and escapes removed, or null when the parameter has no value. */
  value: string | null;
};

export type ServerTimingMetric = {
  /** The metric name as written, e.g. db or cache. */
  name: string;
  /** The dur parameter in milliseconds, or null when there is none. Browsers report a missing or invalid dur as 0. */
  duration: number | null;
  /** The desc parameter, or null when there is none. Browsers report a missing desc as "". */
  description: string | null;
  /** Any other parameters, in the order they were written. */
  otherParams: ServerTimingParam[];
};

export type ServerTimingResult = {
  metrics: ServerTimingMetric[];
  /** Sum of every dur. Metrics can overlap or nest, so this is not the response time. */
  totalDuration: number;
  /** The largest dur, or 0 when no metric has one. */
  maxDuration: number;
  warnings: string[];
};

const PREFIX = /^(?:[<>]\s*)?server-timing\s*:\s*/i;
const TOKEN = /^[!#$%&'*+\-.^_`|~\dA-Za-z]+$/;
/** The number formats JavaScript's parseFloat accepts in full, which is what browsers use for dur. */
const NUMBER = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;

/**
 * Parses `Server-Timing` headers (W3C Server Timing) into metrics with their
 * duration in milliseconds and description. Several lines, each optionally
 * prefixed with the header name or curl -v markers, are combined the way a
 * browser combines repeated header fields. Follows the browser processing
 * model: the first dur and desc of a metric win, an invalid dur reads as 0,
 * and other parameters are ignored; each of those cases gets a warning.
 */
export function parseServerTiming(input: string): ToolResult<ServerTimingResult | null> {
  const lines = input
    .split(/\r?\n/)
    .map((line) => line.trim().replace(PREFIX, ""))
    .filter((line) => line !== "");
  if (lines.length === 0) return ok(null);

  const warnings: string[] = [];
  const metrics: ServerTimingMetric[] = [];
  for (const entry of lines.flatMap((line) => splitOutsideQuotes(line, ","))) {
    const metric = readMetric(entry.trim(), warnings);
    if (metric) metrics.push(metric);
  }

  const seen = new Map<string, number>();
  for (const { name } of metrics) seen.set(name, (seen.get(name) ?? 0) + 1);
  for (const [name, count] of seen) {
    if (count > 1) {
      warnings.push(`The metric ${name} appears ${count} times; browsers keep every entry, so tools that key metrics by name may show only one.`);
    }
  }

  const durations = metrics.map((m) => m.duration ?? 0);
  return ok({
    metrics,
    totalDuration: durations.reduce((sum, d) => sum + d, 0),
    maxDuration: durations.reduce((max, d) => Math.max(max, d), 0),
    warnings,
  });
}

function readMetric(entry: string, warnings: string[]): ServerTimingMetric | null {
  if (entry === "") return null;
  const parts = splitOutsideQuotes(entry, ";");
  const name = parts[0].trim();
  if (name === "") {
    warnings.push(`"${entry}" has no metric name, so browsers ignore it. A metric starts with its name, e.g. db;dur=53.`);
    return null;
  }
  if (!TOKEN.test(name)) {
    warnings.push(`The metric name "${name}" is not a valid token; names may only contain letters, digits and !#$%&'*+-.^_\`|~.`);
  }

  const metric: ServerTimingMetric = { name, duration: null, description: null, otherParams: [] };
  let hasDur = false;
  let hasDesc = false;
  for (const raw of parts.slice(1)) {
    const part = raw.trim();
    if (part === "") continue;
    const eq = part.indexOf("=");
    const paramName = (eq === -1 ? part : part.slice(0, eq)).trim().toLowerCase();
    const rawValue = eq === -1 ? null : part.slice(eq + 1).trim();
    const value = rawValue === null ? null : readValue(rawValue, name, paramName, warnings);

    if (paramName === "dur") {
      if (hasDur) {
        warnings.push(`${name} has more than one dur; browsers use the first.`);
        continue;
      }
      hasDur = true;
      if (value === null || !NUMBER.test(value)) {
        warnings.push(`${name} has dur=${value ?? ""}, which is not a number of milliseconds; browsers report it as 0.`);
        metric.duration = 0;
      } else {
        metric.duration = Number(value);
        if (metric.duration < 0) warnings.push(`${name} has a negative duration (${value} ms).`);
      }
    } else if (paramName === "desc") {
      if (hasDesc) {
        warnings.push(`${name} has more than one desc; browsers use the first.`);
        continue;
      }
      hasDesc = true;
      metric.description = value ?? "";
    } else {
      metric.otherParams.push({ name: paramName, value });
      warnings.push(`${name} has a ${paramName} parameter; browsers ignore everything except dur and desc.`);
    }
  }
  return metric;
}

/** Unquotes a parameter value, warning about values that need quotes or lack a closing one. */
function readValue(raw: string, metric: string, param: string, warnings: string[]): string {
  if (!raw.startsWith('"')) {
    if (raw !== "" && !TOKEN.test(raw)) {
      warnings.push(`The ${param} value of ${metric} ("${raw}") contains spaces or separators, so it must be in double quotes.`);
    }
    return raw;
  }
  let value = "";
  for (let i = 1; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === "\\" && i + 1 < raw.length) {
      value += raw[++i];
    } else if (ch === '"') {
      if (i < raw.length - 1) warnings.push(`The ${param} value of ${metric} has text after its closing quote, which is ignored.`);
      return value;
    } else {
      value += ch;
    }
  }
  warnings.push(`The ${param} value of ${metric} has no closing quote.`);
  return value;
}

/** Splits on a separator that is outside double-quoted strings. */
function splitOutsideQuotes(text: string, separator: string): string[] {
  const parts: string[] = [];
  let start = 0;
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === "\\") i++;
      else if (ch === '"') inQuotes = false;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === separator) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts;
}
