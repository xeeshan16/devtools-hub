import type { ToolContent } from "@/content/types";

export const punycodeConverterContent: ToolContent = {
  howToUse: [
    "Type or paste a domain name in either form: with Unicode characters, such as bücher.example, or in its ASCII form with xn-- labels, such as xn--bcher-kva.example. You can also paste a whole URL and the tool uses its host.",
    "The tool converts each label in whichever direction it needs and shows the whole name in both forms, ready to copy, with a table of the labels and their length in ASCII, which is what the 63-character limit counts.",
    "Warnings point out names that browsers or registries will treat differently from what you expect, such as a label that mixes Latin and Cyrillic letters the way look-alike domains do, or an xn-- label that is not in canonical form.",
  ],
  examples: [
    {
      title: "Encode a Unicode domain",
      note: "Only the label with non-ASCII characters changes.",
      input: "bücher.example",
      output: "ASCII xn--bcher-kva.example.",
    },
    {
      title: "Decode an xn-- domain",
      input: "xn--e1afmkfd.xn--80akhbyknj4f",
      output: "Unicode пример.испытание.",
    },
    {
      title: "Spot a look-alike",
      note: "The first letter is Cyrillic а, not Latin a.",
      input: "аpple.com",
      output: "ASCII xn--pple-43d.com · warning: mixes Cyrillic and Latin characters.",
    },
    {
      title: "Fullwidth and uppercase input",
      note: "IDNA maps the name before encoding, so these become plain ASCII.",
      input: "ＥＸＡＭＰＬＥ.com",
      output: "ASCII example.com.",
    },
  ],
  faq: [
    {
      question: "What is Punycode?",
      answer:
        "Punycode (RFC 3492) is a way to write any Unicode string using only the letters a–z, the digits 0–9 and hyphens, the characters DNS has always allowed. The ASCII characters of the label are kept and the others are encoded after the last hyphen. IDNA marks an encoded label with the prefix xn--, so bücher is stored in DNS as xn--bcher-kva.",
    },
    {
      question: "Which form should I use in DNS records, certificates and configs?",
      answer:
        "The ASCII form. DNS zone files, TLS certificates, HTTP Host headers, email routing and most server configs expect the xn-- form, and a few tools convert for you. Browsers and email clients show the Unicode form to people when they consider it safe.",
    },
    {
      question: "Why does my browser show some domains in xn-- form?",
      answer:
        "To protect against homograph attacks. Letters from different scripts can look identical, such as Latin a and Cyrillic а, so a name like аpple.com can imitate a real one. Browsers show the Unicode form only when a name passes their checks, which reject most mixes of scripts, and fall back to the xn-- form otherwise. This tool warns about mixed-script labels for the same reason.",
    },
    {
      question: "Is the 63-character label limit counted before or after encoding?",
      answer:
        "After. DNS limits each label to 63 octets and the whole name to 253 characters in its ASCII form, so a label that looks short in Unicode can be too long once encoded, especially in scripts far from ASCII. The labels table shows each label's encoded length.",
    },
    {
      question: "Does this match how browsers convert domain names?",
      answer:
        "For ordinary names, yes: like the IDNA mapping browsers use (UTS #46), it normalizes compatibility characters such as fullwidth letters and lowercases the name before encoding, and the results are tested against the URL standard's host conversion. Browsers apply the full mapping table, which also removes a few invisible characters and rejects some symbols, so in rare cases they may refuse a name this tool converts.",
    },
  ],
};
