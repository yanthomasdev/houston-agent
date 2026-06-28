export type Message = {
  id: string;
  role: "agent" | "user";
  content: string;
};

export type PromptEvent =
  | { type: "append-draft"; text: string }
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
  send: (event: PromptEvent) => void;
};
