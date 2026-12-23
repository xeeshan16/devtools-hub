import { describe, expect, it } from "vitest";
import type { ToolResult } from "./result";
import { compressGroups, ipv6Kind, parseIpv6, parseIpv6Groups, type Ipv6Address } from "./ipv6";

function value<T>(result: ToolResult<T>): T {
  if (!result.ok) throw new Error(`expected ok, got: ${result.error}`);
  return result.value;
}

function error<T>(result: ToolResult<T>): string {
  if (result.ok) throw new Error("expected an error");
  return result.error;
}

function address(input: string): Ipv6Address {
  const a = value(parseIpv6(input));
  if (!a) throw new Error("expected an address, got null");
  return a;
}

function groups(text: string): number[] {
  return value(parseIpv6Groups(text));
}

describe("parseIpv6Groups", () => {
  it("reads full, compressed and mixed forms", () => {
    expect(groups("2001:0db8:0000:0000:0000:ff00:0042:8329")).toEqual([0x2001, 0xdb8, 0, 0, 0, 0xff00, 0x42, 0x8329]);
    expect(groups("2001:DB8::FF00:42:8329")).toEqual([0x2001, 0xdb8, 0, 0, 0, 0xff00, 0x42, 0x8329]);
    expect(groups("::")).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
    expect(groups("::1")).toEqual([0, 0, 0, 0, 0, 0, 0, 1]);
    expect(groups("1::")).toEqual([1, 0, 0, 0, 0, 0, 0, 0]);
    expect(groups("::ffff:192.0.2.1")).toEqual([0, 0, 0, 0, 0, 0xffff, 0xc000, 0x201]);
    expect(groups("1:2:3:4:5:6:1.2.3.4")).toEqual([1, 2, 3, 4, 5, 6, 0x102, 0x304]);
  });

  it("allows :: to stand for a single zero group", () => {
    expect(groups("1:2:3:4:5:6:7::")).toEqual([1, 2, 3, 4, 5, 6, 7, 0]);
  });

  it("rejects the wrong number of groups", () => {
    expect(error(parseIpv6Groups("1:2:3:4:5:6:7"))).toMatch(/8 groups; this has 7/);
    expect(error(parseIpv6Groups("1:2:3:4:5:6:7:8:9"))).toMatch(/8 groups; this has 9/);
    expect(error(parseIpv6Groups("1:2:3:4::5:6:7:8"))).toMatch(/at most 7 other groups.*has 8/);
  });

  it("names the problem with colons", () => {
    expect(error(parseIpv6Groups("1::2::3"))).toMatch(/"::" may appear only once/);
    expect(error(parseIpv6Groups("1:::2"))).toMatch(/":::" is not valid/);
    expect(error(parseIpv6Groups(":1:2:3:4:5:6:7"))).toMatch(/cannot start with a single ":"/);
    expect(error(parseIpv6Groups("1:2:3:4:5:6:7:"))).toMatch(/cannot end with a single ":"/);
    expect(error(parseIpv6Groups(":1::"))).toMatch(/cannot start with a single ":"/);
    expect(error(parseIpv6Groups("::1:"))).toMatch(/cannot end with a single ":"/);
    expect(error(parseIpv6Groups("1:2::3::"))).toMatch(/only once/);
  });

  it("rejects bad groups and characters", () => {
    expect(error(parseIpv6Groups("2001:db8::12345"))).toBe('Group "12345" has 5 hex digits; each group holds at most 4.');
    expect(error(parseIpv6Groups("2001:db8::g"))).toMatch(/^"g" is not allowed/);
    expect(error(parseIpv6Groups("192.168.1.1"))).toMatch(/no colons/);
  });

  it("only accepts an IPv4 part at the very end", () => {
    expect(error(parseIpv6Groups("1.2.3.4::1"))).toMatch(/must come last/);
    expect(error(parseIpv6Groups("1.2.3.4::"))).toMatch(/must come last/);
    expect(error(parseIpv6Groups("::1.2.3.4:1"))).toMatch(/must come last/);
    expect(error(parseIpv6Groups("::ffff:1.2.3.256"))).toMatch(/^Embedded IPv4 "1.2.3.256": Octet 4 is 256/);
  });
});

describe("compressGroups (RFC 5952)", () => {
  it("drops leading zeros and uses lowercase", () => {
    expect(compressGroups(groups("2001:0DB8:0000:0000:0000:FF00:0042:8329"))).toBe("2001:db8::ff00:42:8329");
  });

  it("compresses the longest zero run, the first one on a tie", () => {
    expect(compressGroups(groups("2001:db8:0:0:1:0:0:1"))).toBe("2001:db8::1:0:0:1");
    expect(compressGroups(groups("1:0:0:2:0:0:0:3"))).toBe("1:0:0:2::3");
  });

  it("never uses :: for a single zero group", () => {
    expect(compressGroups(groups("2001:db8:0:1:1:1:1:1"))).toBe("2001:db8:0:1:1:1:1:1");
  });

  it("writes IPv4-mapped addresses in mixed notation", () => {
    expect(compressGroups(groups("0:0:0:0:0:ffff:c000:0201"))).toBe("::ffff:192.0.2.1");
  });

  it("handles all-zero and edge runs", () => {
    expect(compressGroups(groups("0:0:0:0:0:0:0:0"))).toBe("::");
    expect(compressGroups(groups("0:0:0:0:0:0:0:1"))).toBe("::1");
    expect(compressGroups(groups("1:0:0:0:0:0:0:0"))).toBe("1::");
  });
});

describe("ipv6Kind", () => {
  it.each([
    ["::", "Unspecified"],
    ["::1", "Loopback"],
    ["::ffff:10.0.0.1", "IPv4-mapped"],
    ["64:ff9b::192.0.2.1", "NAT64 (RFC 6052)"],
    ["2001:db8::1", "Documentation"],
    ["3fff:fff::1", "Documentation"],
    ["2001:0:4136:e378::1", "Teredo"],
    ["2002:c000:201::1", "6to4"],
    ["fd12:3456:789a::1", "Unique local (RFC 4193)"],
    ["fe80::1", "Link-local"],
    ["ff02::1", "Multicast"],
    ["2606:4700::1111", "Global unicast"],
    ["4000::1", "Reserved"],
  ] as const)("%s is %s", (text, kind) => {
    expect(ipv6Kind(groups(text))).toBe(kind);
  });
});

describe("parseIpv6", () => {
  it("returns null for blank input", () => {
    expect(value(parseIpv6(""))).toBeNull();
    expect(value(parseIpv6("  \n"))).toBeNull();
  });

  it("expands, compresses and builds the reverse DNS name", () => {
    const a = address("2001:0db8:0000:0000:0000:ff00:0042:8329");
    expect(a.compressed).toBe("2001:db8::ff00:42:8329");
    expect(a.expanded).toBe("2001:0db8:0000:0000:0000:ff00:0042:8329");
    expect(a.reverseDns).toBe("9.2.3.8.2.4.0.0.0.0.f.f.0.0.0.0.0.0.0.0.0.0.0.0.8.b.d.0.1.0.0.2.ip6.arpa");
    expect(a.canonical).toBe(false);
    expect(a.network).toBeNull();
    expect(a.zone).toBeNull();
  });

  it("reports whether the input was already canonical", () => {
    expect(address("2001:db8::1").canonical).toBe(true);
    expect(address("2001:DB8::1").canonical).toBe(false);
    expect(address("2001:db8:0:0:0:0:0:1").canonical).toBe(false);
  });

  it("accepts brackets and zone ids", () => {
    expect(address("[2001:db8::1]").compressed).toBe("2001:db8::1");
    const linkLocal = address("fe80::1%eth0");
    expect(linkLocal.zone).toBe("eth0");
    expect(linkLocal.compressed).toBe("fe80::1");
    expect(linkLocal.canonical).toBe(true);
    expect(error(parseIpv6("fe80::1%"))).toMatch(/zone id after "%" is empty/);
    expect(error(parseIpv6("[2001:db8::1]:443"))).toMatch(/Remove ":443"/);
    expect(error(parseIpv6("[2001:db8::1"))).toMatch(/no matching "]"/);
  });

  it("extracts the embedded IPv4 address", () => {
    expect(address("::ffff:c000:201").embeddedIpv4).toBe("192.0.2.1");
    expect(address("64:ff9b::c000:201").embeddedIpv4).toBe("192.0.2.1");
    expect(address("2001:db8::c000:201").embeddedIpv4).toBeNull();
  });

  it("works out the network for a prefix", () => {
    const n = address("2001:db8:abcd:12::/64").network!;
    expect(n.cidr).toBe("2001:db8:abcd:12::/64");
    expect(n.firstAddress).toBe("2001:db8:abcd:12::");
    expect(n.lastAddress).toBe("2001:db8:abcd:12:ffff:ffff:ffff:ffff");
    expect(n.totalAddresses).toBe("18,446,744,073,709,551,616");
    expect(n.hostBitsSet).toBe(false);
  });

  it("flags host bits after the prefix", () => {
    const n = address("2001:db8::1/48").network!;
    expect(n.cidr).toBe("2001:db8::/48");
    expect(n.hostBitsSet).toBe(true);
  });

  it("handles /0 and /128", () => {
    const all = address("::/0").network!;
    expect(all.lastAddress).toBe("ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff");
    expect(all.totalAddresses).toBe("340,282,366,920,938,463,463,374,607,431,768,211,456");
    const one = address("2001:db8::1/128").network!;
    expect(one.firstAddress).toBe("2001:db8::1");
    expect(one.lastAddress).toBe("2001:db8::1");
    expect(one.totalAddresses).toBe("1");
  });

  it("rejects bad prefixes", () => {
    expect(error(parseIpv6("2001:db8::/129"))).toMatch(/"\/129" is not a valid prefix length/);
    expect(error(parseIpv6("2001:db8::/x"))).toMatch(/not a valid prefix length/);
    expect(error(parseIpv6("fe80::1%eth0/64"))).toMatch(/cannot be combined with a prefix/);
  });
});
