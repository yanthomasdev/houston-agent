import { randomUUID } from "node:crypto";
import { useReducer } from "react";
import { nextGraphemeIndex, previousGraphemeIndex } from "../graphemes.ts";
import type { Message, PromptController, PromptEvent } from "./types.ts";

type AgentSessionOptions = {
  onExit: () => void;
};

type AgentSession = {
  isNewSession: boolean;
  messages: Message[];
  prompt: PromptController;
};

export type AgentState = {
  cursorIndex: number;
  draft: string;
  messages: Message[];
  // Preserves the in-progress draft while browsing prompt history.
  pendingDraft: {
    cursorIndex: number;
    text: string;
  } | null;
  promptHistory: string[];
  promptHistoryIndex: number | null;
};

export type AgentAction = Exclude<PromptEvent, { type: "exit" }>;

export const initialState: AgentState = {
  cursorIndex: 0,
  draft: "",
  messages: [],
  pendingDraft: null,
  promptHistory: [],
  promptHistoryIndex: null,
};

export function useAgentSession({ onExit }: AgentSessionOptions): AgentSession {
  const [state, dispatch] = useReducer(agentReducer, initialState);

  const send = (event: PromptEvent): void => {
    if (event.type === "exit") {
      onExit();
      return;
    }

    dispatch(event);
  };

  return {
    isNewSession: state.messages.length < 1,
    messages: state.messages,
    prompt: {
      cursorIndex: state.cursorIndex,
      draft: state.draft,
      send,
    },
  };
}

export function agentReducer(state: AgentState, action: AgentAction): AgentState {
  if (action.type === "move-cursor-left") {
    return {
      ...state,
      cursorIndex: previousGraphemeIndex(state.draft, state.cursorIndex),
    };
  }

  if (action.type === "move-cursor-right") {
    return {
      ...state,
      cursorIndex: nextGraphemeIndex(state.draft, state.cursorIndex),
    };
  }

  if (action.type === "move-cursor-start") {
    return {
      ...state,
      cursorIndex: 0,
    };
  }

  if (action.type === "move-cursor-end") {
    return {
      ...state,
      cursorIndex: state.draft.length,
    };
  }

  if (action.type === "move-cursor-previous-word") {
    const beforeCursor = state.draft.slice(0, state.cursorIndex).trimEnd();
    const wordStart = beforeCursor.search(/\S+$/);

    return {
      ...state,
      cursorIndex: wordStart === -1 ? 0 : wordStart,
    };
  }

  if (action.type === "move-cursor-next-word") {
    let cursorIndex = state.cursorIndex;

    while (cursorIndex < state.draft.length && /\S/.test(state.draft[cursorIndex] ?? "")) {
      cursorIndex += 1;
    }

    while (cursorIndex < state.draft.length && /\s/.test(state.draft[cursorIndex] ?? "")) {
      cursorIndex += 1;
    }

    return {
      ...state,
      cursorIndex,
    };
  }

  if (action.type === "append-draft") {
    const draft =
      state.draft.slice(0, state.cursorIndex) + action.text + state.draft.slice(state.cursorIndex);

    return {
      ...state,
      cursorIndex: state.cursorIndex + action.text.length,
      draft,
      pendingDraft: null,
      promptHistoryIndex: null,
    };
  }

  if (action.type === "delete-draft-character") {
    if (state.cursorIndex === 0) {
      return state;
    }

    const previousIndex = previousGraphemeIndex(state.draft, state.cursorIndex);
    const draft = state.draft.slice(0, previousIndex) + state.draft.slice(state.cursorIndex);

    return {
      ...state,
      cursorIndex: previousIndex,
      draft,
      pendingDraft: null,
      promptHistoryIndex: null,
    };
  }

  if (action.type === "delete-draft-next-character") {
    if (state.cursorIndex >= state.draft.length) {
      return state;
    }

    const nextIndex = nextGraphemeIndex(state.draft, state.cursorIndex);
    const draft = state.draft.slice(0, state.cursorIndex) + state.draft.slice(nextIndex);

    return {
      ...state,
      draft,
      pendingDraft: null,
      promptHistoryIndex: null,
    };
  }

  if (action.type === "delete-draft-word") {
    if (state.cursorIndex === 0) {
      return state;
    }

    const beforeCursor = state.draft.slice(0, state.cursorIndex);
    const afterCursor = state.draft.slice(state.cursorIndex);
    const trimmedBeforeCursor = beforeCursor.trimEnd();
    const lastWordStart = trimmedBeforeCursor.search(/\S+$/);
    const nextBeforeCursor =
      lastWordStart === -1 ? "" : trimmedBeforeCursor.slice(0, lastWordStart);

    return {
      ...state,
      cursorIndex: nextBeforeCursor.length,
      draft: nextBeforeCursor + afterCursor,
      pendingDraft: null,
      promptHistoryIndex: null,
    };
  }

  if (action.type === "show-previous-prompt") {
    if (state.promptHistory.length === 0) {
      return state;
    }

    const currentIndex = state.promptHistoryIndex ?? state.promptHistory.length;
    const nextIndex = Math.max(0, currentIndex - 1);

    return {
      ...state,
      cursorIndex: (state.promptHistory[nextIndex] ?? state.draft).length,
      draft: state.promptHistory[nextIndex] ?? state.draft,
      pendingDraft:
        state.promptHistoryIndex === null
          ? { cursorIndex: state.cursorIndex, text: state.draft }
          : state.pendingDraft,
      promptHistoryIndex: nextIndex,
    };
  }

  if (action.type === "show-next-prompt") {
    if (state.promptHistoryIndex === null) {
      return state;
    }

    const nextIndex = state.promptHistoryIndex + 1;

    if (nextIndex >= state.promptHistory.length) {
      return {
        ...state,
        cursorIndex: state.pendingDraft?.cursorIndex ?? 0,
        draft: state.pendingDraft?.text ?? "",
        pendingDraft: null,
        promptHistoryIndex: null,
      };
    }

    const draft = state.promptHistory[nextIndex] ?? state.pendingDraft?.text ?? state.draft;

    return {
      ...state,
      cursorIndex: draft.length,
      draft,
      promptHistoryIndex: nextIndex,
    };
  }

  if (action.type === "submit-prompt") {
    const promptHistory =
      state.promptHistory.at(-1) === action.prompt
        ? state.promptHistory
        : [...state.promptHistory, action.prompt];

    return {
      cursorIndex: 0,
      draft: "",
      messages: [
        ...state.messages,
        { id: randomUUID(), role: "user", content: action.prompt },
        {
          id: randomUUID(),
          role: "agent",
          content: "This is a placeholder message.",
        },
      ],
      pendingDraft: null,
      promptHistory,
      promptHistoryIndex: null,
    };
  }

  return state;
}
