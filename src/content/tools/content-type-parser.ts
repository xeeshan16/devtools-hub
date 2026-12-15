import type { ToolContent } from "@/content/types";

export const contentTypeParserContent: ToolContent = {
  howToUse: [
    "Paste a Content-Type header value, with or without the Content-Type: prefix. Lines copied from curl -v or DevTools work as they are.",
    "The summary shows the media type in its normalized type/subtype form, what it means, its structured syntax suffix (such as +json), the charset and, for multipart bodies, the boundary. Every parameter is listed with quotes and escapes removed.",
    "Warnings flag mistakes that make clients mis-decode a body or reject it with 415 Unsupported Media Type: a multipart type with a missing or invalid boundary, text without a charset, a charset on JSON or binary content, obsolete types like application/javascript, and wildcards that only belong in Accept.",
  ],
  examples: [
    {
      title: "HTML page",
      note: "The header a server sends with a web page.",
      input: "Content-Type: text/html; charset=utf-8",
      output: "Media type text/html: an HTML document · charset utf-8.",
    },
    {
      title: "Multipart form upload",
      note: "What a browser sends when a form has a file input.",
      input: "Content-Type: multipart/form-data; boundary=----WebKitFormBoundary7MA4YWxkTrZu0gW",
      output: "Media type multipart/form-data · boundary ----WebKitFormBoundary7MA4YWxkTrZu0gW.",
    },
    {
      title: "API error with a +json suffix",
      note: "Problem details for HTTP APIs, which any JSON parser can read.",
      input: "Content-Type: application/problem+json",
      output: "Media type application/problem+json · suffix json.",
    },
    {
      title: "Charset on JSON",
      note: "Common and harmless, but JSON defines no charset parameter.",
      input: "Content-Type: application/json; charset=utf-8",
      output: "Warning: JSON has no charset parameter (RFC 8259); it is always UTF-8.",
    },
  ],
  faq: [
    {
      question: "What is the Content-Type header?",
      answer:
        "Content-Type, defined in RFC 9110, states the media type of a request or response body, such as text/html or application/json, so the recipient knows how to decode and display it. It can carry parameters after semicolons, most often charset for text and boundary for multipart bodies. A server that can't handle the type of a request body answers 415 Unsupported Media Type.",
    },
    {
      question: "What is the difference between Content-Type and Accept?",
      answer:
        "Content-Type describes the body that is actually being sent, so it names exactly one media type. Accept is a request header listing the types the client would like in the response, with wildcards such as */* and q-values for preference. A wildcard or a comma-separated list in Content-Type is always a mistake.",
    },
    {
      question: "Should I add charset=utf-8 to application/json?",
      answer:
        "It isn't needed. RFC 8259 requires JSON exchanged between systems to be UTF-8 and defines no charset parameter, so recipients ignore it. It is harmless and many frameworks add it anyway. For text types such as text/html, text/plain and text/csv the charset does matter: without it, browsers guess, often as windows-1252, and accented characters come out garbled.",
    },
    {
      question: "What is the multipart boundary?",
      answer:
        "A multipart body, such as a multipart/form-data upload, is split into parts by a delimiter line made of two dashes and the boundary string. The boundary must not appear anywhere inside the parts, may be at most 70 characters, and may only use letters, digits, spaces and the characters '()+_,-./:=?. When you send multipart bodies with fetch or FormData, let the browser set the Content-Type so it generates the boundary for you.",
    },
    {
      question: "What does a suffix like +json or +xml mean?",
      answer:
        "A structured syntax suffix (RFC 6838) says the body uses a generic format with a more specific meaning: application/problem+json is JSON describing an API error, and image/svg+xml is XML describing a vector image. Clients that don't know the specific type can still parse the body with a generic JSON or XML parser.",
    },
  ],
};
