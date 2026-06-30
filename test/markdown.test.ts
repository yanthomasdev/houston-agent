import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { parseInlineMarkdown, parseMarkdown } from "../src/markdown.ts";

describe("Markdown parser", () => {
  test("parses headings and lists", () => {
    assert.deepEqual(parseMarkdownContent("# Title\n- first\n1. second"), [
      { text: "Title", type: "heading" },
      { indent: "", marker: "-", text: "first", type: "list" },
      { indent: "", marker: "1.", text: "second", type: "list" },
    ]);
  });

  test("parses fenced code blocks", () => {
    assert.deepEqual(parseMarkdownContent("```bash\nhello\n\nworld\n```"), [
      { language: "bash", lines: ["hello", "", "world"], type: "code" },
    ]);
  });

  test("keeps language-tagged fences inside code blocks", () => {
    assert.deepEqual(parseMarkdownContent("```md\n```js\nconst answer = 42;\n```\n```"), [
      { language: "md", lines: ["```js", "const answer = 42;"], type: "code" },
      { language: "", lines: [], type: "code" },
    ]);
  });

  test("allows longer code fences to contain shorter code fences", () => {
    assert.deepEqual(parseMarkdownContent("````md\n```js\nconst answer = 42;\n```\n````"), [
      { language: "md", lines: ["```js", "const answer = 42;", "```"], type: "code" },
    ]);
  });

  test("treats unclosed fenced code blocks as code through the end", () => {
    assert.deepEqual(parseMarkdownContent("before\n```ts\nconst answer = 42;"), [
      { text: "before", type: "text" },
      { language: "ts", lines: ["const answer = 42;"], type: "code" },
    ]);
  });

  test("assigns source-position keys to repeated code block lines", () => {
    const blocks = parseMarkdown("```ts\nrepeat\nrepeat\n```");

    assert.equal(blocks[0]?.key, "line:0");
    assert.equal(blocks[0]?.type, "code");

    if (blocks[0]?.type === "code") {
      assert.deepEqual(
        blocks[0].lines.map((line) => line.key),
        ["line:1", "line:2"],
      );
    }
  });

  test("parses inline code", () => {
    assert.deepEqual(parseInlineContent("Use `pnpm test` now"), [
      inlineText("Use "),
      inlineCode("pnpm test"),
      inlineText(" now"),
    ]);
  });

  test("parses bold and italic emphasis", () => {
    assert.deepEqual(parseInlineContent("Use **bold**, *italic*, and ***both***"), [
      inlineText("Use "),
      inlineText("bold", { bold: true }),
      inlineText(", "),
      inlineText("italic", { italic: true }),
      inlineText(", and "),
      inlineText("both", { bold: true, italic: true }),
    ]);
  });

  test("parses underscore emphasis without splitting words", () => {
    assert.deepEqual(parseInlineContent("Use __bold__, _italic_, and ANTHROPIC_API_KEY"), [
      inlineText("Use "),
      inlineText("bold", { bold: true }),
      inlineText(", "),
      inlineText("italic", { italic: true }),
      inlineText(", and ANTHROPIC_API_KEY"),
    ]);
  });

  test("parses code inside emphasis", () => {
    assert.deepEqual(parseInlineContent("Run **`pnpm test` now** and _read `src/app.tsx`_"), [
      inlineText("Run "),
      inlineCode("pnpm test", { bold: true }),
      inlineText(" now", { bold: true }),
      inlineText(" and "),
      inlineText("read ", { italic: true }),
      inlineCode("src/app.tsx", { italic: true }),
    ]);
  });

  test("parses strikethrough", () => {
    assert.deepEqual(parseInlineContent("Use ~~deleted~~ now"), [
      inlineText("Use "),
      inlineText("deleted", { strikethrough: true }),
      inlineText(" now"),
    ]);
  });

  test("parses code and emphasis inside strikethrough", () => {
    assert.deepEqual(parseInlineContent("Remove ~~**bold** and `code`~~"), [
      inlineText("Remove "),
      inlineText("bold", { bold: true, strikethrough: true }),
      inlineText(" and ", { strikethrough: true }),
      inlineCode("code", { strikethrough: true }),
    ]);
  });

  test("parses links", () => {
    assert.deepEqual(parseInlineContent("Read [docs](https://example.com) now"), [
      inlineText("Read "),
      inlineText("docs", { linkUrl: "https://example.com", showLinkUrl: true }),
      inlineText(" now"),
    ]);
  });

  test("parses links with parenthesized URLs", () => {
    assert.deepEqual(
      parseInlineContent("Read [Function](https://en.wikipedia.org/wiki/Function_(mathematics))"),
      [
        inlineText("Read "),
        inlineText("Function", {
          linkUrl: "https://en.wikipedia.org/wiki/Function_(mathematics)",
          showLinkUrl: true,
        }),
      ],
    );
  });

  test("parses formatted link labels", () => {
    assert.deepEqual(parseInlineContent("Read [**docs** and `code`](https://example.com)"), [
      inlineText("Read "),
      inlineText("docs", { bold: true, linkUrl: "https://example.com" }),
      inlineText(" and ", { linkUrl: "https://example.com" }),
      inlineCode("code", { linkUrl: "https://example.com", showLinkUrl: true }),
    ]);
  });

  test("parses nested bold inside italic", () => {
    assert.deepEqual(parseInlineContent("*italic **bold***"), [
      inlineText("italic ", { italic: true }),
      inlineText("bold", { bold: true, italic: true }),
    ]);
  });

  test("parses nested italic inside bold", () => {
    assert.deepEqual(parseInlineContent("**bold *italic***"), [
      inlineText("bold ", { bold: true }),
      inlineText("italic", { bold: true, italic: true }),
    ]);
  });

  test("keeps markdown markers literal inside inline code", () => {
    assert.deepEqual(parseInlineContent("Keep `**not bold**` literal"), [
      inlineText("Keep "),
      inlineCode("**not bold**"),
      inlineText(" literal"),
    ]);
  });

  test("keeps links literal inside inline code", () => {
    assert.deepEqual(parseInlineContent("Keep `[docs](https://example.com)` literal"), [
      inlineText("Keep "),
      inlineCode("[docs](https://example.com)"),
      inlineText(" literal"),
    ]);
  });

  test("keeps broken links literal", () => {
    assert.deepEqual(parseInlineContent("Keep [docs](missing literal"), [
      inlineText("Keep [docs](missing literal"),
    ]);
  });

  test("keeps unmatched markers literal", () => {
    assert.deepEqual(parseInlineContent("Keep **unclosed and `unclosed code"), [
      inlineText("Keep **unclosed and `unclosed code"),
    ]);
  });

  test("keeps empty emphasis markers literal", () => {
    assert.deepEqual(parseInlineContent("__"), [inlineText("__")]);
    assert.deepEqual(parseInlineContent("***"), [inlineText("***")]);
    assert.deepEqual(parseInlineContent("____"), [inlineText("____")]);
    assert.deepEqual(parseInlineContent("Use ____ sep"), [inlineText("Use ____ sep")]);
  });
});

function parseMarkdownContent(markdown: string) {
  return parseMarkdown(markdown).map((block) => {
    if (block.type === "code") {
      return {
        language: block.language,
        lines: block.lines.map((line) => line.text),
        type: block.type,
      };
    }

    if (block.type === "blank") {
      return { type: block.type };
    }

    if (block.type === "list") {
      return {
        indent: block.indent,
        marker: block.marker,
        text: block.text,
        type: block.type,
      };
    }

    return { text: block.text, type: block.type };
  });
}

function parseInlineContent(text: string) {
  return parseInlineMarkdown(text).map((part) => {
    return {
      bold: part.bold,
      code: part.code,
      italic: part.italic,
      ...(part.linkUrl !== undefined ? { linkUrl: part.linkUrl } : {}),
      ...(part.showLinkUrl === true ? { showLinkUrl: true } : {}),
      strikethrough: part.strikethrough,
      text: part.text,
    };
  });
}

function inlineText(
  text: string,
  style: {
    bold?: boolean;
    italic?: boolean;
    linkUrl?: string;
    showLinkUrl?: boolean;
    strikethrough?: boolean;
  } = {},
) {
  return {
    bold: style.bold ?? false,
    code: false,
    italic: style.italic ?? false,
    ...(style.linkUrl !== undefined ? { linkUrl: style.linkUrl } : {}),
    ...(style.showLinkUrl === true ? { showLinkUrl: true } : {}),
    strikethrough: style.strikethrough ?? false,
    text,
  };
}

function inlineCode(
  text: string,
  style: {
    bold?: boolean;
    italic?: boolean;
    linkUrl?: string;
    showLinkUrl?: boolean;
    strikethrough?: boolean;
  } = {},
) {
  return {
    bold: style.bold ?? false,
    code: true,
    italic: style.italic ?? false,
    ...(style.linkUrl !== undefined ? { linkUrl: style.linkUrl } : {}),
    ...(style.showLinkUrl === true ? { showLinkUrl: true } : {}),
    strikethrough: style.strikethrough ?? false,
    text,
  };
}
