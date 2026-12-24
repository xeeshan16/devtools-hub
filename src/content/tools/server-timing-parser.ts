import type { ToolContent } from "@/content/types";

export const serverTimingParserContent: ToolContent = {
  howToUse: [
    "Paste a Server-Timing header value, with or without the Server-Timing: prefix. Several lines copied from curl -v or DevTools are combined into one list, the way a browser combines repeated headers.",
    "The table lists every metric with its duration in milliseconds, its description and a bar scaled to the slowest metric, followed by the sum of all durations.",
    "Warnings show where a browser will read the header differently from what you meant: a dur that isn't a plain number (browsers report it as 0), a repeated dur or desc (only the first counts), parameters other than dur and desc (ignored), unquoted descriptions with spaces and invalid metric names.",
  ],
  examples: [
    {
      title: "Backend breakdown",
      note: "A response that reports its database and render time.",
      input: 'Server-Timing: db;dur=53.2;desc="Primary DB", app;dur=47.6',
      output: "db 53.2 ms (Primary DB) · app 47.6 ms · sum 100.8 ms.",
    },
    {
      title: "Cache status without a duration",
      note: "A metric can carry just a description, e.g. a CDN reporting a cache hit.",
      input: "Server-Timing: cdn-cache;desc=HIT, edge;dur=2",
      output: "cdn-cache (HIT) · edge 2 ms.",
    },
    {
      title: "Units in the duration",
      note: "dur is always milliseconds and must be a bare number.",
      input: "Server-Timing: db;dur=12ms",
      output: "Warning: dur=12ms is not a number of milliseconds; browsers report it as 0.",
    },
  ],
  faq: [
    {
      question: "What is the Server-Timing header?",
      answer:
        "Server-Timing, defined by the W3C Server Timing specification, lets a server report how long parts of handling a request took, such as database queries, cache lookups or rendering. Each metric has a name, an optional dur in milliseconds and an optional desc. Browsers show the metrics in the DevTools network panel and expose them to JavaScript through PerformanceResourceTiming.serverTiming.",
    },
    {
      question: "Why don't I see the metrics for a cross-origin request?",
      answer:
        "For a resource from another origin, browsers only expose Server-Timing metrics to the page if the response also sends a Timing-Allow-Origin header that allows the page's origin, for example Timing-Allow-Origin: https://example.com or *. Without it, serverTiming is an empty list for that resource.",
    },
    {
      question: "Is the sum of the durations the response time?",
      answer:
        "Not necessarily. Server-Timing metrics are independent measurements: one may cover the whole request and another a single query inside it, and work can run in parallel. Use the sum only as a rough guide, and compare individual metrics against the request's timing in DevTools.",
    },
    {
      question: "Can Server-Timing leak information?",
      answer:
        "Yes. Metric names, descriptions and timings can reveal internal architecture, cache state or whether a slow code path ran, which can help an attacker. Send detailed metrics only to trusted clients, for example behind authentication or in non-production environments, and keep public values coarse.",
    },
    {
      question: "Can I send Server-Timing as a trailer?",
      answer:
        "The specification allows Server-Timing in HTTP trailers, so a server can report the total time after streaming the body. Browser support for reading trailers is limited, so most servers send it as a regular header and measure only the work done before the response starts.",
    },
  ],
};
