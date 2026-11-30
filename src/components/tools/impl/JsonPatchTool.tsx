"use client";

import { useMemo, useState } from "react";
import { InputPanel } from "@/components/tools/InputPanel";
import { OutputPanel } from "@/components/tools/OutputPanel";
import { applyJsonPatch } from "@/lib/tools/json-patch";

const SAMPLE_DOCUMENT = `{
  "name": "Corner Books",
  "open": true,
  "books": [
    { "title": "Sayings of the Century", "price": 8.95 },
    { "title": "Moby Dick", "price": 8.99 }
  ],
  "tags": ["classic"]
}`;

const SAMPLE_PATCH = `[
  { "op": "test", "path": "/open", "value": true },
  { "op": "replace", "path": "/books/1/price", "value": 7.5 },
  { "op": "add", "path": "/books/-", "value": { "title": "Dune", "price": 9.99 } },
  { "op": "copy", "from": "/tags/0", "path": "/books/0/genre" },
  { "op": "move", "from": "/name", "path": "/storeName" },
  { "op": "remove", "path": "/tags" }
]`;

export function JsonPatchTool() {
  const [document, setDocument] = useState("");
  const [patch, setPatch] = useState("");

  const result = useMemo(() => applyJsonPatch(document, patch), [document, patch]);
  const patched = result.ok ? result.value : null;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <InputPanel
          value={document}
          onChange={setDocument}
          title="JSON document"
          placeholder="Paste the JSON document to patch…"
          sample={SAMPLE_DOCUMENT}
          minRows={10}
        />
        <InputPanel
          value={patch}
          onChange={setPatch}
          title="JSON Patch"
          placeholder='Paste a patch, e.g. [{ "op": "replace", "path": "/name", "value": "New" }]'
          sample={SAMPLE_PATCH}
          minRows={10}
        />
      </div>

      <OutputPanel
        value={patched?.json ?? ""}
        error={result.ok ? null : result.error}
        title="Patched document"
        placeholder="Paste a document and a patch to see the result. Operations run in order, and if one fails nothing is applied."
        footer={
          patched ? (
            <span className="tabular-nums">
              {patched.applied} operation{patched.applied === 1 ? "" : "s"} applied
            </span>
          ) : undefined
        }
        minRows={10}
      />
    </div>
  );
}
