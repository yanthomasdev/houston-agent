import { Box, Text } from "ink";
import type { Message } from "../agent/types.ts";
import { useTranscriptScroll } from "../input/scroll.ts";
import { Markdown } from "./Markdown.tsx";

type TranscriptProps = {
  messages: Message[];
};

type TranscriptMessageProps = {
  message: Message;
};

export function Transcript({ messages }: TranscriptProps) {
  const { viewportRef, contentRef, scrollOffset } = useTranscriptScroll();

  return (
    <Box
      ref={viewportRef}
      flexBasis={0}
      flexDirection="column"
      flexGrow={1}
      flexShrink={1}
      overflow="hidden"
      width="100%"
    >
      <Box
        ref={contentRef}
        flexDirection="column"
        flexShrink={0}
        gap={1}
        paddingY={1}
        position="relative"
        top={-scrollOffset}
        width="100%"
      >
        {messages.map((message) => (
          <TranscriptMessage key={message.id} message={message} />
        ))}
      </Box>
    </Box>
  );
}

function TranscriptMessage({ message }: TranscriptMessageProps) {
  if (message.role === "user") {
    return (
      <Box
        backgroundColor="gray"
        borderLeft
        borderLeftColor="blue"
        borderBottom={false}
        borderTop={false}
        borderRight={false}
        borderStyle="single"
        flexDirection="column"
        flexShrink={0}
        paddingX={1}
        paddingY={1}
        width="100%"
      >
        <Text wrap="wrap">{message.content}</Text>
      </Box>
    );
  }

  return (
    <Box flexDirection="column" flexShrink={0} paddingX={2} width="100%">
      {message.content.length > 0 ? <Markdown>{message.content}</Markdown> : null}
      {message.transcriptStatus ? (
        <Text color="gray" wrap="wrap">
          {message.transcriptStatus}
        </Text>
      ) : null}
    </Box>
  );
}
