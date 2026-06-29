import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { describe, test } from "node:test";

describe("CLI", () => {
  test("rejects non-interactive stdio", async () => {
    const child = spawn(process.execPath, ["dist/cli.js"], {
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stderr = "";

    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.stdin.end();

    const exitCode = await new Promise((resolve) => {
      child.on("close", resolve);
    });

    assert.equal(exitCode, 1);
    assert.match(stderr, /houston requires an interactive terminal\./);
  });
});
