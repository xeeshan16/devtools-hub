"use client";

import { TriangleAlert } from "lucide-react";
import { useMemo, useState } from "react";
import { CopyButton } from "@/components/tools/CopyButton";
import { InputPanel } from "@/components/tools/InputPanel";
import { convertDomain, type IdnResult } from "@/lib/tools/punycode";

const SAMPLE = "bücher.example";

function LabelsTable({ value }: { value: IdnResult }) {
  return (
    <section aria-labelledby="idn-labels" className="rounded-lg border border-border bg-surface p-3">
      <h2 id="idn-labels" className="text-xs font-semibold tracking-wide text-muted uppercase">
        Labels ({value.labels.length})
      </h2>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <caption className="sr-only">Each label of the domain name in Unicode and ASCII form</caption>
          <thead>
            <tr className="text-muted">
              <th scope="col" className="pb-1 pr-3 font-semibold">
                Unicode
              </th>
              <th scope="col" className="pb-1 pr-3 font-semibold">
                ASCII
              </th>
              <th scope="col" className="pb-1 font-semibold">
                Length (ASCII)
              </th>
            </tr>
          </thead>
          <tbody>
            {value.labels.map((label, index) => (
              <tr key={`${index}-${label.ascii}`} className="border-t border-border">
                <th scope="row" className="font-code py-1 pr-3 align-top font-normal break-all text-foreground">
                  {label.unicode}
                </th>
                <td className="font-code py-1 pr-3 align-top break-all text-foreground">
                  {label.ascii}
                  {label.encoded ? null : <span className="text-muted"> (unchanged)</span>}
                </td>
                <td className="font-code py-1 align-top whitespace-nowrap text-foreground">{label.ascii.length} / 63</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function PunycodeConverterTool() {
  const [input, setInput] = useState("");

  const result = useMemo(() => convertDomain(input), [input]);
  const value = result.ok ? result.value : null;

  const forms = [
    { name: "ASCII (Punycode)", value: value?.ascii ?? "" },
    { name: "Unicode", value: value?.unicode ?? "" },
  ];

  return (
    <div className="space-y-4">
      <InputPanel
        value={input}
        onChange={setInput}
        title="Domain name"
        placeholder="Type a domain in either form, e.g. bücher.example or xn--bcher-kva.example, or paste a URL…"
        sample={SAMPLE}
        minRows={2}
        spellCheck={false}
      />

      {!result.ok ? (
        <p role="alert" className="text-danger flex items-start gap-2 text-[13px] leading-6">
          <TriangleAlert className="mt-1 h-3.5 w-3.5 shrink-0" aria-hidden />
          <span className="break-words">{result.error}</span>
        </p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        {forms.map(({ name, value: text }) => (
          <div
            key={name}
            className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-border bg-surface p-3"
          >
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-foreground">{name}</p>
              <p className="font-code mt-1 text-[13px] break-all text-muted">{text || "—"}</p>
            </div>
            <CopyButton value={text} size="icon" label={`Copy ${name.toLowerCase()} form`} disabled={!text} />
          </div>
        ))}
      </div>

      {value ? (
        <div className="space-y-3">
          {value.warnings.length > 0 ? (
            <section aria-labelledby="idn-warnings" className="rounded-lg border border-border bg-surface p-3">
              <h2 id="idn-warnings" className="text-xs font-semibold tracking-wide text-muted uppercase">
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

          <LabelsTable value={value} />
        </div>
      ) : null}
    </div>
  );
}
