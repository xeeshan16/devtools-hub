"use client";

import { Info, TriangleAlert } from "lucide-react";
import { useMemo, useState } from "react";
import { CopyButton } from "@/components/tools/CopyButton";
import { InputPanel } from "@/components/tools/InputPanel";
import { parseIpv6, type Ipv6Address } from "@/lib/tools/ipv6";
import { cn } from "@/lib/utils";

const SAMPLE = "2001:0DB8:0000:0000:0000:FF00:0042:8329/64";

const PLACEHOLDER_ROWS = ["Compressed (RFC 5952)", "Expanded", "Reverse DNS (PTR)"];

/** The values shown as cards: the two text forms and the PTR name first, then the network if a prefix was given. */
function rowsOf(a: Ipv6Address | null): { name: string; value: string; wide?: boolean }[] {
  if (!a) return PLACEHOLDER_ROWS.map((name) => ({ name, value: "", wide: name.startsWith("Reverse") }));
  const rows: { name: string; value: string; wide?: boolean }[] = [
    { name: "Compressed (RFC 5952)", value: a.compressed },
    { name: "Expanded", value: a.expanded },
    { name: "Reverse DNS (PTR)", value: a.reverseDns, wide: true },
  ];
  if (a.embeddedIpv4) rows.push({ name: "Embedded IPv4", value: a.embeddedIpv4 });
  if (a.network) {
    rows.push(
      { name: "Network", value: a.network.cidr },
      { name: "First address", value: a.network.firstAddress },
      { name: "Last address", value: a.network.lastAddress },
      { name: "Total addresses", value: a.network.totalAddresses },
    );
  }
  return rows;
}

export function Ipv6ExpanderTool() {
  const [input, setInput] = useState("");

  const result = useMemo(() => parseIpv6(input), [input]);
  const parsed = result.ok ? result.value : null;

  return (
    <div className="space-y-4">
      <InputPanel
        value={input}
        onChange={setInput}
        title="IPv6 address"
        placeholder="Type an IPv6 address, e.g. 2001:db8::1, fe80::1%eth0 or 2001:db8:abcd:12::/64…"
        sample={SAMPLE}
        minRows={2}
      />

      {!result.ok ? (
        <p role="alert" className="text-danger flex items-start gap-2 text-[13px] leading-6">
          <TriangleAlert className="mt-1 h-3.5 w-3.5 shrink-0" aria-hidden />
          <span className="font-code break-words">{result.error}</span>
        </p>
      ) : null}

      {parsed ? (
        <p className="flex items-start gap-2 text-xs leading-5 text-muted">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>
            Address type: <span className="text-foreground">{parsed.kind}</span>.
            {parsed.zone ? (
              <>
                {" "}
                Zone id <span className="font-code text-foreground">{parsed.zone}</span> is local to this host and is
                not part of the address.
              </>
            ) : null}
            {parsed.canonical ? (
              " Already in canonical form."
            ) : (
              <>
                {" "}
                Not in canonical form; write it as{" "}
                <span className="font-code text-foreground">{parsed.compressed}</span>.
              </>
            )}
            {parsed.network?.hostBitsSet ? (
              <>
                {" "}
                It is a host inside <span className="font-code text-foreground">{parsed.network.cidr}</span>, not its
                network address.
              </>
            ) : null}
          </span>
        </p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        {rowsOf(parsed).map(({ name, value, wide }) => (
          <div
            key={name}
            className={cn(
              "flex min-w-0 items-center justify-between gap-2 rounded-lg border border-border bg-surface p-3",
              wide && "sm:col-span-2",
            )}
          >
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-foreground">{name}</p>
              <p className="font-code mt-1 text-[13px] break-all text-muted">{value || "—"}</p>
            </div>
            <CopyButton value={value} size="icon" label={`Copy ${name.toLowerCase()}`} disabled={!value} />
          </div>
        ))}
      </div>
    </div>
  );
}
