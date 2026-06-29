import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { getMouseWheelDelta, isMouseInput } from "../src/input/mouse.ts";

const ESCAPE = "\u001B";

describe("Mouse input", () => {
  test("detects mouse escape sequences", () => {
    assert.equal(isMouseInput(`${ESCAPE}[<64;1;1M`), true);
    assert.equal(isMouseInput("[<64;1;1M"), true);
    assert.equal(isMouseInput(`${ESCAPE}[M`), true);
    assert.equal(isMouseInput("[M"), true);
    assert.equal(isMouseInput("hello"), false);
  });

  test("parses SGR wheel up and down events", () => {
    assert.equal(getMouseWheelDelta(`${ESCAPE}[<64;1;1M`), -1);
    assert.equal(getMouseWheelDelta(`${ESCAPE}[<65;1;1M`), 1);
  });

  test("ignores non-wheel mouse events", () => {
    assert.equal(getMouseWheelDelta(`${ESCAPE}[<0;1;1M`), 0);
  });

  test("sums multiple wheel events in one input chunk", () => {
    assert.equal(getMouseWheelDelta(`${ESCAPE}[<64;1;1M${ESCAPE}[<65;1;1M${ESCAPE}[<65;1;1M`), 1);
  });
});
