import { Box, Text } from "ink";

type PromptInputProps = {
  cursorIndex: number;
  draft: string;
};

export function PromptInput({ cursorIndex, draft }: PromptInputProps) {
  const beforeCursor = draft.slice(0, cursorIndex);
  const cursorCharacter = draft[cursorIndex] ?? " ";
  const afterCursor = draft.slice(cursorIndex + 1);

  return (
    <Box flexDirection="column" flexShrink={0} width="100%">
      <Box borderColor="gray" borderStyle="single" flexShrink={0} paddingX={1} width="100%">
        <Box flexShrink={0} paddingRight={1}>
          <Text color="blue">{">"}</Text>
        </Box>
        <Box flexGrow={1}>
          <Text wrap="wrap">
            {beforeCursor}
            <Text inverse>{cursorCharacter}</Text>
            {afterCursor}
          </Text>
        </Box>
      </Box>
      <BottomInstructions />
    </Box>
  );
}

function BottomInstructions() {
  return (
    <Box flexDirection="row" flexShrink={0} alignSelf="flex-end" gap={1}>
      <Text color="gray" bold={true}>
        /exit
      </Text>
      <Text color="gray">to quit</Text>
    </Box>
  );
}
