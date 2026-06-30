import Anthropic from "@anthropic-ai/sdk";
import type { AgentClient } from "./types.ts";

type CreateClaudeAgentOptions = {
  apiKey: string;
};

const SYSTEM_PROMPT = `
  You are Houston, a terminal-based coding agent.
  Your purpose is to help the user with software engineering tasks.
`;
const MODEL = "claude-sonnet-4-6";
const MAX_TOKENS = 4096;

export function createClaudeAgent({ apiKey }: CreateClaudeAgentOptions): AgentClient {
  const anthropic = new Anthropic({ apiKey });

  return {
    streamResponse: ({ messages, onText }) => {
      const stream = anthropic.messages
        .stream({
          cache_control: { type: "ephemeral" },
          max_tokens: MAX_TOKENS,
          messages: messages
            .filter(({ content }) => content.length > 0)
            .map(({ content, role }) => ({ content, role })),
          model: MODEL,
          system: SYSTEM_PROMPT.trim(),
        })
        .on("text", onText);

      return {
        abort: () => {
          stream.abort();
        },
        done: stream.finalMessage().then(() => undefined),
      };
    },
  };
}
