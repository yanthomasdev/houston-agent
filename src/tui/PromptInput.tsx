import { Box, Text } from "ink";
import { splitAtGrapheme } from "../graphemes.ts";
import { Spinner } from "./Spinner.tsx";

type PromptInputProps = {
  cursorIndex: number;
  draft: string;
  isInterruptConfirmationVisible: boolean;
  isResponding: boolean;
};

type BottomInstructionsProps = Pick<
  PromptInputProps,
  "isInterruptConfirmationVisible" | "isResponding"
>;

type PromptEditorProps = Pick<PromptInputProps, "cursorIndex" | "draft">;

type InterruptInstructionsProps = Pick<PromptInputProps, "isInterruptConfirmationVisible">;

export function PromptInput({
  cursorIndex,
  draft,
  isInterruptConfirmationVisible,
  isResponding,
}: PromptInputProps) {
  return (
    <Box flexDirection="column" flexShrink={0} width="100%">
      <PromptEditor cursorIndex={cursorIndex} draft={draft} />
      <BottomInstructions
        isInterruptConfirmationVisible={isInterruptConfirmationVisible}
        isResponding={isResponding}
      />
    </Box>
  );
}

function PromptEditor({ cursorIndex, draft }: PromptEditorProps) {
  const { afterCursor, beforeCursor, cursorGrapheme } = splitAtGrapheme(draft, cursorIndex);

  return (
    <Box borderColor="gray" borderStyle="single" flexShrink={0} paddingX={1} width="100%">
      <Box flexShrink={0} paddingRight={1}>
        <Text color="blue">{">"}</Text>
      </Box>
      <Box flexGrow={1}>
        <Text wrap="wrap">
          {beforeCursor}
          <Text inverse>{cursorGrapheme}</Text>
          {afterCursor}
        </Text>
      </Box>
    </Box>
  );
}

function BottomInstructions({
  isInterruptConfirmationVisible,
  isResponding,
}: BottomInstructionsProps) {
  return (
    <Box flexDirection="row" flexShrink={0} justifyContent="space-between" width="100%">
      <Box flexDirection="row" gap={1}>
        {isResponding ? (
          <InterruptInstructions isInterruptConfirmationVisible={isInterruptConfirmationVisible} />
        ) : null}
      </Box>
      <Box flexDirection="row" flexShrink={0} gap={1}>
        <Text color="gray" bold={true}>
          /exit
        </Text>
        <Text color="gray">to quit</Text>
      </Box>
    </Box>
  );
}

function InterruptInstructions({ isInterruptConfirmationVisible }: InterruptInstructionsProps) {
  return (
    <>
      <Spinner />
      {isInterruptConfirmationVisible ? (
        <>
          <Text color="yellow" bold={true}>
            esc
          </Text>
          <Text color="yellow">again to interrupt</Text>
        </>
      ) : (
        <>
          <Text color="gray" bold={true}>
            esc
          </Text>
          <Text color="gray">to interrupt</Text>
        </>
      )}
    </>
  );
}
