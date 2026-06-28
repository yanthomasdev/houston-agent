import { Box, useApp, useWindowSize } from "ink";
import { useState } from "react";
import { useAgentSession } from "./agent/session.js";
import { usePromptControls } from "./input/controls.js";
import { randomItem } from "./random.js";
import { Houston } from "./tui/Houston.js";
import { PromptInput } from "./tui/PromptInput.js";
import { Transcript } from "./tui/Transcript.js";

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
