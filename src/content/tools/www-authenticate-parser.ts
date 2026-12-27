import type { ToolContent } from "@/content/types";

export const wwwAuthenticateParserContent: ToolContent = {
  howToUse: [
    "Paste a WWW-Authenticate or Proxy-Authenticate response header, with or without its name, for example a line copied from curl -v or your browser's network panel. Paste several lines when a response sends the header more than once.",
    "Each challenge is listed with its scheme, what that scheme is, and every parameter with its value and meaning. Bearer and DPoP error codes are explained along with the status code they go with.",
    "Warnings flag what makes clients fail or fall back: a missing realm or nonce, an unquoted realm, a charset other than UTF-8, Digest with MD5, unknown error codes and parameters given twice.",
  ],
  examples: [
    {
      title: "Expired OAuth token",
      note: "An API tells the client why its access token was refused.",
      input: 'WWW-Authenticate: Bearer realm="api", error="invalid_token", error_description="The access token expired"',
      output: "Bearer challenge · error invalid_token: the token is expired, revoked or invalid; answer 401 and let the client get a new one.",
    },
    {
      title: "Two challenges in one header",
      note: "Commas separate both challenges and parameters; a new scheme name starts a new challenge.",
      input: 'Newauth realm="apps", type=1, title="Login to \\"apps\\"", Basic realm="simple"',
      output: 'Challenge 1: Newauth with realm, type and title (Login to "apps"). Challenge 2: Basic with realm simple.',
    },
    {
      title: "Digest with SHA-256",
      input: 'Digest realm="http-auth@example.org", qop="auth, auth-int", algorithm=SHA-256, nonce="7ypf/xlj9XXwfDPEoM4URrv/xwf94BcCAzFZH4GiTo0v"',
      output: "Digest challenge with realm, qop, algorithm SHA-256 and nonce, and no warnings.",
    },
    {
      title: "Windows integrated auth",
      note: "Negotiate and NTLM challenges carry no parameters, or a single Base64 token68.",
      input: "WWW-Authenticate: Negotiate\nWWW-Authenticate: NTLM",
      output: "Two challenges: Negotiate (SPNEGO, Kerberos) and NTLM, both without parameters.",
    },
  ],
  faq: [
    {
      question: "What is the WWW-Authenticate header?",
      answer:
        "WWW-Authenticate, defined in RFC 9110, is sent with a 401 Unauthorized response to tell the client how to authenticate. It lists one or more challenges, each an authentication scheme such as Basic, Bearer or Digest with parameters like realm. The client picks a scheme it supports and retries with an Authorization header. Proxies do the same with Proxy-Authenticate, 407 Proxy Authentication Required and Proxy-Authorization.",
    },
    {
      question: "Why does a browser show a login prompt for some APIs?",
      answer:
        "Browsers show their built-in username and password dialog when a 401 response carries a Basic or Digest challenge. APIs that use tokens usually send Bearer instead, which browsers do not prompt for. If a single-page app triggers unexpected login popups, check whether the API answers fetch requests with WWW-Authenticate: Basic.",
    },
    {
      question: "What do the Bearer error codes mean?",
      answer:
        "RFC 6750 defines three: invalid_request for a malformed request (400 Bad Request), invalid_token for a token that is expired, revoked or otherwise invalid (401 Unauthorized), and insufficient_scope for a valid token without the needed permissions (403 Forbidden). The error_description parameter explains the problem to developers, and scope names the scopes the resource needs.",
    },
    {
      question: "What is a realm?",
      answer:
        "The realm names a protection space on the server. Clients reuse the credentials that worked for one URL on other URLs in the same realm, so a server with separate user databases should give each its own realm. RFC 9110 defines realm as a quoted string, and Basic and Digest require it.",
    },
    {
      question: "Can a response offer several authentication schemes?",
      answer:
        "Yes. A server can list several challenges in one header or send the header several times, and the client should choose the most secure scheme it understands. Parsing the header is tricky because commas separate both challenges and their parameters; a token followed by an equals sign is a parameter, and anything else starts a new challenge.",
    },
  ],
};
