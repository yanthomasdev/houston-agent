import type { Skill } from "../skills.ts";

export type Message = {
  id: string;
  role: "assistant" | "user";
  content: string;
  transcriptStatus?: string;
};

type StreamResponseOptions = {
  activeSkills: Skill[];
  availableSkills: Skill[];
  messages: Message[];
  onSkillActivated: (skillName: string) => void;
  onText: (text: string) => void;
};

export type AgentClient = {
  streamResponse: (options: StreamResponseOptions) => AgentResponseStream;
};

export type AgentResponseStream = {
  abort: () => void;
  done: Promise<void>;
};

export type AgentStatus = "cancelled" | "error" | "idle" | "responding" | "thinking";

export type PromptEvent =
  | { type: "append-draft"; text: string }
  | { type: "cancel-response" }
  | { type: "delete-draft-character" }
  | { type: "delete-draft-next-character" }
  | { type: "delete-draft-word" }
  | { type: "exit" }
  | { type: "move-cursor-end" }
  | { type: "move-cursor-left" }
  | { type: "move-cursor-next-word" }
  | { type: "move-cursor-previous-word" }
  | { type: "move-cursor-right" }
  | { type: "move-cursor-start" }
  | { type: "show-next-prompt" }
  | { type: "show-previous-prompt" }
  | { type: "submit-prompt"; prompt: string };

export type PromptController = {
  cursorIndex: number;
  draft: string;
  isResponding: boolean;
  send: (event: PromptEvent) => void;
};
