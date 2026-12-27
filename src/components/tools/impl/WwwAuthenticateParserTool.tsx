"use client";

import { TriangleAlert } from "lucide-react";
import { useMemo, useState } from "react";
import { InputPanel } from "@/components/tools/InputPanel";
import { parseWwwAuthenticate, type Challenge } from "@/lib/tools/www-authenticate";

const SAMPLE = 'WWW-Authenticate: Bearer realm="api", error="invalid_token", error_description="The access token expired"\nWWW-Authenticate: Basic realm="api", charset="UTF-8"';

function Warnings({ id, warnings }: { id: string; warnings: string[] }) {
  return (
    <ul aria-labelledby={id} className="mt-2 space-y-1">
      {warnings.map((warning, index) => (
        <li key={`${index}-${warning}`} className="text-danger flex items-start gap-2 text-xs leading-5">
          <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>{warning}</span>
        </li>
      ))}
    </ul>
  );
}

function ChallengeCard({ challenge, index }: { challenge: Challenge; index: number }) {
  const headingId = `www-auth-challenge-${index}`;
  return (
    <section aria-labelledby={headingId} className="rounded-lg border border-border bg-surface p-3">
      <h2 id={headingId} className="text-xs font-semibold tracking-wide text-muted uppercase">
        Challenge {index + 1}: <span className="font-code tracking-normal normal-case text-foreground">{challenge.scheme}</span>
      </h2>
      <p className="mt-1 text-[13px] leading-6 text-foreground">
        {challenge.about ?? "A scheme this tool does not know. Clients that do not support it skip this challenge."}
      </p>

      {challenge.token68 !== null ? (
        <p className="mt-2 text-xs text-muted">
          token68: <span className="font-code break-all text-foreground">{challenge.token68}</span>
        </p>
      ) : null}

      {challenge.params.length > 0 ? (
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <caption className="sr-only">Parameters of the {challenge.scheme} challenge</caption>
            <thead>
              <tr className="text-muted">
                <th scope="col" className="pb-1 pr-3 font-semibold">
                  Parameter
                </th>
                <th scope="col" className="pb-1 pr-3 font-semibold">
                  Value
                </th>
                <th scope="col" className="pb-1 font-semibold">
                  Meaning
                </th>
              </tr>
            </thead>
            <tbody>
              {challenge.params.map((param, paramIndex) => (
                <tr key={`${paramIndex}-${param.name}`} className="border-t border-border">
                  <th scope="row" className="font-code py-1 pr-3 align-top font-normal whitespace-nowrap text-foreground">
                    {param.name}
                  </th>
                  <td className="font-code py-1 pr-3 align-top break-all text-foreground">
                    {param.value === "" ? <span className="text-muted">(empty)</span> : param.value}
                    {param.quoted ? null : <span className="ml-1 text-muted">(token)</span>}
                  </td>
                  <td className="py-1 align-top text-foreground">{param.meaning ?? <span className="text-muted">Not a standard parameter of this scheme.</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : challenge.token68 === null ? (
        <p className="mt-2 text-xs text-muted">No parameters.</p>
      ) : null}

      {challenge.warnings.length > 0 ? <Warnings id={headingId} warnings={challenge.warnings} /> : null}
    </section>
  );
}

export function WwwAuthenticateParserTool() {
  const [input, setInput] = useState("");
  const result = useMemo(() => parseWwwAuthenticate(input), [input]);
  const value = result.ok ? result.value : null;

  return (
    <div className="space-y-4">
      <InputPanel
        value={input}
        onChange={setInput}
        title="WWW-Authenticate header"
        placeholder={'Paste WWW-Authenticate or Proxy-Authenticate headers, e.g. Bearer realm="api", error="invalid_token"…'}
        sample={SAMPLE}
        minRows={3}
        spellCheck={false}
      />

      {!result.ok ? (
        <p role="alert" className="text-danger flex items-start gap-2 text-[13px] leading-6">
          <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>{result.error}</span>
        </p>
      ) : null}

      {value ? (
        <div className="space-y-3">
          <p className="text-[13px] leading-6 text-foreground" aria-live="polite">
            {value.challenges.length} challenge{value.challenges.length === 1 ? "" : "s"}, usually sent with{" "}
            <span className="font-semibold">{value.proxy ? "407 Proxy Authentication Required" : "401 Unauthorized"}</span>. The client answers
            with {value.proxy ? "Proxy-Authorization" : "Authorization"} using one scheme it supports.
          </p>

          {value.warnings.length > 0 ? (
            <section aria-labelledby="www-auth-warnings" className="rounded-lg border border-border bg-surface p-3">
              <h2 id="www-auth-warnings" className="text-xs font-semibold tracking-wide text-muted uppercase">
                Warnings ({value.warnings.length})
              </h2>
              <Warnings id="www-auth-warnings" warnings={value.warnings} />
            </section>
          ) : null}

          {value.challenges.map((challenge, index) => (
            <ChallengeCard key={`${index}-${challenge.scheme}`} challenge={challenge} index={index} />
          ))}
        </div>
      ) : null}
    </div>
  );
}
