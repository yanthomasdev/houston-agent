import { Box, useApp, useWindowSize } from "ink";
import { useState } from "react";
import { useAgentSession } from "./agent/session.ts";
import type { AgentClient, AgentStatus } from "./agent/types.ts";
import { usePromptControls } from "./input/controls.ts";
import { useInterruptControls } from "./input/interrupt.ts";
import { randomItem } from "./random.ts";
import { Houston } from "./tui/Houston.tsx";
import { PromptInput } from "./tui/PromptInput.tsx";
import { Transcript } from "./tui/Transcript.tsx";

const STARTUP_MESSAGES = [
  "What are we building now?",
  "Ready when you are.",
  "Let's make something stellar.",
  "Where should we launch first?",
] as const;

const STATUS_MESSAGES = {
  cancelled: "Thinking interrupted.",
  error: "Claude hit an error.",
  idle: "Ready for the next prompt.",
  responding: "Answering...",
  thinking: "Thinking...",
} satisfies Record<AgentStatus, string>;

type AppProps = {
  agent: AgentClient;
};

export function App({ agent }: AppProps) {
  const { exit } = useApp();
  const { rows } = useWindowSize();

  const { isNewSession, messages, prompt, status } = useAgentSession({ agent, onExit: exit });
  const { cursorIndex, draft, isResponding, send } = prompt;

  const [startupMessage] = useState(() => randomItem(STARTUP_MESSAGES));
  const houstonMessage = isNewSession ? startupMessage : STATUS_MESSAGES[status];

  const { isInterruptConfirmationVisible } = useInterruptControls({
    isResponding,
    onCancel: () => {
      send({ type: "cancel-response" });
    },
  });

  usePromptControls(prompt);

  const promptInput = (
    <PromptInput
      cursorIndex={cursorIndex}
      draft={draft}
      isInterruptConfirmationVisible={isInterruptConfirmationVisible}
      isResponding={isResponding}
    />
  );

  return (
    <Box flexDirection="column" height={rows} paddingX={1} paddingY={1} width="100%">
      {isNewSession ? (
        <Box flexDirection="column" flexGrow={1} justifyContent="center" width="100%">
          <Houston message={houstonMessage} />
          {promptInput}
        </Box>
      ) : (
        <>
          <Houston message={houstonMessage} variant="header" />
          <Transcript messages={messages} />
          {promptInput}
        </>
      )}
    </Box>
  );
}
