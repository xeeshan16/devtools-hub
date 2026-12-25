import { err, ok, type ToolResult } from "./result";

export type IdnLabel = {
  /** The label as people read it, e.g. bücher. */
  unicode: string;
  /** The label as DNS stores it, e.g. xn--bcher-kva. */
  ascii: string;
  /** True when the ASCII form is Punycode (starts with xn--). */
  encoded: boolean;
};

export type IdnResult = {
  /** The whole name in ASCII (A-label) form, the form DNS, certificates and HTTP use. */
  ascii: string;
  /** The whole name in Unicode (U-label) form, the form browsers show when they trust it. */
  unicode: string;
  labels: IdnLabel[];
  warnings: string[];
};

// RFC 3492 section 5: the Bootstring parameters for Punycode.
const BASE = 36;
const TMIN = 1;
const TMAX = 26;
const SKEW = 38;
const DAMP = 700;
const INITIAL_BIAS = 72;
const INITIAL_N = 0x80;
const MAX_INT = 0x7fffffff;

const ACE_PREFIX = "xn--";
const MAX_LABEL_LENGTH = 63;
const MAX_NAME_LENGTH = 253;
/** Full stop and the ideographic and fullwidth full stops, which IDNA treats as label separators. */
const SEPARATORS = /[.\u3002\uFF0E\uFF61]/;

function adapt(delta: number, numPoints: number, firstTime: boolean): number {
  let d = firstTime ? Math.floor(delta / DAMP) : delta >> 1;
  d += Math.floor(d / numPoints);
  let k = 0;
  while (d > ((BASE - TMIN) * TMAX) >> 1) {
    d = Math.floor(d / (BASE - TMIN));
    k += BASE;
  }
  return k + Math.floor(((BASE - TMIN + 1) * d) / (d + SKEW));
}

function threshold(k: number, bias: number): number {
  if (k <= bias) return TMIN;
  if (k >= bias + TMAX) return TMAX;
  return k - bias;
}

/** 0–25 are a–z and 26–35 are 0–9. */
function encodeDigit(d: number): string {
  return String.fromCharCode(d < 26 ? 97 + d : 22 + d);
}

function decodeDigit(c: number): number {
  if (c >= 48 && c <= 57) return c - 22; // 0-9
  if (c >= 65 && c <= 90) return c - 65; // A-Z
  if (c >= 97 && c <= 122) return c - 97; // a-z
  return BASE;
}

/**
 * Encodes a string with Punycode (RFC 3492), without the xn-- prefix:
 * "bücher" becomes "bcher-kva". ASCII characters are copied first, followed
 * by a hyphen and the encoded positions of the others. Case is kept as given;
 * IDNA lowercases a label before it is encoded.
 */
export function punycodeEncode(input: string): string {
  const codePoints = Array.from(input, (ch) => ch.codePointAt(0)!);
  let output = codePoints
    .filter((c) => c < INITIAL_N)
    .map((c) => String.fromCharCode(c))
    .join("");
  const basicCount = output.length;
  let handled = basicCount;
  if (basicCount > 0) output += "-";

  let n = INITIAL_N;
  let delta = 0;
  let bias = INITIAL_BIAS;
  while (handled < codePoints.length) {
    let m = Infinity;
    for (const c of codePoints) if (c >= n && c < m) m = c;
    delta += (m - n) * (handled + 1);
    n = m;
    for (const c of codePoints) {
      if (c < n) delta++;
      if (c !== n) continue;
      let q = delta;
      for (let k = BASE; ; k += BASE) {
        const t = threshold(k, bias);
        if (q < t) break;
        output += encodeDigit(t + ((q - t) % (BASE - t)));
        q = Math.floor((q - t) / (BASE - t));
      }
      output += encodeDigit(q);
      bias = adapt(delta, handled + 1, handled === basicCount);
      delta = 0;
      handled++;
    }
    delta++;
    n++;
  }
  return output;
}

/**
 * Decodes Punycode (RFC 3492), without the xn-- prefix: "bcher-kva" becomes
 * "bücher". Errors say what is wrong with the input rather than just
 * rejecting it.
 */
export function punycodeDecode(input: string): ToolResult<string> {
  const basicEnd = Math.max(input.lastIndexOf("-"), 0);
  const output: number[] = [];
  for (let j = 0; j < basicEnd; j++) {
    const c = input.charCodeAt(j);
    if (c >= INITIAL_N) return err(`"${input[j]}" before the last hyphen is not ASCII, so this is not Punycode.`);
    output.push(c);
  }

  let n = INITIAL_N;
  let i = 0;
  let bias = INITIAL_BIAS;
  let pos = basicEnd > 0 ? basicEnd + 1 : 0;
  while (pos < input.length) {
    const oldI = i;
    let w = 1;
    for (let k = BASE; ; k += BASE) {
      if (pos >= input.length) return err("It ends in the middle of an encoded character.");
      const ch = input[pos++];
      const digit = decodeDigit(ch.charCodeAt(0));
      if (digit >= BASE) return err(`"${ch}" cannot appear after the last hyphen; Punycode digits are a–z and 0–9.`);
      if (digit > Math.floor((MAX_INT - i) / w)) return err("An encoded value is too large.");
      i += digit * w;
      const t = threshold(k, bias);
      if (digit < t) break;
      if (w > Math.floor(MAX_INT / (BASE - t))) return err("An encoded value is too large.");
      w *= BASE - t;
    }
    const length = output.length + 1;
    bias = adapt(i - oldI, length, oldI === 0);
    if (Math.floor(i / length) > MAX_INT - n) return err("An encoded value is too large.");
    n += Math.floor(i / length);
    i %= length;
    if (n > 0x10ffff || (n >= 0xd800 && n <= 0xdfff)) {
      return err(`It decodes to U+${n.toString(16).toUpperCase()}, which is not a valid character.`);
    }
    output.splice(i, 0, n);
    i++;
  }
  return ok(String.fromCodePoint(...output));
}

/**
 * IDNA maps a name before encoding it. This applies the parts of that mapping
 * (UTS #46) that matter in practice: compatibility normalization, so that
 * fullwidth letters become ASCII, and lowercasing. Browsers apply the full
 * mapping table, which also removes a few invisible characters.
 */
function mapLabel(label: string): string {
  return label.normalize("NFKC").toLowerCase();
}

const SCRIPTS = [
  "Latin",
  "Cyrillic",
  "Greek",
  "Armenian",
  "Georgian",
  "Hebrew",
  "Arabic",
  "Devanagari",
  "Bengali",
  "Tamil",
  "Thai",
  "Han",
  "Hiragana",
  "Katakana",
  "Hangul",
] as const;
type Script = (typeof SCRIPTS)[number];
const SCRIPT_PATTERNS = SCRIPTS.map((s) => [s, new RegExp(`\\p{Script=${s}}`, "u")] as const);

/** Han is written together with kana in Japanese and with Hangul in Korean. */
const ALLOWED_TOGETHER: Script[][] = [
  ["Han", "Hiragana", "Katakana", "Latin"],
  ["Han", "Hangul", "Latin"],
  ["Han", "Latin"],
];

function scriptsOf(label: string): Script[] {
  const found = new Set<Script>();
  for (const ch of label) {
    for (const [script, pattern] of SCRIPT_PATTERNS) {
      if (pattern.test(ch)) {
        found.add(script);
        break;
      }
    }
  }
  return [...found];
}

function mixesScripts(scripts: Script[]): boolean {
  if (scripts.length < 2) return false;
  return !ALLOWED_TOGETHER.some((group) => scripts.every((s) => group.includes(s)));
}

/** Pulls the host out of a pasted URL, so https://user@bücher.example:8080/x works too. */
function hostOf(input: string): string {
  const scheme = input.indexOf("://");
  if (scheme < 0) return input;
  let host = input.slice(scheme + 3).split(/[/?#]/)[0];
  host = host.slice(host.lastIndexOf("@") + 1);
  return host.replace(/:\d*$/, "");
}

/** Characters other than these are never valid in a domain name label, in any script. */
const INVALID_ASCII = /[^a-z0-9\-_]/;

/**
 * Converts an internationalized domain name between its Unicode form and its
 * ASCII (Punycode) form, in whichever direction each label needs: labels with
 * non-ASCII characters are encoded, and xn-- labels are decoded. A pasted URL
 * is reduced to its host. Returns null for empty input.
 */
export function convertDomain(input: string): ToolResult<IdnResult | null> {
  const text = hostOf(input.trim());
  if (!text) return ok(null);

  const parts = text.split(SEPARATORS);
  // A trailing dot names the DNS root and is kept as written.
  const rooted = parts.length > 1 && parts[parts.length - 1] === "";
  if (rooted) parts.pop();

  const labels: IdnLabel[] = [];
  const warnings: string[] = [];
  for (const [index, part] of parts.entries()) {
    if (part === "") {
      return err(
        index === 0
          ? "The name starts with a dot; remove it."
          : `Label ${index + 1} is empty: there are two dots in a row.`,
      );
    }
    const mapped = mapLabel(part);
    const bad = [...mapped].find((ch) => ch.codePointAt(0)! < 0x80 && INVALID_ASCII.test(ch));
    if (bad !== undefined) {
      const shown = bad.trim() ? `"${bad}"` : "a space";
      return err(`"${part}" contains ${shown}, which cannot appear in a domain name.`);
    }

    let label: IdnLabel;
    if (mapped.startsWith(ACE_PREFIX)) {
      const decoded = punycodeDecode(mapped.slice(ACE_PREFIX.length));
      if (!decoded.ok) return err(`"${part}" is not valid Punycode. ${decoded.error}`);
      const unicode = decoded.value;
      label = { unicode, ascii: mapped, encoded: true };
      if (/^[\x00-\x7f]*$/.test(unicode)) {
        warnings.push(`"${part}" decodes to plain ASCII ("${unicode}"), which is never encoded, so registries and browsers reject it.`);
      } else {
        const canonical = ACE_PREFIX + punycodeEncode(mapLabel(unicode));
        if (canonical !== mapped) {
          warnings.push(`"${part}" is not in canonical form: "${unicode}" encodes to ${canonical}, so browsers reject this label.`);
        }
      }
    } else if (/^[\x00-\x7f]*$/.test(mapped)) {
      label = { unicode: mapped, ascii: mapped, encoded: false };
      if (mapped.length >= 4 && mapped.slice(2, 4) === "--") {
        warnings.push(`"${part}" has hyphens in the third and fourth positions, which IDNA reserves for encoded labels like xn--.`);
      }
    } else {
      label = { unicode: mapped, ascii: ACE_PREFIX + punycodeEncode(mapped), encoded: true };
    }

    if (label.ascii.length > MAX_LABEL_LENGTH) {
      return err(`"${part}" is ${label.ascii.length} characters long in ASCII form; a label can be at most ${MAX_LABEL_LENGTH}.`);
    }
    if (label.ascii.startsWith("-") || label.ascii.endsWith("-")) {
      warnings.push(`"${part}" starts or ends with a hyphen, which hostnames do not allow.`);
    }
    if (label.ascii.includes("_")) {
      warnings.push(`"${part}" contains an underscore. That is fine in DNS records such as _dmarc, but not in a hostname.`);
    }
    const scripts = scriptsOf(label.unicode);
    if (mixesScripts(scripts)) {
      warnings.push(
        `"${label.unicode}" mixes ${scripts.join(" and ")} characters. Look-alike domains do this, so browsers show such names in Punycode.`,
      );
    }
    labels.push(label);
  }

  const suffix = rooted ? "." : "";
  const ascii = labels.map((l) => l.ascii).join(".") + suffix;
  const nameLength = ascii.length - suffix.length;
  if (nameLength > MAX_NAME_LENGTH) {
    return err(`The name is ${nameLength} characters long in ASCII form; a domain name can be at most ${MAX_NAME_LENGTH}.`);
  }
  return ok({ ascii, unicode: labels.map((l) => l.unicode).join(".") + suffix, labels, warnings });
}
