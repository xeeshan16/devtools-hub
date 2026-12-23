import { err, ok, type ToolResult } from "./result";
import { formatIpv4, parseIpv4 } from "./subnet";

export type Ipv6Kind =
  | "Unspecified"
  | "Loopback"
  | "IPv4-mapped"
  | "NAT64 (RFC 6052)"
  | "Documentation"
  | "Teredo"
  | "6to4"
  | "Unique local (RFC 4193)"
  | "Link-local"
  | "Multicast"
  | "Global unicast"
  | "Reserved";

export type Ipv6Address = {
  /** RFC 5952 canonical text: lowercase, no leading zeros, longest zero run as `::`. */
  compressed: string;
  /** All eight groups as four hex digits each. */
  expanded: string;
  /** The nibble-reversed name used for PTR records. */
  reverseDns: string;
  /** The zone (scope) id after `%`, e.g. `eth0`; `null` when absent. */
  zone: string | null;
  kind: Ipv6Kind;
  /** The IPv4 address carried in an IPv4-mapped or NAT64 address. */
  embeddedIpv4: string | null;
  /** True when the input was already written in canonical form. */
  canonical: boolean;
  /** Present when the input had a `/prefix`. */
  network: Ipv6Network | null;
};

export type Ipv6Network = {
  prefix: number;
  /** The network in canonical CIDR notation, e.g. `2001:db8::/32`. */
  cidr: string;
  firstAddress: string;
  lastAddress: string;
  /** 2^(128 − prefix), written out in full with thousands separators. */
  totalAddresses: string;
  /** True when the address had bits set after the prefix, so it is not the network address. */
  hostBitsSet: boolean;
};

const ALL_ONES = (1n << 128n) - 1n;

/**
 * Parses IPv6 text into its eight 16-bit groups. Accepts `::` once, a dotted
 * IPv4 address in the last 32 bits (`::ffff:192.0.2.1`) and any case.
 * Errors name the group at fault rather than just rejecting the address.
 */
export function parseIpv6Groups(input: string): ToolResult<number[]> {
  const text = input.trim();
  if (!text) return err("Enter an IPv6 address, such as 2001:db8::1.");
  if (!text.includes(":")) {
    return err(`"${text}" has no colons, so it is not an IPv6 address; IPv6 groups are separated by ":".`);
  }
  const bad = /[^\da-fA-F:.]/.exec(text);
  if (bad) return err(`"${bad[0]}" is not allowed in an IPv6 address; use hex digits 0–9 and a–f, ":" and "::".`);
  if (text.includes(":::")) return err('":::" is not valid; "::" stands for one or more groups of zeros.');

  const halves = text.split("::");
  if (halves.length > 2) return err('"::" may appear only once, or the number of zero groups it stands for would be ambiguous.');
  const compressed = halves.length === 2;

  const head = splitGroups(halves[0], compressed ? "start" : "both");
  if (!head.ok) return head;
  const tail = compressed ? splitGroups(halves[1], "end") : ok<string[]>([]);
  if (!tail.ok) return tail;

  // A dotted IPv4 address may only be the very last piece, and fills two groups.
  const pieces = [...head.value, ...tail.value];
  const parsedHead: number[] = [];
  const parsedTail: number[] = [];
  for (const [index, piece] of pieces.entries()) {
    const target = index < head.value.length ? parsedHead : parsedTail;
    if (piece.includes(".")) {
      if (index !== pieces.length - 1 || (compressed && target === parsedHead)) {
        return err(`The IPv4 part "${piece}" must come last, in the final 32 bits of the address.`);
      }
      const v4 = parseIpv4(piece);
      if (!v4.ok) return err(`Embedded IPv4 "${piece}": ${v4.error}`);
      target.push(Math.floor(v4.value / 65536), v4.value % 65536);
      continue;
    }
    if (piece.length > 4) {
      return err(`Group "${piece}" has ${piece.length} hex digits; each group holds at most 4.`);
    }
    target.push(Number.parseInt(piece, 16));
  }

  const count = parsedHead.length + parsedTail.length;
  if (!compressed) {
    if (count !== 8) {
      return err(`A full IPv6 address has 8 groups; this has ${count}. Use "::" to stand for a run of zero groups.`);
    }
    return ok(parsedHead);
  }
  if (count > 7) {
    return err(`With "::" there must be at most 7 other groups, since "::" stands for at least one; this has ${count}.`);
  }
  return ok([...parsedHead, ...Array<number>(8 - count).fill(0), ...parsedTail]);
}

function splitGroups(part: string, side: "start" | "end" | "both"): ToolResult<string[]> {
  if (part === "") return ok([]);
  const groups = part.split(":");
  const empty = groups.findIndex((g) => g === "");
  if (empty !== -1) {
    if (empty === 0 && side !== "end") return err('An address cannot start with a single ":"; use "::" for leading zeros.');
    if (empty === groups.length - 1 && side !== "start") return err('An address cannot end with a single ":"; use "::" for trailing zeros.');
    return err('Two groups need exactly one ":" between them; an empty group is only allowed as "::".');
  }
  return ok(groups);
}

function toBigInt(groups: number[]): bigint {
  return groups.reduce((acc, g) => (acc << 16n) | BigInt(g), 0n);
}

function toGroups(value: bigint): number[] {
  return Array.from({ length: 8 }, (_, i) => Number((value >> BigInt((7 - i) * 16)) & 0xffffn));
}

/** RFC 5952 §4: the longest run of two or more zero groups becomes `::`, the first on a tie. */
export function compressGroups(groups: number[]): string {
  if (isIpv4Mapped(groups)) return `::ffff:${embeddedIpv4Of(groups)}`;
  let bestStart = -1;
  let bestLength = 1;
  for (let i = 0; i < 8; ) {
    if (groups[i] !== 0) {
      i++;
      continue;
    }
    let j = i;
    while (j < 8 && groups[j] === 0) j++;
    if (j - i > bestLength) {
      bestStart = i;
      bestLength = j - i;
    }
    i = j;
  }
  const hex = groups.map((g) => g.toString(16));
  if (bestStart === -1) return hex.join(":");
  return `${hex.slice(0, bestStart).join(":")}::${hex.slice(bestStart + bestLength).join(":")}`;
}

export function expandGroups(groups: number[]): string {
  return groups.map((g) => g.toString(16).padStart(4, "0")).join(":");
}

export function reverseDnsName(groups: number[]): string {
  const nibbles = expandGroups(groups).replaceAll(":", "").split("");
  return `${nibbles.reverse().join(".")}.ip6.arpa`;
}

function isIpv4Mapped(groups: number[]): boolean {
  return groups.slice(0, 5).every((g) => g === 0) && groups[5] === 0xffff;
}

function isNat64(groups: number[]): boolean {
  return groups[0] === 0x64 && groups[1] === 0xff9b && groups.slice(2, 6).every((g) => g === 0);
}

function embeddedIpv4Of(groups: number[]): string {
  return formatIpv4(groups[6] * 65536 + groups[7]);
}

function inPrefix(value: bigint, base: string, prefix: number): boolean {
  const parsed = parseIpv6Groups(base);
  if (!parsed.ok) return false;
  const mask = prefixMask(prefix);
  return (value & mask) === toBigInt(parsed.value);
}

function prefixMask(prefix: number): bigint {
  return prefix === 0 ? 0n : (ALL_ONES << BigInt(128 - prefix)) & ALL_ONES;
}

/** Classifies an address by the IANA special-purpose ranges developers meet most often. */
export function ipv6Kind(groups: number[]): Ipv6Kind {
  const value = toBigInt(groups);
  if (value === 0n) return "Unspecified";
  if (value === 1n) return "Loopback";
  if (isIpv4Mapped(groups)) return "IPv4-mapped";
  if (isNat64(groups)) return "NAT64 (RFC 6052)";
  if (inPrefix(value, "2001:db8::", 32) || inPrefix(value, "3fff::", 20)) return "Documentation";
  if (inPrefix(value, "2001::", 32)) return "Teredo";
  if (inPrefix(value, "2002::", 16)) return "6to4";
  if (inPrefix(value, "fc00::", 7)) return "Unique local (RFC 4193)";
  if (inPrefix(value, "fe80::", 10)) return "Link-local";
  if (inPrefix(value, "ff00::", 8)) return "Multicast";
  if (inPrefix(value, "2000::", 3)) return "Global unicast";
  return "Reserved";
}

function withSeparators(value: bigint): string {
  return value.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/**
 * Parses an IPv6 address as people paste it: bare, in URL brackets
 * (`[2001:db8::1]`), with a zone id (`fe80::1%eth0`) or with a prefix length
 * (`2001:db8::/32`). Blank input parses to `null`.
 */
export function parseIpv6(input: string): ToolResult<Ipv6Address | null> {
  let text = input.trim();
  if (!text) return ok(null);

  if (text.startsWith("[")) {
    const close = text.indexOf("]");
    if (close === -1) return err('The opening "[" has no matching "]".');
    const after = text.slice(close + 1);
    if (after && !after.startsWith("/")) {
      return err(`Remove "${after}" after the brackets; this tool reads the address only, not a port.`);
    }
    text = text.slice(1, close) + after;
  }

  let prefix: number | null = null;
  const slash = text.indexOf("/");
  if (slash !== -1) {
    const suffix = text.slice(slash + 1).trim();
    if (!/^\d{1,3}$/.test(suffix) || Number(suffix) > 128) {
      return err(`"/${suffix}" is not a valid prefix length; use a number from 0 to 128.`);
    }
    prefix = Number(suffix);
    text = text.slice(0, slash).trim();
  }

  let zone: string | null = null;
  const percent = text.indexOf("%");
  if (percent !== -1) {
    zone = text.slice(percent + 1);
    if (!zone) return err('The zone id after "%" is empty; write it like fe80::1%eth0, or drop the "%".');
    if (prefix !== null) return err("A zone id belongs to a single address, so it cannot be combined with a prefix length.");
    text = text.slice(0, percent);
  }

  const parsed = parseIpv6Groups(text);
  if (!parsed.ok) return parsed;
  const groups = parsed.value;
  const compressed = compressGroups(groups);

  let network: Ipv6Network | null = null;
  if (prefix !== null) {
    const value = toBigInt(groups);
    const mask = prefixMask(prefix);
    const first = value & mask;
    const last = first | (~mask & ALL_ONES);
    network = {
      prefix,
      cidr: `${compressGroups(toGroups(first))}/${prefix}`,
      firstAddress: compressGroups(toGroups(first)),
      lastAddress: compressGroups(toGroups(last)),
      totalAddresses: withSeparators(1n << BigInt(128 - prefix)),
      hostBitsSet: first !== value,
    };
  }

  const embedded = isIpv4Mapped(groups) || isNat64(groups) ? embeddedIpv4Of(groups) : null;

  return ok({
    compressed,
    expanded: expandGroups(groups),
    reverseDns: reverseDnsName(groups),
    zone,
    kind: ipv6Kind(groups),
    embeddedIpv4: embedded,
    canonical: text === compressed,
    network,
  });
}
