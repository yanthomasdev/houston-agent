import { Box, useApp, useWindowSize } from "ink";
import { useAgentSession } from "./agent/session.js";
import { usePromptControls } from "./input/controls.js";
import { PromptInput } from "./tui/PromptInput.js";
import { Transcript } from "./tui/Transcript.js";

export function App() {
  const { exit } = useApp();
  const { rows } = useWindowSize();
  const agent = useAgentSession({ onExit: exit });

  usePromptControls(agent.prompt);

  return (
    <Box flexDirection="column" height={rows} paddingX={1} paddingY={1} width="100%">
      {agent.isNewSession ? (
        <Box flexDirection="column" flexGrow={1} justifyContent="center" width="100%">
          <PromptInput cursorIndex={agent.prompt.cursorIndex} draft={agent.prompt.draft} />
        </Box>
      ) : (
        <>
          <Transcript messages={agent.messages} />
          <PromptInput cursorIndex={agent.prompt.cursorIndex} draft={agent.prompt.draft} />
        </>
      )}
    </Box>
  );
}
