import { describe, expect, it } from "vitest";
import type { ToolResult } from "./result";
import { parseWwwAuthenticate, type WwwAuthenticateResult } from "./www-authenticate";

function parsed(result: ToolResult<WwwAuthenticateResult | null>): WwwAuthenticateResult {
  if (!result.ok) throw new Error(`expected ok, got: ${result.error}`);
  if (!result.value) throw new Error("expected a result, got null");
  return result.value;
}

function error(result: ToolResult<WwwAuthenticateResult | null>): string {
  if (result.ok) throw new Error("expected an error");
  return result.error;
}

describe("parseWwwAuthenticate", () => {
  it("returns null for empty input", () => {
    expect(parseWwwAuthenticate(" \n ")).toEqual({ ok: true, value: null });
    expect(parseWwwAuthenticate("WWW-Authenticate:")).toEqual({ ok: true, value: null });
  });

  it("parses a Basic challenge with realm and charset", () => {
    const result = parsed(parseWwwAuthenticate('WWW-Authenticate: Basic realm="Dev", charset="UTF-8"'));
    expect(result.proxy).toBe(false);
    expect(result.warnings).toEqual([]);
    expect(result.challenges).toHaveLength(1);
    const [basic] = result.challenges;
    expect(basic.scheme).toBe("Basic");
    expect(basic.about).toContain("RFC 7617");
    expect(basic.token68).toBeNull();
    expect(basic.warnings).toEqual([]);
    expect(basic.params.map(({ name, value, quoted }) => ({ name, value, quoted }))).toEqual([
      { name: "realm", value: "Dev", quoted: true },
      { name: "charset", value: "UTF-8", quoted: true },
    ]);
    expect(basic.params[0].meaning).toContain("protection space");
  });

  it("splits the RFC 9110 example into two challenges and unescapes quoted strings", () => {
    const result = parsed(parseWwwAuthenticate('Newauth realm="apps", type=1, title="Login to \\"apps\\"", Basic realm="simple"'));
    expect(result.challenges.map((c) => c.scheme)).toEqual(["Newauth", "Basic"]);
    const [newauth, basic] = result.challenges;
    expect(newauth.about).toBeNull();
    expect(newauth.params.map(({ name, value, quoted, meaning }) => ({ name, value, quoted, meaning }))).toEqual([
      { name: "realm", value: "apps", quoted: true, meaning: null },
      { name: "type", value: "1", quoted: false, meaning: null },
      { name: "title", value: 'Login to "apps"', quoted: true, meaning: null },
    ]);
    expect(basic.params).toHaveLength(1);
    expect(result.warnings).toEqual([expect.stringContaining("Basic is offered next to other schemes")]);
  });

  it("treats several lines as several header fields and strips curl -v markers", () => {
    const result = parsed(parseWwwAuthenticate('< www-authenticate: Negotiate\n< WWW-Authenticate: NTLM\n'));
    expect(result.challenges.map((c) => [c.scheme, c.params.length, c.token68])).toEqual([
      ["Negotiate", 0, null],
      ["NTLM", 0, null],
    ]);
  });

  it("reads a token68, including trailing padding", () => {
    const result = parsed(parseWwwAuthenticate("Negotiate oRQwEqADCgEAoQsGCSqGSIb3EgECAg==, Basic realm=\"x\""));
    expect(result.challenges[0].token68).toBe("oRQwEqADCgEAoQsGCSqGSIb3EgECAg==");
    expect(result.challenges[0].params).toEqual([]);
    expect(result.challenges[1].scheme).toBe("Basic");
  });

  it("explains Bearer error codes and the status they go with", () => {
    const result = parsed(
      parseWwwAuthenticate('Bearer realm="example", error="invalid_token", error_description="The access token expired"'),
    );
    const [bearer] = result.challenges;
    expect(bearer.warnings).toEqual([]);
    expect(bearer.params.find((p) => p.name === "error")?.meaning).toContain("401 Unauthorized");
    const scope = parsed(parseWwwAuthenticate('Bearer error="insufficient_scope", scope="read write"')).challenges[0];
    expect(scope.params[0].meaning).toContain("403 Forbidden");
    expect(scope.params[1]).toMatchObject({ name: "scope", value: "read write" });
  });

  it("flags unknown Bearer errors and descriptions without an error", () => {
    expect(parsed(parseWwwAuthenticate('Bearer error="expired"')).challenges[0].warnings).toEqual([
      expect.stringContaining('"expired" is not an error code'),
    ]);
    expect(parsed(parseWwwAuthenticate('Bearer error_description="nope"')).challenges[0].warnings).toEqual([
      expect.stringContaining("without an error code"),
    ]);
  });

  it("knows the DPoP-specific errors", () => {
    const dpop = parsed(parseWwwAuthenticate('DPoP error="use_dpop_nonce", algs="ES256 PS256"')).challenges[0];
    expect(dpop.warnings).toEqual([]);
    expect(dpop.params[0].meaning).toContain("DPoP-Nonce");
    expect(dpop.params[1].meaning).toContain("JWS algorithms");
  });

  it("checks Digest for a realm, a nonce and a modern algorithm", () => {
    const good = parsed(
      parseWwwAuthenticate('Digest realm="http-auth@example.org", qop="auth, auth-int", algorithm=SHA-256, nonce="7ypf/xlj9XXwfDPEoM4URrv/xwf94BcCAzFZH4GiTo0v", opaque="FQhe/qaU925kfnzjCev0ciny7QMkPqMAFRtzCUYo5tdS"'),
    );
    expect(good.warnings).toEqual([]);
    expect(good.challenges[0].warnings).toEqual([]);
    expect(good.challenges[0].params.find((p) => p.name === "qop")?.value).toBe("auth, auth-int");

    expect(parsed(parseWwwAuthenticate("Digest stale=maybe")).challenges[0].warnings).toEqual([
      expect.stringContaining("requires a realm"),
      expect.stringContaining("requires a nonce"),
      expect.stringContaining("clients use MD5"),
      expect.stringContaining("stale must be true or false"),
    ]);
    expect(parsed(parseWwwAuthenticate('Digest realm="r", nonce="n", algorithm=SHA-1')).challenges[0].warnings).toEqual([
      expect.stringContaining("not a registered Digest algorithm"),
    ]);
  });

  it("allows several Digest challenges, one per algorithm, without a warning", () => {
    const result = parsed(parseWwwAuthenticate('Digest realm="r", nonce="n", algorithm=SHA-256\nDigest realm="r", nonce="n", algorithm=MD5'));
    expect(result.challenges).toHaveLength(2);
    expect(result.warnings).toEqual([]);
    expect(result.challenges[1].warnings).toEqual([expect.stringContaining("The algorithm is MD5")]);
  });

  it("warns about a missing or unquoted realm, a bad charset and repeated parameters", () => {
    expect(parsed(parseWwwAuthenticate("Basic")).challenges[0].warnings).toEqual([expect.stringContaining("requires a realm")]);
    expect(parsed(parseWwwAuthenticate("Basic realm=api, charset=latin1, REALM=\"x\"")).challenges[0].warnings).toEqual([
      expect.stringContaining('"realm" appears more than once'),
      expect.stringContaining("realm is not quoted"),
      expect.stringContaining('charset is "latin1"'),
    ]);
  });

  it("warns when a scheme other than Digest is offered more than once", () => {
    const result = parsed(parseWwwAuthenticate('Bearer realm="a", Bearer realm="b"'));
    expect(result.warnings).toEqual([expect.stringContaining("Bearer scheme is offered 2 times")]);
  });

  it("recognises Proxy-Authenticate and refuses a mix of the two headers", () => {
    expect(parsed(parseWwwAuthenticate('Proxy-Authenticate: Basic realm="proxy"')).proxy).toBe(true);
    expect(error(parseWwwAuthenticate('WWW-Authenticate: Basic realm="a"\nProxy-Authenticate: Basic realm="b"'))).toContain("mixes");
  });

  it("ignores empty list elements", () => {
    const result = parsed(parseWwwAuthenticate(' , Basic realm="a", , Bearer ,'));
    expect(result.challenges.map((c) => [c.scheme, c.params.length])).toEqual([
      ["Basic", 1],
      ["Bearer", 0],
    ]);
  });

  it("accepts whitespace around = in parameters", () => {
    const result = parsed(parseWwwAuthenticate('Basic realm = "a"'));
    expect(result.challenges[0].params[0]).toMatchObject({ name: "realm", value: "a" });
  });

  it("reads a lone word after the scheme as a token68, as the grammar does, and flags it for Basic", () => {
    const [basic] = parsed(parseWwwAuthenticate("Basic realm=")).challenges;
    expect(basic.token68).toBe("realm=");
    expect(basic.warnings).toEqual([expect.stringContaining("not a token68"), expect.stringContaining("requires a realm")]);
  });

  it("reports syntax errors", () => {
    expect(error(parseWwwAuthenticate('Basic realm="unterminated'))).toContain("never closed");
    expect(error(parseWwwAuthenticate('Basic realm=, charset="UTF-8"'))).toContain("has no value");
    expect(error(parseWwwAuthenticate('Basic realm="a" charset="UTF-8"'))).toContain('Expected ","');
    expect(error(parseWwwAuthenticate('"Basic"'))).toContain("Expected an auth-scheme");
    expect(error(parseWwwAuthenticate("Basic realm=a b"))).toContain('Expected ","');
  });
});
