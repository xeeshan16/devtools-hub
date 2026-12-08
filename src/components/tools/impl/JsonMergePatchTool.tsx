"use client";

import { useMemo, useState } from "react";
import { InputPanel } from "@/components/tools/InputPanel";
import { OutputPanel } from "@/components/tools/OutputPanel";
import { applyJsonMergePatch } from "@/lib/tools/json-merge-patch";

const SAMPLE_DOCUMENT = `{
  "title": "Goodbye!",
  "author": {
    "givenName": "John",
    "familyName": "Doe"
  },
  "tags": ["example", "sample"],
  "content": "This will be unchanged"
}`;

const SAMPLE_PATCH = `{
  "title": "Hello!",
  "phoneNumber": "+01-123-456-7890",
  "author": { "familyName": null },
  "tags": ["example"]
}`;

export function JsonMergePatchTool() {
  const [document, setDocument] = useState("");
  const [patch, setPatch] = useState("");

  const result = useMemo(() => applyJsonMergePatch(document, patch), [document, patch]);
  const merged = result.ok ? result.value : null;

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
          title="JSON Merge Patch"
          placeholder='Paste a merge patch, e.g. { "name": "New", "obsolete": null }'
          sample={SAMPLE_PATCH}
          minRows={10}
        />
      </div>

      <OutputPanel
        value={merged?.json ?? ""}
        error={result.ok ? null : result.error}
        title="Merged document"
        placeholder="Paste a document and a merge patch to see the result. A null in the patch removes that member."
        footer={
          merged ? (
            <span className="tabular-nums">
              {merged.set} set · {merged.removed} removed
            </span>
          ) : undefined
        }
        minRows={10}
      />
    </div>
  );
}
