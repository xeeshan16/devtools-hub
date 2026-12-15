"use client";

import { TriangleAlert } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { InputPanel } from "@/components/tools/InputPanel";
import { parseContentType, type ContentTypeResult } from "@/lib/tools/content-type";

const SAMPLE = "Content-Type: multipart/form-data; boundary=----WebKitFormBoundary7MA4YWxkTrZu0gW";

function SummaryCard({ value }: { value: ContentTypeResult }) {
  const rows: [string, ReactNode][] = [
    ["Media type", <span key="essence" className="font-code font-semibold">{value.essence}</span>],
    ["Type", <span key="type" className="font-code">{value.type}</span>],
    ["Subtype", <span key="subtype" className="font-code break-all">{value.subtype}</span>],
  ];
  if (value.suffix !== null) rows.push(["Suffix", <span key="suffix" className="font-code">+{value.suffix}</span>]);
  if (value.charset !== null) rows.push(["Charset", <span key="charset" className="font-code">{value.charset}</span>]);
  if (value.boundary !== null) rows.push(["Boundary", <span key="boundary" className="font-code break-all">{value.boundary}</span>]);

  return (
    <section aria-labelledby="ct-summary" className="rounded-lg border border-border bg-surface p-3">
      <h2 id="ct-summary" className="text-xs font-semibold tracking-wide text-muted uppercase">
        Summary
      </h2>
      <p className="mt-2 text-[13px] leading-6 text-foreground">{value.meaning}</p>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs leading-5">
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

function ParamsTable({ value }: { value: ContentTypeResult }) {
  return (
    <section aria-labelledby="ct-params" className="rounded-lg border border-border bg-surface p-3">
      <h2 id="ct-params" className="text-xs font-semibold tracking-wide text-muted uppercase">
        Parameters ({value.params.length})
      </h2>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <caption className="sr-only">Parameters</caption>
          <thead>
            <tr className="text-muted">
              <th scope="col" className="pb-1 pr-3 font-semibold">
                Parameter
              </th>
              <th scope="col" className="pb-1 font-semibold">
                Value
              </th>
            </tr>
          </thead>
          <tbody>
            {value.params.map((param, index) => (
              <tr key={`${index}-${param.name}`} className="border-t border-border">
                <th scope="row" className="font-code py-1 pr-3 align-top font-normal text-foreground">
                  {param.name}
                </th>
                <td className="font-code py-1 align-top break-all text-foreground">
                  {param.value ?? <span className="text-muted">(no value)</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function ContentTypeParserTool() {
  const [input, setInput] = useState("");

  const result = useMemo(() => parseContentType(input), [input]);
  const value = result.ok ? result.value : null;

  return (
    <div className="space-y-4">
      <InputPanel
        value={input}
        onChange={setInput}
        title="Content-Type header"
        placeholder="Paste a Content-Type header, e.g. text/html; charset=utf-8…"
        sample={SAMPLE}
        minRows={2}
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
            <section aria-labelledby="ct-warnings" className="rounded-lg border border-border bg-surface p-3">
              <h2 id="ct-warnings" className="text-xs font-semibold tracking-wide text-muted uppercase">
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

          <SummaryCard value={value} />
          {value.params.length > 0 ? <ParamsTable value={value} /> : null}
        </div>
      ) : null}
    </div>
  );
}
