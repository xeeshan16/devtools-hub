import { err, ok, type ToolResult } from "./result";

/** One range-spec of a bytes range-set (RFC 9110 §14.1.1). */
export type ByteRangeSpec =
  | {
      kind: "int";
      /** Offset of the first byte, counted from 0. */
      first: number;
      /** Offset of the last byte, inclusive, or null for "to the end", as in 500-. */
      last: number | null;
    }
  | {
      kind: "suffix";
      /** How many bytes from the end, as in -500. */
      length: number;
    };

/** A range-spec resolved against the representation's length. */
export type ResolvedByteRange = {
  /** Offset of the first byte sent. */
  start: number;
  /** Offset of the last byte sent, inclusive. */
  end: number;
  /** Number of bytes in the range. */
  length: number;
  /** The Content-Range value for this range, e.g. bytes 0-499/1234. */
  contentRange: string;
};

export type RangeEntry = {
  /** The range-spec as written, without surrounding whitespace. */
  text: string;
  spec: ByteRangeSpec;
  /** A plain-language reading of the range-spec, independent of any length. */
  meaning: string;
  /**
   * The bytes this range selects once the length is known. Null when no
   * length was given, or when the range is unsatisfiable and the server drops it.
   */
  resolved: ResolvedByteRange | null;
};

/** The response a server following RFC 9110 §14 sends, given the length. */
export type RangeResponse =
  | {
      /** 206 Partial Content with one range. */
      status: 206;
      multipart: false;
      contentRange: string;
      /** Bytes in the response body. */
      bodyBytes: number;
    }
  | {
      /** 206 Partial Content with several ranges, as multipart/byteranges. */
      status: 206;
      multipart: true;
      /** Bytes of content across all parts, not counting the multipart framing. */
      bodyBytes: number;
    }
  | {
      /** 416 Range Not Satisfiable. */
      status: 416;
      /** The unsatisfied Content-Range, bytes then an asterisk and the current length, which tells the client how long the representation is. */
      contentRange: string;
    }
  | {
      /** 200 OK with the full, empty representation. */
      status: 200;
      bodyBytes: 0;
    };

export type RangeResult = {
  ranges: RangeEntry[];
  /** The response for the given length, or null when no length was given. */
  response: RangeResponse | null;
  warnings: string[];
};

const PREFIX = /^(?:[<>]\s*)?range\s*:\s*/i;
const TOKEN = /^[!#$%&'*+\-.^_`|~\dA-Za-z]+$/;
const INT_RANGE = /^(\d+)-(\d*)$/;
const SUFFIX_RANGE = /^-(\d+)$/;

const IGNORED = "a server ignores the Range header and sends the full representation with 200 OK";

/**
 * Parses a `Range` request header (RFC 9110 §14.1.1) and, when the
 * representation's length in bytes is given, works out what a server sends:
 * 206 Partial Content with one Content-Range or a multipart/byteranges body,
 * or 416 Range Not Satisfiable. A header a server would ignore, because its
 * unit is not bytes or its syntax is invalid, is an error that says so.
 * Overlapping and out-of-order ranges, which servers may refuse, get warnings.
 */
export function parseRangeHeader(input: string, lengthText: string): ToolResult<RangeResult | null> {
  const lines = input
    .split(/\r?\n/)
    .map((line) => line.trim().replace(PREFIX, ""))
    .filter((line) => line !== "");
  if (lines.length === 0) return ok(null);
  if (lines.length > 1) return err(`Range is a single header; ${IGNORED} when a request carries it more than once.`);

  const length = readLength(lengthText);
  if (!length.ok) return length;

  const warnings: string[] = [];
  const header = lines[0];
  const eq = header.indexOf("=");
  if (eq === -1) return err(`A Range header is a unit, "=" and a list of ranges, e.g. bytes=0-499; without them ${IGNORED}.`);

  const unit = header.slice(0, eq);
  if (unit.trim() !== unit || /^\s/.test(header.slice(eq + 1))) {
    warnings.push('There is whitespace around "=". RFC 9110 does not allow it, so some servers will ignore the header.');
  }
  if (!TOKEN.test(unit.trim())) return err(`"${unit.trim()}" is not a valid range unit.`);
  if (unit.trim().toLowerCase() !== "bytes") {
    return err(`The range unit is "${unit.trim()}". Servers only define bytes, so ${IGNORED}.`);
  }

  const ranges: RangeEntry[] = [];
  // range-set is a #list: empty elements between commas are allowed and ignored.
  for (const raw of header.slice(eq + 1).split(",")) {
    const text = raw.trim();
    if (text === "") continue;
    const spec = readSpec(text);
    if (!spec.ok) return spec;
    ranges.push({ text, spec: spec.value, meaning: describe(spec.value), resolved: null });
  }
  if (ranges.length === 0) return err(`The Range header lists no ranges, so ${IGNORED}.`);

  checkOrder(ranges, warnings);
  if (length.value === null) return ok({ ranges, response: null, warnings });

  const size = length.value;
  for (const entry of ranges) entry.resolved = resolve(entry.spec, size);
  const satisfiable = ranges.flatMap((entry) => (entry.resolved ? [entry.resolved] : []));

  if (size === 0 && ranges.some((entry) => entry.spec.kind === "suffix" && entry.spec.length > 0)) {
    warnings.push(
      "The representation is empty. RFC 9110 counts a non-zero suffix range as satisfiable, but there are no bytes to send, so servers answer 200 OK with an empty body.",
    );
    return ok({ ranges, response: { status: 200, bodyBytes: 0 }, warnings });
  }
  if (satisfiable.length === 0) {
    return ok({ ranges, response: { status: 416, contentRange: `bytes */${size}` }, warnings });
  }

  const dropped = ranges.length - satisfiable.length;
  if (dropped > 0) {
    warnings.push(
      `${dropped === 1 ? "One range starts" : `${dropped} ranges start`} at or past the end of the ${size}-byte representation, so the server leaves ${dropped === 1 ? "it" : "them"} out and sends the rest.`,
    );
  }
  checkOverlap(satisfiable, warnings);

  const bodyBytes = satisfiable.reduce((sum, range) => sum + range.length, 0);
  if (satisfiable.length === 1) {
    return ok({ ranges, response: { status: 206, multipart: false, contentRange: satisfiable[0].contentRange, bodyBytes }, warnings });
  }
  if (bodyBytes > size) {
    warnings.push(`The ranges add up to ${bodyBytes} bytes, more than the ${size}-byte representation, so asking for the whole thing would be cheaper.`);
  }
  return ok({ ranges, response: { status: 206, multipart: true, bodyBytes }, warnings });
}

function readLength(text: string): ToolResult<number | null> {
  const trimmed = text.trim();
  if (trimmed === "") return ok(null);
  if (!/^\d+$/.test(trimmed)) return err("The length must be a whole number of bytes, e.g. 10000.");
  const value = Number(trimmed);
  if (!Number.isSafeInteger(value)) return err("The length is too large to work with exactly.");
  return ok(value);
}

function readSpec(text: string): ToolResult<ByteRangeSpec> {
  const suffix = SUFFIX_RANGE.exec(text);
  if (suffix) {
    const length = toOffset(suffix[1]);
    return length === null ? tooLarge(text) : ok({ kind: "suffix", length });
  }
  const int = INT_RANGE.exec(text);
  if (!int) {
    return err(`"${text}" is not a byte range. Use first-last (0-499), first- (500-) or -suffix (-500), with no spaces inside, otherwise ${IGNORED}.`);
  }
  const first = toOffset(int[1]);
  const last = int[2] === "" ? null : toOffset(int[2]);
  if (first === null || (int[2] !== "" && last === null)) return tooLarge(text);
  if (last !== null && last < first) {
    return err(`"${text}" ends before it starts, which makes the whole header invalid, so ${IGNORED}.`);
  }
  return ok({ kind: "int", first, last });
}

function toOffset(digits: string): number | null {
  const value = Number(digits);
  return Number.isSafeInteger(value) ? value : null;
}

function tooLarge(text: string): ToolResult<never> {
  return err(`"${text}" has an offset too large to work with exactly.`);
}

function describe(spec: ByteRangeSpec): string {
  if (spec.kind === "suffix") return spec.length === 0 ? "No bytes: a zero-length suffix never matches." : `The last ${plural(spec.length)}.`;
  if (spec.last === null) return spec.first === 0 ? "The whole representation, from byte 0 to the end." : `From byte ${spec.first} to the end.`;
  return `Bytes ${spec.first} to ${spec.last}: ${plural(spec.last - spec.first + 1)}.`;
}

function plural(count: number): string {
  return `${count} byte${count === 1 ? "" : "s"}`;
}

/** Resolves a range-spec against the length, or returns null when it is unsatisfiable. */
function resolve(spec: ByteRangeSpec, size: number): ResolvedByteRange | null {
  let start: number;
  let end: number;
  if (spec.kind === "suffix") {
    if (spec.length === 0 || size === 0) return null;
    start = Math.max(0, size - spec.length);
    end = size - 1;
  } else {
    if (spec.first >= size) return null;
    start = spec.first;
    end = spec.last === null ? size - 1 : Math.min(spec.last, size - 1);
  }
  return { start, end, length: end - start + 1, contentRange: `bytes ${start}-${end}/${size}` };
}

/** Warns when int ranges are not in ascending order, which RFC 9110 lets servers refuse. */
function checkOrder(ranges: RangeEntry[], warnings: string[]): void {
  let previous = -1;
  for (const { spec, text } of ranges) {
    if (spec.kind !== "int") continue;
    if (spec.first < previous) {
      warnings.push(`"${text}" comes after a range that starts later. Servers may refuse or reorder ranges that are out of order.`);
      return;
    }
    previous = spec.first;
  }
}

/** Warns when resolved ranges overlap, which RFC 9110 lets servers coalesce or refuse. */
function checkOverlap(ranges: ResolvedByteRange[], warnings: string[]): void {
  const sorted = [...ranges].sort((a, b) => a.start - b.start);
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].start <= sorted[i - 1].end) {
      warnings.push(
        `Ranges overlap (${sorted[i - 1].start}-${sorted[i - 1].end} and ${sorted[i].start}-${sorted[i].end}). Servers may merge overlapping ranges or ignore the header; this shows each range as asked.`,
      );
      return;
    }
  }
}
