"use client";

import { CircleCheck, CircleX, TriangleAlert } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { CopyButton } from "@/components/tools/CopyButton";
import { InputPanel } from "@/components/tools/InputPanel";
import { checkLuhn, groupDigits, type LuhnResult } from "@/lib/tools/luhn";

// A test card number that payment providers publish for sandboxes; not a real card.
const SAMPLE = "4111 1111 1111 1111";

function Verdict({ value }: { value: LuhnResult }) {
  const Icon = value.valid ? CircleCheck : CircleX;
  return (
    <section aria-labelledby="luhn-verdict" className="rounded-lg border border-border bg-surface p-3">
      <h2 id="luhn-verdict" className={`flex items-center gap-2 text-sm font-semibold ${value.valid ? "text-success" : "text-danger"}`}>
        <Icon className="h-4 w-4 shrink-0" aria-hidden />
        {value.valid ? "Passes the Luhn check" : "Fails the Luhn check"}
      </h2>
      <p className="mt-2 text-xs leading-5 text-muted">
        The digits sum to <span className="font-code font-semibold text-foreground">{value.sum}</span>
        {value.valid
          ? ", a multiple of 10."
          : `, which is not a multiple of 10. With these digits the last one would be ${value.expectedCheckDigit}, not ${value.checkDigit}.`}
      </p>
      {value.network?.note ? (
        <p className="mt-2 flex items-start gap-2 text-xs leading-5 text-muted">
          <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>{value.network.note}</span>
        </p>
      ) : null}
      {value.transpositions.length > 0 ? (
        <div className="mt-2 text-xs leading-5">
          <p className="text-muted">
            Did you mean {value.transpositions.length === 1 ? "this number" : "one of these"}? Each differs by one swap of
            neighbouring digits and passes the check.
          </p>
          <ul className="mt-1 space-y-1">
            {value.transpositions.map((candidate) => (
              <li key={candidate} className="flex flex-wrap items-center gap-2">
                <span className="font-code font-semibold break-all text-foreground">{groupDigits(candidate)}</span>
                <CopyButton value={candidate} label={`Copy ${candidate}`} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

/** "15", "13, 16 or 19" or "16 to 19", for the lengths a network issues. */
function describeLengths(lengths: number[]): string {
  const contiguous = lengths.every((length, i) => i === 0 || length === lengths[i - 1] + 1);
  if (lengths.length > 2 && contiguous) return `${lengths[0]} to ${lengths[lengths.length - 1]}`;
  if (lengths.length === 1) return `${lengths[0]}`;
  return `${lengths.slice(0, -1).join(", ")} or ${lengths[lengths.length - 1]}`;
}

function describeNetwork(value: LuhnResult): string {
  const network = value.network;
  if (!network) return "None recognised";
  if (value.networkLengthOk) return network.name;
  const imei = value.digits.length === 15 ? " It may be another kind of number, such as a 15-digit IMEI." : "";
  return `Starts like ${network.name}, but ${network.name} numbers have ${describeLengths(network.lengths)} digits, not ${value.digits.length}.${imei}`;
}

function DetailsCard({ value }: { value: LuhnResult }) {
  const completed = `${value.digits}${value.appendDigit}`;
  const rows: [string, ReactNode][] = [
    ["Digits", `${value.digits.length}`],
    ["Check digit", <span key="check" className="font-code">{value.checkDigit}</span>],
    ["Card network", describeNetwork(value)],
    [
      "Grouped",
      <span key="grouped" className="flex flex-wrap items-center gap-2">
        <span className="font-code break-all">{value.grouped}</span>
        <CopyButton value={value.grouped} label="Copy grouped number" />
      </span>,
    ],
    [
      "With a digit appended",
      <span key="completed" className="flex flex-wrap items-center gap-2">
        <span className="font-code break-all">
          {value.digits}
          <span className="font-semibold text-foreground">{value.appendDigit}</span>
        </span>
        <CopyButton value={completed} label="Copy number with check digit appended" />
      </span>,
    ],
  ];

  return (
    <section aria-labelledby="luhn-details" className="rounded-lg border border-border bg-surface p-3">
      <h2 id="luhn-details" className="text-xs font-semibold tracking-wide text-muted uppercase">
        Details
      </h2>
      <dl className="mt-2 grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1 text-xs leading-5">
        {rows.map(([label, content]) => (
          <div key={label} className="contents">
            <dt className="text-muted">{label}</dt>
            <dd className="text-foreground">{content}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-xs leading-5 text-muted">
        If what you entered is a number still missing its check digit, append the digit above to complete it.
      </p>
    </section>
  );
}

function StepsCard({ value }: { value: LuhnResult }) {
  return (
    <section aria-labelledby="luhn-steps" className="rounded-lg border border-border bg-surface p-3">
      <h2 id="luhn-steps" className="text-xs font-semibold tracking-wide text-muted uppercase">
        Step by step
      </h2>
      <p className="mt-2 text-xs leading-5 text-muted">
        Starting from the check digit on the right, every second digit is doubled, and 9 is taken off any double above 9.
      </p>
      <div className="mt-2 overflow-x-auto">
        <table className="font-code text-xs">
          <caption className="sr-only">Each digit and what it adds to the Luhn sum</caption>
          <tbody>
            <tr>
              <th scope="row" className="pr-3 text-left font-sans font-normal text-muted">
                Digit
              </th>
              {value.steps.map((step, i) => (
                <td key={i} className={`px-1 text-center ${step.doubled ? "font-semibold text-foreground" : "text-muted"}`}>
                  {step.digit}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" className="pr-3 text-left font-sans font-normal text-muted">
                Adds
              </th>
              {value.steps.map((step, i) => (
                <td key={i} className={`px-1 text-center ${step.doubled ? "font-semibold text-foreground" : "text-muted"}`}>
                  {step.value}
                  {step.doubled ? <span className="sr-only"> (doubled)</span> : null}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs leading-5 text-muted">Doubled digits are shown in bold.</p>
    </section>
  );
}

export function LuhnCheckerTool() {
  const [input, setInput] = useState("");

  const result = useMemo(() => checkLuhn(input), [input]);
  const value = result.ok ? result.value : null;

  return (
    <div className="space-y-4">
      <InputPanel
        value={input}
        onChange={setInput}
        title="Number"
        placeholder="Paste a card number, IMEI or any number with a Luhn check digit…"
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
          <DetailsCard value={value} />
          <StepsCard value={value} />
        </div>
      ) : null}
    </div>
  );
}
