import { err, ok, type ToolResult } from "./result";

export type AuthParam = {
  /** The parameter name, lowercased: auth-param names are case-insensitive. */
  name: string;
  /** The value, with quoted-string escapes removed. */
  value: string;
  /** Whether the value was sent as a quoted-string. */
  quoted: boolean;
  /** What the parameter means for this scheme, or null when it is not a known one. */
  meaning: string | null;
};

export type Challenge = {
  /** The auth-scheme as written. Schemes are case-insensitive. */
  scheme: string;
  /** The scheme's name and specification, or null for a scheme this tool does not know. */
  about: string | null;
  /** The token68 form of the challenge (rare in challenges), or null. */
  token68: string | null;
  params: AuthParam[];
  /** Notes and problems specific to this challenge. */
  warnings: string[];
};

export type WwwAuthenticateResult = {
  /** Whether the input was a Proxy-Authenticate header (sent with 407) rather than WWW-Authenticate (sent with 401). */
  proxy: boolean;
  challenges: Challenge[];
  warnings: string[];
};

const PREFIX = /^(?:[<>]\s*)?(www|proxy)-authenticate\s*:\s*/i;
const TCHAR = /[!#$%&'*+\-.^_`|~\dA-Za-z]/;
const TOKEN68_CHAR = /[A-Za-z\d\-._~+/]/;

type SchemeInfo = { about: string; params: Record<string, string> };

const SCHEMES: Record<string, SchemeInfo> = {
  basic: {
    about: "Basic: a username and password, Base64-encoded in the Authorization header (RFC 7617).",
    params: {
      realm: "The protection space. Clients reuse the same credentials for every URL in the same realm.",
      charset: 'The encoding the server expects for the username and password. The only allowed value is "UTF-8".',
    },
  },
  bearer: {
    about: "Bearer: an OAuth 2.0 access token sent as Authorization: Bearer <token> (RFC 6750).",
    params: {
      realm: "The protection space, as in other schemes.",
      scope: "The space-separated OAuth scopes needed to access the resource.",
      error: "Why the request failed: invalid_request, invalid_token or insufficient_scope.",
      error_description: "A human-readable explanation of the error, for developers rather than end users.",
      error_uri: "A URL of a page that explains the error.",
      resource_metadata: "The URL of the protected resource's OAuth metadata document (RFC 9728), which names its authorization servers.",
    },
  },
  digest: {
    about: "Digest: the client proves it knows the password by hashing it with a server nonce (RFC 7616).",
    params: {
      realm: "The protection space, which is also part of the hashed credentials.",
      domain: "Space-separated URIs that share these credentials.",
      nonce: "A server-generated value the client hashes with the password; it limits replay.",
      opaque: "A value the client must send back unchanged.",
      stale: "true when the previous request failed only because its nonce had expired, so the client can retry with the new nonce without asking for the password again.",
      algorithm: "The hash algorithm: MD5, SHA-256 or SHA-512-256, optionally with -sess. MD5 when absent.",
      qop: "The quality of protection the server supports: auth, auth-int or both.",
      charset: 'The encoding for the username and password. The only allowed value is "UTF-8".',
      userhash: "true when the server supports hashed usernames.",
    },
  },
  dpop: {
    about: "DPoP: an OAuth access token bound to a key the client proves it holds on every request (RFC 9449).",
    params: {
      realm: "The protection space, as in other schemes.",
      scope: "The space-separated OAuth scopes needed to access the resource.",
      error: "Why the request failed: invalid_request, invalid_token, insufficient_scope, invalid_dpop_proof or use_dpop_nonce.",
      error_description: "A human-readable explanation of the error.",
      error_uri: "A URL of a page that explains the error.",
      algs: "The space-separated JWS algorithms the server accepts for DPoP proofs, e.g. ES256 PS256.",
    },
  },
  negotiate: {
    about: "Negotiate: SPNEGO, which uses Kerberos or falls back to NTLM, common on Windows intranets (RFC 4559).",
    params: {},
  },
  ntlm: {
    about: "NTLM: Microsoft's legacy challenge-response protocol. It authenticates a connection, not a request.",
    params: {},
  },
  hoba: {
    about: "HOBA: HTTP Origin-Bound Authentication, which signs a challenge with a per-origin key pair (RFC 7486).",
    params: {
      challenge: "The value the client signs.",
      "max-age": "How many seconds the client has to answer the challenge.",
      realm: "The protection space, as in other schemes.",
    },
  },
  mutual: {
    about: "Mutual: password-based mutual authentication, where the server proves it knows the password too (RFC 8120).",
    params: {},
  },
  "aws4-hmac-sha256": {
    about: "AWS4-HMAC-SHA256: AWS Signature Version 4, where each request is signed with a secret key.",
    params: {},
  },
};

const BEARER_ERRORS: Record<string, string> = {
  invalid_request: "The request is missing a parameter or is malformed; RFC 6750 says to answer 400 Bad Request.",
  invalid_token: "The access token is expired, revoked, malformed or invalid for another reason; RFC 6750 says to answer 401 Unauthorized. The client may get a new token and retry.",
  insufficient_scope: "The token is valid but lacks the scope this resource needs; RFC 6750 says to answer 403 Forbidden, with the needed scope in the scope parameter.",
};

const DPOP_ERRORS: Record<string, string> = {
  ...BEARER_ERRORS,
  invalid_dpop_proof: "The DPoP proof JWT is missing, malformed, or does not match the request or the token's key.",
  use_dpop_nonce: "The server wants a nonce in the DPoP proof. Retry with the value from the DPoP-Nonce response header.",
};

const DIGEST_ALGORITHMS = ["md5", "md5-sess", "sha-256", "sha-256-sess", "sha-512-256", "sha-512-256-sess"];

/**
 * Parses `WWW-Authenticate` and `Proxy-Authenticate` response headers
 * (RFC 9110 §11.6.1 and §11.7.1) into their challenges: each auth-scheme with
 * its auth-params or token68. Several lines are treated as several fields of
 * the same header. Known schemes (Basic, Bearer, Digest, DPoP and others) get
 * explanations of their parameters and checks for missing or invalid ones.
 */
export function parseWwwAuthenticate(input: string): ToolResult<WwwAuthenticateResult | null> {
  const fields: string[] = [];
  const kinds = new Set<string>();
  for (const rawLine of input.split(/\r?\n/)) {
    let line = rawLine.trim();
    const prefix = PREFIX.exec(line);
    if (prefix) {
      kinds.add(prefix[1].toLowerCase());
      line = line.slice(prefix[0].length);
    }
    if (line !== "") fields.push(line);
  }
  if (fields.length === 0) return ok(null);
  if (kinds.size > 1) {
    return err("The input mixes WWW-Authenticate and Proxy-Authenticate. They come from different servers and status codes (401 and 407), so paste one of them at a time.");
  }

  const challenges: Challenge[] = [];
  for (const field of fields) {
    const parsed = parseField(field);
    if (!parsed.ok) return parsed;
    challenges.push(...parsed.value);
  }
  if (challenges.length === 0) return err("The header lists no challenges. A 401 response must include at least one.");

  const warnings: string[] = [];
  const seen = new Map<string, number>();
  for (const challenge of challenges) {
    const key = challenge.scheme.toLowerCase();
    seen.set(key, (seen.get(key) ?? 0) + 1);
  }
  for (const [scheme, count] of seen) {
    if (count > 1 && scheme !== "digest") {
      warnings.push(`The ${challenges.find((c) => c.scheme.toLowerCase() === scheme)?.scheme} scheme is offered ${count} times. That is allowed, e.g. for different realms, but clients usually use only the first.`);
    }
  }
  if (seen.has("basic") && seen.size > 1) {
    warnings.push("Basic is offered next to other schemes. Clients pick the strongest scheme they understand, but a client that only knows Basic will send the password, so offer Basic only over HTTPS.");
  }

  return ok({ proxy: kinds.has("proxy"), challenges, warnings });
}

class Parser {
  pos = 0;
  constructor(readonly text: string) {}

  get done(): boolean {
    return this.pos >= this.text.length;
  }

  peek(): string {
    return this.text[this.pos] ?? "";
  }

  skipWhitespace(): number {
    const start = this.pos;
    while (this.peek() === " " || this.peek() === "\t") this.pos++;
    return this.pos - start;
  }

  /** Skips whitespace and empty list elements (#list allows ", ,"). */
  skipSeparators(): void {
    while (this.peek() === " " || this.peek() === "\t" || this.peek() === ",") this.pos++;
  }

  readToken(): string {
    const start = this.pos;
    while (!this.done && TCHAR.test(this.peek())) this.pos++;
    return this.text.slice(start, this.pos);
  }

  /** Whether a token followed by optional whitespace and "=" starts here: an auth-param, not a new challenge. */
  atParam(): boolean {
    const start = this.pos;
    const token = this.readToken();
    this.skipWhitespace();
    const isParam = token !== "" && this.peek() === "=";
    this.pos = start;
    return isParam;
  }

  /** Reads a token68 if one ends the challenge here, otherwise leaves the position alone. */
  readToken68(): string | null {
    const start = this.pos;
    while (!this.done && TOKEN68_CHAR.test(this.peek())) this.pos++;
    if (this.pos === start) return null;
    while (this.peek() === "=") this.pos++;
    const end = this.pos;
    this.skipWhitespace();
    if (this.done) return this.text.slice(start, end);
    if (this.peek() === ",") {
      // A parameter after the comma means the author meant a parameter list, e.g. realm=, charset="UTF-8".
      const comma = this.pos;
      this.skipSeparators();
      const paramFollows = !this.done && this.atParam();
      this.pos = comma;
      if (!paramFollows) return this.text.slice(start, end);
    }
    this.pos = start;
    return null;
  }

  readQuoted(): ToolResult<string> {
    const start = this.pos;
    this.pos++; // opening quote
    let value = "";
    while (!this.done) {
      const char = this.peek();
      if (char === '"') {
        this.pos++;
        return ok(value);
      }
      if (char === "\\") {
        this.pos++;
        if (this.done) break;
      }
      value += this.peek();
      this.pos++;
    }
    return err(`The quoted string starting at ${this.text.slice(start, start + 20)}… is never closed.`);
  }
}

function parseField(field: string): ToolResult<Challenge[]> {
  const p = new Parser(field);
  const challenges: Challenge[] = [];
  p.skipSeparators();
  while (!p.done) {
    const scheme = p.readToken();
    if (scheme === "") {
      return err(`Expected an auth-scheme such as Basic or Bearer at "${field.slice(p.pos, p.pos + 20)}".`);
    }
    const challenge: Challenge = { scheme, about: SCHEMES[scheme.toLowerCase()]?.about ?? null, token68: null, params: [], warnings: [] };
    challenges.push(challenge);

    const spaces = p.skipWhitespace();
    if (!p.done && p.peek() !== ",") {
      if (spaces === 0) return err(`"${scheme}" must be followed by a space before its parameters.`);
      const token68 = p.readToken68();
      if (token68 !== null) {
        challenge.token68 = token68;
      } else {
        const params = readParams(p, challenge);
        if (!params.ok) return params;
      }
    }
    p.skipSeparators();
  }
  for (const challenge of challenges) checkChallenge(challenge);
  return ok(challenges);
}

/** Reads a comma-separated auth-param list, stopping where the next challenge begins. */
function readParams(p: Parser, challenge: Challenge): ToolResult<void> {
  const info = SCHEMES[challenge.scheme.toLowerCase()];
  for (;;) {
    const name = p.readToken();
    if (name === "") return err(`Expected a parameter name after "${challenge.scheme}" at "${p.text.slice(p.pos, p.pos + 20)}".`);
    p.skipWhitespace();
    if (p.peek() !== "=") return err(`The ${challenge.scheme} parameter "${name}" has no "=" and value.`);
    p.pos++;
    p.skipWhitespace();

    let value: string;
    let quoted = false;
    if (p.peek() === '"') {
      const read = p.readQuoted();
      if (!read.ok) return read;
      value = read.value;
      quoted = true;
    } else {
      value = p.readToken();
      if (value === "") return err(`The ${challenge.scheme} parameter "${name}" has no value. Use a token or a quoted string, e.g. ${name}="…".`);
    }

    const lower = name.toLowerCase();
    if (challenge.params.some((param) => param.name === lower)) {
      challenge.warnings.push(`"${lower}" appears more than once. RFC 9110 allows each parameter only once per challenge, so clients may use either value.`);
    }
    challenge.params.push({ name: lower, value, quoted, meaning: info?.params[lower] ?? null });

    p.skipWhitespace();
    if (p.done) return ok(undefined);
    if (p.peek() !== ",") return err(`Expected "," after the ${challenge.scheme} parameter "${name}", found "${p.text.slice(p.pos, p.pos + 20)}".`);
    p.skipSeparators();
    if (p.done || !p.atParam()) return ok(undefined);
  }
}

function param(challenge: Challenge, name: string): AuthParam | undefined {
  return challenge.params.find((entry) => entry.name === name);
}

function checkChallenge(challenge: Challenge): void {
  const scheme = challenge.scheme.toLowerCase();
  const { warnings } = challenge;
  const realm = param(challenge, "realm");
  if (realm && !realm.quoted) {
    warnings.push("realm is not quoted. RFC 9110 defines realm as a quoted string, and some clients reject the bare-token form.");
  }

  if (scheme === "basic") {
    if (challenge.token68 !== null) warnings.push("Basic challenges take parameters, not a token68.");
    if (!realm) warnings.push("Basic requires a realm parameter (RFC 7617), e.g. Basic realm=\"api\".");
    checkCharset(challenge);
  } else if (scheme === "digest") {
    if (!realm) warnings.push("Digest requires a realm parameter (RFC 7616).");
    if (!param(challenge, "nonce")) warnings.push("Digest requires a nonce parameter (RFC 7616); clients cannot answer without one.");
    const algorithm = param(challenge, "algorithm");
    const name = algorithm?.value.toLowerCase();
    if (name !== undefined && !DIGEST_ALGORITHMS.includes(name)) {
      warnings.push(`"${algorithm?.value}" is not a registered Digest algorithm. Use SHA-256 or SHA-512-256.`);
    } else if (name === undefined || name.startsWith("md5")) {
      warnings.push(`${name === undefined ? "No algorithm is given, so clients use MD5" : "The algorithm is MD5"}, which RFC 7616 keeps only for backward compatibility. Offer SHA-256 first.`);
    }
    const stale = param(challenge, "stale");
    if (stale && !["true", "false"].includes(stale.value.toLowerCase())) warnings.push(`stale must be true or false, not "${stale.value}".`);
    checkCharset(challenge);
  } else if (scheme === "bearer" || scheme === "dpop") {
    const known = scheme === "bearer" ? BEARER_ERRORS : DPOP_ERRORS;
    const error = param(challenge, "error");
    if (error) {
      const meaning = known[error.value];
      if (meaning) error.meaning = meaning;
      else warnings.push(`"${error.value}" is not an error code defined for ${challenge.scheme}.`);
    } else if (param(challenge, "error_description") || param(challenge, "error_uri")) {
      warnings.push("error_description or error_uri is given without an error code.");
    }
    if (challenge.token68 !== null) warnings.push(`${challenge.scheme} challenges take parameters, not a token68.`);
  }
}

function checkCharset(challenge: Challenge): void {
  const charset = param(challenge, "charset");
  if (charset && charset.value.toLowerCase() !== "utf-8") {
    challenge.warnings.push(`charset is "${charset.value}", but the only value allowed is "UTF-8".`);
  }
}
