import { err, ok, type ToolResult } from "./result";

/** The three top-level types a structured field can have (RFC 9651 §3). */
export type FieldType = "list" | "dictionary" | "item";

/** A bare item: the value of an item or of a parameter (RFC 9651 §3.3). */
export type BareItem =
  | { type: "integer" | "decimal" | "date"; value: number }
  | { type: "string" | "token" | "display-string"; value: string }
  | { type: "boolean"; value: boolean }
  /** value is the canonical Base64; length is the decoded size in bytes. */
  | { type: "byte-sequence"; value: string; length: number };

export type BareType = BareItem["type"];

export type Parameter = { key: string; value: BareItem };

export type ItemNode = { kind: "item"; value: BareItem; params: Parameter[] };

export type InnerList = { kind: "inner-list"; items: ItemNode[]; params: Parameter[] };

export type Member = ItemNode | InnerList;

/** A list member (key null), a dictionary member, or the single item of an item field (key null). */
export type Entry = { key: string | null; value: Member };

export type StructuredFieldResult = {
  /** The header name from a `Name: value` line, lowercased, or null when only a value was given. */
  header: string | null;
  type: FieldType;
  /** Whether the type came from the known header, the caller's choice, or a guess from the value. */
  typeFrom: "header" | "choice" | "guess";
  /** What the known header is for and where it is defined, or null. */
  about: string | null;
  entries: Entry[];
  /** The canonical serialization (RFC 9651 §4.1). */
  serialized: string;
  /** Whether the input was already in canonical form. */
  canonical: boolean;
  /** Duplicate keys, a type different from the header's, and header-specific problems. */
  warnings: string[];
};

type KnownHeader = { type: FieldType; about: string; expects?: BareType };

const KNOWN: Record<string, KnownHeader> = {
  "accept-ch": { type: "list", about: "Accept-CH: the Client Hints the server asks the browser to send (RFC 8942)." },
  "cache-status": { type: "list", about: "Cache-Status: how each cache on the path handled the request, hit or forward (RFC 9211)." },
  "proxy-status": { type: "list", about: "Proxy-Status: how each proxy on the path handled the response, and why it failed (RFC 9209)." },
  priority: { type: "dictionary", about: "Priority: the response's urgency u (0 to 7, lower is sooner) and whether it is incremental i (RFC 9218)." },
  "cdn-cache-control": { type: "dictionary", about: "CDN-Cache-Control: Cache-Control directives meant only for CDNs (RFC 9213)." },
  "content-digest": { type: "dictionary", about: "Content-Digest: a hash of the message content, keyed by algorithm (RFC 9530)." },
  "repr-digest": { type: "dictionary", about: "Repr-Digest: a hash of the selected representation, keyed by algorithm (RFC 9530)." },
  "want-content-digest": { type: "dictionary", about: "Want-Content-Digest: the digest algorithms a client wants, with preferences 0 to 10 (RFC 9530)." },
  "want-repr-digest": { type: "dictionary", about: "Want-Repr-Digest: the representation digest algorithms a client wants, with preferences 0 to 10 (RFC 9530)." },
  "signature-input": { type: "dictionary", about: "Signature-Input: the components and parameters covered by each HTTP message signature (RFC 9421)." },
  signature: { type: "dictionary", about: "Signature: the HTTP message signatures, keyed by the labels in Signature-Input (RFC 9421)." },
  "accept-signature": { type: "dictionary", about: "Accept-Signature: the signatures a client wants the server to add (RFC 9421)." },
  "permissions-policy": { type: "dictionary", about: "Permissions-Policy: which origins may use each browser feature (W3C Permissions Policy)." },
  "document-policy": { type: "dictionary", about: "Document-Policy: configuration points the document opts into (WICG Document Policy)." },
  "reporting-endpoints": { type: "dictionary", about: "Reporting-Endpoints: named URLs that browsers send reports to (W3C Reporting API)." },
  "client-cert": { type: "item", expects: "byte-sequence", about: "Client-Cert: the client's TLS certificate, as forwarded by a reverse proxy (RFC 9440)." },
  "client-cert-chain": { type: "list", about: "Client-Cert-Chain: the intermediate certificates of the client's chain (RFC 9440)." },
  "cross-origin-embedder-policy": { type: "item", expects: "token", about: "Cross-Origin-Embedder-Policy: which cross-origin resources the document may load (HTML standard)." },
  "cross-origin-embedder-policy-report-only": { type: "item", expects: "token", about: "Cross-Origin-Embedder-Policy-Report-Only: COEP that only reports violations (HTML standard)." },
  "cross-origin-opener-policy": { type: "item", expects: "token", about: "Cross-Origin-Opener-Policy: whether cross-origin windows share a browsing context group (HTML standard)." },
  "cross-origin-opener-policy-report-only": { type: "item", expects: "token", about: "Cross-Origin-Opener-Policy-Report-Only: COOP that only reports violations (HTML standard)." },
  "origin-agent-cluster": { type: "item", expects: "boolean", about: "Origin-Agent-Cluster: ?1 asks for an origin-keyed agent cluster (HTML standard)." },
  "sec-fetch-dest": { type: "item", expects: "token", about: "Sec-Fetch-Dest: what the request is for, such as document or image (Fetch Metadata)." },
  "sec-fetch-mode": { type: "item", expects: "token", about: "Sec-Fetch-Mode: the request mode, such as navigate or cors (Fetch Metadata)." },
  "sec-fetch-site": { type: "item", expects: "token", about: "Sec-Fetch-Site: how the initiator relates to the target, such as same-origin or cross-site (Fetch Metadata)." },
  "sec-fetch-user": { type: "item", expects: "boolean", about: "Sec-Fetch-User: ?1 when the user started the navigation (Fetch Metadata)." },
  "sec-ch-ua": { type: "list", about: "Sec-CH-UA: the browser brands and their significant versions (User-Agent Client Hints)." },
  "sec-ch-ua-full-version-list": { type: "list", about: "Sec-CH-UA-Full-Version-List: the browser brands and their full versions (User-Agent Client Hints)." },
  "sec-ch-ua-mobile": { type: "item", expects: "boolean", about: "Sec-CH-UA-Mobile: ?1 when the browser is on a mobile device (User-Agent Client Hints)." },
  "sec-ch-ua-platform": { type: "item", expects: "string", about: "Sec-CH-UA-Platform: the operating system, such as \"Windows\" (User-Agent Client Hints)." },
  "sec-ch-ua-platform-version": { type: "item", expects: "string", about: "Sec-CH-UA-Platform-Version: the operating system version (User-Agent Client Hints)." },
  "sec-ch-ua-arch": { type: "item", expects: "string", about: "Sec-CH-UA-Arch: the CPU architecture, such as \"x86\" (User-Agent Client Hints)." },
  "sec-ch-ua-bitness": { type: "item", expects: "string", about: "Sec-CH-UA-Bitness: the CPU bitness, such as \"64\" (User-Agent Client Hints)." },
  "sec-ch-ua-model": { type: "item", expects: "string", about: "Sec-CH-UA-Model: the device model (User-Agent Client Hints)." },
  "sec-ch-ua-wow64": { type: "item", expects: "boolean", about: "Sec-CH-UA-WoW64: ?1 for a 32-bit browser on 64-bit Windows (User-Agent Client Hints)." },
  "speculation-rules": { type: "list", about: "Speculation-Rules: URLs of speculation rule sets for prefetching and prerendering (HTML standard)." },
};

const DIGEST_ALGORITHMS: Record<string, { bytes: number } | { deprecated: true }> = {
  "sha-256": { bytes: 32 },
  "sha-512": { bytes: 64 },
  md5: { deprecated: true },
  sha: { deprecated: true },
  unixsum: { deprecated: true },
  unixcksum: { deprecated: true },
  adler: { deprecated: true },
  crc32c: { deprecated: true },
};

const PREFIX = /^(?:[<>]\s*)?([A-Za-z0-9][A-Za-z0-9-]*)\s*:(?:\s+|$)/;
const ALPHA = /[A-Za-z]/;
const DIGIT = /[0-9]/;
const LCALPHA = /[a-z]/;
const KEY_CHAR = /[a-z0-9_\-.*]/;
const TOKEN_CHAR = /[!#$%&'*+\-.^_`|~0-9A-Za-z:/]/;
const BASE64_CHAR = /[A-Za-z0-9+/=]/;
const LC_HEX = /^[0-9a-f]{2}$/;

/**
 * Parses an HTTP structured field value (RFC 9651) as a list, dictionary or
 * item, following the specification's parsing algorithms exactly, and gives
 * the canonical serialization. A leading `Name:` picks the type for headers
 * defined as structured fields; otherwise the caller chooses or the type is
 * guessed. Several lines are combined with commas, as several field lines of
 * the same header are.
 */
export function parseStructuredField(input: string, type: FieldType | "auto" = "auto"): ToolResult<StructuredFieldResult | null> {
  const names = new Set<string>();
  const lines: string[] = [];
  for (const rawLine of input.split(/\r?\n/)) {
    let line = rawLine.trim();
    const prefix = PREFIX.exec(line);
    if (prefix) {
      names.add(prefix[1].toLowerCase());
      line = line.slice(prefix[0].length);
    }
    if (line !== "") lines.push(line);
  }
  if (names.size > 1) return err(`The input has lines for several headers (${[...names].join(", ")}). Paste one header at a time.`);
  if (lines.length === 0) return ok(null);

  const header = names.size === 1 ? [...names][0] : null;
  const known = header === null ? undefined : KNOWN[header];
  const value = lines.join(", ");
  const warnings: string[] = [];

  let chosen: FieldType;
  let typeFrom: StructuredFieldResult["typeFrom"];
  let parsed: ToolResult<Entry[]>;
  if (type !== "auto") {
    chosen = type;
    typeFrom = "choice";
    parsed = parseAs(value, type, warnings);
    if (known && known.type !== type) {
      warnings.push(`${displayName(header!)} is defined as ${article(known.type)}, but it was parsed as ${article(type)} as chosen.`);
    }
  } else if (known) {
    chosen = known.type;
    typeFrom = "header";
    parsed = parseAs(value, known.type, warnings);
  } else {
    // Without a known header, prefer the most specific type that parses.
    typeFrom = "guess";
    const attempts = (["item", "list", "dictionary"] as const).map((t) => {
      const attemptWarnings: string[] = [];
      return { t, result: parseAs(value, t, attemptWarnings), attemptWarnings };
    });
    const success = attempts.find((a) => a.result.ok);
    if (success) {
      chosen = success.t;
      parsed = success.result;
      warnings.push(...success.attemptWarnings);
    } else {
      // Report the error from the attempt that got furthest into the value.
      const furthest = attempts.reduce((best, a) => (errorPosition(a.result) > errorPosition(best.result) ? a : best));
      chosen = furthest.t;
      parsed = furthest.result;
    }
  }
  if (!parsed.ok) {
    return err(typeFrom === "guess" ? `${parsed.error} The value does not parse as a list, dictionary or item.` : `Not a valid structured field ${chosen}: ${parsed.error}`);
  }

  const entries = parsed.value;
  if (header !== null) checkHeader(header, known, chosen, entries, warnings);
  const serialized = serializeEntries(chosen, entries);
  return ok({
    header,
    type: chosen,
    typeFrom,
    about: known?.about ?? null,
    entries,
    serialized,
    canonical: serialized === value,
    warnings,
  });
}

function article(type: FieldType): string {
  return type === "item" ? "an item" : `a ${type}`;
}

/** The header name as its specification writes it, e.g. Sec-CH-UA-Mobile. */
function displayName(header: string): string {
  const known = KNOWN[header];
  if (known) return known.about.slice(0, known.about.indexOf(":"));
  return header.replace(/(^|-)([a-z])/g, (_, dash: string, ch: string) => dash + ch.toUpperCase());
}

function errorPosition(result: ToolResult<unknown>): number {
  if (result.ok) return Infinity;
  const match = /at character (\d+)/.exec(result.error);
  return match ? Number(match[1]) : 0;
}

class ParseError extends Error {}

class Parser {
  pos = 0;
  constructor(
    readonly s: string,
    readonly warnings: string[],
  ) {}

  get done(): boolean {
    return this.pos >= this.s.length;
  }

  peek(): string {
    return this.s[this.pos] ?? "";
  }

  fail(message: string): never {
    throw new ParseError(`${message} (at character ${this.pos + 1}).`);
  }

  found(): string {
    return this.done ? "the end of the value" : `"${this.peek()}"`;
  }

  skipSp(): void {
    while (this.peek() === " ") this.pos++;
  }

  skipOws(): void {
    while (this.peek() === " " || this.peek() === "\t") this.pos++;
  }

  /** RFC 9651 §4.2.1 */
  list(): Entry[] {
    const entries: Entry[] = [];
    while (!this.done) {
      entries.push({ key: null, value: this.member() });
      this.skipOws();
      if (this.done) return entries;
      if (this.peek() !== ",") this.fail(`Expected "," between list members but found ${this.found()}`);
      this.pos++;
      this.skipOws();
      if (this.done) this.fail("Trailing comma after the last list member");
    }
    return entries;
  }

  /** RFC 9651 §4.2.2 */
  dictionary(): Entry[] {
    const entries: Entry[] = [];
    while (!this.done) {
      const key = this.key("dictionary key");
      let value: Member;
      if (this.peek() === "=") {
        this.pos++;
        value = this.member();
      } else {
        value = { kind: "item", value: { type: "boolean", value: true }, params: this.parameters() };
      }
      const existing = entries.find((entry) => entry.key === key);
      if (existing) {
        this.warnings.push(`The key "${key}" appears more than once; the last value wins.`);
        existing.value = value;
      } else {
        entries.push({ key, value });
      }
      this.skipOws();
      if (this.done) return entries;
      if (this.peek() !== ",") {
        this.fail(
          this.peek() === ";"
            ? 'Expected "," between dictionary members but found ";"; parameters must follow their value directly, with no space before ";"'
            : `Expected "," between dictionary members but found ${this.found()}`,
        );
      }
      this.pos++;
      this.skipOws();
      if (this.done) this.fail("Trailing comma after the last dictionary member");
    }
    return entries;
  }

  member(): Member {
    return this.peek() === "(" ? this.innerList() : this.item();
  }

  /** RFC 9651 §4.2.1.2 */
  innerList(): InnerList {
    this.pos++;
    const items: ItemNode[] = [];
    while (!this.done) {
      this.skipSp();
      if (this.peek() === ")") {
        this.pos++;
        return { kind: "inner-list", items, params: this.parameters() };
      }
      items.push(this.item());
      if (this.done) break;
      if (this.peek() !== " " && this.peek() !== ")") this.fail(`Expected a space or ")" in the inner list but found ${this.found()}`);
    }
    this.fail('The inner list is missing its closing ")"');
  }

  /** RFC 9651 §4.2.3 */
  item(): ItemNode {
    const value = this.bareItem();
    return { kind: "item", value, params: this.parameters() };
  }

  /** RFC 9651 §4.2.3.2 */
  parameters(): Parameter[] {
    const params: Parameter[] = [];
    while (this.peek() === ";") {
      this.pos++;
      this.skipSp();
      const key = this.key("parameter key");
      let value: BareItem = { type: "boolean", value: true };
      if (this.peek() === "=") {
        this.pos++;
        value = this.bareItem();
      }
      const existing = params.find((param) => param.key === key);
      if (existing) {
        this.warnings.push(`The parameter "${key}" appears more than once on the same member; the last value wins.`);
        existing.value = value;
      } else {
        params.push({ key, value });
      }
    }
    return params;
  }

  /** RFC 9651 §4.2.3.3 */
  key(what: string): string {
    const first = this.peek();
    if (!LCALPHA.test(first) && first !== "*") {
      this.fail(/[A-Z]/.test(first) ? `Keys must be lowercase, but the ${what} starts with "${first}"` : `Expected a ${what} but found ${this.found()}`);
    }
    const start = this.pos;
    while (!this.done && KEY_CHAR.test(this.peek())) this.pos++;
    if (/[A-Z]/.test(this.peek())) this.fail(`Keys must be lowercase, but the ${what} contains "${this.peek()}"`);
    return this.s.slice(start, this.pos);
  }

  /** RFC 9651 §4.2.3.1 */
  bareItem(): BareItem {
    const ch = this.peek();
    if (ch === "-" || DIGIT.test(ch)) return this.number();
    if (ch === '"') return this.string();
    if (ch === "*" || ALPHA.test(ch)) return this.token();
    if (ch === ":") return this.byteSequence();
    if (ch === "?") return this.boolean();
    if (ch === "@") return this.date();
    if (ch === "%") return this.displayString();
    if (ch === "'") this.fail("Strings use double quotes, not single quotes");
    this.fail(`Expected a value but found ${this.found()}`);
  }

  /** RFC 9651 §4.2.4 */
  number(): BareItem {
    let sign = 1;
    if (this.peek() === "-") {
      this.pos++;
      sign = -1;
    }
    if (!DIGIT.test(this.peek())) this.fail(`Expected a digit but found ${this.found()}`);
    let digits = "";
    let decimal = false;
    while (!this.done) {
      const ch = this.peek();
      if (DIGIT.test(ch)) {
        digits += ch;
      } else if (!decimal && ch === ".") {
        if (digits.length > 12) this.fail("A decimal can have at most 12 digits before the point");
        digits += ch;
        decimal = true;
      } else {
        break;
      }
      this.pos++;
      if (!decimal && digits.length > 15) this.fail("An integer can have at most 15 digits");
      if (decimal && digits.length > 16) this.fail("A decimal can have at most 16 characters");
    }
    if (!decimal) return { type: "integer", value: sign * Number(digits) };
    if (digits.endsWith(".")) this.fail("A decimal needs at least one digit after the point");
    if (digits.length - digits.indexOf(".") - 1 > 3) this.fail("A decimal can have at most 3 digits after the point");
    return { type: "decimal", value: sign * Number(digits) };
  }

  /** RFC 9651 §4.2.5 */
  string(): BareItem {
    this.pos++;
    let value = "";
    while (!this.done) {
      const ch = this.s[this.pos++];
      if (ch === "\\") {
        if (this.done) this.fail("The string ends in the middle of an escape");
        const next = this.peek();
        if (next !== '"' && next !== "\\") this.fail('Only \\" and \\\\ escapes are allowed in strings');
        value += next;
        this.pos++;
      } else if (ch === '"') {
        return { type: "string", value };
      } else if (!isVisibleAscii(ch)) {
        this.pos--;
        this.fail(`Strings may only contain printable ASCII; use a display string (%"…") for ${describeChar(ch)}`);
      } else {
        value += ch;
      }
    }
    this.fail("The string is missing its closing double quote");
  }

  /** RFC 9651 §4.2.6 */
  token(): BareItem {
    const start = this.pos;
    this.pos++;
    while (!this.done && TOKEN_CHAR.test(this.peek())) this.pos++;
    return { type: "token", value: this.s.slice(start, this.pos) };
  }

  /** RFC 9651 §4.2.7 */
  byteSequence(): BareItem {
    const start = ++this.pos;
    while (!this.done && this.peek() !== ":") {
      if (!BASE64_CHAR.test(this.peek())) this.fail(`Byte sequences hold standard Base64 (A-Z a-z 0-9 + / =), not ${this.found()}`);
      this.pos++;
    }
    if (this.done) this.fail('The byte sequence is missing its closing ":"');
    const content = this.s.slice(start, this.pos);
    this.pos++;
    let bytes: string;
    try {
      bytes = atob(content);
    } catch {
      this.pos = start;
      this.fail("The byte sequence is not valid Base64");
    }
    return { type: "byte-sequence", value: btoa(bytes), length: bytes.length };
  }

  /** RFC 9651 §4.2.8 */
  boolean(): BareItem {
    this.pos++;
    const ch = this.peek();
    if (ch !== "0" && ch !== "1") this.fail(`Booleans are ?1 or ?0, not ?${this.done ? "" : ch}`);
    this.pos++;
    return { type: "boolean", value: ch === "1" };
  }

  /** RFC 9651 §4.2.9 */
  date(): BareItem {
    this.pos++;
    const number = this.number();
    if (number.type !== "integer") this.fail("A date must be a whole number of seconds");
    return { type: "date", value: number.value as number };
  }

  /** RFC 9651 §4.2.10 */
  displayString(): BareItem {
    this.pos++;
    if (this.peek() !== '"') this.fail(`A display string starts with %" but found % followed by ${this.found()}`);
    this.pos++;
    const bytes: number[] = [];
    while (!this.done) {
      const ch = this.peek();
      if (!isVisibleAscii(ch)) this.fail(`Display strings encode ${describeChar(ch)} as UTF-8 percent escapes such as %c3%a9`);
      this.pos++;
      if (ch === "%") {
        const hex = this.s.slice(this.pos, this.pos + 2);
        if (!LC_HEX.test(hex)) this.fail("A % in a display string must be followed by two lowercase hex digits");
        bytes.push(parseInt(hex, 16));
        this.pos += 2;
      } else if (ch === '"') {
        try {
          return { type: "display-string", value: new TextDecoder("utf-8", { fatal: true }).decode(new Uint8Array(bytes)) };
        } catch {
          this.pos--;
          this.fail("The display string's percent escapes are not valid UTF-8");
        }
      } else {
        bytes.push(ch.charCodeAt(0));
      }
    }
    this.fail("The display string is missing its closing double quote");
  }
}

function isVisibleAscii(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return code >= 0x20 && code <= 0x7e;
}

function describeChar(ch: string): string {
  const code = ch.codePointAt(0) ?? 0;
  return code < 0x20 || code === 0x7f ? `control character U+${code.toString(16).toUpperCase().padStart(4, "0")}` : `"${ch}"`;
}

function parseAs(value: string, type: FieldType, warnings: string[]): ToolResult<Entry[]> {
  const p = new Parser(value, warnings);
  try {
    if (type === "list") return ok(p.list());
    if (type === "dictionary") return ok(p.dictionary());
    const item = p.item();
    p.skipSp();
    if (!p.done) p.fail(`Expected the end of the item but found ${p.found()}`);
    return ok([{ key: null, value: item }]);
  } catch (e) {
    if (e instanceof ParseError) return err(e.message);
    throw e;
  }
}

/** Serializes a bare item canonically (RFC 9651 §4.1.3). */
export function serializeBareItem(item: BareItem): string {
  switch (item.type) {
    case "integer":
      return String(item.value === 0 ? 0 : item.value);
    case "decimal": {
      const fixed = (Object.is(item.value, -0) ? 0 : item.value).toFixed(3).replace(/0+$/, "");
      return fixed.endsWith(".") ? `${fixed}0` : fixed;
    }
    case "string":
      return `"${item.value.replace(/[\\"]/g, "\\$&")}"`;
    case "token":
      return item.value;
    case "byte-sequence":
      return `:${item.value}:`;
    case "boolean":
      return item.value ? "?1" : "?0";
    case "date":
      return `@${item.value === 0 ? 0 : item.value}`;
    case "display-string": {
      let out = '%"';
      for (const byte of new TextEncoder().encode(item.value)) {
        out += byte === 0x25 || byte === 0x22 || byte < 0x20 || byte > 0x7e ? `%${byte.toString(16).padStart(2, "0")}` : String.fromCharCode(byte);
      }
      return `${out}"`;
    }
  }
}

function serializeParams(params: Parameter[]): string {
  return params.map(({ key, value }) => (value.type === "boolean" && value.value ? `;${key}` : `;${key}=${serializeBareItem(value)}`)).join("");
}

/** Serializes a member (an item or inner list) with its parameters. */
export function serializeMember(member: Member): string {
  if (member.kind === "item") return serializeBareItem(member.value) + serializeParams(member.params);
  return `(${member.items.map(serializeMember).join(" ")})${serializeParams(member.params)}`;
}

function serializeEntries(type: FieldType, entries: Entry[]): string {
  if (type !== "dictionary") return entries.map((entry) => serializeMember(entry.value)).join(", ");
  return entries
    .map(({ key, value }) =>
      value.kind === "item" && value.value.type === "boolean" && value.value.value ? `${key}${serializeParams(value.params)}` : `${key}=${serializeMember(value)}`,
    )
    .join(", ");
}

const TYPE_NAMES: Record<BareType, string> = {
  integer: "an integer",
  decimal: "a decimal",
  string: "a string",
  token: "a token",
  "byte-sequence": "a byte sequence",
  boolean: "a boolean",
  date: "a date",
  "display-string": "a display string",
};

function checkHeader(header: string, known: KnownHeader | undefined, type: FieldType, entries: Entry[], warnings: string[]): void {
  if (!known || known.type !== type) return;
  const name = displayName(header);
  if (known.expects && entries[0]?.value.kind === "item" && entries[0].value.value.type !== known.expects) {
    warnings.push(`${name} should be ${TYPE_NAMES[known.expects]}, not ${TYPE_NAMES[entries[0].value.value.type]}.`);
  }

  if (header === "priority") {
    for (const { key, value } of entries) {
      if (key === "u") {
        const urgency = value.kind === "item" ? value.value : null;
        if (!urgency || urgency.type !== "integer" || urgency.value < 0 || urgency.value > 7) {
          warnings.push("u must be an integer from 0 to 7; recipients ignore any other value and use the default, 3.");
        }
      } else if (key === "i") {
        if (value.kind !== "item" || value.value.type !== "boolean") warnings.push("i must be a boolean (?1, or just i); recipients ignore any other value.");
      } else {
        warnings.push(`"${key}" is not a Priority parameter defined by RFC 9218; recipients ignore it.`);
      }
    }
  }

  if (header === "content-digest" || header === "repr-digest") {
    for (const { key, value } of entries) {
      const algorithm = DIGEST_ALGORITHMS[key!];
      if (value.kind !== "item" || value.value.type !== "byte-sequence") {
        warnings.push(`The ${key} digest must be a byte sequence, e.g. ${key}=:base64:.`);
      } else if (!algorithm) {
        warnings.push(`"${key}" is not a registered digest algorithm; use sha-256 or sha-512.`);
      } else if ("deprecated" in algorithm) {
        warnings.push(`${key} is deprecated for ${name} (RFC 9530) because it is not collision-resistant; use sha-256 or sha-512.`);
      } else if (value.value.length !== algorithm.bytes) {
        warnings.push(`A ${key} digest is ${algorithm.bytes} bytes, but this one is ${value.value.length}.`);
      }
    }
  }
}
