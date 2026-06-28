import { Box, Text, useWindowSize } from "ink";
import type { ReactNode } from "react";
import { type HoustonFacePreset, useHoustonSpeech } from "./speech.js";

type HoustonVariant = "header" | "startup";

type HoustonProps = {
  message: string;
  variant?: HoustonVariant;
};

type HoustonLayoutProps = {
  children: ReactNode;
  variant: HoustonVariant;
};

type HoustonFaceProps = {
  face: HoustonFacePreset;
};

type HoustonMessageProps = {
  message: string;
  width: number;
};

export function Houston({ message, variant = "startup" }: HoustonProps) {
  const { columns } = useWindowSize();
  const speech = useHoustonSpeech(message);

  const headerInsetWidth = variant === "header" ? 4 : 0;
  // Reserves the final message width so the word-by-word speech does not shift Houston.
  const availableMessageWidth = Math.max(1, columns - 2 - headerInsetWidth - 7 - 2);
  const messageWidth = Math.min(Math.max("Houston:".length, message.length), availableMessageWidth);

  return (
    <HoustonLayout variant={variant}>
      <HoustonFace face={speech.face} />
      <HoustonMessage message={speech.spokenMessage} width={messageWidth} />
    </HoustonLayout>
  );
}

function HoustonLayout({ children, variant }: HoustonLayoutProps) {
  if (variant === "header") {
    return (
      <Box
        borderColor="gray"
        borderStyle="single"
        flexDirection="row"
        flexShrink={0}
        marginBottom={1}
        paddingX={1}
        width="100%"
      >
        {children}
      </Box>
    );
  }

  return (
    <Box flexDirection="row" flexShrink={0} justifyContent="center" marginBottom={1} width="100%">
      <Box flexDirection="row" flexShrink={1} maxWidth="100%">
        {children}
      </Box>
    </Box>
  );
}

function HoustonFace({ face }: HoustonFaceProps) {
  return (
    <Box flexDirection="column" flexShrink={0}>
      <Text>╭─────╮</Text>
      <Box flexDirection="row">
        <Text>│ </Text>
        <Text>{face.eye} </Text>
        <Text bold color="cyan">
          {face.mouth}
        </Text>
        <Text> {face.eye}</Text>
      </Box>
      <Text>╰─────╯</Text>
    </Box>
  );
}

function HoustonMessage({ message, width }: HoustonMessageProps) {
  return (
    <Box flexDirection="column" flexShrink={1} marginLeft={2} minWidth={0} width={width}>
      <Text bold color="cyan">
        Houston:
      </Text>
      <Text wrap="wrap">{message}</Text>
    </Box>
  );
}
