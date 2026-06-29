import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { agentReducer, initialState } from "../src/agent/session.ts";

describe("Agent session reducer", () => {
  test("inserts draft text at the cursor", () => {
    const next = agentReducer(state({ cursorIndex: 1, draft: "ac" }), {
      text: "b",
      type: "append-draft",
    });

    assert.equal(next.draft, "abc");
    assert.equal(next.cursorIndex, 2);
    assert.equal(next.pendingDraft, null);
    assert.equal(next.promptHistoryIndex, null);
  });

  test("moves over full graphemes", () => {
    const draft = "a👍🏽b";
    const afterEmoji = "a👍🏽".length;

    assert.equal(
      agentReducer(state({ cursorIndex: afterEmoji, draft }), {
        type: "move-cursor-left",
      }).cursorIndex,
      1,
    );
    assert.equal(
      agentReducer(state({ cursorIndex: 1, draft }), {
        type: "move-cursor-right",
      }).cursorIndex,
      afterEmoji,
    );
  });

  test("deletes full graphemes", () => {
    const draft = "a👍🏽b";
    const afterEmoji = "a👍🏽".length;

    const backspace = agentReducer(state({ cursorIndex: afterEmoji, draft }), {
      type: "delete-draft-character",
    });
    assert.equal(backspace.draft, "ab");
    assert.equal(backspace.cursorIndex, 1);

    const deleteNext = agentReducer(state({ cursorIndex: 1, draft }), {
      type: "delete-draft-next-character",
    });
    assert.equal(deleteNext.draft, "ab");
    assert.equal(deleteNext.cursorIndex, 1);
  });

  test("preserves pending draft while browsing prompt history", () => {
    const browsingPrevious = agentReducer(
      state({
        cursorIndex: 3,
        draft: "pending",
        promptHistory: ["first", "second"],
      }),
      { type: "show-previous-prompt" },
    );

    assert.equal(browsingPrevious.draft, "second");
    assert.deepEqual(browsingPrevious.pendingDraft, {
      cursorIndex: 3,
      text: "pending",
    });
    assert.equal(browsingPrevious.promptHistoryIndex, 1);

    const browsingNext = agentReducer(browsingPrevious, {
      type: "show-next-prompt",
    });

    assert.equal(browsingNext.draft, "pending");
    assert.equal(browsingNext.cursorIndex, 3);
    assert.equal(browsingNext.pendingDraft, null);
    assert.equal(browsingNext.promptHistoryIndex, null);
  });

  test("submits prompts and suppresses consecutive duplicate history entries", () => {
    const submitted = agentReducer(state({ promptHistory: ["repeat"] }), {
      prompt: "repeat",
      type: "submit-prompt",
    });

    assert.equal(submitted.draft, "");
    assert.equal(submitted.cursorIndex, 0);
    assert.deepEqual(submitted.promptHistory, ["repeat"]);
    assert.equal(submitted.messages.length, 2);
    assert.equal(submitted.messages[0]?.role, "user");
    assert.equal(submitted.messages[0]?.content, "repeat");
    assert.equal(submitted.messages[1]?.role, "agent");
    assert.equal(submitted.messages[1]?.content, "This is a placeholder message.");
  });
});

function state(overrides = {}) {
  return {
    ...initialState,
    ...overrides,
  };
}
