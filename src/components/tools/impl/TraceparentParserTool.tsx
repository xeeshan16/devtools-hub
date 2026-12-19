"use client";

import { TriangleAlert } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { CopyButton } from "@/components/tools/CopyButton";
import { InputPanel } from "@/components/tools/InputPanel";
import { parseTraceContext, type TraceContextResult, type TraceStateEntry } from "@/lib/tools/trace-context";

const SAMPLE = [
  "traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01",
  "tracestate: rojo=00f067aa0ba902b7,congo=t61rcWkgMzE",
].join("\n");

function SummaryCard({ value }: { value: TraceContextResult }) {
  const rows: [string, ReactNode][] = [
    ["Version", <span key="version" className="font-code">{value.version}</span>],
    [
      "Trace id",
      <span key="trace" className="flex flex-wrap items-center gap-2">
        <span className="font-code font-semibold break-all">{value.traceId}</span>
        <CopyButton value={value.traceId} label="Copy trace id" />
      </span>,
    ],
    [
      "Parent id",
      <span key="parent" className="flex flex-wrap items-center gap-2">
        <span className="font-code break-all">{value.parentId}</span>
        <CopyButton value={value.parentId} label="Copy parent id" />
      </span>,
    ],
    ["Flags", <span key="flags" className="font-code">{value.flags}</span>],
    ["Sampled", value.sampled ? "Yes: the caller may have recorded this trace" : "No: the caller did not record this trace"],
    ["Random trace id", value.random ? "Yes: at least the last 7 bytes are random" : "Not stated"],
  ];

  return (
    <section aria-labelledby="tp-summary" className="rounded-lg border border-border bg-surface p-3">
      <h2 id="tp-summary" className="text-xs font-semibold tracking-wide text-muted uppercase">
        Summary
      </h2>
      <dl className="mt-2 grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1 text-xs leading-5">
        {rows.map(([label, content]) => (
          <div key={label} className="contents">
            <dt className="text-muted">{label}</dt>
            <dd className="text-foreground">{content}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function StateTable({ entries }: { entries: TraceStateEntry[] }) {
  return (
    <section aria-labelledby="tp-state" className="rounded-lg border border-border bg-surface p-3">
      <h2 id="tp-state" className="text-xs font-semibold tracking-wide text-muted uppercase">
        Tracestate ({entries.length})
      </h2>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <caption className="sr-only">Tracestate entries, most recently updated first</caption>
          <thead>
            <tr className="text-muted">
              <th scope="col" className="pb-1 pr-3 font-semibold">
                Key
              </th>
              <th scope="col" className="pb-1 font-semibold">
                Value
              </th>
            </tr>
          </thead>
          <tbody>
            {entries.map((entry, index) => (
              <tr key={`${index}-${entry.key}`} className="border-t border-border">
                <th scope="row" className="font-code py-1 pr-3 align-top font-normal break-all text-foreground">
                  {entry.key}
                </th>
                <td className="font-code py-1 align-top break-all text-foreground">{entry.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function TraceparentParserTool() {
  const [input, setInput] = useState("");

  const result = useMemo(() => parseTraceContext(input), [input]);
  const value = result.ok ? result.value : null;

  return (
    <div className="space-y-4">
      <InputPanel
        value={input}
        onChange={setInput}
        title="Trace context headers"
        placeholder="Paste a traceparent header, and optionally its tracestate…"
        sample={SAMPLE}
        minRows={3}
        spellCheck={false}
      />

      {!result.ok ? (
        <p role="alert" className="text-danger flex items-start gap-2 text-[13px] leading-6">
          <TriangleAlert className="mt-1 h-3.5 w-3.5 shrink-0" aria-hidden />
          <span className="font-code break-words">{result.error}</span>
        </p>
      ) : null}

      {value ? (
        <div className="space-y-3">
          {value.warnings.length > 0 ? (
            <section aria-labelledby="tp-warnings" className="rounded-lg border border-border bg-surface p-3">
              <h2 id="tp-warnings" className="text-xs font-semibold tracking-wide text-muted uppercase">
                Warnings ({value.warnings.length})
              </h2>
              <ul className="mt-2 space-y-1">
                {value.warnings.map((warning, index) => (
                  <li key={`${index}-${warning}`} className="text-danger flex items-start gap-2 text-xs leading-5">
                    <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                    <span className="min-w-0 break-words">{warning}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <SummaryCard value={value} />
          {value.state.length > 0 ? <StateTable entries={value.state} /> : null}
        </div>
      ) : null}
    </div>
  );
}
