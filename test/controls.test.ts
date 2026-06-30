import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { getPromptEvent } from "../src/input/controls.ts";

describe("Prompt controls", () => {
  test("maps exit shortcuts", () => {
    assert.deepEqual(event("c", { ctrl: true }), { type: "exit" });
    assert.deepEqual(event("", { return: true }, "/exit"), { type: "exit" });
    assert.deepEqual(
      getPromptEvent({ draft: "/exit", input: "", isResponding: true, key: { return: true } }),
      { type: "exit" },
    );
  });

  test("ignores mouse input", () => {
    assert.equal(event("\u001B[<64;1;1M"), null);
  });

  test("maps prompt history navigation", () => {
    assert.deepEqual(event("", { upArrow: true }), {
      type: "show-previous-prompt",
    });
    assert.deepEqual(event("", { downArrow: true }), {
      type: "show-next-prompt",
    });
  });

  test("maps cursor navigation", () => {
    assert.deepEqual(event("a", { ctrl: true }), { type: "move-cursor-start" });
    assert.deepEqual(event("e", { ctrl: true }), { type: "move-cursor-end" });
    assert.deepEqual(event("", { ctrl: true, leftArrow: true }), {
      type: "move-cursor-previous-word",
    });
    assert.deepEqual(event("", { ctrl: true, rightArrow: true }), {
      type: "move-cursor-next-word",
    });
    assert.deepEqual(event("", { leftArrow: true }), {
      type: "move-cursor-left",
    });
    assert.deepEqual(event("", { rightArrow: true }), {
      type: "move-cursor-right",
    });
  });

  test("maps prompt submission", () => {
    assert.equal(event("", { return: true }, "   "), null);
    assert.deepEqual(event("", { return: true }, "  hello  "), {
      prompt: "hello",
      type: "submit-prompt",
    });
    assert.equal(
      getPromptEvent({ draft: "next", input: "", isResponding: true, key: { return: true } }),
      null,
    );
  });

  test("ignores Escape while responding", () => {
    assert.equal(
      getPromptEvent({
        draft: "",
        input: "",
        isResponding: true,
        key: { escape: true },
      }),
      null,
    );
  });

  test("maps deletion", () => {
    assert.deepEqual(event("", { ctrl: true, backspace: true }), {
      type: "delete-draft-word",
    });
    assert.deepEqual(event("w", { ctrl: true }), { type: "delete-draft-word" });
    assert.deepEqual(event("", { backspace: true }), {
      type: "delete-draft-character",
    });
    assert.deepEqual(event("", { delete: true }), {
      type: "delete-draft-next-character",
    });
  });

  test("ignores modifier-only input", () => {
    assert.equal(event("", { ctrl: true }), null);
    assert.equal(event("", { meta: true }), null);
    assert.equal(event("", { tab: true }), null);
    assert.equal(event("", { escape: true }), null);
  });

  test("maps printable input", () => {
    assert.deepEqual(event("x"), { text: "x", type: "append-draft" });
  });
});

function event(input: string, key = {}, draft = "draft") {
  return getPromptEvent({ draft, input, key });
}
