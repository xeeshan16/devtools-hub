import type { ToolContent } from "@/content/types";

export const structuredFieldParserContent: ToolContent = {
  howToUse: [
    "Paste a structured header with or without its name, for example a line copied from curl -v or your browser's network panel. Headers defined as structured fields, such as Priority, Cache-Status, Content-Digest and Sec-CH-UA, set the type; for any other header choose list, dictionary or item, or let the tool guess. Several lines are combined like several lines of the same header.",
    "Each member is shown with its type (integer, decimal, string, token, byte sequence, boolean, date or display string) and its parameters, along with the canonical form a conforming sender would write.",
    "Invalid values are reported with the character position where parsing failed, since RFC 9651 tells recipients to ignore a field that does not parse. Warnings flag duplicate keys, a Priority urgency outside 0 to 7, deprecated or wrongly sized digests and values of the wrong type.",
  ],
  examples: [
    {
      title: "Response priority",
      note: "A dictionary: a key without a value is the boolean true.",
      input: "Priority: u=1, i",
      output: "Dictionary of 2: u = 1 (integer), i = ?1 (boolean). Urgency 1, sent incrementally.",
    },
    {
      title: "Cache-Status from two caches",
      note: "A list of tokens, each with parameters; spaces after semicolons are dropped in the canonical form.",
      input: "Cache-Status: ExampleCache; hit; ttl=376, OriginCache; fwd=uri-miss; stored",
      output: "List of 2: ExampleCache with hit and ttl=376, OriginCache with fwd=uri-miss and stored. Canonical: ExampleCache;hit;ttl=376, OriginCache;fwd=uri-miss;stored",
    },
    {
      title: "A content digest",
      input: "Content-Digest: sha-256=:X48E9qOokqqrvdts8nOJRJN3OWDUoyWxBf7kbu9DBPE=:",
      output: "Dictionary of 1: sha-256 = a 32-byte byte sequence, the right length for SHA-256, with no warnings.",
    },
    {
      title: "A common mistake",
      note: "Dictionary keys must be lowercase, so the whole header is ignored.",
      input: "Priority: U=1",
      output: "Not a valid structured field dictionary: Keys must be lowercase, but the dictionary key starts with \"U\" (at character 1).",
    },
  ],
  faq: [
    {
      question: "What are HTTP structured fields?",
      answer:
        "Structured fields, defined in RFC 9651 (which replaced RFC 8941), are a common syntax for new HTTP headers. A field is a list, a dictionary or a single item, and items are integers, decimals, strings, tokens, byte sequences, booleans, dates or display strings, each optionally with parameters. A shared parser means new headers no longer need their own ad hoc grammar.",
    },
    {
      question: "Which headers use structured fields?",
      answer:
        "Most headers defined since 2021, including Priority, Cache-Status, Proxy-Status, CDN-Cache-Control, Content-Digest, Repr-Digest, Signature-Input and Signature, Accept-CH, the Sec-CH-UA client hints, the Sec-Fetch metadata headers, Permissions-Policy, Cross-Origin-Embedder-Policy and Cross-Origin-Opener-Policy. Older headers such as Cache-Control and Accept have their own syntax, which looks similar but is not the same.",
    },
    {
      question: "What happens when a structured header is invalid?",
      answer:
        "RFC 9651 tells recipients to treat a field that fails to parse as if it were not there, so one stray character, an uppercase key or a trailing comma silently disables the whole header. That is why this tool reports the exact position where parsing stopped.",
    },
    {
      question: "What is the difference between a token and a string?",
      answer:
        "A token is written bare and starts with a letter or *, such as require-corp or hit. A string is written in double quotes and can hold spaces and any printable ASCII, with \\\" and \\\\ as the only escapes. Headers specify which they expect, and recipients may reject the other. For text beyond ASCII, RFC 9651 adds display strings, written %\"...\" with UTF-8 bytes percent-encoded.",
    },
    {
      question: "What is the canonical form for?",
      answer:
        "Serializing a parsed value gives one canonical spelling: no spaces around semicolons, single spaces in inner lists, Base64 with padding, decimals without trailing zeros and the last of any duplicate keys. Signatures over headers (RFC 9421) use the canonical form, so comparing it with what you send shows differences that can break verification.",
    },
  ],
};
