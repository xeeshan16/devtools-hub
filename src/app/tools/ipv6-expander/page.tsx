import { Ipv6ExpanderTool } from "@/components/tools/impl/Ipv6ExpanderTool";
import { ToolShell } from "@/components/tools/ToolShell";
import { getToolContent } from "@/content/tools";
import { toolMetadata } from "@/lib/tools/metadata";
import { getTool } from "@/lib/tools/registry";

const SLUG = "ipv6-expander";

export const metadata = toolMetadata(SLUG);

export default function Page() {
  return (
    <ToolShell tool={getTool(SLUG)} content={getToolContent(SLUG)}>
      <Ipv6ExpanderTool />
    </ToolShell>
  );
}
