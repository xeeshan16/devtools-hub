import type { ToolContent } from "@/content/types";

export const rangeHeaderParserContent: ToolContent = {
  howToUse: [
    "Paste a Range request header, with or without the Range: prefix, for example bytes=0-499 or a line copied from curl -v.",
    "Enter the length of the file or response in bytes to see what a server sends back: 206 Partial Content with a Content-Range, a multipart/byteranges body for several ranges, or 416 Range Not Satisfiable. Leave the length empty to only read the ranges.",
    "The table lists every range with what it means and, with a length, the exact Content-Range for it. Warnings flag ranges a server may drop, merge or refuse: ones past the end, overlapping or out-of-order ranges, and range sets larger than the file.",
  ],
  examples: [
    {
      title: "First 500 bytes",
      note: "A single range gets one Content-Range header.",
      input: "Range: bytes=0-499 (length 10000)",
      output: "206 Partial Content · Content-Range: bytes 0-499/10000 · Content-Length: 500.",
    },
    {
      title: "Resuming a download",
      note: "An open-ended range asks for everything from an offset, the way download managers resume.",
      input: "Range: bytes=7340032- (length 10485760)",
      output: "206 Partial Content · Content-Range: bytes 7340032-10485759/10485760.",
    },
    {
      title: "Past the end",
      note: "When no range overlaps the file, the server tells the client the real length.",
      input: "Range: bytes=20000- (length 10000)",
      output: "416 Range Not Satisfiable · Content-Range: bytes */10000.",
    },
    {
      title: "Last bytes of a file",
      note: "A suffix range counts from the end, which is how video players read a trailing index.",
      input: "Range: bytes=-1024 (length 10000)",
      output: "206 Partial Content · Content-Range: bytes 8976-9999/10000.",
    },
  ],
  faq: [
    {
      question: "What does the Range header do?",
      answer:
        "Range, defined in RFC 9110, asks the server for part of a representation instead of all of it. Download managers use it to resume interrupted downloads, video and audio players use it to seek, and PDF viewers use it to fetch the pages on screen. The only range unit in use is bytes, and offsets count from 0 with the last position included, so bytes=0-499 is the first 500 bytes.",
    },
    {
      question: "How does a client know a server supports ranges?",
      answer:
        "A server that supports byte ranges usually sends Accept-Ranges: bytes on its responses, and Accept-Ranges: none when it does not. A server that ignores the Range header simply answers 200 OK with the whole body, so clients must always check for 206 before treating the body as a part.",
    },
    {
      question: "What is the difference between 206 and 416?",
      answer:
        "206 Partial Content means at least one range overlapped the representation, and the body holds those bytes with a Content-Range header saying where they sit. 416 Range Not Satisfiable means none did, for example a range starting past the end; the server sends Content-Range: bytes */length so the client learns the real size.",
    },
    {
      question: "What happens when I ask for several ranges?",
      answer:
        "The server replies with a multipart/byteranges body: one part per range, each with its own Content-Type and Content-Range, separated by a boundary. Servers are allowed to merge overlapping ranges, send fewer parts or ignore the header entirely when ranges overlap, are out of order or are many and small, and many CDNs only support a single range.",
    },
    {
      question: "How do I make sure the parts come from the same version of the file?",
      answer:
        "Send If-Range with the ETag or Last-Modified date from the earlier response. If the file has not changed, the server answers the Range request with 206; if it has, it ignores the Range and sends the whole new file with 200, so the client never stitches together bytes from two versions.",
    },
  ],
};
