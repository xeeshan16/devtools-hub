import { WwwAuthenticateParserTool } from "@/components/tools/impl/WwwAuthenticateParserTool";
import { ToolShell } from "@/components/tools/ToolShell";
import { getToolContent } from "@/content/tools";
import { toolMetadata } from "@/lib/tools/metadata";
import { getTool } from "@/lib/tools/registry";

const SLUG = "www-authenticate-parser";

export const metadata = toolMetadata(SLUG);

export default function Page() {
  return (
    <ToolShell tool={getTool(SLUG)} content={getToolContent(SLUG)}>
      <WwwAuthenticateParserTool />
    </ToolShell>
  );
}
