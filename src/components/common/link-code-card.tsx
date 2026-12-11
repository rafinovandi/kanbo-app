"use client";

import { MotionConfig, motion } from "motion/react";
import type { ReactNode } from "react";

import CopyField from "@/components/common/copy-field";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { STAGGER_ITEM, STAGGER_LIST } from "@/constants/motion-constant";
import { mcpEndpoint } from "@/lib/agent/project-key";
import { cn } from "@/lib/utils";
import type { AgentLinkKind } from "@/types/agent";

const formatRemaining = (ms: number) => {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

type McpTab = {
  value: string;
  name: string;
  steps?: ReactNode[];
  fields: { label?: string; value: string }[];
  hint?: ReactNode;
};

// The one-time link code with its countdown for a Telegram group, or the setup for each MCP client (a CLI command, or the URL and header for Claude Chat).
export default function LinkCodeCard({
  code,
  waiting,
  remaining,
  generating,
  appUrl,
  projectId,
  projectName,
  onGenerate,
}: {
  code: { value: string; kind: AgentLinkKind; botUsername: string };
  waiting: boolean;
  remaining: number;
  generating: boolean;
  appUrl: string;
  projectId: string;
  projectName: string;
  onGenerate: () => void;
}) {
  if (code.kind === "mcp") {
    const endpoint = mcpEndpoint(appUrl, projectId);
    const tabs: McpTab[] = [
      {
        value: "claude",
        name: "Claude Code",
        fields: [
          {
            value: `claude mcp add --transport http kanbo ${endpoint} --header "Authorization: Bearer ${code.value}"`,
          },
        ],
      },
      {
        value: "codex",
        name: "Codex",
        fields: [
          {
            value: `export KANBO_TOKEN=${code.value} && codex mcp add kanbo --url ${endpoint} --bearer-token-env-var KANBO_TOKEN`,
          },
        ],
        hint: "Codex reads the token from the KANBO_TOKEN variable, so also add the export line to your shell profile (for example ~/.zshrc).",
      },
      {
        value: "claude-chat",
        name: "Claude Chat",
        steps: [
          "In Claude, open Plugins > Add > Add custom connector.",
          `Name it Kanbo - ${projectName} and paste the Server URL.`,
          <>
            Add an <code>Authorization</code> header with the value below. For
            an API key field, leave out <code>Bearer </code>.
          </>,
        ],
        fields: [
          { label: "Server URL", value: endpoint },
          { label: "Authorization header", value: `Bearer ${code.value}` },
        ],
        hint: "New command? Re-add the connector in Claude. On Team or Enterprise, your whole organization shares this token.",
      },
    ];
    return (
      <div className="flex flex-col gap-3">
        <MotionConfig reducedMotion="user">
          <Tabs defaultValue={tabs[0].value}>
            <TabsList className="dark:bg-background">
              {tabs.map((tab) => (
                <TabsTrigger
                  key={tab.value}
                  value={tab.value}
                  className="data-active:border-primary data-active:bg-primary data-active:text-primary-foreground data-active:hover:text-primary-foreground! dark:data-active:border-foreground/25 dark:data-active:bg-input/30 dark:data-active:text-foreground dark:data-active:hover:text-foreground!"
                >
                  <code className="text-[13px]">{tab.name}</code>
                </TabsTrigger>
              ))}
            </TabsList>
            {tabs.map((tab) => (
              <TabsContent key={tab.value} value={tab.value}>
                <motion.div
                  variants={STAGGER_LIST}
                  initial="hidden"
                  animate="visible"
                >
                  {tab.steps && (
                    <motion.ol
                      variants={STAGGER_ITEM}
                      className="mb-3 list-decimal pl-4 text-[13px] leading-normal text-muted-foreground"
                    >
                      {tab.steps.map((step, index) => (
                        <li key={index}>{step}</li>
                      ))}
                    </motion.ol>
                  )}
                  <div className="flex flex-col gap-3">
                    {tab.fields.map((field) => (
                      <motion.div key={field.value} variants={STAGGER_ITEM}>
                        <CopyField label={field.label} value={field.value} />
                      </motion.div>
                    ))}
                  </div>
                  {tab.hint && (
                    <motion.div
                      variants={STAGGER_ITEM}
                      className="mt-2 text-xs leading-normal text-muted-foreground"
                    >
                      {tab.hint}
                    </motion.div>
                  )}
                </motion.div>
              </TabsContent>
            ))}
          </Tabs>
        </MotionConfig>
        <span className="text-xs leading-normal text-muted-foreground">
          The token is shown only once. A new command cancels it if unused.
        </span>
        <span className="flex items-center gap-2 text-[13px] text-muted-foreground">
          <span
            aria-hidden="true"
            className="size-2 flex-none rounded-full bg-kb-green"
          />
          Waiting for your MCP client to connect…
        </span>
        <Button
          type="button"
          variant="ghost"
          onClick={onGenerate}
          disabled={generating}
          className="h-10 self-start px-3.5 text-kb-blue-fg"
        >
          New command
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3.5 rounded-xl bg-muted p-5">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[13px] font-medium text-kb-text-2">
            Link code
          </span>
          <span
            className={cn(
              "rounded-full px-2.5 py-1 text-xs font-semibold",
              waiting
                ? "bg-kb-blue-tint text-kb-blue-fg"
                : "bg-kb-orange-tint text-kb-orange-fg",
            )}
          >
            {waiting
              ? `Expires in ${formatRemaining(remaining)}`
              : "Code expired"}
          </span>
        </div>
        <div
          className={cn(
            "font-mono text-[32px] leading-tight font-semibold tracking-[0.14em]",
            !waiting && "text-muted-foreground line-through",
          )}
        >
          {code.value.slice(0, 4)} {code.value.slice(4)}
        </div>
        <div className="flex items-center justify-center gap-2">
          <Button
            type="button"
            variant="ghost"
            onClick={onGenerate}
            disabled={generating}
            className="h-10 px-3.5 text-kb-blue-fg"
          >
            {waiting ? "New code" : "Generate new code"}
          </Button>
        </div>
      </div>

      {waiting && (
        <div className="flex flex-col gap-3">
          <CopyField
            label="Send this message in your Telegram group"
            value={`@${code.botUsername} link kanbo ${code.value}`}
          />
          <span className="flex items-center gap-2 text-[13px] text-muted-foreground">
            <span
              aria-hidden="true"
              className="size-2 flex-none rounded-full bg-kb-green"
            />
            Waiting for the group to connect…
          </span>
        </div>
      )}
    </div>
  );
}
