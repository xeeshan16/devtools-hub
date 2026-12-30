"use client";

import { CircleCheck, CircleX, TriangleAlert } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { CopyButton } from "@/components/tools/CopyButton";
import { InputPanel } from "@/components/tools/InputPanel";
import { validateIban, type IbanResult } from "@/lib/tools/iban";

// The textbook example from the IBAN standard's documentation; not a real account.
const SAMPLE = "GB82 WEST 1234 5698 7654 32";

function Verdict({ value }: { value: IbanResult }) {
  const Icon = value.valid ? CircleCheck : CircleX;
  return (
    <section aria-labelledby="iban-verdict" className="rounded-lg border border-border bg-surface p-3">
      <h2 id="iban-verdict" className={`flex items-center gap-2 text-sm font-semibold ${value.valid ? "text-success" : "text-danger"}`}>
        <Icon className="h-4 w-4 shrink-0" aria-hidden />
        {value.valid ? "Valid IBAN" : "Invalid IBAN"}
      </h2>
      {value.problems.length > 0 ? (
        <ul className="mt-2 space-y-1">
          {value.problems.map((problem) => (
            <li key={problem} className="text-danger flex items-start gap-2 text-xs leading-5">
              <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
              <span className="min-w-0 break-words">{problem}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {value.expectedCheckDigits ? (
        <p className="mt-2 text-xs leading-5 text-muted">
          With this account number the check digits would be{" "}
          <span className="font-code font-semibold text-foreground">{value.expectedCheckDigits}</span>. A typo in the account
          number is more likely than in the check digits, so compare it with the source before changing them.
        </p>
      ) : null}
      {value.transpositions.length > 0 ? (
        <div className="mt-2 text-xs leading-5">
          <p className="text-muted">
            Did you mean {value.transpositions.length === 1 ? "this IBAN" : "one of these"}? Each differs by one swap of
            neighbouring characters and passes the checksum.
          </p>
          <ul className="mt-1 space-y-1">
            {value.transpositions.map((candidate) => (
              <li key={candidate} className="flex flex-wrap items-center gap-2">
                <span className="font-code font-semibold break-all text-foreground">{candidate}</span>
                <CopyButton value={candidate.replace(/ /g, "")} label={`Copy ${candidate}`} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

function PartsCard({ value }: { value: IbanResult }) {
  const country = value.country;
  const rows: [string, ReactNode][] = [
    [
      "Country",
      <span key="country">
        <span className="font-code font-semibold">{value.countryCode}</span>
        {country ? ` · ${country.name}` : " · does not issue IBANs"}
      </span>,
    ],
    ["Length", country ? `${value.electronic.length} of ${country.length} characters` : `${value.electronic.length} characters`],
    ["SEPA", country ? (country.sepa ? "Yes: euro transfers need only the IBAN" : "No") : "Not applicable"],
    ["Check digits", <span key="check" className="font-code">{value.checkDigits}</span>],
    ["BBAN", <span key="bban" className="font-code break-all">{value.bban}</span>],
    [
      "Print format",
      <span key="printed" className="flex flex-wrap items-center gap-2">
        <span className="font-code break-all">{value.printed}</span>
        <CopyButton value={value.printed} label="Copy print format" />
      </span>,
    ],
    [
      "Electronic format",
      <span key="electronic" className="flex flex-wrap items-center gap-2">
        <span className="font-code break-all">{value.electronic}</span>
        <CopyButton value={value.electronic} label="Copy electronic format" />
      </span>,
    ],
  ];

  return (
    <section aria-labelledby="iban-parts" className="rounded-lg border border-border bg-surface p-3">
      <h2 id="iban-parts" className="text-xs font-semibold tracking-wide text-muted uppercase">
        Parts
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

export function IbanValidatorTool() {
  const [input, setInput] = useState("");

  const result = useMemo(() => validateIban(input), [input]);
  const value = result.ok ? result.value : null;

  return (
    <div className="space-y-4">
      <InputPanel
        value={input}
        onChange={setInput}
        title="IBAN"
        placeholder="Paste an IBAN, with or without spaces…"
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
          <Verdict value={value} />
          <PartsCard value={value} />
        </div>
      ) : null}
    </div>
  );
}
