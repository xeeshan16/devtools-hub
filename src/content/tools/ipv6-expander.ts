import type { ToolContent } from "@/content/types";

export const ipv6ExpanderContent: ToolContent = {
  howToUse: [
    "Paste an IPv6 address in any form: compressed (2001:db8::1), fully expanded, uppercase, in URL brackets, with a zone id such as %eth0, or with an IPv4 tail such as ::ffff:192.0.2.1.",
    "The tool shows the address in RFC 5952 canonical form, the form to use in logs, configs and comparisons, and expanded to all eight groups of four hex digits. It also builds the ip6.arpa name for a reverse DNS (PTR) record and tells you what kind of address it is.",
    "Add a prefix length, such as /64, to see the network in CIDR notation, its first and last address and how many addresses it holds. An invalid address shows the exact problem, such as a second \"::\" or a group with five digits.",
  ],
  examples: [
    {
      title: "Compress a full address",
      note: "Leading zeros go, letters become lowercase and the longest run of zero groups becomes ::.",
      input: "2001:0DB8:0000:0000:0000:FF00:0042:8329",
      output: "Compressed 2001:db8::ff00:42:8329 · Documentation address.",
    },
    {
      title: "Expand a short address",
      note: "Useful when a tool or a firewall rule needs all 32 hex digits.",
      input: "fe80::1%eth0",
      output: "Expanded fe80:0000:0000:0000:0000:0000:0000:0001 · Link-local, zone id eth0.",
    },
    {
      title: "Network for a prefix",
      input: "2001:db8:abcd:12::/64",
      output: "First 2001:db8:abcd:12:: · last 2001:db8:abcd:12:ffff:ffff:ffff:ffff · 18,446,744,073,709,551,616 addresses.",
    },
    {
      title: "Two zero runs",
      note: "Only one run may be compressed, so the longer one wins.",
      input: "1:0:0:2:0:0:0:3",
      output: "Compressed 1:0:0:2::3.",
    },
  ],
  faq: [
    {
      question: "What is the canonical form of an IPv6 address?",
      answer:
        "RFC 5952 defines one recommended text form so that the same address is always written the same way: hex letters in lowercase, leading zeros in each group removed, and the longest run of two or more all-zero groups replaced by ::, the first run if two are equally long. A single zero group is written as 0, not ::. IPv4-mapped addresses are written with a dotted tail, as in ::ffff:192.0.2.1.",
    },
    {
      question: "Why can :: only appear once?",
      answer:
        ":: stands for as many zero groups as are needed to make eight groups in total. With two of them, nobody could tell how many zeros belong to each, so 1::2::3 has no single meaning and is invalid.",
    },
    {
      question: "How do I write a reverse DNS record for an IPv6 address?",
      answer:
        "Expand the address to 32 hex digits, reverse their order, put a dot between each digit and append .ip6.arpa. That name is where the PTR record goes. For 2001:db8::1 it starts with 1.0.0.0 and ends with 8.b.d.0.1.0.0.2.ip6.arpa. This tool builds the name for you.",
    },
    {
      question: "What is the %eth0 at the end of an address?",
      answer:
        "It is a zone id, also called a scope id. Link-local addresses (fe80::/10) can exist on every interface at once, so the zone id says which interface is meant. It is only meaningful on the host that wrote it, is not part of the address itself and is never sent on the wire.",
    },
    {
      question: "Which IPv6 addresses are safe to use in documentation?",
      answer:
        "2001:db8::/32 (RFC 3849) and the larger 3fff::/20 (RFC 9637) are reserved for examples and documentation, so they will never be routed on the internet. Use them in docs, tests and sample configs instead of real addresses.",
    },
  ],
};
