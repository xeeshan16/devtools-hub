"use client";

import { TriangleAlert } from "lucide-react";
import { useMemo, useState } from "react";
import { InputPanel } from "@/components/tools/InputPanel";
import { parseServerTiming, type ServerTimingResult } from "@/lib/tools/server-timing";

const SAMPLE = 'Server-Timing: cdn-cache;desc="MISS", edge;dur=4.1, db;dur=53.2;desc="Primary DB", app;dur=47.6;desc="Render"';

function formatMs(ms: number): string {
  return `${Number(ms.toFixed(3))} ms`;
}

function MetricsTable({ value }: { value: ServerTimingResult }) {
  return (
    <section aria-labelledby="st-metrics" className="rounded-lg border border-border bg-surface p-3">
      <h2 id="st-metrics" className="text-xs font-semibold tracking-wide text-muted uppercase">
        Metrics ({value.metrics.length})
      </h2>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <caption className="sr-only">Server-Timing metrics with duration and description</caption>
          <thead>
            <tr className="text-muted">
              <th scope="col" className="pb-1 pr-3 font-semibold">
                Metric
              </th>
              <th scope="col" className="pb-1 pr-3 font-semibold">
                Duration
              </th>
              <th scope="col" className="pb-1 pr-3 font-semibold">
                Description
              </th>
              <th scope="col" className="w-1/3 pb-1 font-semibold">
                <span className="sr-only">Relative duration</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {value.metrics.map((metric, index) => {
              const width = metric.duration !== null && metric.duration > 0 && value.maxDuration > 0 ? (metric.duration / value.maxDuration) * 100 : 0;
              return (
                <tr key={`${index}-${metric.name}`} className="border-t border-border">
                  <th scope="row" className="font-code py-1 pr-3 align-top font-normal break-all text-foreground">
                    {metric.name}
                  </th>
                  <td className="font-code py-1 pr-3 align-top whitespace-nowrap text-foreground">
                    {metric.duration !== null ? formatMs(metric.duration) : <span className="text-muted">(none)</span>}
                  </td>
                  <td className="py-1 pr-3 align-top break-words text-foreground">
                    {metric.description !== null ? metric.description : <span className="text-muted">(none)</span>}
                    {metric.otherParams.length > 0 ? (
                      <span className="font-code mt-0.5 block text-muted">
                        {metric.otherParams.map((p) => (p.value === null ? p.name : `${p.name}=${p.value}`)).join("; ")}
                      </span>
                    ) : null}
                  </td>
                  <td className="py-1 align-middle" aria-hidden>
                    {width > 0 ? <div className="h-2 rounded-sm bg-accent" style={{ width: `${width}%` }} /> : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs leading-5 text-muted">
        Sum of durations: <span className="font-code text-foreground">{formatMs(value.totalDuration)}</span>. Metrics can overlap or nest, so the
        sum is not the response time.
      </p>
    </section>
  );
}

export function ServerTimingParserTool() {
  const [input, setInput] = useState("");

  // Server-Timing parsing never fails outright: problems come back as warnings.
  const result = useMemo(() => parseServerTiming(input), [input]);
  const value = result.ok ? result.value : null;

  return (
    <div className="space-y-4">
      <InputPanel
        value={input}
        onChange={setInput}
        title="Server-Timing header"
        placeholder="Paste one or more Server-Timing headers, e.g. db;dur=53, app;dur=47.2…"
        sample={SAMPLE}
        minRows={3}
        spellCheck={false}
      />

      {value ? (
        <div className="space-y-3">
          {value.warnings.length > 0 ? (
            <section aria-labelledby="st-warnings" className="rounded-lg border border-border bg-surface p-3">
              <h2 id="st-warnings" className="text-xs font-semibold tracking-wide text-muted uppercase">
                Warnings ({value.warnings.length})
              </h2>
              <ul className="mt-2 space-y-1">
                {value.warnings.map((warning, index) => (
                  <li key={`${index}-${warning}`} className="text-danger flex items-start gap-2 text-xs leading-5">
                    <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                    <span>{warning}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {value.metrics.length > 0 ? <MetricsTable value={value} /> : null}
        </div>
      ) : null}
    </div>
  );
}
