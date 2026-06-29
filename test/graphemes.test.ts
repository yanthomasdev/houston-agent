import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { nextGraphemeIndex, previousGraphemeIndex, splitAtGrapheme } from "../src/graphemes.ts";

const singleGraphemeCases = ["🙂", "👍🏽", "é", "🇺🇸", "👨‍👩‍👧‍👦"];

describe("Graphemes", () => {
  test("treats multi-code-unit graphemes as one cursor step", () => {
    for (const text of singleGraphemeCases) {
      assert.equal(nextGraphemeIndex(text, 0), text.length);
      assert.equal(previousGraphemeIndex(text, text.length), 0);
    }
  });

  test("splits at the current grapheme", () => {
    assert.deepEqual(splitAtGrapheme("a👍🏽b", 1), {
      afterCursor: "b",
      beforeCursor: "a",
      cursorGrapheme: "👍🏽",
    });
  });

  test("renders a space cursor at the end of text", () => {
    assert.deepEqual(splitAtGrapheme("a👍🏽", "a👍🏽".length), {
      afterCursor: "",
      beforeCursor: "a👍🏽",
      cursorGrapheme: " ",
    });
  });

  test("clamps cursor indexes to text bounds", () => {
    assert.equal(previousGraphemeIndex("🙂", -10), 0);
    assert.equal(nextGraphemeIndex("🙂", 10), "🙂".length);
    assert.deepEqual(splitAtGrapheme("🙂", 10), {
      afterCursor: "",
      beforeCursor: "🙂",
      cursorGrapheme: " ",
    });
  });
});
