import Anthropic from "@anthropic-ai/sdk";
import type {
  ContentBlockParam,
  MessageCreateParamsBase,
  MessageParam,
  ToolResultBlockParam,
  ToolUnion,
  ToolUseBlock,
} from "@anthropic-ai/sdk/resources/messages";
import { formatActiveSkillContent, formatSkillCatalog, type Skill } from "../skills.ts";
import { executeProjectToolUse, PROJECT_TOOLS } from "../tools.ts";
import type { AgentClient } from "./types.ts";

type CreateClaudeAgentOptions = {
  apiKey: string;
  cwd?: string;
};

type ClaudeStream = ReturnType<Anthropic["messages"]["stream"]>;

type RunClaudeLoopOptions = {
  abortSignal: AbortSignal;
  activeSkillNames: string[];
  anthropic: Anthropic;
  availableSkills: Skill[];
  cwd: string;
  messages: MessageParam[];
  onSkillActivated: (skillName: string) => void;
  onText: (text: string) => void;
  setCurrentStream: (stream: ClaudeStream | null) => void;
  system: string;
};

const SYSTEM_PROMPT = `
  You are Houston, a terminal-based coding agent.
  Your purpose is to help the user with software engineering tasks.

  You have read-only tools for inspecting this project: list_directory,
  read_file, and search_files. Use them when project context would improve your
  answer. Do not claim to edit files or run commands. Do not emit tool calls,
  tool responses, XML tool markup, or system reminders as text.
`;
const MODEL = "claude-sonnet-5";
const MAX_TOKENS = 4096;
const MAX_TOOL_ITERATIONS = 20;

export function createClaudeAgent({
  apiKey,
  cwd = process.cwd(),
}: CreateClaudeAgentOptions): AgentClient {
  const anthropic = new Anthropic({ apiKey });

  return {
    streamResponse: ({ activeSkills, availableSkills, messages, onSkillActivated, onText }) => {
      const abortController = new AbortController();
      let currentStream: ClaudeStream | null = null;

      return {
        abort: () => {
          abortController.abort();
          currentStream?.abort();
        },
        done: runClaudeLoop({
          abortSignal: abortController.signal,
          activeSkillNames: activeSkills.map((skill) => skill.name),
          anthropic,
          availableSkills,
          cwd,
          messages: messages
            .filter(({ content }) => content.length > 0)
            .map(({ content, role }) => ({ content, role })),
          onSkillActivated,
          onText,
          setCurrentStream: (stream) => {
            currentStream = stream;
          },
          system: [
            SYSTEM_PROMPT.trim(),
            formatSkillCatalog(availableSkills),
            formatActiveSkillContent(activeSkills),
          ]
            .filter((section) => section.length > 0)
            .join("\n\n"),
        }),
      };
    },
  };
}

async function runClaudeLoop({
  abortSignal,
  activeSkillNames: initialActiveSkillNames,
  anthropic,
  availableSkills,
  cwd,
  messages,
  onSkillActivated,
  onText,
  setCurrentStream,
  system,
}: RunClaudeLoopOptions): Promise<void> {
  const conversation = [...messages];
  const activeSkillNames = new Set(initialActiveSkillNames);

  for (let iteration = 0; iteration < MAX_TOOL_ITERATIONS; iteration += 1) {
    const inactiveSkills = availableSkills.filter((skill) => !activeSkillNames.has(skill.name));
    const params: MessageCreateParamsBase = {
      cache_control: { type: "ephemeral" },
      max_tokens: MAX_TOKENS,
      messages: conversation,
      model: MODEL,
      system,
      tool_choice: { type: "auto" },
      tools: [...PROJECT_TOOLS, ...createSkillTools(inactiveSkills)],
    };
    const stream = anthropic.messages.stream(params, { signal: abortSignal }).on("text", onText);

    setCurrentStream(stream);

    try {
      const message = await stream.finalMessage();
      const toolUses = message.content.filter(
        (block): block is ToolUseBlock => block.type === "tool_use",
      );

      if (message.stop_reason !== "tool_use" || toolUses.length === 0) {
        return;
      }

      conversation.push({
        content: message.content as ContentBlockParam[],
        role: "assistant",
      });
      abortSignal.throwIfAborted();

      const toolResults = await Promise.all(
        toolUses.map((toolUse) =>
          executeToolUse({
            abortSignal,
            activeSkillNames,
            availableSkills,
            cwd,
            onSkillActivated,
            toolUse,
          }),
        ),
      );

      abortSignal.throwIfAborted();
      conversation.push({
        content: toolResults,
        role: "user",
      });
    } finally {
      setCurrentStream(null);
    }
  }

  throw new Error("Claude requested too many tool calls.");
}

function createSkillTools(inactiveSkills: Skill[]): ToolUnion[] {
  if (inactiveSkills.length === 0) {
    return [];
  }

  return [
    {
      description:
        "Load full instructions for one Agent Skill when the user's task matches a skill in the available skills catalog.",
      input_schema: {
        additionalProperties: false,
        properties: {
          name: {
            description: "Exact name of the Agent Skill to activate.",
            enum: inactiveSkills.map((skill) => skill.name),
            type: "string",
          },
        },
        required: ["name"],
        type: "object",
      },
      name: "activate_skill",
      type: "custom",
    },
  ];
}

async function executeToolUse({
  abortSignal,
  activeSkillNames,
  availableSkills,
  cwd,
  onSkillActivated,
  toolUse,
}: {
  abortSignal: AbortSignal;
  activeSkillNames: Set<string>;
  availableSkills: Skill[];
  cwd: string;
  onSkillActivated: (skillName: string) => void;
  toolUse: ToolUseBlock;
}): Promise<ToolResultBlockParam> {
  abortSignal.throwIfAborted();

  if (toolUse.name !== "activate_skill") {
    return executeProjectToolUse({ abortSignal, cwd, toolUse });
  }

  return activateSkill({ activeSkillNames, availableSkills, onSkillActivated, toolUse });
}

function activateSkill({
  activeSkillNames,
  availableSkills,
  onSkillActivated,
  toolUse,
}: {
  activeSkillNames: Set<string>;
  availableSkills: Skill[];
  onSkillActivated: (skillName: string) => void;
  toolUse: ToolUseBlock;
}): ToolResultBlockParam {
  const skillName =
    toolUse.input !== null && typeof toolUse.input === "object" && !Array.isArray(toolUse.input)
      ? (toolUse.input as { name?: unknown }).name
      : null;

  if (typeof skillName !== "string" || skillName.length === 0) {
    return {
      content: 'activate_skill requires input { "name": string }.',
      is_error: true,
      tool_use_id: toolUse.id,
      type: "tool_result",
    };
  }

  const skill = availableSkills.find((availableSkill) => availableSkill.name === skillName);

  if (skill === undefined) {
    return {
      content: `Skill "${skillName}" is not available.`,
      is_error: true,
      tool_use_id: toolUse.id,
      type: "tool_result",
    };
  }

  if (activeSkillNames.has(skill.name)) {
    return {
      content: `Skill "${skill.name}" is already active.`,
      tool_use_id: toolUse.id,
      type: "tool_result",
    };
  }

  activeSkillNames.add(skill.name);
  onSkillActivated(skill.name);

  return {
    content: formatActiveSkillContent([skill]),
    tool_use_id: toolUse.id,
    type: "tool_result",
  };
}
