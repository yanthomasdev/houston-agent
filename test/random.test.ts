import assert from "node:assert/strict";
import { afterEach, describe, test } from "node:test";
import { randomBetween, randomItem } from "../src/random.ts";

const originalRandom = Math.random;

describe("Random helpers", () => {
  afterEach(() => {
    Math.random = originalRandom;
  });

  test("chooses a random item", () => {
    Math.random = () => 0;
    assert.equal(randomItem(["a", "b"]), "a");

    Math.random = () => 0.999;
    assert.equal(randomItem(["a", "b"]), "b");
  });

  test("chooses a random integer within inclusive bounds", () => {
    Math.random = () => 0;
    assert.equal(randomBetween(10, 20), 10);

    Math.random = () => 0.999;
    assert.equal(randomBetween(10, 20), 20);
  });
});
