export type MarkdownBlock =
  | { key: string; type: "blank" }
  | { key: string; language: string; lines: MarkdownCodeLine[]; type: "code" }
  | { key: string; text: string; type: "heading" }
  | { indent: string; key: string; marker: string; text: string; type: "list" }
  | { key: string; text: string; type: "text" };

export type MarkdownCodeLine = {
  key: string;
  text: string;
};

export type MarkdownInline = {
  bold: boolean;
  code: boolean;
  italic: boolean;
  key: string;
  linkUrl?: string;
  showLinkUrl?: boolean;
  strikethrough: boolean;
  text: string;
};

type InlineStyle = Pick<MarkdownInline, "bold" | "italic" | "strikethrough">;

type ActiveCodeBlock = {
  fenceLength: number;
  key: string;
  language: string;
  lines: MarkdownCodeLine[];
};

const EMPHASIS_DELIMITERS = [
  { bold: true, italic: true, marker: "***", strikethrough: false },
  { bold: true, italic: true, marker: "___", strikethrough: false },
  { bold: true, italic: false, marker: "**", strikethrough: false },
  { bold: true, italic: false, marker: "__", strikethrough: false },
  { bold: false, italic: false, marker: "~~", strikethrough: true },
  { bold: false, italic: true, marker: "*", strikethrough: false },
  { bold: false, italic: true, marker: "_", strikethrough: false },
] as const;

export function parseMarkdown(markdown: string): MarkdownBlock[] {
  const blocks: MarkdownBlock[] = [];
  const lines = markdown.split(/\r?\n/);
  let codeBlock: ActiveCodeBlock | null = null;
  let lineNumber = 0;

  for (const line of lines) {
    const openingCodeFence = getOpeningCodeFence(line);

    if (codeBlock !== null) {
      if (isClosingCodeFence(line, codeBlock.fenceLength)) {
        blocks.push({
          key: codeBlock.key,
          language: codeBlock.language,
          lines: codeBlock.lines,
          type: "code",
        });
        codeBlock = null;
      } else {
        codeBlock.lines.push({ key: `line:${lineNumber}`, text: line });
      }

      lineNumber += 1;
      continue;
    }

    if (openingCodeFence !== null) {
      codeBlock = {
        fenceLength: openingCodeFence.fenceLength,
        key: `line:${lineNumber}`,
        language: openingCodeFence.language,
        lines: [],
      };
      lineNumber += 1;
      continue;
    }

    blocks.push(parseMarkdownLine(line, `line:${lineNumber}`));
    lineNumber += 1;
  }

  if (codeBlock !== null) {
    blocks.push({
      key: codeBlock.key,
      language: codeBlock.language,
      lines: codeBlock.lines,
      type: "code",
    });
  }

  return blocks;
}

export function parseInlineMarkdown(text: string): MarkdownInline[] {
  return parseInlineMarkdownWithStyle(
    text,
    { bold: false, italic: false, strikethrough: false },
    0,
  );
}

function parseInlineMarkdownWithStyle(
  text: string,
  style: InlineStyle,
  sourceOffset: number,
): MarkdownInline[] {
  const parts: MarkdownInline[] = [];
  let cursorIndex = 0;

  while (cursorIndex < text.length) {
    if (text[cursorIndex] === "`") {
      const closingBacktick = text.indexOf("`", cursorIndex + 1);

      if (closingBacktick !== -1) {
        appendInlinePart(parts, {
          ...style,
          code: true,
          key: `inline:${sourceOffset + cursorIndex}`,
          text: text.slice(cursorIndex + 1, closingBacktick),
        });
        cursorIndex = closingBacktick + 1;
        continue;
      }
    }

    const link = getMarkdownLink(text, cursorIndex);

    if (link !== null) {
      const labelParts = parseInlineMarkdownWithStyle(
        link.label,
        style,
        sourceOffset + cursorIndex + 1,
      );

      for (const [labelPartIndex, part] of labelParts.entries()) {
        appendInlinePart(parts, {
          ...part,
          linkUrl: link.url,
          ...(labelPartIndex === labelParts.length - 1 ? { showLinkUrl: true } : {}),
        });
      }

      cursorIndex = link.endIndex;
      continue;
    }

    const delimiter = EMPHASIS_DELIMITERS.find(
      (delimiter) =>
        text.startsWith(delimiter.marker, cursorIndex) &&
        canOpenEmphasis(text, cursorIndex, delimiter.marker),
    );

    if (delimiter !== undefined) {
      const delimiterCharacter = delimiter.marker[0] ?? "";
      const closingDelimiterIndex = findClosingEmphasisDelimiterIndex(
        text,
        delimiter.marker,
        getDelimiterRunEnd(text, cursorIndex, delimiterCharacter),
      );

      if (closingDelimiterIndex !== -1) {
        const innerText = text.slice(cursorIndex + delimiter.marker.length, closingDelimiterIndex);

        if (innerText.length > 0) {
          const innerParts = parseInlineMarkdownWithStyle(
            innerText,
            {
              bold: style.bold || delimiter.bold,
              italic: style.italic || delimiter.italic,
              strikethrough: style.strikethrough || delimiter.strikethrough,
            },
            sourceOffset + cursorIndex + delimiter.marker.length,
          );

          for (const part of innerParts) {
            appendInlinePart(parts, part);
          }

          cursorIndex = closingDelimiterIndex + delimiter.marker.length;
          continue;
        }
      }
    }

    appendInlinePart(parts, {
      ...style,
      code: false,
      key: `inline:${sourceOffset + cursorIndex}`,
      text: text[cursorIndex] ?? "",
    });
    cursorIndex += 1;
  }

  return parts;
}

function appendInlinePart(parts: MarkdownInline[], part: MarkdownInline): void {
  const previousPart = parts.at(-1);

  if (
    previousPart !== undefined &&
    previousPart.bold === part.bold &&
    previousPart.code === part.code &&
    previousPart.italic === part.italic &&
    previousPart.linkUrl === part.linkUrl &&
    previousPart.showLinkUrl === part.showLinkUrl &&
    previousPart.strikethrough === part.strikethrough
  ) {
    previousPart.text += part.text;
    return;
  }

  parts.push(part);
}

function getMarkdownLink(
  text: string,
  index: number,
): { endIndex: number; label: string; url: string } | null {
  if (text[index] !== "[") {
    return null;
  }

  const closingBracket = text.indexOf("]", index + 1);

  if (closingBracket === -1 || text[closingBracket + 1] !== "(") {
    return null;
  }

  const closingParenthesis = getClosingLinkParenthesisIndex(text, closingBracket + 2);

  if (closingParenthesis === -1) {
    return null;
  }

  const label = text.slice(index + 1, closingBracket);
  const url = text.slice(closingBracket + 2, closingParenthesis).trim();

  if (label.length === 0 || url.length === 0) {
    return null;
  }

  return {
    endIndex: closingParenthesis + 1,
    label,
    url,
  };
}

function getClosingLinkParenthesisIndex(text: string, startIndex: number): number {
  let nestedParentheses = 0;

  for (let index = startIndex; index < text.length; index += 1) {
    const character = text[index] ?? "";

    if (character === "\\") {
      index += 1;
      continue;
    }

    if (character === "(") {
      nestedParentheses += 1;
      continue;
    }

    if (character === ")") {
      if (nestedParentheses === 0) {
        return index;
      }

      nestedParentheses -= 1;
    }
  }

  return -1;
}

function findClosingEmphasisDelimiterIndex(
  text: string,
  marker: string,
  startIndex: number,
): number {
  const delimiterCharacter = marker[0] ?? "";
  let searchIndex = startIndex;

  while (searchIndex < text.length) {
    const runStart = text.indexOf(delimiterCharacter, searchIndex);

    if (runStart === -1) {
      return -1;
    }

    const runEnd = getDelimiterRunEnd(text, runStart, delimiterCharacter);

    if (runEnd - runStart >= marker.length && canCloseEmphasis(text, runStart, runEnd, marker)) {
      return runEnd - marker.length;
    }

    searchIndex = runEnd;
  }

  return -1;
}

function getDelimiterRunEnd(text: string, index: number, delimiterCharacter: string): number {
  let runEnd = index;

  while (text[runEnd] === delimiterCharacter) {
    runEnd += 1;
  }

  return runEnd;
}

function canOpenEmphasis(text: string, index: number, marker: string): boolean {
  const before = text[index - 1] ?? "";
  const after = text[index + marker.length] ?? "";

  if (after.length === 0 || /\s/.test(after)) {
    return false;
  }

  return !marker.includes("_") || !isWordCharacter(before);
}

function canCloseEmphasis(text: string, runStart: number, runEnd: number, marker: string): boolean {
  const before = text[runStart - 1] ?? "";
  const after = text[runEnd] ?? "";

  if (before.length === 0 || /\s/.test(before)) {
    return false;
  }

  return !marker.includes("_") || !isWordCharacter(after);
}

function isWordCharacter(character: string): boolean {
  return /^[A-Za-z0-9]$/.test(character);
}

function parseMarkdownLine(line: string, key: string): MarkdownBlock {
  if (line.trim().length === 0) {
    return { key, type: "blank" };
  }

  const heading = line.match(/^\s{0,3}#{1,6}\s+(.+)$/);

  if (heading !== null) {
    return { key, text: heading[1] ?? "", type: "heading" };
  }

  const unorderedList = line.match(/^(\s*)([-*+])\s+(.*)$/);

  if (unorderedList !== null) {
    return {
      indent: unorderedList[1] ?? "",
      key,
      marker: unorderedList[2] ?? "-",
      text: unorderedList[3] ?? "",
      type: "list",
    };
  }

  const orderedList = line.match(/^(\s*)(\d+\.)\s+(.*)$/);

  if (orderedList !== null) {
    return {
      indent: orderedList[1] ?? "",
      key,
      marker: orderedList[2] ?? "1.",
      text: orderedList[3] ?? "",
      type: "list",
    };
  }

  return { key, text: line, type: "text" };
}

function getOpeningCodeFence(line: string): { fenceLength: number; language: string } | null {
  const codeFence = line.match(/^\s*(`{3,})\s*([^`]*)$/);

  if (codeFence === null) {
    return null;
  }

  return {
    fenceLength: (codeFence[1] ?? "").length,
    language: (codeFence[2] ?? "").trim().split(/\s+/, 1)[0] ?? "",
  };
}

function isClosingCodeFence(line: string, fenceLength: number): boolean {
  const codeFence = line.match(/^\s*(`{3,})\s*$/);

  return codeFence !== null && (codeFence[1] ?? "").length >= fenceLength;
}
