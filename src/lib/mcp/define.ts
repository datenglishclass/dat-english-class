import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { runAsUser } from "@/lib/acting-user";
import type { SessionUser } from "@/lib/types";
import { ToolError } from "./shared";

type Annotations = { readOnlyHint: boolean; destructiveHint?: boolean; openWorldHint: boolean };

export type DefineTool = <S extends z.ZodRawShape>(
  name: string,
  config: { title: string; description: string; input: S; annotations: Annotations },
  run: (args: z.objectOutputType<S, z.ZodTypeAny>) => Promise<unknown>
) => void;

/** Registers tools that run as `user` and answer with JSON, or with a readable error. */
export function toolDefiner(server: McpServer, user: SessionUser): DefineTool {
  return (name, config, run) => {
    server.registerTool(
      name,
      {
        title: config.title,
        description: config.description,
        inputSchema: config.input as z.ZodRawShape,
        annotations: { title: config.title, ...config.annotations },
      },
      async (args: unknown) => {
        try {
          const result = await runAsUser(user, () => run(args as Parameters<typeof run>[0]));
          return { content: [{ type: "text" as const, text: JSON.stringify(result, null, 1) }] };
        } catch (err) {
          const known = err instanceof ToolError;
          if (!known) console.error(`mcp tool ${name} failed`, err);
          const text = known ? err.message : "Máy chủ lớp học gặp lỗi, thử lại sau ít phút.";
          return { isError: true, content: [{ type: "text" as const, text }] };
        }
      }
    );
  };
}

export const classArg = z.string().min(1).describe("Tên lớp hoặc id lớp");
export const saArg = z.string().min(1).describe('Mã bài của một em, dạng "sa-…"');
export const dateArg = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày phải có dạng YYYY-MM-DD");
