import { randomUUID } from "node:crypto";
import { useReducer } from "react";
import { nextGraphemeIndex, previousGraphemeIndex } from "../graphemes.ts";
import { matchSkillCommands, type Skill } from "../skills.ts";
import { type AgentStreamAction, useResponseStream } from "./stream.ts";
import type { AgentClient, AgentStatus, Message, PromptController, PromptEvent } from "./types.ts";

type AgentSessionOptions = {
  agent: AgentClient;
  onExit: () => void;
  skills: Skill[];
};

type AgentSession = {
  activeSkillNames: string[];
  isNewSession: boolean;
  messages: Message[];
  prompt: PromptController;
  status: AgentStatus;
};

export type AgentState = {
  activeSkillNames: string[];
  activeResponseId: string | null;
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
  status: AgentStatus;
};

type SubmitPromptAction = {
  activeSkillNames: string[];
  agentMessageId: string;
  prompt: string;
  type: "submit-prompt";
  userMessageId: string;
};

export type AgentAction =
  | Exclude<PromptEvent, { type: "cancel-response" } | { type: "exit" } | { type: "submit-prompt" }>
  | SubmitPromptAction
  | AgentStreamAction;

export const initialState: AgentState = {
  activeSkillNames: [],
  activeResponseId: null,
  cursorIndex: 0,
  draft: "",
  messages: [],
  pendingDraft: null,
  promptHistory: [],
  promptHistoryIndex: null,
  status: "idle",
};

export function useAgentSession({ agent, onExit, skills }: AgentSessionOptions): AgentSession {
  const [state, dispatch] = useReducer(agentReducer, initialState);
  const responseStream = useResponseStream(dispatch, agent);
  const isResponding = state.status === "thinking" || state.status === "responding";

  const send = (event: PromptEvent): void => {
    if (event.type === "exit") {
      responseStream.abort();
      onExit();
      return;
    }

    if (event.type === "cancel-response") {
      responseStream.cancel();
      return;
    }

    if (event.type === "submit-prompt") {
      if (isResponding) {
        return;
      }
      const activeSkills = matchSkillCommands(event.prompt, skills);
      const activeSkillNames = activeSkills.map((skill) => skill.name);

      const agentMessageId = randomUUID();
      const userMessage: Message = {
        id: randomUUID(),
        role: "user",
        content: event.prompt,
      };

      dispatch({
        ...event,
        activeSkillNames,
        agentMessageId,
        userMessageId: userMessage.id,
      });
      responseStream.start({
        activeSkills,
        agentMessageId,
        availableSkills: skills,
        messages: [...state.messages, userMessage],
      });

      return;
    }

    dispatch(event);
  };

  return {
    activeSkillNames: state.activeSkillNames,
    isNewSession: state.messages.length < 1,
    messages: state.messages,
    prompt: {
      cursorIndex: state.cursorIndex,
      draft: state.draft,
      isResponding: isResponding,
      send,
    },
    status: state.status,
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

    // Move past the current word first, then past any separator whitespace so
    // Ctrl+Right lands at the start of the next word.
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
      activeSkillNames: action.activeSkillNames,
      activeResponseId: action.agentMessageId,
      cursorIndex: 0,
      draft: "",
      messages: [
        ...state.messages,
        {
          id: action.userMessageId,
          role: "user",
          content: action.prompt,
        },
        { id: action.agentMessageId, role: "assistant", content: "" },
      ],
      pendingDraft: null,
      promptHistory,
      promptHistoryIndex: null,
      status: "thinking",
    };
  }

  if (action.type === "append-response-text") {
    if (state.activeResponseId !== action.responseId) {
      return state;
    }

    return {
      ...state,
      messages: state.messages.map((message) =>
        message.id === action.responseId
          ? { ...message, content: message.content + action.text }
          : message,
      ),
      status: "responding",
    };
  }

  if (action.type === "activate-skill") {
    if (
      state.activeResponseId !== action.responseId ||
      state.activeSkillNames.includes(action.skillName)
    ) {
      return state;
    }

    return {
      ...state,
      activeSkillNames: [...state.activeSkillNames, action.skillName],
    };
  }

  if (action.type === "finish-response") {
    if (state.activeResponseId !== action.responseId) {
      return state;
    }

    return {
      ...state,
      activeResponseId: null,
      messages: state.messages.map((message) =>
        message.id === action.responseId && message.content.length === 0
          ? {
              ...message,
              transcriptStatus: "Claude finished without returning text.",
            }
          : message,
      ),
      status: "idle",
    };
  }

  if (action.type === "fail-response") {
    if (state.activeResponseId !== action.responseId) {
      return state;
    }

    return {
      ...state,
      activeResponseId: null,
      messages: setTranscriptStatus(state.messages, action.responseId, action.message),
      status: "error",
    };
  }

  if (action.type === "cancel-response") {
    if (state.activeResponseId !== action.responseId) {
      return state;
    }

    return {
      ...state,
      activeResponseId: null,
      messages: setTranscriptStatus(state.messages, action.responseId, "Response stopped."),
      status: "cancelled",
    };
  }

  return state;
}

function setTranscriptStatus(
  messages: Message[],
  messageId: string,
  transcriptStatus: string,
): Message[] {
  return messages.map((message) => {
    if (message.id !== messageId) {
      return message;
    }

    return {
      ...message,
      transcriptStatus,
    };
  });
}
