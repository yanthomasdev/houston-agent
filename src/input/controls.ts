import { useInput } from "ink";
import type { PromptController } from "../agent/types.js";
import { isMouseInput } from "./mouse.js";

export function usePromptControls({ draft, send }: PromptController): void {
  useInput((input, key) => {
    // Ctrl+C: exits the app.
    if (key.ctrl && input.toLowerCase() === "c") {
      send({ type: "exit" });
      return;
    }

    // Mouse input: ignored by prompt controls.
    if (isMouseInput(input)) {
      return;
    }

    // Up/Down: navigates prompt history.
    if (key.upArrow) {
      send({ type: "show-previous-prompt" });
      return;
    }

    if (key.downArrow) {
      send({ type: "show-next-prompt" });
      return;
    }

    // Ctrl+A: moves the prompt cursor to start.
    if (key.ctrl && input.toLowerCase() === "a") {
      send({ type: "move-cursor-start" });
      return;
    }

    // Ctrl+E: moves the prompt cursor to end.
    if (key.ctrl && input.toLowerCase() === "e") {
      send({ type: "move-cursor-end" });
      return;
    }

    // Ctrl+<: moves the prompt cursor to previous word start.
    if (key.ctrl && key.leftArrow) {
      send({ type: "move-cursor-previous-word" });
      return;
    }

    // Ctrl+>: moves the prompt cursor to next word start.
    if (key.ctrl && key.rightArrow) {
      send({ type: "move-cursor-next-word" });
      return;
    }

    // <: moves the prompt cursor left.
    if (key.leftArrow) {
      send({ type: "move-cursor-left" });
      return;
    }

    // >: moves the prompt cursor right.
    if (key.rightArrow) {
      send({ type: "move-cursor-right" });
      return;
    }

    // Enter: submits a prompt or runs a slash command.
    if (key.return) {
      const prompt = draft.trim();

      // Empty prompt: ignored after trimming.
      if (prompt.length === 0) {
        return;
      }

      if (prompt === "/exit") {
        send({ type: "exit" });
        return;
      }

      send({ type: "submit-prompt", prompt });
      return;
    }

    // Ctrl+Backspace/Ctrl+W: removes the last word from draft.
    if ((key.ctrl && key.backspace) || (key.ctrl && input.toLowerCase() === "w")) {
      send({ type: "delete-draft-word" });
      return;
    }

    // Backspace: removes the character before the cursor.
    if (key.backspace) {
      send({ type: "delete-draft-character" });
      return;
    }

    // Delete: removes the character at the cursor.
    if (key.delete) {
      send({ type: "delete-draft-next-character" });
      return;
    }

    // Remaining navigation/modifier keys: ignored to avoid editing the draft.
    if (key.ctrl || key.meta || key.tab || key.escape) {
      return;
    }

    // Printable input: appends to the current draft.
    if (input.length > 0) {
      send({ type: "append-draft", text: input });
    }
  });
}
