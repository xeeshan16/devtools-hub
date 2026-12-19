import type { ToolContent } from "@/content/types";

export const traceparentParserContent: ToolContent = {
  howToUse: [
    "Paste a traceparent header, with or without the traceparent: prefix. You can add its tracestate header on the next line, or paste a whole request copied from curl -v; other headers are skipped.",
    "The summary shows the trace id to search for in your tracing backend, the parent id (the caller's span id) and whether the caller sampled the trace. Entries from tracestate are listed in order, most recently updated first.",
    "An invalid traceparent shows the exact problem, such as a wrong length, uppercase hex or an all-zero id. Receivers ignore such a header and start a new trace, which is a common reason for traces that break in two. Problems in tracestate appear as warnings, because they never invalidate the traceparent.",
  ],
  examples: [
    {
      title: "Sampled request",
      note: "What an instrumented client sends when it records the trace.",
      input: "traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01",
      output: "Trace id 4bf92f3577b34da6a3ce929d0e0e4736 · parent id 00f067aa0ba902b7 · sampled.",
    },
    {
      title: "With vendor state",
      note: "Two tracing systems have each added an entry.",
      input:
        "traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-00\ntracestate: rojo=00f067aa0ba902b7,congo=t61rcWkgMzE",
      output: "Not sampled · tracestate entries rojo and congo, rojo being the most recent.",
    },
    {
      title: "All-zero trace id",
      note: "Often a sign that no span was active when the header was written.",
      input: "traceparent: 00-00000000000000000000000000000000-00f067aa0ba902b7-01",
      output: "Error: an all-zero trace id is invalid, so receivers ignore this traceparent.",
    },
  ],
  faq: [
    {
      question: "What is the traceparent header?",
      answer:
        "traceparent is the W3C Trace Context header that links the work different services do for one request. It has four lowercase hex fields separated by dashes: a 2-digit version, a 32-digit trace id shared by the whole trace, a 16-digit parent id naming the caller's span, and 2 digits of flags. OpenTelemetry sends it by default.",
    },
    {
      question: "What is the difference between traceparent and tracestate?",
      answer:
        "traceparent carries the ids every tracing system needs, in one fixed format. tracestate is optional and carries vendor-specific data as a comma-separated list of up to 32 key=value entries, with the most recently updated entry first. A tracestate without a valid traceparent is discarded.",
    },
    {
      question: "What does the 01 at the end of a traceparent mean?",
      answer:
        "It is the trace flags field. The lowest bit is the sampled flag: 01 means the caller may have recorded the trace, and 00 means it did not. The flags are bits rather than a number, so 03 is also sampled. Its second bit is the random-trace-id flag from the Level 2 draft, which says at least the last 7 bytes of the trace id are random.",
    },
    {
      question: "Why does my trace split into two traces?",
      answer:
        "Usually because some hop didn't pass the context on. A proxy, queue or HTTP client without instrumentation may drop the header, and a receiver that gets an invalid traceparent ignores it and starts a new trace. Compare the trace id on both sides of each hop: the trace id must stay the same, while the parent id changes whenever a service starts a span of its own.",
    },
  ],
};
