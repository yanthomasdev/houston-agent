import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { getInterruptControlAction } from "../src/input/interrupt.ts";

describe("Interrupt controls", () => {
  test("clears interrupt state when not responding", () => {
    assert.equal(
      getInterruptControlAction({ isResponding: false, key: { escape: true } }),
      "clear-interrupt-confirmation",
    );
  });

  test("clears interrupt state for non-Escape input", () => {
    assert.equal(
      getInterruptControlAction({ isResponding: true, key: {} }),
      "clear-interrupt-confirmation",
    );
  });

  test("shows interrupt confirmation on first Escape while responding", () => {
    assert.equal(
      getInterruptControlAction({
        isResponding: true,
        key: { escape: true },
        lastEscapeAt: null,
        now: 1000,
      }),
      "show-interrupt-confirmation",
    );
  });

  test("cancels response on second Escape within the delay", () => {
    assert.equal(
      getInterruptControlAction({
        isResponding: true,
        key: { escape: true },
        lastEscapeAt: 1000,
        now: 1200,
      }),
      "cancel-response",
    );
  });

  test("shows interrupt confirmation again when second Escape is late", () => {
    assert.equal(
      getInterruptControlAction({
        isResponding: true,
        key: { escape: true },
        lastEscapeAt: 1000,
        now: 2601,
      }),
      "show-interrupt-confirmation",
    );
  });
});
