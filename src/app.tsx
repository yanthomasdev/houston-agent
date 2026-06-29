import { Box, useApp, useWindowSize } from "ink";
import { useState } from "react";
import { useAgentSession } from "./agent/session.ts";
import { usePromptControls } from "./input/controls.ts";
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

export function App() {
  const { exit } = useApp();
  const { rows } = useWindowSize();
  const [startupMessage] = useState(() => randomItem(STARTUP_MESSAGES));
  const agent = useAgentSession({ onExit: exit });

  usePromptControls(agent.prompt);

  return (
    <Box flexDirection="column" height={rows} paddingX={1} paddingY={1} width="100%">
      {agent.isNewSession ? (
        <Box flexDirection="column" flexGrow={1} justifyContent="center" width="100%">
          <Houston message={startupMessage} />
          <PromptInput cursorIndex={agent.prompt.cursorIndex} draft={agent.prompt.draft} />
        </Box>
      ) : (
        <>
          <Houston message={startupMessage} variant="header" />
          <Transcript messages={agent.messages} />
          <PromptInput cursorIndex={agent.prompt.cursorIndex} draft={agent.prompt.draft} />
        </>
      )}
    </Box>
  );
}
