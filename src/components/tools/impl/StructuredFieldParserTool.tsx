"use client";

import { TriangleAlert } from "lucide-react";
import { useMemo, useState } from "react";
import { CopyButton } from "@/components/tools/CopyButton";
import { InputPanel } from "@/components/tools/InputPanel";
import { Segmented } from "@/components/ui/segmented";
import {
  parseStructuredField,
  serializeBareItem,
  type BareItem,
  type Entry,
  type FieldType,
  type ItemNode,
  type Parameter,
} from "@/lib/tools/structured-fields";

const TYPES = [
  { value: "auto", label: "Auto", title: "Use the header's defined type, or guess from the value" },
  { value: "list", label: "List" },
  { value: "dictionary", label: "Dictionary" },
  { value: "item", label: "Item" },
] as const;

type TypeChoice = (typeof TYPES)[number]["value"];

const SAMPLES: Record<TypeChoice, string> = {
  auto: "Cache-Status: ExampleCache; hit; ttl=376, OriginCache; fwd=uri-miss; stored",
  list: 'sec-ch-ua: "Chromium";v="124", "Google Chrome";v="124", "Not-A.Brand";v="99"',
  dictionary: 'Signature-Input: sig1=("@method" "@authority" "content-digest");created=1618884473;keyid="test-key"',
  item: 'Cross-Origin-Embedder-Policy: require-corp; report-to="coep"',
};

const TYPE_LABELS: Record<BareItem["type"], string> = {
  integer: "integer",
  decimal: "decimal",
  string: "string",
  token: "token",
  "byte-sequence": "byte sequence",
  boolean: "boolean",
  date: "date",
  "display-string": "display string",
};

/** Extra detail a bare item's serialization does not show at a glance. */
function detail(item: BareItem): string | null {
  if (item.type === "date") {
    const date = new Date(item.value * 1000);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }
  if (item.type === "byte-sequence") return `${item.length} byte${item.length === 1 ? "" : "s"}`;
  if (item.type === "display-string") return item.value;
  return null;
}

function Value({ item }: { item: BareItem }) {
  const extra = detail(item);
  return (
    <span className="font-code break-all text-foreground">
      {serializeBareItem(item)}
      <span className="ml-1.5 font-sans text-muted">
        ({TYPE_LABELS[item.type]}
        {extra === null ? "" : `: ${extra}`})
      </span>
    </span>
  );
}

function Params({ params }: { params: Parameter[] }) {
  if (params.length === 0) return null;
  return (
    <ul className="mt-1 space-y-0.5 border-l border-border pl-3 text-xs">
      {params.map((param) => (
        <li key={param.key}>
          <span className="text-muted">;</span>
          <span className="font-code text-foreground">{param.key}</span> <span className="text-muted">=</span> <Value item={param.value} />
        </li>
      ))}
    </ul>
  );
}

function ItemView({ item }: { item: ItemNode }) {
  return (
    <>
      <Value item={item.value} />
      <Params params={item.params} />
    </>
  );
}

function EntryCard({ entry, index, type }: { entry: Entry; index: number; type: FieldType }) {
  const headingId = `sf-entry-${index}`;
  const { value } = entry;
  const heading = type === "dictionary" ? entry.key : type === "list" ? `Member ${index + 1}` : "Item";
  return (
    <section aria-labelledby={headingId} className="rounded-lg border border-border bg-surface p-3">
      <h2 id={headingId} className="text-xs font-semibold tracking-wide text-muted uppercase">
        <span className={type === "dictionary" ? "font-code tracking-normal normal-case text-foreground" : undefined}>{heading}</span>
        <span className="ml-2 font-normal tracking-normal normal-case">{value.kind === "inner-list" ? `inner list of ${value.items.length}` : "item"}</span>
      </h2>
      <div className="mt-1 text-[13px] leading-6">
        {value.kind === "item" ? (
          <ItemView item={value} />
        ) : (
          <>
            {value.items.length === 0 ? (
              <p className="text-xs text-muted">Empty inner list.</p>
            ) : (
              <ol className="space-y-1">
                {value.items.map((item, itemIndex) => (
                  <li key={itemIndex} className="flex gap-2">
                    <span className="text-xs leading-6 text-muted">{itemIndex + 1}.</span>
                    <div>
                      <ItemView item={item} />
                    </div>
                  </li>
                ))}
              </ol>
            )}
            {value.params.length > 0 ? <p className="mt-1 text-xs text-muted">Parameters of the inner list:</p> : null}
            <Params params={value.params} />
          </>
        )}
      </div>
    </section>
  );
}

const TYPE_FROM: Record<"header" | "choice" | "guess", string> = {
  header: "as the header defines it",
  choice: "as chosen",
  guess: "guessed from the value; choose the type if the header defines another",
};

export function StructuredFieldParserTool() {
  const [input, setInput] = useState("");
  const [type, setType] = useState<TypeChoice>("auto");
  const result = useMemo(() => parseStructuredField(input, type), [input, type]);
  const value = result.ok ? result.value : null;

  return (
    <div className="space-y-4">
      <Segmented label="Field type" options={TYPES} value={type} onChange={setType} />

      <InputPanel
        value={input}
        onChange={setInput}
        title="Structured field"
        placeholder="Paste a header such as Priority: u=1, i or Cache-Status, or just its value…"
        sample={SAMPLES[type]}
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
            {value.type === "item" ? "An item" : `A ${value.type} of ${value.entries.length} member${value.entries.length === 1 ? "" : "s"}`},{" "}
            {TYPE_FROM[value.typeFrom]}.{value.about ? ` ${value.about}` : ""}
          </p>

          <section aria-labelledby="sf-serialized" className="rounded-lg border border-border bg-surface p-3">
            <div className="flex items-center justify-between gap-2">
              <h2 id="sf-serialized" className="text-xs font-semibold tracking-wide text-muted uppercase">
                Canonical form
              </h2>
              <CopyButton value={value.serialized} />
            </div>
            <p className="font-code mt-1 text-[13px] leading-6 break-all text-foreground">{value.serialized}</p>
            <p className="mt-1 text-xs text-muted">
              {value.canonical ? "The input is already in canonical form." : "Differs from the input in spacing, number format, padding or duplicates, but means the same."}
            </p>
          </section>

          {value.warnings.length > 0 ? (
            <section aria-labelledby="sf-warnings" className="rounded-lg border border-border bg-surface p-3">
              <h2 id="sf-warnings" className="text-xs font-semibold tracking-wide text-muted uppercase">
                Warnings ({value.warnings.length})
              </h2>
              <ul aria-labelledby="sf-warnings" className="mt-2 space-y-1">
                {value.warnings.map((warning, index) => (
                  <li key={`${index}-${warning}`} className="text-danger flex items-start gap-2 text-xs leading-5">
                    <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                    <span>{warning}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {value.entries.map((entry, index) => (
            <EntryCard key={`${index}-${entry.key ?? ""}`} entry={entry} index={index} type={value.type} />
          ))}
        </div>
      ) : null}
    </div>
  );
}
