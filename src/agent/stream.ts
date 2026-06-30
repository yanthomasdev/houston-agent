import { type RefObject, useEffect, useRef } from "react";
import type { Skill } from "../skills.ts";
import type { AgentClient, AgentResponseStream, Message } from "./types.ts";

type ActiveStream = {
  agentMessageId: string;
  cancelled: boolean;
  stream: AgentResponseStream;
};

type StartResponseStreamOptions = {
  activeSkills: Skill[];
  agentMessageId: string;
  availableSkills: Skill[];
  messages: Message[];
};

type ResponseStreamController = {
  abort: () => void;
  cancel: () => void;
  start: (options: StartResponseStreamOptions) => void;
};

export type AgentStreamAction =
  | { responseId: string; skillName: string; type: "activate-skill" }
  | { responseId: string; text: string; type: "append-response-text" }
  | { responseId: string; type: "finish-response" }
  | { message: string; responseId: string; type: "fail-response" }
  | { responseId: string; type: "cancel-response" };

export function useResponseStream(
  dispatch: (action: AgentStreamAction) => void,
  agent: AgentClient,
): ResponseStreamController {
  const activeStreamRef = useRef<ActiveStream | null>(null);

  useEffect(() => {
    return () => {
      abortActiveStream(activeStreamRef.current);
      activeStreamRef.current = null;
    };
  }, []);

  return {
    abort: () => {
      abortActiveStream(activeStreamRef.current);
      activeStreamRef.current = null;
    },
    cancel: () => {
      cancelActiveStream(activeStreamRef, dispatch);
    },
    start: ({ activeSkills, agentMessageId, availableSkills, messages }) => {
      startResponseStream({
        activeStreamRef,
        activeSkills,
        agent,
        agentMessageId,
        availableSkills,
        dispatch,
        messages,
      });
    },
  };
}

function startResponseStream({
  activeStreamRef,
  activeSkills,
  agent,
  agentMessageId,
  availableSkills,
  dispatch,
  messages,
}: StartResponseStreamOptions & {
  activeStreamRef: RefObject<ActiveStream | null>;
  agent: AgentClient;
  dispatch: (action: AgentStreamAction) => void;
}): void {
  try {
    const stream = agent.streamResponse({
      activeSkills,
      availableSkills,
      messages,
      onSkillActivated: (skillName) => {
        dispatch({
          responseId: agentMessageId,
          skillName,
          type: "activate-skill",
        });
      },
      onText: (text) => {
        dispatch({
          responseId: agentMessageId,
          text,
          type: "append-response-text",
        });
      },
    });
    const activeStream: ActiveStream = {
      agentMessageId,
      cancelled: false,
      stream,
    };

    activeStreamRef.current = activeStream;
    stream.done
      .then(() => {
        if (!activeStream.cancelled) {
          dispatch({ responseId: agentMessageId, type: "finish-response" });
        }
      })
      .catch((error: unknown) => {
        if (!activeStream.cancelled) {
          const message =
            error instanceof Error
              ? `Claude request failed: ${error.message}`
              : "Claude request failed.";

          dispatch({
            message,
            responseId: agentMessageId,
            type: "fail-response",
          });
        }
      })
      .finally(() => {
        if (activeStreamRef.current === activeStream) {
          activeStreamRef.current = null;
        }
      });
  } catch (error) {
    const message =
      error instanceof Error ? `Claude request failed: ${error.message}` : "Claude request failed.";

    dispatch({
      message,
      responseId: agentMessageId,
      type: "fail-response",
    });
  }
}

function cancelActiveStream(
  activeStreamRef: RefObject<ActiveStream | null>,
  dispatch: (action: AgentStreamAction) => void,
): void {
  const activeStream = activeStreamRef.current;

  if (activeStream === null) {
    return;
  }

  abortActiveStream(activeStream);
  activeStreamRef.current = null;
  dispatch({
    responseId: activeStream.agentMessageId,
    type: "cancel-response",
  });
}

function abortActiveStream(activeStream: ActiveStream | null): void {
  if (activeStream === null) {
    return;
  }

  activeStream.cancelled = true;
  activeStream.stream.abort();
}
