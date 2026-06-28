type GraphemeSplit = {
  afterCursor: string;
  beforeCursor: string;
  cursorGrapheme: string;
};

// Segments by user-visible characters so prompt cursor movement does not split emojis or combining marks.
const graphemeSegmenter = new Intl.Segmenter(undefined, {
  granularity: "grapheme",
});

/** Returns the previous grapheme boundary as a JavaScript string index. */
export function previousGraphemeIndex(
  text: string,
  cursorIndex: number,
): number {
  const index = Math.min(Math.max(cursorIndex, 0), text.length);
  let previousIndex = 0;

  for (const segment of graphemeSegmenter.segment(text)) {
    if (segment.index >= index) {
      break;
    }

    previousIndex = segment.index;
  }

  return previousIndex;
}

/** Returns the next grapheme boundary as a JavaScript string index. */
export function nextGraphemeIndex(text: string, cursorIndex: number): number {
  const index = Math.min(Math.max(cursorIndex, 0), text.length);

  for (const segment of graphemeSegmenter.segment(text)) {
    const nextIndex = segment.index + segment.segment.length;

    if (index < nextIndex) {
      return nextIndex;
    }
  }

  return text.length;
}

/** Splits text around the grapheme at the cursor for prompt cursor rendering. */
export function splitAtGrapheme(
  text: string,
  cursorIndex: number,
): GraphemeSplit {
  const index = Math.min(Math.max(cursorIndex, 0), text.length);

  for (const segment of graphemeSegmenter.segment(text)) {
    const startIndex = segment.index;
    const nextIndex = startIndex + segment.segment.length;

    if (index < nextIndex) {
      return {
        afterCursor: text.slice(nextIndex),
        beforeCursor: text.slice(0, startIndex),
        cursorGrapheme: segment.segment,
      };
    }
  }

  // At the end of the prompt, render an inverse space as the cursor.
  return {
    afterCursor: "",
    beforeCursor: text.slice(0, index),
    cursorGrapheme: " ",
  };
}
