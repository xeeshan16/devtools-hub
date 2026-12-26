"use client";

import { TriangleAlert } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { InputPanel } from "@/components/tools/InputPanel";
import { parseRangeHeader, type RangeResponse, type RangeResult } from "@/lib/tools/range-header";

const SAMPLE = "Range: bytes=0-499, 1000-, -200";

const STATUS_TEXT: Record<RangeResponse["status"], string> = {
  200: "200 OK",
  206: "206 Partial Content",
  416: "416 Range Not Satisfiable",
};

function ResponseSummary({ response }: { response: RangeResponse }) {
  let detail: string;
  if (response.status === 416) {
    detail = `Content-Range: ${response.contentRange}`;
  } else if (response.status === 200) {
    detail = "Empty body, no Content-Range";
  } else if (response.multipart) {
    detail = `Content-Type: multipart/byteranges, ${response.bodyBytes} bytes of content across the parts`;
  } else {
    detail = `Content-Range: ${response.contentRange} · Content-Length: ${response.bodyBytes}`;
  }
  return (
    <section aria-labelledby="range-response" className="rounded-lg border border-border bg-surface p-3">
      <h2 id="range-response" className="text-xs font-semibold tracking-wide text-muted uppercase">
        Response
      </h2>
      <p className="mt-2 text-[13px] leading-6 text-foreground" aria-live="polite">
        <span className="font-semibold">{STATUS_TEXT[response.status]}</span>
        <span className="font-code mt-0.5 block text-xs break-all text-muted">{detail}</span>
      </p>
    </section>
  );
}

function RangesTable({ value, hasLength }: { value: RangeResult; hasLength: boolean }) {
  return (
    <section aria-labelledby="range-ranges" className="rounded-lg border border-border bg-surface p-3">
      <h2 id="range-ranges" className="text-xs font-semibold tracking-wide text-muted uppercase">
        Ranges ({value.ranges.length})
      </h2>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <caption className="sr-only">Byte ranges in the Range header{hasLength ? " and the bytes each one selects" : ""}</caption>
          <thead>
            <tr className="text-muted">
              <th scope="col" className="pb-1 pr-3 font-semibold">
                Range
              </th>
              <th scope="col" className="pb-1 pr-3 font-semibold">
                Meaning
              </th>
              {hasLength ? (
                <th scope="col" className="pb-1 font-semibold">
                  Content-Range
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {value.ranges.map((entry, index) => (
              <tr key={`${index}-${entry.text}`} className="border-t border-border">
                <th scope="row" className="font-code py-1 pr-3 align-top font-normal whitespace-nowrap text-foreground">
                  {entry.text}
                </th>
                <td className="py-1 pr-3 align-top text-foreground">{entry.meaning}</td>
                {hasLength ? (
                  <td className="font-code py-1 align-top whitespace-nowrap text-foreground">
                    {entry.resolved ? entry.resolved.contentRange : <span className="text-muted">(not satisfiable)</span>}
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function RangeHeaderParserTool() {
  const [input, setInput] = useState("");
  const [lengthText, setLengthText] = useState("10000");
  const lengthId = useId();

  const result = useMemo(() => parseRangeHeader(input, lengthText), [input, lengthText]);
  const value = result.ok ? result.value : null;
  const hasLength = value?.response != null;
  const lengthInvalid = lengthText.trim() !== "" && !/^\d+$/.test(lengthText.trim());

  return (
    <div className="space-y-4">
      <InputPanel
        value={input}
        onChange={setInput}
        title="Range header"
        placeholder="Paste a Range header, e.g. bytes=0-499 or Range: bytes=-500…"
        sample={SAMPLE}
        minRows={2}
        spellCheck={false}
      />

      <label htmlFor={lengthId} className="flex flex-wrap items-center gap-2 text-xs text-muted">
        Representation length in bytes (leave empty to only parse)
        <input
          id={lengthId}
          type="text"
          inputMode="numeric"
          value={lengthText}
          onChange={(e) => setLengthText(e.target.value)}
          aria-invalid={lengthInvalid}
          className="font-code h-6 w-32 rounded border border-border bg-background px-1.5 text-[11px] tabular-nums text-foreground focus:outline-none focus-visible:outline-2 focus-visible:outline-accent"
        />
      </label>

      {!result.ok ? (
        <p role="alert" className="text-danger flex items-start gap-2 text-[13px] leading-6">
          <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>{result.error}</span>
        </p>
      ) : null}

      {value ? (
        <div className="space-y-3">
          {value.response ? <ResponseSummary response={value.response} /> : null}

          {value.warnings.length > 0 ? (
            <section aria-labelledby="range-warnings" className="rounded-lg border border-border bg-surface p-3">
              <h2 id="range-warnings" className="text-xs font-semibold tracking-wide text-muted uppercase">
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

          <RangesTable value={value} hasLength={hasLength} />
        </div>
      ) : null}
    </div>
  );
}
