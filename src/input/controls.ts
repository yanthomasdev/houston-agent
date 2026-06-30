import { useInput } from "ink";
import type { PromptController, PromptEvent } from "../agent/types.ts";
import { isMouseInput } from "./mouse.ts";

type PromptKey = {
  backspace?: boolean;
  ctrl?: boolean;
  delete?: boolean;
  downArrow?: boolean;
  escape?: boolean;
  leftArrow?: boolean;
  meta?: boolean;
  return?: boolean;
  rightArrow?: boolean;
  tab?: boolean;
  upArrow?: boolean;
};

type PromptInputEvent = {
  draft: string;
  input: string;
  isResponding?: boolean;
  key: PromptKey;
};

export function usePromptControls({ draft, isResponding, send }: PromptController): void {
  useInput((input, key) => {
    const event = getPromptEvent({
      draft,
      input,
      isResponding,
      key,
    });

    if (event !== null) {
      send(event);
    }
  });
}

export function getPromptEvent({
  draft,
  input,
  isResponding = false,
  key,
}: PromptInputEvent): PromptEvent | null {
  // Ctrl+C: exits the app.
  if (key.ctrl && input.toLowerCase() === "c") {
    return { type: "exit" };
  }

  // Mouse input: ignored by prompt controls.
  if (isMouseInput(input)) {
    return null;
  }

  // Up/Down: navigates prompt history.
  if (key.upArrow) {
    return { type: "show-previous-prompt" };
  }

  if (key.downArrow) {
    return { type: "show-next-prompt" };
  }

  // Ctrl+A: moves the prompt cursor to start.
  if (key.ctrl && input.toLowerCase() === "a") {
    return { type: "move-cursor-start" };
  }

  // Ctrl+E: moves the prompt cursor to end.
  if (key.ctrl && input.toLowerCase() === "e") {
    return { type: "move-cursor-end" };
  }

  // Ctrl+<: moves the prompt cursor to previous word start.
  if (key.ctrl && key.leftArrow) {
    return { type: "move-cursor-previous-word" };
  }

  // Ctrl+>: moves the prompt cursor to next word start.
  if (key.ctrl && key.rightArrow) {
    return { type: "move-cursor-next-word" };
  }

  // <: moves the prompt cursor left.
  if (key.leftArrow) {
    return { type: "move-cursor-left" };
  }

  // >: moves the prompt cursor right.
  if (key.rightArrow) {
    return { type: "move-cursor-right" };
  }

  // Enter: submits a prompt or runs a slash command.
  if (key.return) {
    const prompt = draft.trim();

    // Empty prompt: ignored after trimming.
    if (prompt.length === 0) {
      return null;
    }

    if (prompt === "/exit") {
      return { type: "exit" };
    }

    if (isResponding) {
      return null;
    }

    return { type: "submit-prompt", prompt };
  }

  // Ctrl+Backspace/Ctrl+W: removes the last word from draft.
  if ((key.ctrl && key.backspace) || (key.ctrl && input.toLowerCase() === "w")) {
    return { type: "delete-draft-word" };
  }

  // Backspace: removes the character before the cursor.
  if (key.backspace) {
    return { type: "delete-draft-character" };
  }

  // Delete: removes the character at the cursor.
  if (key.delete) {
    return { type: "delete-draft-next-character" };
  }

  // Remaining navigation/modifier keys: ignored to avoid editing the draft.
  if (key.ctrl || key.meta || key.tab || key.escape) {
    return null;
  }

  // Printable input: appends to the current draft.
  if (input.length > 0) {
    return { type: "append-draft", text: input };
  }

  return null;
}
