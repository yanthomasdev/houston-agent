import { Box, Text } from "ink";
import { Fragment } from "react";
import {
  type MarkdownBlock,
  type MarkdownInline,
  parseInlineMarkdown,
  parseMarkdown,
} from "../markdown.ts";

type MarkdownProps = {
  children: string;
};

type MarkdownBlockProps = {
  block: MarkdownBlock;
};

type CodeBlock = Extract<MarkdownBlock, { type: "code" }>;

type CodeBlockProps = {
  block: CodeBlock;
};

type InlinePartProps = {
  part: MarkdownInline;
};

export function Markdown({ children }: MarkdownProps) {
  const blocks = parseMarkdown(children);

  return (
    <Box flexDirection="column" width="100%">
      {blocks.map((block) => (
        <MarkdownBlockView block={block} key={block.key} />
      ))}
    </Box>
  );
}

function MarkdownBlockView({ block }: MarkdownBlockProps) {
  if (block.type === "blank") {
    return <Text> </Text>;
  }

  if (block.type === "code") {
    return <CodeBlockView block={block} />;
  }

  if (block.type === "heading") {
    return (
      <Text bold color="green" wrap="wrap">
        {renderInlineParts(block.text)}
      </Text>
    );
  }

  if (block.type === "list") {
    return (
      <Text wrap="wrap">
        {block.indent}
        <Text color="green">{block.marker}</Text> {renderInlineParts(block.text)}
      </Text>
    );
  }

  return <Text wrap="wrap">{renderInlineParts(block.text)}</Text>;
}

function CodeBlockView({ block }: CodeBlockProps) {
  const lines = block.lines.length > 0 ? block.lines : [{ key: `${block.key}:empty`, text: "" }];

  return (
    <Box borderColor="gray" borderStyle="single" flexDirection="column" paddingX={1} width="100%">
      {block.language.length > 0 ? (
        <Text bold color="green">
          {block.language}
        </Text>
      ) : null}
      {lines.map((line) => (
        <Text key={line.key}>{line.text.length > 0 ? line.text : " "}</Text>
      ))}
    </Box>
  );
}

function renderInlineParts(text: string) {
  return parseInlineMarkdown(text).map((part) => {
    return (
      <Fragment key={part.key}>
        <InlinePart part={part} />
        {part.showLinkUrl === true && part.linkUrl !== undefined ? (
          <Text color="gray" key={`${part.key}:url`}>
            {` (${part.linkUrl})`}
          </Text>
        ) : null}
      </Fragment>
    );
  });
}

function InlinePart({ part }: InlinePartProps) {
  if (part.code || part.linkUrl !== undefined) {
    return (
      <Text
        bold={part.bold}
        color="green"
        italic={part.italic}
        strikethrough={part.strikethrough}
        underline={part.linkUrl !== undefined}
      >
        {part.text}
      </Text>
    );
  }

  return (
    <Text bold={part.bold} italic={part.italic} strikethrough={part.strikethrough}>
      {part.text}
    </Text>
  );
}
