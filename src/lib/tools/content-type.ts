import { err, ok, type ToolResult } from "./result";

/** One parameter of the header, in the order it was written. */
export type ContentTypeParam = {
  /** Parameter name, lowercased; parameter names are case-insensitive. */
  name: string;
  /** The value with quotes and escapes removed, or null when the parameter has no value. */
  value: string | null;
};

export type ContentTypeResult = {
  /** The top-level type, lowercased, e.g. text or application. */
  type: string;
  /** The subtype, lowercased, e.g. html or vnd.api+json. */
  subtype: string;
  /** type/subtype without parameters: the part to compare against. */
  essence: string;
  /** The structured syntax suffix, e.g. json for application/problem+json. */
  suffix: string | null;
  /** Plain-language meaning of the media type, or of its top-level type when the subtype isn't a well-known one. */
  meaning: string;
  /** The charset parameter as written, or null when there isn't one. */
  charset: string | null;
  /** The multipart boundary parameter, or null when there isn't one. */
  boundary: string | null;
  params: ContentTypeParam[];
  warnings: string[];
};

const PREFIX = /^(?:[<>]\s*)?content-type\s*:\s*/i;
const EXAMPLE = "text/html; charset=utf-8";
const TOKEN = /^[!#$%&'*+\-.^_`|~\dA-Za-z]+$/;
/** RFC 2046 boundary: 1 to 70 of these characters, not ending in a space. */
const BOUNDARY = /^[\dA-Za-z'()+_,\-./:=? ]{0,69}[\dA-Za-z'()+_,\-./:=?]$/;

const TOP_LEVEL: Record<string, string> = {
  text: "Human-readable text.",
  application: "Data meant to be processed by an application.",
  image: "An image.",
  audio: "Audio.",
  video: "Video.",
  font: "A font file.",
  model: "A 3D model.",
  multipart: "A body made of several parts, separated by the boundary.",
  message: "An encapsulated message, such as an email.",
  haptics: "Haptic (touch feedback) data.",
};

const KNOWN: Record<string, string> = {
  "text/html": "An HTML document.",
  "text/plain": "Plain text with no formatting.",
  "text/css": "A CSS stylesheet.",
  "text/csv": "Comma-separated values (RFC 4180).",
  "text/javascript": "JavaScript, the registered type for scripts and modules (RFC 9239).",
  "text/markdown": "A Markdown document (RFC 7763).",
  "text/event-stream": "Server-sent events: a stream the browser reads with EventSource.",
  "application/json": "A JSON document (RFC 8259), always UTF-8.",
  "application/problem+json": "An HTTP API error as JSON problem details (RFC 9457).",
  "application/xml": "An XML document.",
  "application/x-www-form-urlencoded": "HTML form fields encoded as name=value pairs joined by &, like a query string.",
  "application/octet-stream": "Arbitrary binary data; browsers download it instead of displaying it.",
  "application/pdf": "A PDF document.",
  "application/zip": "A ZIP archive.",
  "application/wasm": "A WebAssembly module.",
  "application/ld+json": "JSON-LD linked data.",
  "application/merge-patch+json": "A JSON Merge Patch (RFC 7396).",
  "application/json-patch+json": "A JSON Patch (RFC 6902).",
  "application/grpc": "A gRPC request or response.",
  "image/png": "A PNG image.",
  "image/jpeg": "A JPEG image.",
  "image/gif": "A GIF image.",
  "image/webp": "A WebP image.",
  "image/avif": "An AVIF image.",
  "image/svg+xml": "An SVG vector image.",
  "font/woff2": "A WOFF2 web font.",
  "multipart/form-data": "An HTML form submission with fields and file uploads, each part labelled by Content-Disposition (RFC 7578).",
  "multipart/mixed": "Several independent parts, e.g. an email with attachments.",
  "multipart/byteranges": "Several byte ranges of one resource, sent in a 206 Partial Content response.",
};

/** Types that are obsolete or non-standard, and the type to send instead. */
const REPLACEMENTS: Record<string, string> = {
  "application/javascript": "text/javascript",
  "application/x-javascript": "text/javascript",
  "application/ecmascript": "text/javascript",
  "text/x-javascript": "text/javascript",
  "text/json": "application/json",
  "application/x-json": "application/json",
  "image/jpg": "image/jpeg",
  "image/svg": "image/svg+xml",
};

/** Charset labels that are spelled wrong or ambiguous, and the label to send instead. */
const CHARSET_FIXES: Record<string, string> = {
  utf8: "utf-8",
  latin1: "iso-8859-1",
};

/**
 * Parses a `Content-Type` header (optionally prefixed with the header name or
 * curl -v markers) following RFC 9110: a media type `type/subtype` followed by
 * semicolon-separated parameters whose values are tokens or quoted strings.
 * Flags the mistakes that make clients mis-decode a body: a missing or
 * malformed boundary, a missing charset on text, obsolete types and
 * wildcards that only belong in Accept.
 */
export function parseContentType(input: string): ToolResult<ContentTypeResult | null> {
  const lines = input
    .split(/\r?\n/)
    .map((line) => line.trim().replace(PREFIX, ""))
    .filter((line) => line !== "");
  if (lines.length === 0) return ok(null);

  const warnings: string[] = [];
  if (lines.length > 1) {
    warnings.push("Only the first line was parsed: a message has a single Content-Type header, and it is not a comma-separated list.");
  }
  const header = lines[0];

  const firstSemicolon = nextSemicolon(header, 0);
  const rawType = header.slice(0, firstSemicolon).trim();
  if (rawType === "") return err(`The header must start with a media type, e.g. ${EXAMPLE}.`);
  if (rawType.includes(",")) {
    return err(`"${rawType}" lists several media types; Content-Type has exactly one. Lists of types belong in Accept.`);
  }
  const slash = rawType.indexOf("/");
  if (slash === -1) {
    return err(
      rawType.includes("=")
        ? `"${rawType}" is a parameter, not a media type. Start with type/subtype, e.g. ${EXAMPLE}.`
        : `"${rawType}" is missing a subtype; a media type is written type/subtype, e.g. ${EXAMPLE}.`,
    );
  }
  const rawMain = rawType.slice(0, slash);
  const rawSub = rawType.slice(slash + 1);
  if (/\s/.test(rawType)) {
    return err(
      /^\S+\s+\S/.test(rawSub)
        ? `"${rawType}" is missing a semicolon before the parameters, e.g. ${EXAMPLE}.`
        : `"${rawType}" has spaces around the /; write the media type without them, e.g. ${EXAMPLE}.`,
    );
  }
  if (!TOKEN.test(rawMain) || !TOKEN.test(rawSub)) {
    return err(`"${rawType}" is not a valid media type; the type and subtype may only contain letters, digits and !#$%&'*+-.^_\`|~.`);
  }

  const type = rawMain.toLowerCase();
  const subtype = rawSub.toLowerCase();
  const essence = `${type}/${subtype}`;
  const plus = subtype.lastIndexOf("+");
  const suffix = plus > 0 && plus < subtype.length - 1 ? subtype.slice(plus + 1) : null;

  if (type === "*" || subtype === "*") {
    warnings.push(`${essence} is a wildcard range, which only belongs in Accept; Content-Type must name the actual type of the body.`);
  }
  const replacement = REPLACEMENTS[essence];
  if (replacement) warnings.push(`${essence} is obsolete or non-standard; send ${replacement} instead.`);
  if (!(type in TOP_LEVEL) && type !== "*") {
    warnings.push(`"${type}" is not a registered top-level type; clients will likely treat the body as application/octet-stream.`);
  }

  const params = readParams(header, firstSemicolon, warnings);
  const first = new Map<string, string | null>();
  for (const { name, value } of params) {
    if (first.has(name)) {
      warnings.push(`The ${name} parameter appears more than once; clients disagree on which one wins.`);
      continue;
    }
    first.set(name, value);
  }

  const charset = first.get("charset") ?? null;
  if (charset !== null) {
    const label = charset.toLowerCase();
    if (CHARSET_FIXES[label]) warnings.push(`charset=${charset} is better written charset=${CHARSET_FIXES[label]}.`);
    if (essence === "application/json" || suffix === "json") {
      warnings.push("JSON has no charset parameter (RFC 8259): it is always UTF-8 and recipients ignore charset. It's harmless, but not needed.");
    } else if (type === "image" || type === "audio" || type === "video" || type === "font" || essence === "application/octet-stream") {
      warnings.push(`charset has no meaning for binary content like ${essence}; clients ignore it.`);
    }
  } else if (type === "text") {
    warnings.push(`There is no charset, so clients guess the encoding (often windows-1252 for ${essence}); add charset=utf-8.`);
  }

  const boundary = first.get("boundary") ?? null;
  if (type === "multipart") {
    if (boundary === null) {
      warnings.push(`${essence} needs a boundary parameter; without it the parts can't be separated and parsers reject the body.`);
    } else if (!BOUNDARY.test(boundary)) {
      warnings.push(
        boundary.length > 70
          ? `The boundary is ${boundary.length} characters long; RFC 2046 allows at most 70.`
          : "The boundary is empty, ends in a space or contains characters RFC 2046 doesn't allow (letters, digits, space and '()+_,-./:=? only).",
      );
    }
  } else if (boundary !== null) {
    warnings.push(`boundary only applies to multipart types; ${essence} ignores it.`);
  }

  return ok({
    type,
    subtype,
    essence,
    suffix,
    meaning: describe(type, essence, suffix),
    charset,
    boundary,
    params,
    warnings,
  });
}

function describe(type: string, essence: string, suffix: string | null): string {
  if (KNOWN[essence]) return KNOWN[essence];
  const base = TOP_LEVEL[type] ?? "An unregistered top-level type.";
  if (suffix === "json") return `${base} Its +json suffix means the body is JSON with a more specific meaning.`;
  if (suffix === "xml") return `${base} Its +xml suffix means the body is XML with a more specific meaning.`;
  if (suffix) return `${base} Its +${suffix} suffix names the underlying format.`;
  return base;
}

function readParams(header: string, start: number, warnings: string[]): ContentTypeParam[] {
  const params: ContentTypeParam[] = [];
  let pos = start;
  while (pos < header.length) {
    // pos is at a semicolon.
    pos++;
    while (pos < header.length && /\s/.test(header[pos])) pos++;
    if (pos >= header.length) break;
    if (header[pos] === ";") continue;

    const nameStart = pos;
    while (pos < header.length && !/[=;\s]/.test(header[pos])) pos++;
    const name = header.slice(nameStart, pos).toLowerCase();
    while (pos < header.length && /\s/.test(header[pos])) pos++;

    let value: string | null = null;
    if (header[pos] === "=") {
      pos++;
      while (pos < header.length && /\s/.test(header[pos])) pos++;
      if (header[pos] === '"') {
        const read = readQuoted(header, pos);
        if (!read.closed) warnings.push(`The ${name || "parameter"} value starting at "${header.slice(pos, pos + 20)}" has no closing quote.`);
        value = read.value;
        pos = read.end;
        while (pos < header.length && header[pos] !== ";") pos++;
      } else {
        const end = nextSemicolon(header, pos);
        value = header.slice(pos, end).trim();
        pos = end;
        if (/\s/.test(value)) warnings.push(`The ${name} value "${value}" contains spaces, so it must be in double quotes.`);
      }
    } else if (name) {
      warnings.push(`The ${name} parameter has no value; parameters are written name=value.`);
      while (pos < header.length && header[pos] !== ";") pos++;
    }
    if (name) params.push({ name, value });
  }
  return params;
}

/** Reads a quoted string starting at the opening quote, unescaping backslash pairs. */
function readQuoted(header: string, start: number): { value: string; end: number; closed: boolean } {
  let value = "";
  let i = start + 1;
  while (i < header.length) {
    const ch = header[i];
    if (ch === "\\" && i + 1 < header.length) {
      value += header[i + 1];
      i += 2;
      continue;
    }
    if (ch === '"') return { value, end: i + 1, closed: true };
    value += ch;
    i++;
  }
  return { value, end: i, closed: false };
}

/** Index of the next `;` outside quotes, or the end of the header. */
function nextSemicolon(header: string, start: number): number {
  let inQuotes = false;
  for (let i = start; i < header.length; i++) {
    const ch = header[i];
    if (inQuotes) {
      if (ch === "\\") i++;
      else if (ch === '"') inQuotes = false;
      continue;
    }
    if (ch === '"') inQuotes = true;
    else if (ch === ";") return i;
  }
  return header.length;
}
