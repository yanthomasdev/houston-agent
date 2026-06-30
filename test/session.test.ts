import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { agentReducer, initialState } from "../src/agent/session.ts";
import type { AgentState } from "../src/agent/session.ts";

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
    const submitted = agentReducer(state({ promptHistory: ["repeat"] }), submitPrompt("repeat"));

    assert.deepEqual(submitted.activeSkillNames, []);
    assert.equal(submitted.activeResponseId, "agent-1");
    assert.equal(submitted.draft, "");
    assert.equal(submitted.cursorIndex, 0);
    assert.deepEqual(submitted.promptHistory, ["repeat"]);
    assert.equal(submitted.status, "thinking");
    assert.equal(submitted.messages.length, 2);
    assert.equal(submitted.messages[0]?.id, "user-1");
    assert.equal(submitted.messages[0]?.role, "user");
    assert.equal(submitted.messages[0]?.content, "repeat");
    assert.equal(submitted.messages[1]?.id, "agent-1");
    assert.equal(submitted.messages[1]?.role, "assistant");
    assert.equal(submitted.messages[1]?.content, "");
  });

  test("records active skills on submit", () => {
    const submitted = agentReducer(state(), submitPrompt("hello", ["welcome-me"]));

    assert.deepEqual(submitted.activeSkillNames, ["welcome-me"]);
  });

  test("replaces previously active skills on submit", () => {
    const submitted = agentReducer(
      state({ activeSkillNames: ["welcome-me"] }),
      submitPrompt("weather"),
    );

    assert.deepEqual(submitted.activeSkillNames, []);
  });

  test("records skills activated during a response", () => {
    const submitted = agentReducer(state(), submitPrompt());
    const activated = agentReducer(submitted, {
      responseId: "agent-1",
      skillName: "welcome-me",
      type: "activate-skill",
    });
    const duplicated = agentReducer(activated, {
      responseId: "agent-1",
      skillName: "welcome-me",
      type: "activate-skill",
    });

    assert.deepEqual(activated.activeSkillNames, ["welcome-me"]);
    assert.deepEqual(duplicated.activeSkillNames, ["welcome-me"]);
  });

  test("streams response text into the active agent message", () => {
    const submitted = agentReducer(state(), submitPrompt());
    const firstChunk = agentReducer(submitted, {
      responseId: "agent-1",
      text: "Hello",
      type: "append-response-text",
    });
    const secondChunk = agentReducer(firstChunk, {
      responseId: "agent-1",
      text: " there",
      type: "append-response-text",
    });
    const finished = agentReducer(secondChunk, {
      responseId: "agent-1",
      type: "finish-response",
    });

    assert.equal(secondChunk.messages[1]?.content, "Hello there");
    assert.equal(secondChunk.status, "responding");
    assert.equal(finished.activeResponseId, null);
    assert.equal(finished.status, "idle");
  });

  test("records response failures", () => {
    const failed = agentReducer(
      state({
        activeResponseId: "agent-1",
        messages: [{ content: "Partial", id: "agent-1", role: "assistant" }],
        status: "responding",
      }),
      {
        message: "Claude request failed.",
        responseId: "agent-1",
        type: "fail-response",
      },
    );

    assert.equal(failed.activeResponseId, null);
    assert.equal(failed.status, "error");
    assert.equal(failed.messages[0]?.content, "Partial");
    assert.equal(failed.messages[0]?.transcriptStatus, "Claude request failed.");
  });

  test("records empty finished responses as display-only status", () => {
    const finished = agentReducer(
      state({
        activeResponseId: "agent-1",
        messages: [{ content: "", id: "agent-1", role: "assistant" }],
        status: "thinking",
      }),
      { responseId: "agent-1", type: "finish-response" },
    );

    assert.equal(finished.activeResponseId, null);
    assert.equal(finished.status, "idle");
    assert.equal(finished.messages[0]?.content, "");
    assert.equal(finished.messages[0]?.transcriptStatus, "Claude finished without returning text.");
  });

  test("records response cancellation", () => {
    const cancelled = agentReducer(
      state({
        activeResponseId: "agent-1",
        messages: [{ content: "", id: "agent-1", role: "assistant" }],
        status: "thinking",
      }),
      { responseId: "agent-1", type: "cancel-response" },
    );

    assert.equal(cancelled.activeResponseId, null);
    assert.equal(cancelled.status, "cancelled");
    assert.equal(cancelled.messages[0]?.content, "");
    assert.equal(cancelled.messages[0]?.transcriptStatus, "Response stopped.");
  });
});

function state(overrides: Partial<AgentState> = {}): AgentState {
  return {
    ...initialState,
    ...overrides,
  };
}

function submitPrompt(prompt = "hello", activeSkillNames: string[] = []) {
  return {
    activeSkillNames,
    agentMessageId: "agent-1",
    prompt,
    type: "submit-prompt" as const,
    userMessageId: "user-1",
  };
}
